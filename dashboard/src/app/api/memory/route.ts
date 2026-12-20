import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const domain = request.nextUrl.searchParams.get("domain")?.trim() || "";
    const q = request.nextUrl.searchParams.get("q")?.trim() || "";

    const pbParams: unknown[] = [];
    const pbWhere: string[] = [];
    if (domain) {
      pbParams.push(domain);
      pbWhere.push(`domain = $${pbParams.length}`);
    }
    if (q) {
      pbParams.push(`%${q}%`);
      pbWhere.push(`(title ILIKE $${pbParams.length} OR rule_body ILIKE $${pbParams.length})`);
    }

    const epParams: unknown[] = [];
    const epWhere: string[] = [];
    if (domain) {
      epParams.push(domain);
      epWhere.push(`domain = $${epParams.length}`);
    }
    if (q) {
      epParams.push(`%${q}%`);
      epWhere.push(
        `(task_summary ILIKE $${epParams.length} OR resolution ILIKE $${epParams.length} OR project_name ILIKE $${epParams.length})`
      );
    }

    const [playbooksRes, episodicRes, domainsRes] = await Promise.all([
      query(
        `SELECT id, domain, rule_type, title, rule_body, confidence, active, updated_at
         FROM playbooks
         ${pbWhere.length ? `WHERE ${pbWhere.join(" AND ")}` : ""}
         ORDER BY active DESC, confidence DESC, updated_at DESC`,
        pbParams
      ),
      query(
        `SELECT id, project_name, domain, task_summary, root_cause, resolution, outcome, created_at
         FROM episodic_memory
         ${epWhere.length ? `WHERE ${epWhere.join(" AND ")}` : ""}
         ORDER BY created_at DESC
         LIMIT 50`,
        epParams
      ),
      query<{ domain: string }>(
        `SELECT DISTINCT domain FROM (
           SELECT domain FROM playbooks
           UNION
           SELECT domain FROM episodic_memory
         ) d ORDER BY domain ASC`
      ),
    ]);

    return NextResponse.json({
      playbooks: playbooksRes.rows,
      episodicMemory: episodicRes.rows,
      domains: domainsRes.rows.map((r) => r.domain),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load memory";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
