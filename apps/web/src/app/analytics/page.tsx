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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Max Drawdown"
          value={data ? fmtPct(-data.metrics.maxDrawdown) : "—"}
          tone="warning"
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
          tone="positive"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-4 text-sm font-medium text-slate-200">
            Cumulative Return vs 60/40 Benchmark
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.series ?? []}>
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
                  dataKey="cumulativeReturn"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dot={false}
                  name="Portfolio"
                />
                <Line
                  type="monotone"
                  dataKey="benchmarkCumRet"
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
          <div className="mb-4 text-sm font-medium text-slate-200">
            Aggregate Asset Allocation (USD)
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.assetAllocation ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="assetClass" stroke="#64748b" fontSize={11} />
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
                <Bar dataKey="value" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <div className="mb-4 text-sm font-medium text-slate-200">
          Average Portfolio Drawdown Trajectory
        </div>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data?.series ?? []}>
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
                formatter={(v: number) => fmtPct(-v)}
              />
              <Area
                type="monotone"
                dataKey="drawdown"
                stroke="#f59e0b"
                fill="#f59e0b"
                fillOpacity={0.2}
                name="Drawdown"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
