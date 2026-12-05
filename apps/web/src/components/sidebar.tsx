"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/simulation", label: "Simulation" },
  { href: "/clients", label: "Clients" },
  { href: "/analytics", label: "Analytics" },
  { href: "/agents", label: "Agents" },
  { href: "/risk", label: "Risk" },
  { href: "/compliance", label: "Compliance" },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#050507]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
        {/* Brand */}
        <Link href="/" className="text-lg font-extrabold tracking-tight text-white">
          AWM<span className="text-[#c8f542]">/</span>terminal
        </Link>

        {/* Centered Pill Navigation */}
        <nav className="flex flex-wrap items-center gap-1.5 rounded-full bg-[#111115] p-1.5 border border-white/[0.06]">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all duration-200 ${
                  active
                    ? "bg-[#f4f4f6] text-[#09090b] shadow-sm"
                    : "text-zinc-400 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Live Status */}
        <div className="flex items-center gap-2 text-xs font-semibold text-[#c8f542]">
          <span className="h-2 w-2 rounded-full bg-[#c8f542] animate-pulse shadow-[0_0_10px_#c8f542]" />
          Engine online
        </div>
      </div>
    </header>
  );
}
