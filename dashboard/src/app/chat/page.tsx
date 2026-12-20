"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Cpu,
  GitBranch,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
  User,
  Wrench,
} from "lucide-react";

interface ChatSession {
  id: number;
  title: string;
  role_id: string;
  model: string;
  git_branch: string | null;
  status: string;
  updated_at: string;
}

interface ToolEvent {
  toolName: string;
  status: string;
}

interface ChatMessage {
  id: number | string;
  sender: "user" | "assistant" | "system";
  content: string;
  model_used?: string | null;
  tool_events?: ToolEvent[];
  created_at?: string;
}

interface RoleOption {
  role_id: string;
  domain: string;
}

const MODELS = [
  { id: "auto", label: "Auto (Pro / Flash)" },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
  { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash" },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash Lite" },
];

export default function MissionRunnerPage() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);

  const [roleId, setRoleId] = useState("auto");
  const [model, setModel] = useState("auto");
  const [branchMode, setBranchMode] = useState<"none" | "agent" | "shadow">("none");
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  async function loadSessions() {
    try {
      const res = await fetch("/api/chat/sessions", { cache: "no-store" });
      const json = await res.json();
      if (res.ok) setSessions(json.sessions || []);
    } catch {
      // ignore
    }
  }

  async function loadRoles() {
    try {
      const res = await fetch("/api/roles", { cache: "no-store" });
      const json = await res.json();
      if (res.ok) setRoles(json.roles || []);
    } catch {
      // ignore
    }
  }

  async function selectSession(id: number) {
    setError(null);
    try {
      const res = await fetch(`/api/chat/sessions/${id}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load session");
      setActiveSession(json.session);
      setRoleId(json.session.role_id || "auto");
      setModel(json.session.model || "auto");
      setMessages(json.messages || []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load session");
    }
  }

  async function deleteSession(id: number, e: React.MouseEvent) {
    e.stopPropagation();
    try {
      await fetch(`/api/chat/sessions/${id}`, { method: "DELETE" });
      if (activeSession?.id === id) {
        setActiveSession(null);
        setMessages([]);
      }
      await loadSessions();
    } catch {
      // ignore
    }
  }

  function startNewMission() {
    if (streaming) return;
    setActiveSession(null);
    setMessages([]);
    setError(null);
  }

  useEffect(() => {
    loadSessions();
    loadRoles();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  async function handleSend() {
    const trimmed = input.trim();
    if (!trimmed || streaming) return;

    setError(null);
    setInput("");
    setStreaming(true);

    const tempUserId = `u-${Date.now()}`;
    const tempAssistantId = `a-${Date.now()}`;

    setMessages((prev) => [
      ...prev,
      { id: tempUserId, sender: "user", content: trimmed },
      {
        id: tempAssistantId,
        sender: "assistant",
        content: "",
        model_used: model,
        tool_events: [],
      },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/chat/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: activeSession?.id,
          message: trimmed,
          roleId,
          model,
          branchMode: activeSession ? undefined : branchMode,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = "";
      let resolvedSessionId: number | null = activeSession?.id ?? null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });

        const chunks = sseBuffer.split("\n\n");
        sseBuffer = chunks.pop() || "";

        for (const chunk of chunks) {
          const dataLine = chunk
            .split("\n")
            .find((l) => l.startsWith("data: "));
          if (!dataLine) continue;

          const payload = JSON.parse(dataLine.slice(6)) as {
            type: string;
            sessionId?: number;
            gitBranch?: string | null;
            model?: string;
            modelUsed?: string;
            content?: string;
            toolName?: string;
            status?: string;
          };

          if (payload.type === "session" && payload.sessionId) {
            resolvedSessionId = payload.sessionId;
            setActiveSession((prev) => ({
              id: payload.sessionId!,
              title: prev?.title || trimmed.slice(0, 72),
              role_id: roleId,
              model,
              git_branch: payload.gitBranch ?? prev?.git_branch ?? null,
              status: "running",
              updated_at: new Date().toISOString(),
            }));
          } else if (payload.type === "init" && payload.model) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, model_used: payload.model } : m
              )
            );
          } else if (payload.type === "delta" && payload.content) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? { ...m, content: m.content + payload.content }
                  : m
              )
            );
          } else if (payload.type === "tool" && payload.toolName) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId
                  ? {
                      ...m,
                      tool_events: [
                        ...(m.tool_events || []),
                        {
                          toolName: payload.toolName!,
                          status: payload.status || "running",
                        },
                      ],
                    }
                  : m
              )
            );
          } else if (payload.type === "error" && payload.content) {
            setError(payload.content);
          } else if (payload.type === "done") {
            if (payload.modelUsed) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantId
                    ? { ...m, model_used: payload.modelUsed }
                    : m
                )
              );
            }
          }
        }
      }

      await loadSessions();
      if (resolvedSessionId) {
        await selectSession(resolvedSessionId);
      }
    } catch (e: unknown) {
      if ((e as Error).name !== "AbortError") {
        setError(e instanceof Error ? e.message : "Stream failed");
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  return (
    <div className="flex h-[calc(100vh-4rem)] gap-5">
      {/* Left: Mission Sessions History */}
      <aside className="hidden w-64 shrink-0 flex-col rounded-xl border border-slate-800 bg-[#111827] lg:flex">
        <div className="border-b border-slate-800 p-3">
          <button
            onClick={startNewMission}
            disabled={streaming}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-cyan-500 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            New Gemini Mission
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {sessions.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-slate-500">
              No saved missions yet.
            </p>
          ) : (
            sessions.map((s) => {
              const isSelected = activeSession?.id === s.id;
              return (
                <div
                  key={s.id}
                  onClick={() => !streaming && selectSession(s.id)}
                  className={`group flex cursor-pointer items-start justify-between gap-2 rounded-lg px-3 py-2.5 text-xs transition ${
                    isSelected
                      ? "bg-cyan-500/15 text-cyan-100 ring-1 ring-cyan-500/30"
                      : "text-slate-300 hover:bg-slate-800/70"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{s.title}</p>
                    <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5">
                        {s.role_id}
                      </span>
                      {s.git_branch && (
                        <span className="truncate font-mono text-amber-300">
                          {s.git_branch}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={(e) => deleteSession(s.id, e)}
                    title="Delete session"
                    className="rounded p-1 text-slate-500 opacity-0 transition hover:bg-slate-700 hover:text-rose-300 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Right: Active Chat & Mission Runner */}
      <div className="flex min-w-0 flex-1 flex-col rounded-xl border border-slate-800 bg-[#111827]">
        {/* Top Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <Bot className="h-4 w-4 text-cyan-400" />
              <select
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                disabled={streaming}
                className="rounded-lg border border-slate-700 bg-[#090d16] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
              >
                <option value="auto">Role: Auto (Orchestrator)</option>
                {roles.map((r) => (
                  <option key={r.role_id} value={r.role_id}>
                    Role: {r.role_id}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <Cpu className="h-4 w-4 text-indigo-400" />
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                disabled={streaming}
                className="rounded-lg border border-slate-700 bg-[#090d16] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
              >
                {MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {!activeSession && (
              <div className="flex items-center gap-1.5">
                <GitBranch className="h-4 w-4 text-amber-400" />
                <select
                  value={branchMode}
                  onChange={(e) =>
                    setBranchMode(e.target.value as "none" | "agent" | "shadow")
                  }
                  disabled={streaming}
                  className="rounded-lg border border-slate-700 bg-[#090d16] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
                >
                  <option value="none">Mode: Plan / Research (Read-only)</option>
                  <option value="agent">Mode: Auto Branch agent/* (Safe Edit)</option>
                  <option value="shadow">Mode: Auto Branch shadow/* (Evolution)</option>
                </select>
              </div>
            )}
          </div>

          {activeSession?.git_branch && (
            <Link
              href={`/review/${activeSession.git_branch}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 ring-1 ring-amber-500/30 hover:bg-amber-500/25"
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span className="font-mono">{activeSession.git_branch}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        {/* Messages Stream */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-slate-100">
                Gemini Mission Runner
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
                Powered by your local Google account (<code className="text-slate-300">gemini</code> CLI · $0 API cost) with local SearXNG, Playwright, and PostgreSQL pgvector memory.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${
                  msg.sender === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {msg.sender !== "user" && (
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30">
                    <Sparkles className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`max-w-3xl rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    msg.sender === "user"
                      ? "bg-cyan-600/20 text-slate-100 ring-1 ring-cyan-500/30"
                      : "border border-slate-800 bg-[#0d1322] text-slate-200"
                  }`}
                >
                  {msg.sender === "assistant" && msg.tool_events && msg.tool_events.length > 0 && (
                    <div className="mb-2.5 flex flex-wrap gap-1.5">
                      {msg.tool_events.map((te, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300"
                        >
                          <Wrench className="h-3 w-3" />
                          {te.toolName} ({te.status})
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="whitespace-pre-wrap break-words">
                    {msg.content || (streaming ? "Gemini is thinking..." : "")}
                  </div>

                  {msg.sender === "assistant" && msg.model_used && (
                    <p className="mt-2 text-[10px] text-slate-500">
                      Model: <code className="text-slate-400">{msg.model_used}</code>
                    </p>
                  )}
                </div>

                {msg.sender === "user" && (
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-300 ring-1 ring-slate-700">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="mx-4 mb-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Composer */}
        <div className="border-t border-slate-800 p-4">
          <div className="flex items-end gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              rows={2}
              placeholder="ສັ່ງງານ Gemini Agent ທີ່ນີ້... (Enter ເພື່ອສົ່ງ, Shift+Enter ຂຶ້ນແຖວໃໝ່)"
              className="flex-1 resize-none rounded-xl border border-slate-700 bg-[#090d16] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
            {streaming ? (
              <button
                onClick={() => abortRef.current?.abort()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500"
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </button>
            ) : (
              <button
                onClick={handleSend}
                disabled={!input.trim()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-cyan-600 px-4 text-xs font-semibold text-white transition hover:bg-cyan-500 disabled:opacity-40"
              >
                {streaming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Send
              </button>
            )}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Google Account (OAuth Personal) · Gemini CLI · MCP: SearXNG + Playwright + pgvector
          </p>
        </div>
      </div>
    </div>
  );
}
