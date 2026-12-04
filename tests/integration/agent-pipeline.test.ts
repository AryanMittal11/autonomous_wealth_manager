import { describe, expect, it } from "vitest";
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
  RiskManagementAgent,
} from "@awm/agents";
import { enforceRiskLimits } from "@awm/risk-engine";
import { validateBatch } from "@awm/compliance-engine";
import { generateMarketSeries } from "@awm/simulation-engine";

describe("Integration: Full Multi-Agent Pipeline across 50 Clients", () => {
  it("produces zero non-compliant approved orders across all 50 synthetic clients", () => {
    const cfg = SimulationConfigSchema.parse({});
    const clients = generateSyntheticClients(cfg.seed);
    const marketSeries = generateMarketSeries(SYNTHETIC_ASSETS, cfg);
    const period1 = marketSeries[0]!;

    const assetInfos: AssetInfo[] = SYNTHETIC_ASSETS.map((a, idx) => ({
      id: `20000000-0000-0000-0000-0000000000${String(idx + 1).padStart(2, "0")}`,
      symbol: a.symbol,
      name: a.name,
      assetClass: a.assetClass,
      pricePrecision: a.pricePrecision,
      quantityPrecision: a.quantityPrecision,
      isTradable: a.isTradable,
    }));

    const pricesBySymbol: Record<string, string> = {};
    const returnsBySymbol: Record<string, string> = {};
    for (const a of period1.assets) {
      pricesBySymbol[a.symbol] = a.price;
      returnsBySymbol[a.symbol] = a.monthlyReturn;
    }

    const marketSnap: MarketSnapshot = {
      runId: "30000000-0000-0000-0000-000000000001",
      periodIndex: 1,
      regime: period1.regime,
      benchmarkReturn: period1.benchmarkReturn,
      rollingPortfolioVol: 0.12,
      pricesBySymbol,
      returnsBySymbol,
      summary: "Period 1",
    };

    const marketAgent = new MarketAnalysisAgent();
    const riskAgent = new RiskManagementAgent();
    const analysis = marketAgent.analyze(marketSnap, []);

    let totalApproved = 0;

    for (let i = 0; i < clients.length; i++) {
      const c = clients[i]!;
      const clientId = `40000000-0000-0000-0000-0000000000${String(i + 1).padStart(2, "0")}`;
      const portfolioId = `50000000-0000-0000-0000-0000000000${String(i + 1).padStart(2, "0")}`;

      const portfolio: PortfolioSnapshot = {
        portfolioId,
        clientId,
        cashBalance: c.startingCapital,
        totalValue: c.startingCapital,
        peakValue: c.startingCapital,
        currentDrawdown: "0.000000",
        positions: [],
      };

      const policy: ClientPolicyData = {
        clientId,
        permittedAssetClasses: c.policy.permittedAssetClasses,
        restrictedSymbols: c.policy.restrictedSymbols,
        maxSingleAssetWeight: Number(c.policy.maxSingleAssetWeight),
        maxAssetClassWeight: Number(c.policy.maxAssetClassWeight),
        maxDrawdownLimit: Number(c.policy.maxDrawdownLimit),
        liquidityReserveRatio: Number(c.policy.liquidityReserveRatio),
        rebalanceThreshold: Number(c.policy.rebalanceThreshold),
        version: 1,
      };

      const pm = new PortfolioManagerAgent(c.riskProfile);
      const pmOut = pm.propose(portfolio, policy, assetInfos, marketSnap, analysis, cfg);
      const riskEval = riskAgent.evaluate(portfolio, policy);
      expect(riskEval.diagnostics.clientId).toBe(clientId);

      const riskGate = enforceRiskLimits(portfolio, policy, pmOut.proposals, cfg);
      const compliance = validateBatch(
        portfolio,
        policy,
        assetInfos,
        riskGate.approvedProposals,
        cfg,
      );

      expect(compliance.approvedOrders.length).toBeGreaterThan(0);
      totalApproved += compliance.approvedOrders.length;

      // Verify post-batch projections never breach policy limits
      expect(Number(compliance.projectedCash)).toBeGreaterThanOrEqual(
        Number(compliance.projectedNav) * policy.liquidityReserveRatio - 0.02,
      );
      for (const app of compliance.approvedOrders) {
        expect(policy.restrictedSymbols).not.toContain(app.proposal.symbol);
        expect(policy.permittedAssetClasses).toContain(app.proposal.assetClass);
      }
    }

    expect(totalApproved).toBeGreaterThan(100);
  });
});
