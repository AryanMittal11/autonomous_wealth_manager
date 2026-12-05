"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Database,
  DollarSign,
  PlayCircle,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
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
import { Badge, Card, KpiCard } from "@/components/ui";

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

  const progressPct = data?.simulation
    ? Math.round((data.simulation.currentPeriod / data.simulation.totalPeriods) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Hero Banner — Immediate First-Glance Clarity */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0f172a] via-[#0b1222] to-[#08101e] p-6 shadow-xl">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">Yubi Problem 5 • Hybrid Multi-Agent Core</Badge>
              {data?.simulation ? (
                <Badge
                  variant={
                    data.simulation.status === "COMPLETED"
                      ? "success"
                      : data.simulation.status === "RUNNING"
                        ? "info"
                        : "warning"
                  }
                >
                  {data.simulation.status} • Month {data.simulation.currentPeriod}/
                  {data.simulation.totalPeriods} ({progressPct}%)
                </Badge>
              ) : (
                <Badge>Ready to Simulate</Badge>
              )}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Autonomous Portfolio Management Command Center
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Manages <span className="font-semibold text-white">50 isolated client portfolios</span>{" "}
              over a <span className="font-semibold text-white">24-month horizon</span>. Specialized
              agents propose allocations while deterministic Risk &amp; Compliance engines enforce
              every client policy with zero executed breaches.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/simulation"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-500"
            >
              <PlayCircle className="h-4 w-4" />
              Simulation Control
            </Link>
            <Link
              href="/clients"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              Explore 50 Clients
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* 3-Stage Architecture Strip */}
        <div className="mt-6 grid grid-cols-1 gap-3 border-t border-slate-800/80 pt-5 md:grid-cols-3">
          <div className="flex items-start gap-3 rounded-xl border border-slate-800/60 bg-slate-900/40 p-3.5">
            <div className="rounded-lg bg-blue-500/15 p-2 text-blue-400">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-100">
                1. Multi-Agent Proposal
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Market Analysis &amp; Portfolio Manager compute drift-triggered target weights.
              </div>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-slate-800/60 bg-slate-900/40 p-3.5">
            <div className="rounded-lg bg-emerald-500/15 p-2 text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-100">
                2. Deterministic Compliance Gate
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Validates post-batch weights, liquidity reserves &amp; restricted symbols.
              </div>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-slate-800/60 bg-slate-900/40 p-3.5">
            <div className="rounded-lg bg-purple-500/15 p-2 text-purple-400">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-100">
                3. Row-Locked Atomic Ledger
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                PostgreSQL <code className="text-slate-300">FOR UPDATE</code> guarantees zero
                overspending or duplicate fills.
              </div>
            </div>
          </div>
        </div>
      </div>

      {error ? (
        <Card className="border-rose-500/40 bg-rose-950/20 text-sm text-rose-300">
          {error}
        </Card>
      ) : null}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Total AUM"
          value={data ? fmtUsd(data.totalAum) : "—"}
          sub={
            data
              ? `Initial: ${fmtUsd(data.totalStartingCapital)}`
              : "Loading..."
          }
          icon={<DollarSign className="h-4 w-4" />}
        />
        <KpiCard
          label="Active Clients"
          value={data ? String(data.activeClients) : "—"}
          sub="Isolated portfolios"
          icon={<Users className="h-4 w-4" />}
        />
        <KpiCard
          label="Aggregate Return"
          value={data ? fmtPct(data.aggregateReturn) : "—"}
          tone={
            data && data.aggregateReturn >= 0 ? "positive" : "negative"
          }
          sub="Net of fees & slippage"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <KpiCard
          label="Executed Trades"
          value={data ? String(data.executedTrades) : "—"}
          sub="All-or-nothing fills"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <KpiCard
          label="Blocked Proposals"
          value={data ? String(data.rejectedTrades) : "—"}
          tone="warning"
          sub="Stopped pre-execution"
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <KpiCard
          label="Compliance Breaches"
          value={data ? String(data.complianceBreaches) : "—"}
          tone={
            data && data.complianceBreaches === 0 ? "positive" : "negative"
          }
          sub="Invariant target: 0"
          icon={<ShieldCheck className="h-4 w-4" />}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-slate-100">
                Aggregate AUM Trajectory
              </div>
              <div className="text-xs text-slate-400">
                Combined valuation across all 50 client accounts
              </div>
            </div>
            <Badge variant="info">24 Months</Badge>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.equityCurve ?? []}>
                <defs>
                  <linearGradient id="aumGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="periodIndex"
                  stroke="#64748b"
                  fontSize={12}
                  tickFormatter={(v) => `M${v}`}
                />
                <YAxis
                  stroke="#64748b"
                  fontSize={12}
                  tickFormatter={(v) => `$${(Number(v) / 1e6).toFixed(1)}M`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "10px",
                  }}
                  labelFormatter={(v) => `Month ${v}`}
                  formatter={(v: number) => [fmtUsd(v), "Total AUM"]}
                />
                <Area
                  type="monotone"
                  dataKey="totalAum"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fill="url(#aumGrad)"
                  name="Total AUM"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-slate-100">
                Portfolio Return vs 60/40 Benchmark
              </div>
              <div className="text-xs text-slate-400">
                Cumulative net return across market &amp; stress regimes
              </div>
            </div>
            <Badge variant="success">Live Telemetry</Badge>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.equityCurve ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="periodIndex"
                  stroke="#64748b"
                  fontSize={12}
                  tickFormatter={(v) => `M${v}`}
                />
                <YAxis
                  stroke="#64748b"
                  fontSize={12}
                  tickFormatter={(v) => `${(Number(v) * 100).toFixed(1)}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "10px",
                  }}
                  labelFormatter={(v) => `Month ${v}`}
                  formatter={(v: number) => fmtPct(v)}
                />
                <Line
                  type="monotone"
                  dataKey="aggregateReturn"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={false}
                  name="AWM Aggregate"
                />
                <Line
                  type="monotone"
                  dataKey="benchmarkReturn"
                  stroke="#94a3b8"
                  strokeWidth={1.75}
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
