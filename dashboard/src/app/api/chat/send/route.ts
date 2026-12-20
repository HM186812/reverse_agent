import { NextRequest, NextResponse } from "next/server";
import { ensureChatTables, query } from "@/lib/db";
import {
  buildMissionPrompt,
  parseGeminiJsonLine,
  spawnGeminiStream,
} from "@/lib/gemini";
import { createOrSwitchReviewBranch } from "@/lib/git";

export const dynamic = "force-dynamic";

interface SessionRow {
  id: number;
  title: string;
  role_id: string;
  model: string;
  git_branch: string | null;
  gemini_session_id: string | null;
}

export async function POST(request: NextRequest) {
  try {
    await ensureChatTables();
    const body = (await request.json()) as {
      sessionId?: number;
      message?: string;
      roleId?: string;
      model?: string;
      branchMode?: "none" | "agent" | "shadow";
    };

    const userMessage = (body.message || "").trim();
    if (!userMessage) {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    let session: SessionRow | null = null;
    let isFirstMessage = false;

    if (body.sessionId) {
      const existing = await query<SessionRow>(
        `SELECT id, title, role_id, model, git_branch, gemini_session_id
         FROM chat_sessions WHERE id = $1`,
        [body.sessionId]
      );
      if (existing.rowCount === 0) {
        return NextResponse.json({ error: "Session not found" }, { status: 404 });
      }
      session = existing.rows[0];
    } else {
      isFirstMessage = true;
      const roleId = (body.roleId || "auto").trim();
      const model = (body.model || "auto").trim();
      const title = userMessage.slice(0, 72);

      let gitBranch: string | null = null;
      if (body.branchMode === "agent" || body.branchMode === "shadow") {
        gitBranch = await createOrSwitchReviewBranch(body.branchMode, title);
      }

      const created = await query<SessionRow>(
        `INSERT INTO chat_sessions (title, role_id, model, git_branch, status)
         VALUES ($1, $2, $3, $4, 'running')
         RETURNING id, title, role_id, model, git_branch, gemini_session_id`,
        [title, roleId, model, gitBranch]
      );
      session = created.rows[0];
    }

    const activeRole = body.roleId || session.role_id || "auto";
    const activeModel = body.model || session.model || "auto";

    // Update session settings & status
    await query(
      `UPDATE chat_sessions
       SET role_id = $1, model = $2, status = 'running', updated_at = NOW()
       WHERE id = $3`,
      [activeRole, activeModel, session.id]
    );

    // Save user message
    await query(
      `INSERT INTO chat_messages (session_id, sender, content)
       VALUES ($1, 'user', $2)`,
      [session.id, userMessage]
    );

    const prompt = await buildMissionPrompt({
      userMessage,
      roleId: activeRole,
      gitBranch: session.git_branch,
      isFirstMessage: isFirstMessage || !session.gemini_session_id,
    });

    const approvalMode = session.git_branch ? "auto_edit" : "plan";
    const child = spawnGeminiStream({
      prompt,
      model: activeModel,
      approvalMode,
      resumeSessionId: session.gemini_session_id,
    });

    const encoder = new TextEncoder();
    const sessionIdNum = session.id;
    const sessionBranch = session.git_branch;

    const stream = new ReadableStream({
      start(controller) {
        let buffer = "";
        let fullText = "";
        let detectedModel = activeModel;
        let detectedGeminiSession = session?.gemini_session_id || null;
        const toolEvents: { toolName: string; status: string }[] = [];
        let stderrBuf = "";
        let closed = false;

        const sendEvent = (payload: Record<string, unknown>) => {
          if (closed) return;
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        };

        sendEvent({
          type: "session",
          sessionId: sessionIdNum,
          gitBranch: sessionBranch,
          model: activeModel,
          roleId: activeRole,
        });

        child.stdout.on("data", (chunk: Buffer) => {
          buffer += chunk.toString("utf-8");
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || "";

          for (const line of lines) {
            const ev = parseGeminiJsonLine(line);
            if (!ev) continue;

            if (ev.type === "init") {
              if (ev.sessionId) detectedGeminiSession = ev.sessionId;
              if (ev.model) detectedModel = ev.model;
              sendEvent({
                type: "init",
                model: detectedModel,
                geminiSessionId: detectedGeminiSession,
              });
            } else if (ev.type === "text" && ev.content) {
              fullText += ev.content;
              sendEvent({ type: "delta", content: ev.content });
            } else if (ev.type === "tool_use" && ev.toolName) {
              toolEvents.push({ toolName: ev.toolName, status: "running" });
              sendEvent({ type: "tool", toolName: ev.toolName, status: "running" });
            } else if (ev.type === "tool_result" && ev.toolName) {
              toolEvents.push({
                toolName: ev.toolName,
                status: ev.toolStatus || "done",
              });
              sendEvent({
                type: "tool",
                toolName: ev.toolName,
                status: ev.toolStatus || "done",
              });
            } else if (ev.type === "error" && ev.content) {
              sendEvent({ type: "error", content: ev.content });
            }
          }
        });

        child.stderr.on("data", (chunk: Buffer) => {
          stderrBuf += chunk.toString("utf-8");
        });

        child.on("close", async (code) => {
          if (buffer.trim()) {
            const ev = parseGeminiJsonLine(buffer);
            if (ev?.type === "text" && ev.content) {
              fullText += ev.content;
              sendEvent({ type: "delta", content: ev.content });
            }
          }

          const finalStatus = code === 0 ? "completed" : "error";
          const assistantContent =
            fullText.trim() ||
            (code === 0
              ? "(Completed with no text output)"
              : `Gemini CLI exited with code ${code}.\n${stderrBuf.trim()}`);

          try {
            await query(
              `INSERT INTO chat_messages (session_id, sender, content, model_used, tool_events)
               VALUES ($1, 'assistant', $2, $3, $4::jsonb)`,
              [sessionIdNum, assistantContent, detectedModel, JSON.stringify(toolEvents)]
            );
            await query(
              `UPDATE chat_sessions
               SET gemini_session_id = COALESCE($1, gemini_session_id),
                   status = $2,
                   updated_at = NOW()
               WHERE id = $3`,
              [detectedGeminiSession, finalStatus, sessionIdNum]
            );
          } catch {
            // Non-fatal
          }

          sendEvent({
            type: "done",
            exitCode: code,
            modelUsed: detectedModel,
            gitBranch: sessionBranch,
          });
          closed = true;
          controller.close();
        });

        child.on("error", async (err) => {
          sendEvent({ type: "error", content: err.message });
          try {
            await query(
              `UPDATE chat_sessions SET status = 'error', updated_at = NOW() WHERE id = $1`,
              [sessionIdNum]
            );
          } catch {
            // Non-fatal
          }
          closed = true;
          controller.close();
        });
      },
      cancel() {
        child.kill();
      },
    });

    return new NextResponse(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to run Gemini mission";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
