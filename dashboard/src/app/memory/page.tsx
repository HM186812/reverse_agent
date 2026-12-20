"use client";

import { useEffect, useState } from "react";
import {
  BookOpen,
  Brain,
  Check,
  Edit3,
  History,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

interface Playbook {
  id: number;
  domain: string;
  rule_type: "do" | "dont" | "checklist";
  title: string;
  rule_body: string;
  confidence: string | number;
  active: boolean;
  updated_at: string;
}

interface EpisodicItem {
  id: number;
  project_name: string;
  domain: string;
  task_summary: string;
  root_cause: string | null;
  resolution: string;
  outcome: "pass" | "fail" | "partial";
  created_at: string;
}

export default function MemoryPage() {
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [episodic, setEpisodic] = useState<EpisodicItem[]>([]);
  const [domains, setDomains] = useState<string[]>([]);
  const [selectedDomain, setSelectedDomain] = useState("");
  const [searchText, setSearchText] = useState("");
  const [activeTab, setActiveTab] = useState<"playbooks" | "episodic">("playbooks");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editBody, setEditBody] = useState("");
  const [savingId, setSavingId] = useState<number | null>(null);

  async function loadMemory(domain = selectedDomain, q = searchText) {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (domain) qs.set("domain", domain);
      if (q) qs.set("q", q);
      const res = await fetch(`/api/memory?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load memory");
      setPlaybooks(json.playbooks || []);
      setEpisodic(json.episodicMemory || []);
      setDomains(json.domains || []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMemory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function togglePlaybook(pb: Playbook) {
    setSavingId(pb.id);
    try {
      const res = await fetch(`/api/playbooks/${pb.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !pb.active }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to toggle playbook");
      setPlaybooks((prev) =>
        prev.map((item) => (item.id === pb.id ? json.playbook : item))
      );
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Toggle failed");
    } finally {
      setSavingId(null);
    }
  }

  async function savePlaybookBody(id: number) {
    setSavingId(id);
    try {
      const res = await fetch(`/api/playbooks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rule_body: editBody }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save playbook");
      setPlaybooks((prev) =>
        prev.map((item) => (item.id === id ? json.playbook : item))
      );
      setEditingId(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
            Memory & Playbooks Inspector
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Inspect <code className="text-slate-300">pgvector</code> playbooks and episodic lessons — toggle or edit rules during your Weekly Audit.
          </p>
        </div>

        <button
          onClick={() => loadMemory()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Filters & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#111827] p-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab("playbooks")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
              activeTab === "playbooks"
                ? "bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30"
                : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Playbooks ({playbooks.length})
          </button>
          <button
            onClick={() => setActiveTab("episodic")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
              activeTab === "episodic"
                ? "bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/30"
                : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Episodic Memory ({episodic.length})
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadMemory(selectedDomain, searchText);
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <select
            value={selectedDomain}
            onChange={(e) => {
              setSelectedDomain(e.target.value);
              loadMemory(e.target.value, searchText);
            }}
            className="rounded-lg border border-slate-700 bg-[#090d16] px-3 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          >
            <option value="">All Domains</option>
            {domains.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search memory..."
              className="rounded-lg border border-slate-700 bg-[#090d16] py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 ring-1 ring-slate-700 hover:bg-slate-700"
          >
            Filter
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Playbooks Tab */}
      {activeTab === "playbooks" && (
        <div className="space-y-3">
          {!loading && playbooks.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#111827] px-6 py-12 text-center">
              <Brain className="mx-auto h-8 w-8 text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-300">
                No playbooks stored yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                When Reflector distills lessons into <code>playbooks</code>, you can review, toggle, and edit them here.
              </p>
            </div>
          ) : (
            playbooks.map((pb) => {
              const isEditing = editingId === pb.id;
              const isSaving = savingId === pb.id;
              const ruleBadge =
                pb.rule_type === "do"
                  ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30"
                  : pb.rule_type === "dont"
                    ? "bg-rose-500/15 text-rose-300 ring-rose-500/30"
                    : "bg-indigo-500/15 text-indigo-300 ring-indigo-500/30";

              return (
                <div
                  key={pb.id}
                  className={`rounded-xl border p-5 transition ${
                    pb.active
                      ? "border-slate-800 bg-[#111827]"
                      : "border-slate-800/60 bg-[#0d121d] opacity-65"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ring-1 ${ruleBadge}`}
                        >
                          {pb.rule_type}
                        </span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                          {pb.domain}
                        </span>
                        <span className="text-xs text-slate-400">
                          Confidence: {Math.round(Number(pb.confidence) * 100)}%
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-100">
                        {pb.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => togglePlaybook(pb)}
                        disabled={isSaving}
                        className={`rounded-full px-3 py-1 text-xs font-medium ring-1 transition ${
                          pb.active
                            ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30 hover:bg-emerald-500/25"
                            : "bg-slate-800 text-slate-400 ring-slate-700 hover:bg-slate-700"
                        }`}
                      >
                        {pb.active ? "Active" : "Inactive"}
                      </button>

                      {!isEditing && (
                        <button
                          onClick={() => {
                            setEditingId(pb.id);
                            setEditBody(pb.rule_body);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="mt-3 space-y-2">
                      <textarea
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                        rows={4}
                        className="w-full rounded-lg border border-slate-700 bg-[#090d16] p-3 text-sm text-slate-200 focus:border-cyan-500 focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setEditingId(null)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-700"
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                        <button
                          onClick={() => savePlaybookBody(pb.id)}
                          disabled={isSaving}
                          className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-500 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Save Rule
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-300">
                      {pb.rule_body}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Episodic Memory Tab */}
      {activeTab === "episodic" && (
        <div className="space-y-3">
          {!loading && episodic.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#111827] px-6 py-12 text-center">
              <History className="mx-auto h-8 w-8 text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-300">
                No episodic memory entries yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Completed tasks and root-cause analyses saved to <code>episodic_memory</code> will appear here.
              </p>
            </div>
          ) : (
            episodic.map((ep) => {
              const outcomeStyle =
                ep.outcome === "pass"
                  ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30"
                  : ep.outcome === "fail"
                    ? "bg-rose-500/15 text-rose-300 ring-rose-500/30"
                    : "bg-amber-500/15 text-amber-300 ring-amber-500/30";

              return (
                <div
                  key={ep.id}
                  className="rounded-xl border border-slate-800 bg-[#111827] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ring-1 ${outcomeStyle}`}
                      >
                        {ep.outcome}
                      </span>
                      <span className="font-mono text-xs text-slate-300">
                        {ep.project_name}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
                        {ep.domain}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">
                      {new Date(ep.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-3 text-sm font-medium text-slate-100">
                    {ep.task_summary}
                  </p>
                  {ep.root_cause && (
                    <p className="mt-2 text-xs text-amber-300/90">
                      <span className="font-semibold">Root Cause:</span> {ep.root_cause}
                    </p>
                  )}
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    <span className="font-semibold text-slate-200">Resolution:</span>{" "}
                    {ep.resolution}
                  </p>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
