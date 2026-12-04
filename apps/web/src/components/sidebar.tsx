"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bot,
  LayoutDashboard,
  PlayCircle,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/clients", label: "Clients (50)", icon: Users },
  { href: "/analytics", label: "Portfolio Analytics", icon: BarChart3 },
  { href: "/agents", label: "Agent Activity", icon: Bot },
  { href: "/risk", label: "Risk Monitoring", icon: ShieldAlert },
  { href: "/compliance", label: "Compliance Center", icon: ShieldCheck },
  { href: "/simulation", label: "Simulation Control", icon: PlayCircle },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-slate-800 bg-[#0b1120]">
      <div className="flex items-center gap-2.5 border-b border-slate-800 px-5 py-4">
        <Activity className="h-6 w-6 text-blue-400" />
        <div>
          <div className="text-sm font-semibold tracking-wide text-slate-100">
            AWM Institutional
          </div>
          <div className="text-[11px] text-slate-400">
            Autonomous Wealth Manager
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-blue-600/20 text-blue-300 border border-blue-500/30"
                  : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 px-5 py-3 text-xs text-slate-500">
        Deterministic Core • Zero Breaches
      </div>
    </aside>
  );
}
