"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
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
        title="Client Management"
        subtitle="50 independent synthetic client portfolios with isolated holdings, policies, and risk profiles"
        actions={
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Search code or name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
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
          <thead className="border-b border-slate-800 bg-slate-900/70 text-xs uppercase text-slate-400">
            <tr>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Risk Profile</th>
              <th className="px-4 py-3">Objective</th>
              <th className="px-4 py-3 text-right">Portfolio NAV</th>
              <th className="px-4 py-3 text-right">Cash</th>
              <th className="px-4 py-3 text-right">Return</th>
              <th className="px-4 py-3 text-right">Drawdown</th>
              <th className="px-4 py-3">Restrictions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {clients.map((c) => (
              <tr
                key={c.id}
                className="transition-colors hover:bg-slate-800/40"
              >
                <td className="px-4 py-3">
                  <Link
                    href={`/clients/${c.id}`}
                    className="font-medium text-blue-400 hover:underline"
                  >
                    {c.code} — {c.name}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <Badge variant="info">{c.riskProfile}</Badge>
                </td>
                <td className="px-4 py-3 text-slate-300">
                  {c.investmentObjective.replace(/_/g, " ")}
                </td>
                <td className="px-4 py-3 text-right font-medium tabular-nums">
                  {fmtUsd(c.portfolioValue)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-slate-300">
                  {fmtUsd(c.cashBalance)}
                </td>
                <td
                  className={`px-4 py-3 text-right tabular-nums font-medium ${
                    c.cumulativeReturn >= 0
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }`}
                >
                  {fmtPct(c.cumulativeReturn)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-amber-300">
                  {fmtPct(-c.currentDrawdown)}
                </td>
                <td className="px-4 py-3 text-xs text-slate-400">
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
