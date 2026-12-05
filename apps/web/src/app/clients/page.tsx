"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { fmtPct, fmtUsd } from "@/lib/format";
import { Badge, Card, PageHeader } from "@/components/ui";

interface ClientRow {
  id: string;
  code: string;
  name: string;
  email: string;
  riskProfile: string;
  investmentObjective: string;
  horizonMonths: number;
  startingCapital: number;
  portfolioValue: number;
  cashBalance: number;
  cumulativeReturn: number;
  currentDrawdown: number;
  totalOrders: number;
  restrictedSymbols: string[];
}

export default function ClientsPage() {
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (riskFilter) params.set("riskProfile", riskFilter);

    apiFetch<{ clients: ClientRow[] }>(`/clients?${params.toString()}`)
      .then((res) => {
        setClients(res.clients);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [search, riskFilter]);

  return (
    <div>
      <PageHeader
        title="Client Portfolios (50 Accounts)"
        subtitle="Click any client to inspect holdings, policy guardrails, return vs. benchmark, and full audit history"
        actions={
          <div className="flex flex-wrap gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                placeholder="Search code or name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-xl border border-slate-700/80 bg-slate-900/90 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              className="rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Risk Profiles</option>
              <option value="CONSERVATIVE">Conservative</option>
              <option value="MODERATE">Moderate</option>
              <option value="BALANCED">Balanced</option>
              <option value="GROWTH">Growth</option>
              <option value="AGGRESSIVE">Aggressive</option>
            </select>
          </div>
        }
      />

      {error ? (
        <Card className="mb-4 border-rose-500/40 text-sm text-rose-300">
          {error}
        </Card>
      ) : null}

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800/80 bg-slate-900/80 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-5 py-3.5">Client</th>
              <th className="px-4 py-3.5">Risk Profile</th>
              <th className="px-4 py-3.5">Objective</th>
              <th className="px-4 py-3.5 text-right">Portfolio NAV</th>
              <th className="px-4 py-3.5 text-right">Cash</th>
              <th className="px-4 py-3.5 text-right">Return</th>
              <th className="px-4 py-3.5 text-right">Drawdown</th>
              <th className="px-5 py-3.5">Policy Restrictions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {clients.map((c) => (
              <tr
                key={c.id}
                className="transition-colors hover:bg-slate-800/40"
              >
                <td className="px-5 py-3.5">
                  <Link
                    href={`/clients/${c.id}`}
                    className="font-semibold text-blue-400 hover:text-blue-300 hover:underline"
                  >
                    {c.code} — {c.name}
                  </Link>
                </td>
                <td className="px-4 py-3.5">
                  <Badge variant="info">{c.riskProfile}</Badge>
                </td>
                <td className="px-4 py-3.5 text-xs text-slate-300">
                  {c.investmentObjective.replace(/_/g, " ")}
                </td>
                <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-slate-100">
                  {fmtUsd(c.portfolioValue)}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-slate-300">
                  {fmtUsd(c.cashBalance)}
                </td>
                <td
                  className={`px-4 py-3.5 text-right font-semibold tabular-nums ${
                    c.cumulativeReturn >= 0
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }`}
                >
                  {fmtPct(c.cumulativeReturn)}
                </td>
                <td className="px-4 py-3.5 text-right tabular-nums text-amber-300">
                  {fmtPct(-c.currentDrawdown)}
                </td>
                <td className="px-5 py-3.5 text-xs text-slate-400">
                  {c.restrictedSymbols.length > 0
                    ? c.restrictedSymbols.join(", ")
                    : "None"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
