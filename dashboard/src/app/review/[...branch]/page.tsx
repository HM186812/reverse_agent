"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  FileCode2,
  FileText,
  GitMerge,
  MessageSquareWarning,
  Play,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";

interface DiffResponse {
  branch: string;
  baseBranch: string;
  diff: string;
  changedFiles: string[];
  protectedFilesTouched: string[];
  specMarkdown: string | null;
  evalRuns: {
    id: number;
    target_type: string;
    target_name: string;
    passed: boolean;
    log_summary: string | null;
    created_at: string;
  }[];
  liveVerify: {
    passed: boolean;
    output: string;
    runner: string;
  } | null;
}

export default function ReviewBranchPage() {
  const params = useParams<{ branch: string[] | string }>();
  const router = useRouter();

  const branchName = useMemo(() => {
    const raw = params.branch;
    if (Array.isArray(raw)) {
      return raw.map((seg) => decodeURIComponent(seg)).join("/");
    }
    return raw ? decodeURIComponent(raw) : "";
  }, [params.branch]);

  const [data, setData] = useState<DiffResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function fetchDiff(withVerify = false) {
    if (!branchName) return;
    if (withVerify) setVerifying(true);
    else setLoading(true);
    setError(null);
    try {
      const url = `/api/diff?branch=${encodeURIComponent(branchName)}${withVerify ? "&verify=1" : ""}`;
      const res = await fetch(url, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load branch diff");
      setData(json);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load branch diff");
    } finally {
      setLoading(false);
      setVerifying(false);
    }
  }

  useEffect(() => {
    fetchDiff(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchName]);

  async function handleApprove() {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/review/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branch: branchName }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Approve failed");
      setNotice(`Approved & merged ${branchName} into ${json.baseBranch}.`);
      setTimeout(() => router.push("/"), 1500);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Approve failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReject(rollback: boolean) {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/review/reject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch: branchName,
          feedback: rollback ? undefined : feedback,
          rollback,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Reject action failed");
      setNotice(json.detail);
      if (rollback) {
        setTimeout(() => router.push("/"), 1200);
      } else {
        setFeedback("");
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Reject action failed");
    } finally {
      setSubmitting(false);
    }
  }

  const diffLines = useMemo(() => {
    if (!data?.diff) return [];
    return data.diff.split(/\r?\n/);
  }, [data?.diff]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Overview
          </Link>
          <h1 className="mt-2 font-mono text-2xl font-semibold text-slate-100">
            {branchName}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Comparing against{" "}
            <code className="text-slate-300">{data?.baseBranch || "main"}</code> ·{" "}
            {data ? `${data.changedFiles.length} file(s) changed` : "Loading..."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => fetchDiff(true)}
            disabled={verifying || submitting}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5 text-cyan-400" />
            {verifying ? "Running verify.sh..." : "Run core/verify.sh"}
          </button>

          <button
            onClick={handleApprove}
            disabled={
              submitting ||
              loading ||
              Boolean(data && data.protectedFilesTouched.length > 0)
            }
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <GitMerge className="h-3.5 w-3.5" />
            Approve & Merge
          </button>

          <button
            onClick={() => handleReject(true)}
            disabled={submitting || loading}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-500/15 px-3.5 py-2 text-xs font-medium text-rose-300 ring-1 ring-rose-500/30 hover:bg-rose-500/25 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Reject & Rollback
          </button>
        </div>
      </div>

      {/* Protected Core Violation Banner */}
      {data && data.protectedFilesTouched.length > 0 && (
        <div className="rounded-xl border border-rose-500/50 bg-rose-500/15 p-4 text-sm text-rose-100">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <p className="font-semibold">
                IMMUTABLE CORE VIOLATION DETECTED — Approve Blocked
              </p>
              <p className="mt-1 text-xs text-rose-200/90">
                This branch modifies protected paths:{" "}
                <code className="font-mono font-semibold">
                  {data.protectedFilesTouched.join(", ")}
                </code>
              </p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <pre className="overflow-auto whitespace-pre-wrap rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 font-mono text-xs text-rose-200">
          {error}
        </pre>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          {notice}
        </div>
      )}

      {/* Live Verifier Result */}
      {data?.liveVerify && (
        <div
          className={`rounded-xl border p-4 ${
            data.liveVerify.passed
              ? "border-emerald-500/40 bg-emerald-500/10"
              : "border-rose-500/40 bg-rose-500/10"
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            {data.liveVerify.passed ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <XCircle className="h-4 w-4 text-rose-400" />
            )}
            <span>
              Verifier Gate: {data.liveVerify.passed ? "PASS" : "FAIL"} (
              {data.liveVerify.runner})
            </span>
          </div>
          <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-[#090d16] p-3 font-mono text-xs text-slate-300">
            {data.liveVerify.output}
          </pre>
        </div>
      )}

      {/* Side-by-Side: Spec + Diff */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Spec Panel */}
        <section className="flex flex-col rounded-xl border border-slate-800 bg-[#111827] lg:col-span-4">
          <div className="flex items-center gap-2 border-b border-slate-800 px-4 py-3 text-xs font-semibold text-slate-200">
            <FileText className="h-4 w-4 text-cyan-400" />
            docs/spec.md
          </div>
          <pre className="max-h-[560px] flex-1 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-slate-300">
            {data?.specMarkdown || "No docs/spec.md found on this branch."}
          </pre>
        </section>

        {/* Diff Panel */}
        <section className="flex flex-col rounded-xl border border-slate-800 bg-[#111827] lg:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3 text-xs font-semibold text-slate-200">
            <span className="inline-flex items-center gap-2">
              <FileCode2 className="h-4 w-4 text-amber-400" />
              Git Diff ({data?.baseBranch || "main"}...{branchName})
            </span>
            <span className="font-normal text-slate-400">
              {data?.changedFiles.length || 0} file(s)
            </span>
          </div>
          <div className="max-h-[560px] overflow-auto bg-[#090d16] p-3 font-mono text-xs leading-5">
            {diffLines.length === 0 ? (
              <p className="p-4 text-slate-500">
                No diff output between base branch and {branchName}.
              </p>
            ) : (
              diffLines.map((line, idx) => {
                let cls = "text-slate-300";
                if (line.startsWith("+") && !line.startsWith("+++")) {
                  cls = "bg-emerald-500/15 text-emerald-300";
                } else if (line.startsWith("-") && !line.startsWith("---")) {
                  cls = "bg-rose-500/15 text-rose-300";
                } else if (line.startsWith("@@")) {
                  cls = "bg-cyan-500/10 text-cyan-300";
                } else if (line.startsWith("diff --git")) {
                  cls = "mt-2 border-t border-slate-800 pt-2 font-semibold text-slate-100";
                }
                return (
                  <div key={idx} className={`whitespace-pre px-2 ${cls}`}>
                    {line || " "}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Request Changes Feedback Box */}
      <section className="rounded-xl border border-slate-800 bg-[#111827] p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
          <MessageSquareWarning className="h-4 w-4 text-amber-400" />
          Request Changes (writes to docs/review-feedback.md)
        </div>
        <textarea
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          rows={3}
          placeholder="Describe what the Agent should fix before re-submitting..."
          className="mt-3 w-full rounded-lg border border-slate-700 bg-[#090d16] p-3 text-sm text-slate-200 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
        />
        <div className="mt-3 flex justify-end">
          <button
            onClick={() => handleReject(false)}
            disabled={submitting || !feedback.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500/15 px-4 py-2 text-xs font-medium text-amber-200 ring-1 ring-amber-500/30 hover:bg-amber-500/25 disabled:opacity-40"
          >
            Submit Feedback to Agent
          </button>
        </div>
      </section>
    </div>
  );
}
