"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { fmtPct } from "@/lib/format";
import { Badge, Card, KpiCard, PageHeader } from "@/components/ui";

interface RiskData {
  clientRisk: Array<{
    clientCode: string;
    clientName: string;
    riskProfile: string;
    hhiConcentration: number;
    currentDrawdown: number;
    liquidityRatio: number;
    maxSingleAssetWeight: number;
    maxAssetClassWeight: number;
    drawdownCircuitBreakerTriggered: boolean;
    recommendation: string;
    warnings: string[];
  }>;
  alerts: Array<{ clientCode: string; warnings: string[] }>;
  blockedOrders: Array<{
    id: string;
    periodIndex: number;
    side: string;
    quantity: string;
    rejectionReasons: string[];
    client: { code: string; name: string };
    asset: { symbol: string };
  }>;
}

export default function RiskPage() {
  const [data, setData] = useState<RiskData | null>(null);

  useEffect(() => {
    apiFetch<RiskData>("/risk").then(setData).catch(() => {});
  }, []);

  const circuitBreakers =
    data?.clientRisk.filter((c) => c.drawdownCircuitBreakerTriggered).length ??
    0;

  return (
    <div>
      <PageHeader
        title="Risk Monitoring"
        subtitle="Portfolio concentration (HHI), asset-class exposure, liquidity buffers, and drawdown circuit breakers"
      />

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <KpiCard
          label="Active Risk Alerts"
          value={data ? String(data.alerts.length) : "—"}
          variant="lime"
        />
        <KpiCard
          label="Circuit Breakers Triggered"
          value={String(circuitBreakers)}
          variant="violet"
        />
        <KpiCard
          label="Blocked Proposals"
          value={data ? String(data.blockedOrders.length) : "—"}
          tone="warning"
        />
      </div>

      <Card className="mt-6 overflow-x-auto p-0">
        <div className="border-b border-white/[0.07] px-6 py-4 text-sm font-bold text-white">
          Client Risk Exposure Matrix
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-white/[0.02] text-zinc-400">
            <tr>
              <th className="px-6 py-3">Client</th>
              <th className="px-4 py-3">Profile</th>
              <th className="px-4 py-3 text-right">HHI</th>
              <th className="px-4 py-3 text-right">Max Asset</th>
              <th className="px-4 py-3 text-right">Liquidity</th>
              <th className="px-4 py-3 text-right">Drawdown</th>
              <th className="px-6 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {(data?.clientRisk ?? []).map((c) => (
              <tr key={c.clientCode} className="hover:bg-white/[0.03]">
                <td className="px-6 py-3 font-semibold text-white">
                  {c.clientCode} — {c.clientName}
                </td>
                <td className="px-4 py-3 text-zinc-300">{c.riskProfile}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {c.hhiConcentration.toFixed(3)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {(c.maxSingleAssetWeight * 100).toFixed(1)}%
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {(c.liquidityRatio * 100).toFixed(1)}%
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-amber-300">
                  {fmtPct(-c.currentDrawdown)}
                </td>
                <td className="px-6 py-3">
                  <Badge
                    variant={
                      c.recommendation === "PROCEED"
                        ? "success"
                        : c.recommendation === "HALT_BUYS"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {c.recommendation}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
