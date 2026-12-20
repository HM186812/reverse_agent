import { NextRequest, NextResponse } from "next/server";
import { ensureChatTables, query } from "@/lib/db";
import { createOrSwitchReviewBranch } from "@/lib/git";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureChatTables();
    const res = await query(
      `SELECT id, title, role_id, model, git_branch, gemini_session_id, status, created_at, updated_at
       FROM chat_sessions
       ORDER BY updated_at DESC
       LIMIT 50`
    );
    return NextResponse.json({ sessions: res.rows });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load chat sessions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await ensureChatTables();
    const body = (await request.json()) as {
      title?: string;
      role_id?: string;
      model?: string;
      branchMode?: "none" | "agent" | "shadow";
    };

    const title = (body.title || "New Mission").trim().slice(0, 120);
    const roleId = (body.role_id || "auto").trim();
    const model = (body.model || "auto").trim();

    let gitBranch: string | null = null;
    if (body.branchMode === "agent" || body.branchMode === "shadow") {
      gitBranch = await createOrSwitchReviewBranch(body.branchMode, title);
    }

    const res = await query(
      `INSERT INTO chat_sessions (title, role_id, model, git_branch, status)
       VALUES ($1, $2, $3, $4, 'idle')
       RETURNING id, title, role_id, model, git_branch, gemini_session_id, status, created_at, updated_at`,
      [title, roleId, model, gitBranch]
    );

    return NextResponse.json({ session: res.rows[0] }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create session";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
