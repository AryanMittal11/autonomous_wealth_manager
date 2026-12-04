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
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-slate-100"
          >
            <option value="">All Agents</option>
            <option value="MARKET_ANALYSIS">Market Analysis</option>
            <option value="PORTFOLIO_MANAGER">Portfolio Manager</option>
            <option value="RISK_MANAGEMENT">Risk Management</option>
            <option value="COMPLIANCE">Compliance Engine</option>
          </select>
        }
      />

      <div className="space-y-3">
        {decisions.length === 0 ? (
          <Card className="text-sm text-slate-400">
            No agent decisions recorded yet. Start or step a simulation run.
          </Card>
        ) : (
          decisions.map((d) => (
            <Card key={d.id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="info">{d.agentType}</Badge>
                  <span className="text-sm font-medium text-slate-200">
                    {d.client.code} ({d.client.riskProfile})
                  </span>
                  <span className="text-xs text-slate-400">
                    Period {d.periodIndex}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-500">
                  corr: {d.correlationId.slice(0, 8)}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-300">{d.reasoning}</p>
              <pre className="mt-2 overflow-x-auto rounded bg-slate-950/70 p-2 text-[11px] text-slate-400">
                {JSON.stringify(d.outputDecision)}
              </pre>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
