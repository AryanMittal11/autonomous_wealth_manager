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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Active Risk Alerts"
          value={data ? String(data.alerts.length) : "—"}
          tone={data && data.alerts.length > 0 ? "warning" : "positive"}
        />
        <KpiCard
          label="Circuit Breakers Triggered"
          value={String(circuitBreakers)}
          tone={circuitBreakers > 0 ? "warning" : "positive"}
        />
        <KpiCard
          label="Blocked Proposals"
          value={data ? String(data.blockedOrders.length) : "—"}
          tone="warning"
        />
      </div>

      <Card className="mt-6 overflow-x-auto p-0">
        <div className="border-b border-slate-800 px-4 py-3 text-sm font-medium">
          Client Risk Exposure Matrix
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900/70 text-slate-400">
            <tr>
              <th className="px-4 py-2">Client</th>
              <th className="px-4 py-2">Profile</th>
              <th className="px-4 py-2 text-right">HHI</th>
              <th className="px-4 py-2 text-right">Max Asset</th>
              <th className="px-4 py-2 text-right">Liquidity</th>
              <th className="px-4 py-2 text-right">Drawdown</th>
              <th className="px-4 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {(data?.clientRisk ?? []).map((c) => (
              <tr key={c.clientCode}>
                <td className="px-4 py-2 font-medium">
                  {c.clientCode} — {c.clientName}
                </td>
                <td className="px-4 py-2">{c.riskProfile}</td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {c.hhiConcentration.toFixed(3)}
                </td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {(c.maxSingleAssetWeight * 100).toFixed(1)}%
                </td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {(c.liquidityRatio * 100).toFixed(1)}%
                </td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {fmtPct(-c.currentDrawdown)}
                </td>
                <td className="px-4 py-2">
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
