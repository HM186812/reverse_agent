import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import {
  assertValidReviewBranch,
  getBranchDiffDetails,
  runCoreVerifier,
} from "@/lib/git";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const rawBranch = request.nextUrl.searchParams.get("branch");
    const runVerify = request.nextUrl.searchParams.get("verify") === "1";

    if (!rawBranch) {
      return NextResponse.json({ error: "Missing required ?branch= parameter" }, { status: 400 });
    }

    const branch = assertValidReviewBranch(rawBranch);
    const diffDetails = await getBranchDiffDetails(branch);

    let evalRuns: {
      id: number;
      target_type: string;
      target_name: string;
      passed: boolean;
      log_summary: string | null;
      created_at: string;
    }[] = [];

    try {
      const res = await query<{
        id: number;
        target_type: string;
        target_name: string;
        passed: boolean;
        log_summary: string | null;
        created_at: string;
      }>(
        `SELECT id, target_type, target_name, passed, log_summary, created_at
         FROM eval_runs
         WHERE git_branch = $1
         ORDER BY created_at DESC
         LIMIT 10`,
        [branch]
      );
      evalRuns = res.rows;
    } catch {
      evalRuns = [];
    }

    const liveVerify = runVerify ? await runCoreVerifier() : null;

    return NextResponse.json({
      ...diffDetails,
      evalRuns,
      liveVerify,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load diff";
    const status = message.startsWith("Invalid branch name") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
