import { spawn, ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "./git";
import { loadAllRoles } from "./roles";

export const GEMINI_MODELS = [
  { id: "auto", label: "Auto (Gemini decides Pro / Flash)" },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro (Heavy Reasoning)" },
  { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash (Fast & Balanced)" },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash Lite (Ultra Fast)" },
] as const;

export type GeminiModelId = (typeof GEMINI_MODELS)[number]["id"];

export interface GeminiStreamEvent {
  type: "init" | "text" | "tool_use" | "tool_result" | "done" | "error";
  content?: string;
  sessionId?: string;
  model?: string;
  toolName?: string;
  toolStatus?: string;
}

function resolveGeminiEntrypoint(): { command: string; prefixArgs: string[] } {
  if (process.platform === "win32") {
    const appData = process.env.APPDATA || "";
    const candidates = [
      path.join(appData, "npm", "node_modules", "@google", "gemini-cli", "bundle", "gemini.js"),
      path.join(appData, "npm", "node_modules", "@google", "gemini-cli", "dist", "index.js"),
    ];
    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) {
        return { command: process.execPath, prefixArgs: [candidate] };
      }
    }
  }
  return { command: "gemini", prefixArgs: [] };
}

export async function buildMissionPrompt(options: {
  userMessage: string;
  roleId: string;
  gitBranch?: string | null;
  isFirstMessage: boolean;
}): Promise<string> {
  if (!options.isFirstMessage) {
    return options.userMessage;
  }

  let roleSection = "";
  if (options.roleId && options.roleId !== "auto") {
    const roles = await loadAllRoles();
    const role = roles.find((r) => r.role_id === options.roleId);
    if (role) {
      roleSection = [
        `Active Role: ${role.role_id} (${role.domain})`,
        `Mission: ${role.mission}`,
        `Quality Gates: ${role.quality_gates.join(" | ")}`,
      ].join("\n");
    }
  } else {
    roleSection =
      "Active Role: orchestrator (Auto-select specialist from .agents/roles/ or use role-factory if a new domain is needed).";
  }

  const branchLine = options.gitBranch
    ? `Isolated Working Branch: ${options.gitBranch} (commit changes only on this branch; never merge to main/master).`
    : "Mode: Research / Planning / Read-only discussion unless editing in an isolated branch.";

  return [
    "[MISSION CONTROL CONTEXT]",
    roleSection,
    branchLine,
    "IMMUTABLE CORE GUARDRAIL: NEVER modify files inside core/, docker-compose.yml, .git/hooks/, or .env.",
    "Always reply concisely in the same language as the user.",
    "[/MISSION CONTROL CONTEXT]",
    "",
    options.userMessage,
  ].join("\n");
}

export function spawnGeminiStream(options: {
  prompt: string;
  model: string;
  approvalMode: "auto_edit" | "plan";
  resumeSessionId?: string | null;
}): ChildProcessWithoutNullStreams {
  const { command, prefixArgs } = resolveGeminiEntrypoint();
  const args: string[] = [
    ...prefixArgs,
    "-o",
    "stream-json",
    "--approval-mode",
    options.approvalMode,
    "--skip-trust",
  ];

  if (options.model && options.model !== "auto") {
    args.push("-m", options.model);
  }

  if (options.resumeSessionId) {
    args.push("--resume", options.resumeSessionId);
  }

  // Pass a non-empty -p value so yargs enters headless mode and appends to stdin
  args.push("-p", "Execute the mission instructions provided above.");

  const child = spawn(command, args, {
    cwd: REPO_ROOT,
    shell: false,
    env: {
      ...process.env,
      NO_COLOR: "1",
    },
  });

  child.stdin.write(options.prompt, "utf-8");
  child.stdin.end();

  return child;
}

export function parseGeminiJsonLine(line: string): GeminiStreamEvent | null {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.startsWith("{")) return null;

  try {
    const obj = JSON.parse(trimmed) as Record<string, unknown>;
    const type = String(obj.type || "");

    if (type === "init") {
      return {
        type: "init",
        sessionId: typeof obj.session_id === "string" ? obj.session_id : undefined,
        model: typeof obj.model === "string" ? obj.model : undefined,
      };
    }

    if (type === "message") {
      const role = String(obj.role || "");
      const content = typeof obj.content === "string" ? obj.content : "";
      if (role === "assistant" && content) {
        return { type: "text", content };
      }
      return null;
    }

    if (type === "tool_use") {
      return {
        type: "tool_use",
        toolName: String(obj.tool_name || obj.name || "tool"),
        toolStatus: "running",
      };
    }

    if (type === "tool_result") {
      return {
        type: "tool_result",
        toolName: String(obj.tool_name || obj.name || "tool"),
        toolStatus: String(obj.status || "done"),
      };
    }

    if (type === "result") {
      return {
        type: "done",
        content: typeof obj.response === "string" ? obj.response : undefined,
      };
    }

    if (type === "error") {
      return {
        type: "error",
        content: String(obj.message || obj.error || "Gemini CLI error"),
      };
    }

    return null;
  } catch {
    return null;
  }
}
