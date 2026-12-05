"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bot,
  LayoutDashboard,
  Lock,
  PlayCircle,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";

const NAV_GROUPS = [
  {
    title: "Command Center",
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard },
      { href: "/simulation", label: "Simulation Control", icon: PlayCircle },
    ],
  },
  {
    title: "Portfolios & Analytics",
    items: [
      { href: "/clients", label: "Clients (50)", icon: Users },
      { href: "/analytics", label: "Portfolio Analytics", icon: BarChart3 },
    ],
  },
  {
    title: "Governance & Agents",
    items: [
      { href: "/agents", label: "Agent Activity", icon: Bot },
      { href: "/risk", label: "Risk Monitoring", icon: ShieldAlert },
      { href: "/compliance", label: "Compliance Center", icon: ShieldCheck },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#080d1a]">
      <div className="flex items-center gap-3 border-b border-slate-800/80 px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-emerald-500 shadow-md shadow-blue-500/20">
          <Activity className="h-5 w-5 text-white" />
        </div>
        <div>
          <div className="text-sm font-bold tracking-wide text-slate-50">
            AWM Institutional
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Autonomous Wealth
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-5 px-3 py-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
              {group.title}
            </div>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                      active
                        ? "bg-blue-600/15 text-blue-300 border border-blue-500/30 shadow-sm"
                        : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-100"
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? "text-blue-400" : ""}`} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="m-3 rounded-xl border border-slate-800/80 bg-slate-900/60 p-3.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <Lock className="h-3.5 w-3.5 text-emerald-400" />
          Deterministic Guardrails
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
          Agents propose allocations; deterministic Risk & Compliance gates hold final execution authority.
        </p>
      </div>
    </aside>
  );
}
