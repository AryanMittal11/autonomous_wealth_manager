"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { Badge, Card, PageHeader } from "@/components/ui";

interface AgentDecisionRow {
  id: string;
  periodIndex: number;
  agentType: string;
  correlationId: string;
  reasoning: string;
  status: string;
  outputDecision: Record<string, unknown>;
  createdAt: string;
  client: { code: string; name: string; riskProfile: string };
}

export default function AgentsPage() {
  const [decisions, setDecisions] = useState<AgentDecisionRow[]>([]);
  const [agentFilter, setAgentFilter] = useState("");

  useEffect(() => {
    const params = new URLSearchParams({ limit: "100" });
    if (agentFilter) params.set("agentType", agentFilter);
    apiFetch<{ decisions: AgentDecisionRow[] }>(`/agents?${params.toString()}`)
      .then((res) => setDecisions(res.decisions))
      .catch(() => {});
  }, [agentFilter]);

  return (
    <div>
      <PageHeader
        title="Agent Activity"
        subtitle="Traceable multi-agent reasoning, structured proposals, risk diagnostics, and compliance gates"
        actions={
          <select
            value={agentFilter}
            onChange={(e) => setAgentFilter(e.target.value)}
            className="rounded-full border border-white/10 bg-[#131317] px-4 py-2 text-sm text-white focus:border-[#c8f542] focus:outline-none"
          >
            <option value="">All Agents</option>
            <option value="MARKET_ANALYSIS">Market Analysis</option>
            <option value="PORTFOLIO_MANAGER">Portfolio Manager</option>
            <option value="RISK_MANAGEMENT">Risk Management</option>
            <option value="COMPLIANCE">Compliance Engine</option>
          </select>
        }
      />

      <div className="space-y-3.5">
        {decisions.length === 0 ? (
          <Card className="text-sm text-zinc-400">
            No agent decisions recorded yet. Start or step a simulation run.
          </Card>
        ) : (
          decisions.map((d) => (
            <Card key={d.id} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Badge variant="info">{d.agentType}</Badge>
                  <span className="text-sm font-bold text-white">
                    {d.client.code} ({d.client.riskProfile})
                  </span>
                  <span className="text-xs font-mono text-zinc-400">
                    M{d.periodIndex}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-zinc-500">
                  corr: {d.correlationId.slice(0, 8)}
                </span>
              </div>
              <p className="mt-2.5 text-sm text-zinc-200">{d.reasoning}</p>
              <pre className="mt-3 overflow-x-auto rounded-xl border border-white/[0.06] bg-[#09090c] p-3 font-mono text-[11px] text-zinc-400">
                {JSON.stringify(d.outputDecision)}
              </pre>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
