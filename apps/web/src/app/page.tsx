"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, PlayCircle, ShieldCheck } from "lucide-react";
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
import { Card } from "@/components/ui";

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

function fmtCompactMillions(val: number): string {
  if (val >= 1_000_000) {
    return `$${(val / 1_000_000).toFixed(2)}M`;
  }
  return fmtUsd(val);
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

  const currentPeriod = data?.simulation?.currentPeriod ?? 0;
  const totalPeriods = data?.simulation?.totalPeriods ?? 24;

  return (
    <div className="space-y-5">
      {error ? (
        <Card className="border-rose-500/40 bg-rose-950/20 text-sm text-rose-300">
          {error}
        </Card>
      ) : null}

      {/* Row 1: Signature Acid-Lime AUM Hero + Electric-Violet Compliance Card */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card
          variant="lime"
          className="flex flex-col justify-between lg:col-span-8 min-h-[240px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold tracking-wide text-zinc-900">
              Total AUM · {data ? `${data.activeClients} isolated portfolios` : "Loading..."}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/simulation"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#09090b] px-3.5 py-1.5 text-xs font-semibold text-[#c8f542] transition hover:opacity-90"
              >
                <PlayCircle className="h-3.5 w-3.5" />
                Simulation
              </Link>
              <Link
                href="/clients"
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-900/25 bg-black/5 px-3.5 py-1.5 text-xs font-semibold text-zinc-900 transition hover:bg-black/10"
              >
                Explore Clients
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="my-4 text-5xl font-black tracking-tighter tabular-nums text-[#09090b] sm:text-7xl">
            {data ? fmtCompactMillions(data.totalAum) : "—"}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-zinc-900">
            <span>
              Started at{" "}
              {data ? fmtCompactMillions(data.totalStartingCapital) : "—"} (
              {data ? fmtUsd(data.totalAum) : "—"})
            </span>
            <span className="font-bold">
              {data ? fmtPct(data.aggregateReturn) : "—"} net of fees &amp; slippage
            </span>
          </div>
        </Card>

        <Card
          variant="violet"
          className="flex flex-col justify-between lg:col-span-4 min-h-[240px]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold tracking-wide text-violet-100">
              Compliance breaches
            </span>
            <Link
              href="/compliance"
              className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-white/25"
            >
              Ledger →
            </Link>
          </div>

          <div className="my-4 text-6xl font-black tracking-tighter tabular-nums text-white sm:text-7xl">
            {data ? data.complianceBreaches : "—"}
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-violet-100">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              Across {currentPeriod} of {totalPeriods} months · Seed{" "}
              {data?.simulation?.seed ?? 20260101} ·{" "}
              {data?.simulation?.status ?? "READY"}
            </span>
          </div>
        </Card>
      </div>

      {/* Row 2: Executed Trades + Blocked Proposals + Propose -> Gate -> Settle */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
        <Card className="flex flex-col justify-between md:col-span-3">
          <div className="text-xs font-medium text-zinc-400">Executed trades</div>
          <div className="mt-4 font-mono text-4xl font-extrabold tracking-tight tabular-nums text-white">
            {data ? data.executedTrades.toLocaleString() : "—"}
          </div>
          <div className="mt-2 text-[11px] text-zinc-500">
            All-or-nothing atomic fills
          </div>
        </Card>

        <Card className="flex flex-col justify-between md:col-span-3">
          <div className="text-xs font-medium text-zinc-400">Blocked proposals</div>
          <div className="mt-4 font-mono text-4xl font-extrabold tracking-tight tabular-nums text-white">
            {data ? data.rejectedTrades.toLocaleString() : "—"}
          </div>
          <div className="mt-2 text-[11px] text-zinc-500">
            Rejected pre-execution
          </div>
        </Card>

        <Card
          variant="cream"
          className="flex items-center justify-between gap-4 md:col-span-6"
        >
          <div>
            <div className="text-base font-extrabold text-[#09090b]">Propose</div>
            <div className="mt-0.5 text-xs font-medium text-zinc-600">
              Multi-agent
            </div>
          </div>
          <span className="animate-arrow text-xl font-bold text-zinc-800">→</span>
          <div>
            <div className="text-base font-extrabold text-[#09090b]">Gate</div>
            <div className="mt-0.5 text-xs font-medium text-zinc-600">
              Deterministic risk
            </div>
          </div>
          <span className="animate-arrow text-xl font-bold text-zinc-800">→</span>
          <div>
            <div className="text-base font-extrabold text-[#09090b]">Settle</div>
            <div className="mt-0.5 text-xs font-medium text-zinc-600">
              Atomic, PostgreSQL
            </div>
          </div>
        </Card>
      </div>

      {/* Row 3: Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-white">
              Portfolio vs 60/40 benchmark
            </div>
            <div className="flex items-center gap-4 text-xs font-medium">
              <span className="flex items-center gap-1.5 text-[#c8f542]">
                <span className="h-0.5 w-4 bg-[#c8f542]" /> Portfolio
              </span>
              <span className="flex items-center gap-1.5 text-zinc-400">
                <span className="h-0.5 w-4 border-t border-dashed border-zinc-400" />{" "}
                Benchmark
              </span>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.equityCurve ?? []}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.06)"
                  vertical={false}
                />
                <XAxis
                  dataKey="periodIndex"
                  stroke="#71717a"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `M${v}`}
                />
                <YAxis
                  stroke="#71717a"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `${(Number(v) * 100).toFixed(0)}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#131317",
                    borderColor: "rgba(255,255,255,0.12)",
                    borderRadius: "14px",
                  }}
                  labelFormatter={(v) => `Month ${v}`}
                  formatter={(v: number) => fmtPct(v)}
                />
                <Line
                  type="monotone"
                  dataKey="aggregateReturn"
                  stroke="#c8f542"
                  strokeWidth={2.75}
                  dot={false}
                  name="Portfolio"
                />
                <Line
                  type="monotone"
                  dataKey="benchmarkReturn"
                  stroke="#71717a"
                  strokeWidth={1.75}
                  strokeDasharray="5 5"
                  dot={false}
                  name="Benchmark"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <div className="mb-5 flex items-center justify-between">
            <div className="text-sm font-bold text-white">
              Aggregate AUM trajectory
            </div>
            <span className="text-xs font-semibold text-[#6c47ff]">USD</span>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.equityCurve ?? []}>
                <defs>
                  <linearGradient id="limeAumGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6c47ff" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#6c47ff" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.06)"
                  vertical={false}
                />
                <XAxis
                  dataKey="periodIndex"
                  stroke="#71717a"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `M${v}`}
                />
                <YAxis
                  stroke="#71717a"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `$${(Number(v) / 1e6).toFixed(1)}M`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#131317",
                    borderColor: "rgba(255,255,255,0.12)",
                    borderRadius: "14px",
                  }}
                  labelFormatter={(v) => `Month ${v}`}
                  formatter={(v: number) => [fmtUsd(v), "Total AUM"]}
                />
                <Area
                  type="monotone"
                  dataKey="totalAum"
                  stroke="#6c47ff"
                  strokeWidth={2.5}
                  fill="url(#limeAumGrad)"
                  name="Total AUM"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}
