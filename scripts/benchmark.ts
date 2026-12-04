import { performance } from "node:perf_hooks";
import { SYNTHETIC_ASSETS, generateSyntheticClients } from "@awm/database";
import {
  SimulationConfigSchema,
  type AssetInfo,
  type ClientPolicyData,
  type MarketSnapshot,
  type PortfolioSnapshot,
} from "@awm/domain";
import {
  MarketAnalysisAgent,
  PortfolioManagerAgent,
} from "@awm/agents";
import { enforceRiskLimits } from "@awm/risk-engine";
import { validateBatch } from "@awm/compliance-engine";
import { computeTradeSettlement, valuatePortfolio } from "@awm/financial-engine";
import { generateMarketSeries } from "@awm/simulation-engine";
import { D } from "@awm/shared";

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx]!.toFixed(3));
}

function main() {
  const cfg = SimulationConfigSchema.parse({});
  const clients = generateSyntheticClients(cfg.seed);
  const assetInfos: AssetInfo[] = SYNTHETIC_ASSETS.map((a, idx) => ({
    id: `20000000-0000-0000-0000-0000000000${String(idx + 1).padStart(2, "0")}`,
    symbol: a.symbol,
    name: a.name,
    assetClass: a.assetClass,
    pricePrecision: a.pricePrecision,
    quantityPrecision: a.quantityPrecision,
    isTradable: a.isTradable,
  }));
  const assetBySym = new Map(assetInfos.map((a) => [a.symbol, a]));

  const t0 = performance.now();
  const marketSeries = generateMarketSeries(SYNTHETIC_ASSETS, cfg);
  const marketGenMs = performance.now() - t0;

  const marketAgent = new MarketAnalysisAgent();

  // Initialize 50 portfolios
  const state = clients.map((c, idx) => ({
    client: c,
    clientId: `40000000-0000-0000-0000-0000000000${String(idx + 1).padStart(2, "0")}`,
    portfolioId: `50000000-0000-0000-0000-0000000000${String(idx + 1).padStart(2, "0")}`,
    cash: D(c.startingCapital),
    peak: D(c.startingCapital),
    positions: new Map<string, { qty: string; avgCost: string }>(),
  }));

  const validationLatenciesMs: number[] = [];
  const clientCycleLatenciesMs: number[] = [];
  const periodLatenciesMs: number[] = [];
  let totalApproved = 0;
  let totalRejected = 0;

  const simStart = performance.now();

  for (const period of marketSeries) {
    const pStart = performance.now();
    const pricesBySymbol: Record<string, string> = {};
    const returnsBySymbol: Record<string, string> = {};
    for (const a of period.assets) {
      pricesBySymbol[a.symbol] = a.price;
      returnsBySymbol[a.symbol] = a.monthlyReturn;
    }

    const marketSnap: MarketSnapshot = {
      runId: "30000000-0000-0000-0000-000000000001",
      periodIndex: period.periodIndex,
      regime: period.regime,
      benchmarkReturn: period.benchmarkReturn,
      rollingPortfolioVol: 0.12,
      pricesBySymbol,
      returnsBySymbol,
      summary: `Period ${period.periodIndex}`,
    };
    const analysis = marketAgent.analyze(marketSnap, []);

    for (const s of state) {
      const cStart = performance.now();
      const rawPositions = Array.from(s.positions.entries()).map(([sym, p]) => {
        const asset = assetBySym.get(sym)!;
        return {
          assetId: asset.id,
          symbol: sym,
          assetClass: asset.assetClass,
          quantity: p.qty,
          avgCostBasis: p.avgCost,
        };
      });

      const val = valuatePortfolio(
        s.portfolioId,
        s.clientId,
        s.cash,
        rawPositions,
        pricesBySymbol,
        s.peak,
      );
      s.peak = D(val.snapshot.peakValue);

      const policy: ClientPolicyData = {
        clientId: s.clientId,
        permittedAssetClasses: s.client.policy.permittedAssetClasses,
        restrictedSymbols: s.client.policy.restrictedSymbols,
        maxSingleAssetWeight: Number(s.client.policy.maxSingleAssetWeight),
        maxAssetClassWeight: Number(s.client.policy.maxAssetClassWeight),
        maxDrawdownLimit: Number(s.client.policy.maxDrawdownLimit),
        liquidityReserveRatio: Number(s.client.policy.liquidityReserveRatio),
        rebalanceThreshold: Number(s.client.policy.rebalanceThreshold),
        version: 1,
      };

      const pm = new PortfolioManagerAgent(s.client.riskProfile);
      const pmOut = pm.propose(val.snapshot, policy, assetInfos, marketSnap, analysis, cfg);
      const riskGate = enforceRiskLimits(val.snapshot, policy, pmOut.proposals, cfg);

      const vStart = performance.now();
      const comp = validateBatch(val.snapshot, policy, assetInfos, riskGate.approvedProposals, cfg);
      validationLatenciesMs.push(performance.now() - vStart);

      totalApproved += comp.approvedOrders.length;
      totalRejected += riskGate.blockedProposals.length + comp.rejectedOrders.length;

      for (const app of comp.approvedOrders) {
        const settlement = computeTradeSettlement(
          app.side,
          app.proposal.quantity,
          pricesBySymbol[app.proposal.symbol]!,
          cfg,
        );
        s.cash = s.cash.plus(settlement.netCashDelta);
        const cur = s.positions.get(app.proposal.symbol);
        const curQty = cur ? D(cur.qty) : D(0);
        const nextQty =
          app.side === "BUY"
            ? curQty.plus(D(app.proposal.quantity))
            : curQty.minus(D(app.proposal.quantity));
        s.positions.set(app.proposal.symbol, {
          qty: nextQty.toFixed(6),
          avgCost: settlement.executionPrice.toFixed(4),
        });
      }

      clientCycleLatenciesMs.push(performance.now() - cStart);
    }

    periodLatenciesMs.push(performance.now() - pStart);
  }

  const totalSimMs = performance.now() - simStart;
  validationLatenciesMs.sort((a, b) => a - b);
  clientCycleLatenciesMs.sort((a, b) => a - b);
  periodLatenciesMs.sort((a, b) => a - b);

  const report = {
    environment: {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
    },
    dataset: {
      clients: clients.length,
      periods: cfg.totalPeriods,
      assets: assetInfos.length,
      seed: cfg.seed,
    },
    results: {
      marketGenerationMs: Number(marketGenMs.toFixed(3)),
      totalSimulationMs: Number(totalSimMs.toFixed(3)),
      throughputClientsPerSec: Number(
        ((clients.length * cfg.totalPeriods) / (totalSimMs / 1000)).toFixed(1),
      ),
      totalApprovedOrders: totalApproved,
      totalRejectedProposals: totalRejected,
      complianceValidationLatencyMs: {
        p50: percentile(validationLatenciesMs, 50),
        p95: percentile(validationLatenciesMs, 95),
        p99: percentile(validationLatenciesMs, 99),
      },
      clientCycleLatencyMs: {
        p50: percentile(clientCycleLatenciesMs, 50),
        p95: percentile(clientCycleLatenciesMs, 95),
        p99: percentile(clientCycleLatenciesMs, 99),
      },
      periodLatencyMs: {
        p50: percentile(periodLatenciesMs, 50),
        p95: percentile(periodLatenciesMs, 95),
        p99: percentile(periodLatenciesMs, 99),
      },
    },
  };

  console.log(JSON.stringify(report, null, 2));
}

main();
