"use client";

import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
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

interface OverviewData {
  totalAum: number;
  totalStartingCapital: number;
  activeClients: number;
  aggregateReturn: number;
  executedTrades: number;
  rejectedTrades: number;
  complianceBreaches: number;
  simulation: {
    id: string;
    name: string;
    status: string;
    currentPeriod: number;
    totalPeriods: number;
    seed: number;
  } | null;
  equityCurve: Array<{
    periodIndex: number;
    totalAum: number;
    aggregateReturn: number;
    benchmarkReturn: number;
  }>;
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    apiFetch<OverviewData>("/overview")
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div>
      <PageHeader
        title="Institutional Overview"
        subtitle="Real-time aggregate AUM, compliance telemetry, and simulation progress across 50 client portfolios"
        actions={
          data?.simulation ? (
            <Badge
              variant={
                data.simulation.status === "COMPLETED"
                  ? "success"
                  : data.simulation.status === "RUNNING"
                    ? "info"
                    : "warning"
              }
            >
              {data.simulation.status} • Period {data.simulation.currentPeriod}/
              {data.simulation.totalPeriods}
            </Badge>
          ) : (
            <Badge>No Active Run</Badge>
          )
        }
      />

      {error ? (
        <Card className="mb-6 border-rose-500/40 bg-rose-950/20 text-sm text-rose-300">
          {error}
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Total AUM"
          value={data ? fmtUsd(data.totalAum) : "—"}
          sub={
            data
              ? `Initial: ${fmtUsd(data.totalStartingCapital)}`
              : "Loading..."
          }
        />
        <KpiCard
          label="Active Clients"
          value={data ? String(data.activeClients) : "—"}
          sub="Isolated portfolios"
        />
        <KpiCard
          label="Aggregate Return"
          value={data ? fmtPct(data.aggregateReturn) : "—"}
          tone={
            data && data.aggregateReturn >= 0 ? "positive" : "negative"
          }
          sub="Net of fees & slippage"
        />
        <KpiCard
          label="Executed Trades"
          value={data ? String(data.executedTrades) : "—"}
          sub="All-or-nothing fills"
        />
        <KpiCard
          label="Blocked Proposals"
          value={data ? String(data.rejectedTrades) : "—"}
          tone="warning"
          sub="Prevented pre-execution"
        />
        <KpiCard
          label="Executed Breaches"
          value={data ? String(data.complianceBreaches) : "—"}
          tone={
            data && data.complianceBreaches === 0 ? "positive" : "negative"
          }
          sub="Target: strictly 0"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-4 text-sm font-medium text-slate-200">
            Aggregate AUM Trajectory (USD)
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.equityCurve ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="periodIndex" stroke="#64748b" fontSize={12} />
                <YAxis
                  stroke="#64748b"
                  fontSize={12}
                  tickFormatter={(v) => `$${(Number(v) / 1e6).toFixed(1)}M`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                  }}
                  formatter={(v: number) => fmtUsd(v)}
                />
                <Area
                  type="monotone"
                  dataKey="totalAum"
                  stroke="#3b82f6"
                  fill="#3b82f6"
                  fillOpacity={0.18}
                  name="Total AUM"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <div className="mb-4 text-sm font-medium text-slate-200">
            Aggregate Return vs 60/40 Benchmark
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.equityCurve ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="periodIndex" stroke="#64748b" fontSize={12} />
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
                  dataKey="aggregateReturn"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={false}
                  name="AWM Aggregate"
                />
                <Line
                  type="monotone"
                  dataKey="benchmarkReturn"
                  stroke="#94a3b8"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  name="60/40 Benchmark"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}
