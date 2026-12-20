import { NextRequest, NextResponse } from "next/server";
import { ensureChatTables, query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureChatTables();
    const { id } = await context.params;
    const sessionId = Number(id);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      return NextResponse.json({ error: "Invalid session ID" }, { status: 400 });
    }

    const [sessionRes, messagesRes] = await Promise.all([
      query(
        `SELECT id, title, role_id, model, git_branch, gemini_session_id, status, created_at, updated_at
         FROM chat_sessions WHERE id = $1`,
        [sessionId]
      ),
      query(
        `SELECT id, session_id, sender, content, model_used, tool_events, created_at
         FROM chat_messages
         WHERE session_id = $1
         ORDER BY created_at ASC, id ASC`,
        [sessionId]
      ),
    ]);

    if (sessionRes.rowCount === 0) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    return NextResponse.json({
      session: sessionRes.rows[0],
      messages: messagesRes.rows,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load session";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureChatTables();
    const { id } = await context.params;
    const sessionId = Number(id);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      return NextResponse.json({ error: "Invalid session ID" }, { status: 400 });
    }

    await query(`DELETE FROM chat_sessions WHERE id = $1`, [sessionId]);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete session";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
