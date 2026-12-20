"use client";

import { useEffect, useState } from "react";
import {
  Archive,
  Bot,
  CheckCircle2,
  Code2,
  Cpu,
  RefreshCw,
  Rocket,
  Shield,
  Wrench,
} from "lucide-react";

interface MergedRole {
  role_id: string;
  domain: string;
  mission: string;
  model_tier: string;
  allowed_tools: string[];
  quality_gates: string[];
  fileName: string;
  yamlPath: string;
  rawYaml: string;
  status: "shadow" | "active" | "deprecated";
  created_by: string;
  total_runs: number;
  passed_runs: number;
  success_rate: number | null;
}

export default function RolesPage() {
  const [roles, setRoles] = useState<MergedRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedYaml, setExpandedYaml] = useState<string | null>(null);
  const [updatingRole, setUpdatingRole] = useState<string | null>(null);

  async function loadRoles() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/roles", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load roles");
      setRoles(json.roles || []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRoles();
  }, []);

  async function updateStatus(roleId: string, status: "active" | "deprecated") {
    setUpdatingRole(roleId);
    setError(null);
    try {
      const res = await fetch("/api/roles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role_id: roleId, status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update role status");
      await loadRoles();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setUpdatingRole(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
            Departments & Roles Monitor
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Live YAML definitions from <code className="text-slate-300">.agents/roles/</code> merged with PostgreSQL <code className="text-slate-300">role_registry</code> performance stats.
          </p>
        </div>

        <button
          onClick={loadRoles}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        {roles.map((role) => {
          const isExpanded = expandedYaml === role.role_id;
          const isBusy = updatingRole === role.role_id;
          const statusStyle =
            role.status === "active"
              ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30"
              : role.status === "shadow"
                ? "bg-amber-500/15 text-amber-300 ring-amber-500/30"
                : "bg-slate-700/60 text-slate-400 ring-slate-600";

          return (
            <div
              key={role.role_id}
              className="flex flex-col rounded-xl border border-slate-800 bg-[#111827] p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 text-cyan-400 ring-1 ring-slate-700">
                    <Bot className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-mono text-base font-semibold text-slate-100">
                        {role.role_id}
                      </h2>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium uppercase ring-1 ${statusStyle}`}
                      >
                        {role.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Domain: <span className="text-slate-300">{role.domain}</span> ·
                      Created by: <span className="text-slate-300">{role.created_by}</span>
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-lg font-semibold text-slate-100">
                    {role.success_rate !== null ? `${role.success_rate}%` : "—"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {role.passed_runs}/{role.total_runs} runs
                  </p>
                </div>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-slate-300">
                {role.mission}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-indigo-500/10 px-2.5 py-1 text-indigo-300 ring-1 ring-indigo-500/25">
                  <Cpu className="h-3.5 w-3.5" />
                  {role.model_tier}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-2.5 py-1 text-slate-300">
                  <Wrench className="h-3.5 w-3.5 text-slate-400" />
                  {role.allowed_tools.length} tools
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-2.5 py-1 text-slate-300">
                  <Shield className="h-3.5 w-3.5 text-slate-400" />
                  {role.quality_gates.length} gates
                </span>
              </div>

              {role.allowed_tools.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {role.allowed_tools.map((tool) => (
                    <code
                      key={tool}
                      className="rounded bg-slate-900 px-2 py-0.5 text-[11px] text-slate-400 ring-1 ring-slate-800"
                    >
                      {tool}
                    </code>
                  ))}
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-4">
                {role.status === "shadow" && (
                  <button
                    onClick={() => updateStatus(role.role_id, "active")}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30 hover:bg-emerald-500/25 disabled:opacity-50"
                  >
                    <Rocket className="h-3.5 w-3.5" />
                    Promote Shadow Role
                  </button>
                )}

                {role.status === "active" && (
                  <button
                    onClick={() => updateStatus(role.role_id, "deprecated")}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 ring-1 ring-slate-700 hover:bg-slate-700 disabled:opacity-50"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    Deprecate
                  </button>
                )}

                {role.status === "deprecated" && (
                  <button
                    onClick={() => updateStatus(role.role_id, "active")}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-300 ring-1 ring-cyan-500/30 hover:bg-cyan-500/25 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Reactivate
                  </button>
                )}

                <button
                  onClick={() =>
                    setExpandedYaml(isExpanded ? null : role.role_id)
                  }
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  {isExpanded ? "Hide YAML" : "View YAML"}
                </button>
              </div>

              {isExpanded && (
                <pre className="mt-3 max-h-72 overflow-auto rounded-lg border border-slate-800 bg-[#090d16] p-3 font-mono text-xs text-slate-300">
                  {role.rawYaml}
                </pre>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
