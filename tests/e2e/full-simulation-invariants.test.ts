import { describe, expect, it } from "vitest";
import { SYNTHETIC_ASSETS, generateSyntheticClients } from "@awm/database";
import {
  SimulationConfigSchema,
  type AssetInfo,
  type ClientPolicyData,
  type MarketSnapshot,
} from "@awm/domain";
import {
  MarketAnalysisAgent,
  PortfolioManagerAgent,
} from "@awm/agents";
import { enforceRiskLimits } from "@awm/risk-engine";
import { validateBatch } from "@awm/compliance-engine";
import {
  computeMonthlyCashYield,
  computeTradeSettlement,
  valuatePortfolio,
} from "@awm/financial-engine";
import { generateMarketSeries } from "@awm/simulation-engine";
import { D, ZERO } from "@awm/shared";

function runFullSimulation(seed: number) {
  const cfg = SimulationConfigSchema.parse({ seed, totalPeriods: 24 });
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
  const marketSeries = generateMarketSeries(SYNTHETIC_ASSETS, cfg);
  const marketAgent = new MarketAnalysisAgent();

  const portfolios = clients.map((c, idx) => ({
    client: c,
    clientId: `40000000-0000-0000-0000-0000000000${String(idx + 1).padStart(2, "0")}`,
    portfolioId: `50000000-0000-0000-0000-0000000000${String(idx + 1).padStart(2, "0")}`,
    cash: D(c.startingCapital),
    peak: D(c.startingCapital),
    positions: new Map<string, { qty: string; avgCost: string }>(),
  }));

  let executedComplianceBreaches = 0;
  let totalExecuted = 0;

  for (const period of marketSeries) {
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

    for (const p of portfolios) {
      // Cash yield
      p.cash = p.cash.plus(computeMonthlyCashYield(p.cash, cfg.annualCashYield));

      const rawPositions = Array.from(p.positions.entries()).map(([sym, pos]) => {
        const asset = assetBySym.get(sym)!;
        return {
          assetId: asset.id,
          symbol: sym,
          assetClass: asset.assetClass,
          quantity: pos.qty,
          avgCostBasis: pos.avgCost,
        };
      });

      const preVal = valuatePortfolio(
        p.portfolioId,
        p.clientId,
        p.cash,
        rawPositions,
        pricesBySymbol,
        p.peak,
      );
      p.peak = D(preVal.snapshot.peakValue);

      const policy: ClientPolicyData = {
        clientId: p.clientId,
        permittedAssetClasses: p.client.policy.permittedAssetClasses,
        restrictedSymbols: p.client.policy.restrictedSymbols,
        maxSingleAssetWeight: Number(p.client.policy.maxSingleAssetWeight),
        maxAssetClassWeight: Number(p.client.policy.maxAssetClassWeight),
        maxDrawdownLimit: Number(p.client.policy.maxDrawdownLimit),
        liquidityReserveRatio: Number(p.client.policy.liquidityReserveRatio),
        rebalanceThreshold: Number(p.client.policy.rebalanceThreshold),
        version: 1,
      };

      const pm = new PortfolioManagerAgent(p.client.riskProfile);
      const pmOut = pm.propose(preVal.snapshot, policy, assetInfos, marketSnap, analysis, cfg);
      const riskGate = enforceRiskLimits(preVal.snapshot, policy, pmOut.proposals, cfg);
      const comp = validateBatch(preVal.snapshot, policy, assetInfos, riskGate.approvedProposals, cfg);

      for (const app of comp.approvedOrders) {
        // Verify zero breaches on every executed order
        if (policy.restrictedSymbols.includes(app.proposal.symbol)) {
          executedComplianceBreaches += 1;
        }
        if (!policy.permittedAssetClasses.includes(app.proposal.assetClass)) {
          executedComplianceBreaches += 1;
        }

        const settlement = computeTradeSettlement(
          app.side,
          app.proposal.quantity,
          pricesBySymbol[app.proposal.symbol]!,
          cfg,
        );
        p.cash = p.cash.plus(settlement.netCashDelta);
        expect(p.cash.gte(ZERO)).toBe(true);

        const cur = p.positions.get(app.proposal.symbol);
        const curQty = cur ? D(cur.qty) : ZERO;
        const nextQty =
          app.side === "BUY"
            ? curQty.plus(D(app.proposal.quantity))
            : curQty.minus(D(app.proposal.quantity));
        expect(nextQty.gte(ZERO)).toBe(true);

        p.positions.set(app.proposal.symbol, {
          qty: nextQty.toFixed(6),
          avgCost: settlement.executionPrice.toFixed(4),
        });
        totalExecuted += 1;
      }
    }
  }

  return {
    executedComplianceBreaches,
    totalExecuted,
    finalCashByClient: portfolios.map((p) => p.cash.toFixed(2)),
  };
}

describe("E2E: 50 Clients x 24 Months Deterministic Simulation", () => {
  it("completes 50 clients x 24 periods with 0 compliance breaches and bit-identical repeatability", () => {
    const run1 = runFullSimulation(20260101);
    const run2 = runFullSimulation(20260101);

    expect(run1.executedComplianceBreaches).toBe(0);
    expect(run1.totalExecuted).toBeGreaterThan(500);
    expect(run1.finalCashByClient).toEqual(run2.finalCashByClient);
  });
});
