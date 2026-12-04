"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch } from "@/lib/api";
import { fmtPct, fmtUsd } from "@/lib/format";
import { Badge, Card, KpiCard, PageHeader } from "@/components/ui";

interface ClientDetail {
  id: string;
  code: string;
  name: string;
  email: string;
  riskProfile: string;
  investmentObjective: string;
  horizonMonths: number;
  startingCapital: string;
  policy: {
    permittedAssetClasses: string[];
    restrictedSymbols: string[];
    maxSingleAssetWeight: string;
    maxAssetClassWeight: string;
    maxDrawdownLimit: string;
    liquidityReserveRatio: string;
    rebalanceThreshold: string;
  } | null;
  portfolio: {
    cashBalance: string;
    totalValue: string;
    peakValue: string;
    currentDrawdown: string;
    accruedFees: string;
    positions: Array<{
      id: string;
      quantity: string;
      avgCostBasis: string;
      marketValue: string;
      weight: string;
      asset: { symbol: string; name: string; assetClass: string };
    }>;
  } | null;
  snapshots: Array<{
    periodIndex: number;
    nav: string;
    cumulativeReturn: string;
    benchmarkCumRet: string;
  }>;
  tradeOrders: Array<{
    id: string;
    periodIndex: number;
    side: string;
    quantity: string;
    estimatedPrice: string;
    status: string;
    rejectionReasons: string[];
    asset: { symbol: string };
  }>;
}

export default function ClientDetailPage() {
  const params = useParams<{ id: string }>();
  const [client, setClient] = useState<ClientDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params?.id) return;
    apiFetch<{ client: ClientDetail }>(`/clients/${params.id}`)
      .then((res) => setClient(res.client))
      .catch((e: Error) => setError(e.message));
  }, [params?.id]);

  if (error) {
    return (
      <Card className="border-rose-500/40 text-rose-300">{error}</Card>
    );
  }
  if (!client) {
    return <div className="text-sm text-slate-400">Loading client...</div>;
  }

  const nav = Number(client.portfolio?.totalValue ?? client.startingCapital);
  const start = Number(client.startingCapital);
  const cumRet = start > 0 ? (nav - start) / start : 0;

  return (
    <div>
      <PageHeader
        title={`${client.code} — ${client.name}`}
        subtitle={`${client.riskProfile} • ${client.investmentObjective.replace(
          /_/g,
          " ",
        )} • Horizon ${client.horizonMonths}m`}
        actions={
          <Link
            href="/clients"
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
          >
            Back to Clients
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Portfolio NAV" value={fmtUsd(nav)} />
        <KpiCard
          label="Cash Balance"
          value={fmtUsd(client.portfolio?.cashBalance ?? 0)}
        />
        <KpiCard
          label="Cumulative Return"
          value={fmtPct(cumRet)}
          tone={cumRet >= 0 ? "positive" : "negative"}
        />
        <KpiCard
          label="Current Drawdown"
          value={fmtPct(-Number(client.portfolio?.currentDrawdown ?? 0))}
          tone="warning"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-3 text-sm font-medium text-slate-200">
            Client Return vs 60/40 Benchmark
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={client.snapshots.map((s) => ({
                  period: s.periodIndex,
                  client: Number(s.cumulativeReturn),
                  benchmark: Number(s.benchmarkCumRet),
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="period" stroke="#64748b" fontSize={12} />
                <YAxis
                  stroke="#64748b"
                  fontSize={12}
                  tickFormatter={(v) => `${(Number(v) * 100).toFixed(1)}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                  }}
                  formatter={(v: number) => fmtPct(v)}
                />
                <Line
                  type="monotone"
                  dataKey="client"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dot={false}
                  name="Client"
                />
                <Line
                  type="monotone"
                  dataKey="benchmark"
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                  dot={false}
                  name="Benchmark"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <div className="mb-3 text-sm font-medium text-slate-200">
            Policy Constraints
          </div>
          {client.policy ? (
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-400">Max Single Asset</dt>
                <dd>{fmtPct(Number(client.policy.maxSingleAssetWeight), 1)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Max Asset Class</dt>
                <dd>{fmtPct(Number(client.policy.maxAssetClassWeight), 1)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Max Drawdown Limit</dt>
                <dd>{fmtPct(Number(client.policy.maxDrawdownLimit), 1)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Liquidity Reserve</dt>
                <dd>{fmtPct(Number(client.policy.liquidityReserveRatio), 1)}</dd>
              </div>
              <div className="pt-2">
                <dt className="text-slate-400">Permitted Classes</dt>
                <dd className="mt-1 flex flex-wrap gap-1">
                  {client.policy.permittedAssetClasses.map((c) => (
                    <Badge key={c} variant="info">
                      {c}
                    </Badge>
                  ))}
                </dd>
              </div>
              <div className="pt-2">
                <dt className="text-slate-400">Restricted Symbols</dt>
                <dd className="mt-1 flex flex-wrap gap-1">
                  {client.policy.restrictedSymbols.length > 0 ? (
                    client.policy.restrictedSymbols.map((s) => (
                      <Badge key={s} variant="danger">
                        {s}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-slate-500">None</span>
                  )}
                </dd>
              </div>
            </dl>
          ) : null}
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="overflow-x-auto p-0">
          <div className="border-b border-slate-800 px-4 py-3 text-sm font-medium">
            Holdings
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/70 text-slate-400">
              <tr>
                <th className="px-4 py-2">Symbol</th>
                <th className="px-4 py-2">Class</th>
                <th className="px-4 py-2 text-right">Qty</th>
                <th className="px-4 py-2 text-right">Value</th>
                <th className="px-4 py-2 text-right">Weight</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {client.portfolio?.positions
                .filter((p) => Number(p.quantity) > 0)
                .map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2 font-medium">{p.asset.symbol}</td>
                    <td className="px-4 py-2 text-slate-400">
                      {p.asset.assetClass}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {Number(p.quantity).toFixed(4)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {fmtUsd(p.marketValue)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {(Number(p.weight) * 100).toFixed(2)}%
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Card>

        <Card className="overflow-x-auto p-0">
          <div className="border-b border-slate-800 px-4 py-3 text-sm font-medium">
            Recent Trade Orders
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900/70 text-slate-400">
              <tr>
                <th className="px-4 py-2">Period</th>
                <th className="px-4 py-2">Side</th>
                <th className="px-4 py-2">Symbol</th>
                <th className="px-4 py-2 text-right">Qty</th>
                <th className="px-4 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {client.tradeOrders.slice(0, 20).map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-2">P{o.periodIndex}</td>
                  <td className="px-4 py-2">{o.side}</td>
                  <td className="px-4 py-2 font-medium">{o.asset.symbol}</td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {Number(o.quantity).toFixed(4)}
                  </td>
                  <td className="px-4 py-2">
                    <Badge
                      variant={
                        o.status === "EXECUTED"
                          ? "success"
                          : o.status === "REJECTED"
                            ? "danger"
                            : "default"
                      }
                    >
                      {o.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
