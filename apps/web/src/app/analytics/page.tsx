"use client";

import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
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
import { Card, KpiCard, PageHeader } from "@/components/ui";

interface AnalyticsData {
  assetAllocation: Array<{ assetClass: string; value: number; weight: number }>;
  series: Array<{
    periodIndex: number;
    nav: number;
    periodReturn: number;
    cumulativeReturn: number;
    benchmarkCumRet: number;
    drawdown: number;
  }>;
  metrics: {
    maxDrawdown: number;
    annualizedVolatility: number | null;
    sharpeRatio: number | null;
  };
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    apiFetch<AnalyticsData>("/analytics").then(setData).catch(() => {});
  }, []);

  return (
    <div>
      <PageHeader
        title="Portfolio Analytics"
        subtitle="Aggregate asset class allocation, benchmark comparison, drawdown profile, and risk-adjusted metrics"
      />

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <KpiCard
          label="Max Drawdown"
          value={data ? fmtPct(-data.metrics.maxDrawdown) : "—"}
          variant="violet"
        />
        <KpiCard
          label="Annualized Volatility"
          value={
            data?.metrics.annualizedVolatility != null
              ? fmtPct(data.metrics.annualizedVolatility)
              : "N/A (<3 periods)"
          }
        />
        <KpiCard
          label="Sharpe Ratio"
          value={
            data?.metrics.sharpeRatio != null
              ? data.metrics.sharpeRatio.toFixed(2)
              : "N/A (<3 periods)"
          }
          variant="lime"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <div className="mb-4 text-sm font-bold text-white">
            Cumulative Return vs 60/40 Benchmark
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.series ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="periodIndex" stroke="#71717a" fontSize={11} tickFormatter={(v) => `M${v}`} />
                <YAxis
                  stroke="#71717a"
                  fontSize={11}
                  tickFormatter={(v) => `${(Number(v) * 100).toFixed(1)}%`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#131317",
                    borderColor: "rgba(255,255,255,0.12)",
                    borderRadius: "14px",
                  }}
                  formatter={(v: number) => fmtPct(v)}
                />
                <Line
                  type="monotone"
                  dataKey="cumulativeReturn"
                  stroke="#c8f542"
                  strokeWidth={2.5}
                  dot={false}
                  name="Portfolio"
                />
                <Line
                  type="monotone"
                  dataKey="benchmarkCumRet"
                  stroke="#71717a"
                  strokeDasharray="4 4"
                  dot={false}
                  name="Benchmark"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <div className="mb-4 text-sm font-bold text-white">
            Aggregate Asset Allocation (USD)
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.assetAllocation ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="assetClass" stroke="#71717a" fontSize={11} />
                <YAxis
                  stroke="#71717a"
                  fontSize={11}
                  tickFormatter={(v) => `$${(Number(v) / 1e6).toFixed(1)}M`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#131317",
                    borderColor: "rgba(255,255,255,0.12)",
                    borderRadius: "14px",
                  }}
                  formatter={(v: number) => fmtUsd(v)}
                />
                <Bar dataKey="value" fill="#c8f542" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="mt-5">
        <div className="mb-4 text-sm font-bold text-white">
          Average Portfolio Drawdown Trajectory
        </div>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data?.series ?? []}>
              <defs>
                <linearGradient id="ddGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6c47ff" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#6c47ff" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="periodIndex" stroke="#71717a" fontSize={11} tickFormatter={(v) => `M${v}`} />
              <YAxis
                stroke="#71717a"
                fontSize={11}
                tickFormatter={(v) => `${(Number(v) * 100).toFixed(1)}%`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#131317",
                  borderColor: "rgba(255,255,255,0.12)",
                  borderRadius: "14px",
                }}
                formatter={(v: number) => fmtPct(-v)}
              />
              <Area
                type="monotone"
                dataKey="drawdown"
                stroke="#6c47ff"
                strokeWidth={2.5}
                fill="url(#ddGrad)"
                name="Drawdown"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
