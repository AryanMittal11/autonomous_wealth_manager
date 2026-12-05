"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { fmtUsd } from "@/lib/format";
import { Badge, Card, PageHeader } from "@/components/ui";

interface ComplianceData {
  orders: Array<{
    id: string;
    periodIndex: number;
    side: string;
    quantity: string;
    estimatedPrice: string;
    status: string;
    rejectionReasons: string[];
    client: { code: string; name: string };
    asset: { symbol: string; assetClass: string };
    fill: { executionPrice: string; fee: string; grossNotional: string } | null;
  }>;
  auditEvents: Array<{
    id: string;
    periodIndex: number;
    actor: string;
    action: string;
    decision: string;
    reasonCodes: string[];
    createdAt: string;
    client: { code: string } | null;
  }>;
}

export default function CompliancePage() {
  const [data, setData] = useState<ComplianceData | null>(null);
  const [statusFilter, setStatusFilter] = useState("");

  useEffect(() => {
    const params = new URLSearchParams({ limit: "150" });
    if (statusFilter) params.set("status", statusFilter);
    apiFetch<ComplianceData>(`/compliance?${params.toString()}`)
      .then(setData)
      .catch(() => {});
  }, [statusFilter]);

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      "period,client,side,symbol,quantity,status,reasons",
      ...data.orders.map((o) =>
        [
          o.periodIndex,
          o.client.code,
          o.side,
          o.asset.symbol,
          o.quantity,
          o.status,
          o.rejectionReasons.join("|"),
        ].join(","),
      ),
    ].join("\n");
    const blob = new Blob([rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "compliance-orders.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <PageHeader
        title="Compliance Center"
        subtitle="Deterministic policy gate ledger, blocked order reasons, and immutable audit trail"
        actions={
          <div className="flex gap-2.5">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-full border border-white/10 bg-[#131317] px-4 py-2 text-sm text-white focus:border-[#c8f542] focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="EXECUTED">Executed</option>
              <option value="REJECTED">Rejected</option>
              <option value="APPROVED">Approved</option>
            </select>
            <button
              onClick={exportCsv}
              className="rounded-full bg-[#c8f542] px-4 py-2 text-xs font-bold text-[#09090b] transition hover:opacity-90"
            >
              Export CSV
            </button>
          </div>
        }
      />

      <Card className="overflow-x-auto p-0">
        <div className="border-b border-white/[0.07] px-6 py-4 text-sm font-bold text-white">
          Order Compliance Log
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-white/[0.02] text-zinc-400">
            <tr>
              <th className="px-6 py-3">Period</th>
              <th className="px-4 py-3">Client</th>
              <th className="px-4 py-3">Side</th>
              <th className="px-4 py-3">Symbol</th>
              <th className="px-4 py-3 text-right">Qty</th>
              <th className="px-4 py-3 text-right">Fee</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-6 py-3">Reason Codes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {(data?.orders ?? []).map((o) => (
              <tr key={o.id} className="hover:bg-white/[0.03]">
                <td className="px-6 py-3 font-mono">M{o.periodIndex}</td>
                <td className="px-4 py-3 font-semibold text-white">{o.client.code}</td>
                <td className="px-4 py-3">{o.side}</td>
                <td className="px-4 py-3 text-zinc-200">{o.asset.symbol}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {Number(o.quantity).toFixed(4)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {o.fill ? fmtUsd(o.fill.fee) : "—"}
                </td>
                <td className="px-4 py-3">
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
                <td className="px-6 py-3 font-mono text-zinc-400">
                  {o.rejectionReasons.length > 0
                    ? o.rejectionReasons.join(", ")
                    : "APPROVED"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
