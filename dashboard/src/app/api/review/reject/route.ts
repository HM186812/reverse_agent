import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { assertValidReviewBranch, rejectOrRollbackBranch } from "@/lib/git";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      branch?: string;
      feedback?: string;
      rollback?: boolean;
    };

    if (!body.branch) {
      return NextResponse.json({ error: "Missing branch in request body" }, { status: 400 });
    }

    const branch = assertValidReviewBranch(body.branch);
    const result = await rejectOrRollbackBranch(branch, {
      feedback: body.feedback,
      rollback: Boolean(body.rollback),
    });

    try {
      await query(
        `INSERT INTO eval_runs (target_type, target_name, git_branch, passed, log_summary)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          branch.startsWith("shadow/") ? "role" : "code",
          branch,
          branch,
          false,
          result.action === "rollback"
            ? `Rejected & rolled back branch ${branch}.`
            : `Changes requested on ${branch}: ${body.feedback || ""}`,
        ]
      );
    } catch {
      // Non-fatal
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Reject action failed";
    const status =
      message.startsWith("Invalid branch name") || message.includes("required") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
