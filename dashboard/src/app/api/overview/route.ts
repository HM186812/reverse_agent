import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getBaseBranch, listPendingReviewBranches } from "@/lib/git";
import { loadAllRoles } from "@/lib/roles";

export const dynamic = "force-dynamic";

interface EvalRunRow {
  id: number;
  target_type: string;
  target_name: string;
  git_branch: string;
  passed: boolean;
  log_summary: string | null;
  created_at: string;
}

export async function GET() {
  try {
    const [roles, pendingBranches, baseBranch] = await Promise.all([
      loadAllRoles(),
      listPendingReviewBranches(),
      getBaseBranch(),
    ]);

    let passRate7d: number | null = null;
    let totalEvals7d = 0;
    let passedEvals7d = 0;
    let recentEvals: EvalRunRow[] = [];
    let circuitBreakerBranches: { git_branch: string; fail_count: number }[] = [];
    let activePlaybooksCount = 0;
    let dbConnected = true;

    try {
      const [statsRes, recentRes, cbRes, pbRes] = await Promise.all([
        query<{ total: string; passed: string }>(
          `SELECT COUNT(*)::text AS total,
                  COUNT(*) FILTER (WHERE passed = true)::text AS passed
           FROM eval_runs
           WHERE created_at >= NOW() - INTERVAL '7 days'`
        ),
        query<EvalRunRow>(
          `SELECT id, target_type, target_name, git_branch, passed, log_summary, created_at
           FROM eval_runs
           ORDER BY created_at DESC
           LIMIT 10`
        ),
        query<{ git_branch: string; fail_count: string }>(
          `SELECT git_branch, COUNT(*)::text AS fail_count
           FROM eval_runs
           WHERE passed = false
             AND created_at >= NOW() - INTERVAL '7 days'
           GROUP BY git_branch
           HAVING COUNT(*) >= 3`
        ),
        query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM playbooks WHERE active = true`
        ),
      ]);

      totalEvals7d = Number(statsRes.rows[0]?.total || 0);
      passedEvals7d = Number(statsRes.rows[0]?.passed || 0);
      passRate7d =
        totalEvals7d > 0 ? Math.round((passedEvals7d / totalEvals7d) * 1000) / 10 : null;
      recentEvals = recentRes.rows;
      circuitBreakerBranches = cbRes.rows.map((r) => ({
        git_branch: r.git_branch,
        fail_count: Number(r.fail_count),
      }));
      activePlaybooksCount = Number(pbRes.rows[0]?.count || 0);
    } catch {
      dbConnected = false;
    }

    return NextResponse.json({
      dbConnected,
      baseBranch,
      kpis: {
        totalRoles: roles.length,
        activeRoles: roles.filter((r) => r.status === "active").length,
        shadowRoles: roles.filter((r) => r.status === "shadow").length,
        pendingReviews: pendingBranches.length,
        passRate7d,
        totalEvals7d,
        passedEvals7d,
        activePlaybooks: activePlaybooksCount,
        circuitBreakerCount: circuitBreakerBranches.length,
      },
      pendingBranches,
      circuitBreakerBranches,
      recentEvals,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load overview";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
