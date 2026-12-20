"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bot,
  Brain,
  GitPullRequest,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/chat", label: "Mission Runner", icon: Sparkles },
  { href: "/", label: "Command Overview", icon: Activity },
  { href: "/roles", label: "Departments & Roles", icon: Bot },
  { href: "/memory", label: "Memory & Playbooks", icon: Brain },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#0d1322] px-4 py-6">
      <div className="mb-8 flex items-center gap-3 px-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <p className="text-sm font-semibold tracking-tight text-slate-100">
            Mission Control
          </p>
          <p className="text-xs text-slate-400">Self-Evolving Agent</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/25"
                  : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        {pathname.startsWith("/review") && (
          <div className="flex items-center gap-3 rounded-lg bg-amber-500/15 px-3 py-2.5 text-sm font-medium text-amber-300 ring-1 ring-amber-500/25">
            <GitPullRequest className="h-4 w-4 shrink-0" />
            <span>Spec & Diff Review</span>
          </div>
        )}
      </nav>

      <div className="mt-auto rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs">
        <div className="flex items-center gap-2 font-medium text-emerald-400">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Localhost Only
        </div>
        <p className="mt-1 text-slate-400">
          Bound to <code className="text-slate-300">127.0.0.1:3000</code>
        </p>
        <p className="mt-0.5 text-slate-500">Immutable Core Protected</p>
      </div>
    </aside>
  );
}
