"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Brain,
  CheckCircle2,
  Database,
  GitBranch,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";

interface PendingBranch {
  name: string;
  kind: "agent" | "shadow";
  lastCommitHash: string;
  lastCommitSubject: string;
  lastCommitDate: string;
  changedFilesCount: number;
  touchesProtectedCore: boolean;
}

interface EvalRun {
  id: number;
  target_type: string;
  target_name: string;
  git_branch: string;
  passed: boolean;
  log_summary: string | null;
  created_at: string;
}

interface OverviewData {
  dbConnected: boolean;
  baseBranch: string;
  kpis: {
    totalRoles: number;
    activeRoles: number;
    shadowRoles: number;
    pendingReviews: number;
    passRate7d: number | null;
    totalEvals7d: number;
    passedEvals7d: number;
    activePlaybooks: number;
    circuitBreakerCount: number;
  };
  pendingBranches: PendingBranch[];
  circuitBreakerBranches: { git_branch: string; fail_count: number }[];
  recentEvals: EvalRun[];
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadOverview() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/overview", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load overview");
      setData(json);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
            Command Overview
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Architect & Reviewer cockpit — monitor roles, pending agent/shadow branches, and verifier health.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {data && (
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ring-1 ${
                data.dbConnected
                  ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30"
                  : "bg-rose-500/10 text-rose-300 ring-rose-500/30"
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              {data.dbConnected ? "pgvector Connected" : "pgvector Offline"}
            </span>
          )}
          <button
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Circuit Breaker Alert Banner */}
      {data && data.circuitBreakerBranches.length > 0 && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <h2 className="text-sm font-semibold text-rose-200">
                Circuit Breaker Tripped (3+ Failed Self-Heal Attempts)
              </h2>
              <p className="mt-1 text-xs text-rose-300/80">
                Human intervention required on the following branches:
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {data.circuitBreakerBranches.map((cb) => (
                  <Link
                    key={cb.git_branch}
                    href={`/review/${cb.git_branch}`}
                    className="inline-flex items-center gap-1.5 rounded-md bg-rose-500/20 px-2.5 py-1 text-xs font-medium text-rose-100 ring-1 ring-rose-500/40 hover:bg-rose-500/30"
                  >
                    <GitBranch className="h-3.5 w-3.5" />
                    {cb.git_branch} ({cb.fail_count} fails)
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Roles</span>
            <Bot className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-3 text-3xl font-semibold text-slate-100">
            {data ? data.kpis.totalRoles : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {data
              ? `${data.kpis.activeRoles} active · ${data.kpis.shadowRoles} shadow`
              : "Loading..."}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Pending Reviews</span>
            <GitBranch className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-3 text-3xl font-semibold text-slate-100">
            {data ? data.kpis.pendingReviews : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Branches under <code className="text-slate-300">agent/*</code> &{" "}
            <code className="text-slate-300">shadow/*</code>
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>7-Day Verifier Pass Rate</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-3 text-3xl font-semibold text-slate-100">
            {data
              ? data.kpis.passRate7d !== null
                ? `${data.kpis.passRate7d}%`
                : "N/A"
              : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {data
              ? `${data.kpis.passedEvals7d} / ${data.kpis.totalEvals7d} eval runs passed`
              : "Loading..."}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Playbooks</span>
            <Brain className="h-4 w-4 text-indigo-400" />
          </div>
          <p className="mt-3 text-3xl font-semibold text-slate-100">
            {data ? data.kpis.activePlaybooks : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Stored in PostgreSQL <code className="text-slate-300">pgvector</code>
          </p>
        </div>
      </div>

      {/* Pending Review Queue */}
      <section className="rounded-xl border border-slate-800 bg-[#111827]">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Pending Review Queue
            </h2>
            <p className="text-xs text-slate-400">
              Base branch: <code className="text-slate-300">{data?.baseBranch || "main"}</code>
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-800/80">
          {!loading && data && data.pendingBranches.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-slate-300">
                No pending agent or shadow branches
              </p>
              <p className="mt-1 text-xs text-slate-500">
                When an Agent creates a branch like{" "}
                <code className="text-slate-400">agent/task-01</code> or{" "}
                <code className="text-slate-400">shadow/role-finance</code>, it will appear here for Spec & Diff review.
              </p>
            </div>
          ) : (
            data?.pendingBranches.map((branch) => (
              <div
                key={branch.name}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition hover:bg-slate-800/30"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                        branch.kind === "shadow"
                          ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
                          : "bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30"
                      }`}
                    >
                      {branch.kind}
                    </span>
                    <span className="font-mono text-sm font-medium text-slate-100">
                      {branch.name}
                    </span>
                    {branch.touchesProtectedCore && (
                      <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-300 ring-1 ring-rose-500/30">
                        <ShieldAlert className="h-3 w-3" />
                        Touches Core
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    <span className="font-mono text-slate-500">
                      {branch.lastCommitHash}
                    </span>{" "}
                    · {branch.lastCommitSubject || "No commit message"} ·{" "}
                    {branch.changedFilesCount} file(s) changed
                  </p>
                </div>

                <Link
                  href={`/review/${branch.name}`}
                  className="inline-flex items-center gap-2 rounded-lg bg-cyan-500/15 px-3.5 py-2 text-xs font-medium text-cyan-200 ring-1 ring-cyan-500/30 transition hover:bg-cyan-500/25"
                >
                  Jump to Review
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Recent Eval Runs */}
      <section className="rounded-xl border border-slate-800 bg-[#111827]">
        <div className="border-b border-slate-800 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-100">
            Recent Verifier & Eval Runs
          </h2>
        </div>
        <div className="divide-y divide-slate-800/80">
          {!loading && data && data.recentEvals.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              No evaluation runs recorded in <code>eval_runs</code> yet.
            </div>
          ) : (
            data?.recentEvals.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
              >
                <div className="flex items-center gap-3">
                  {ev.passed ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <XCircle className="h-4 w-4 text-rose-400" />
                  )}
                  <div>
                    <span className="font-mono text-slate-200">
                      {ev.git_branch}
                    </span>
                    <span className="mx-2 text-slate-600">·</span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-300">
                      {ev.target_type}
                    </span>
                    {ev.log_summary && (
                      <p className="mt-1 line-clamp-1 text-slate-400">
                        {ev.log_summary}
                      </p>
                    )}
                  </div>
                </div>
                <span className="text-slate-500">
                  {new Date(ev.created_at).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
