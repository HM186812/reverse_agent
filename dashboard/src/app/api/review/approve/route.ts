import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { approveAndMergeBranch, assertValidReviewBranch } from "@/lib/git";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { branch?: string };
    if (!body.branch) {
      return NextResponse.json({ error: "Missing branch in request body" }, { status: 400 });
    }

    const branch = assertValidReviewBranch(body.branch);
    const result = await approveAndMergeBranch(branch);

    try {
      await query(
        `INSERT INTO eval_runs (target_type, target_name, git_branch, passed, log_summary)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          branch.startsWith("shadow/") ? "role" : "code",
          branch,
          branch,
          true,
          `Approved & merged to ${result.baseBranch} via Mission Control.\n${result.verify.output}`,
        ]
      );
    } catch {
      // Non-fatal if DB logging fails after merge
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Approve & merge failed";
    const status =
      message.startsWith("Invalid branch name") || message.startsWith("Blocked:")
        ? 400
        : message.startsWith("Verifier Gate failed")
          ? 422
          : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
