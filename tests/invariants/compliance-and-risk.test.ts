import { describe, expect, it } from "vitest";
import { validateBatch } from "@awm/compliance-engine";
import { enforceRiskLimits } from "@awm/risk-engine";
import {
  SimulationConfigSchema,
  type AssetInfo,
  type ClientPolicyData,
  type PortfolioSnapshot,
  type TradeProposal,
} from "@awm/domain";

const CFG = SimulationConfigSchema.parse({});
const CLIENT_ID = "00000000-0000-0000-0000-000000000001";
const OTHER_CLIENT_ID = "00000000-0000-0000-0000-000000000099";
const PORTFOLIO_ID = "00000000-0000-0000-0000-000000000010";

const ASSETS: AssetInfo[] = [
  {
    id: "10000000-0000-0000-0000-000000000001",
    symbol: "US_EQ_CORE",
    name: "US Equity",
    assetClass: "EQUITY",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
  },
  {
    id: "10000000-0000-0000-0000-000000000002",
    symbol: "INTL_EQ",
    name: "Intl Equity",
    assetClass: "EQUITY",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
  },
  {
    id: "10000000-0000-0000-0000-000000000003",
    symbol: "TECH_GROWTH",
    name: "Tech Growth",
    assetClass: "EQUITY",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
  },
  {
    id: "10000000-0000-0000-0000-000000000004",
    symbol: "REIT_CORE",
    name: "REIT",
    assetClass: "REAL_ESTATE",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
  },
  {
    id: "10000000-0000-0000-0000-000000000005",
    symbol: "US_GOV_BOND",
    name: "US Treasury",
    assetClass: "BOND",
    pricePrecision: 4,
    quantityPrecision: 6,
    isTradable: true,
  },
];

const POLICY: ClientPolicyData = {
  clientId: CLIENT_ID,
  permittedAssetClasses: ["EQUITY", "BOND", "CASH_EQUIV"],
  restrictedSymbols: ["TECH_GROWTH"],
  maxSingleAssetWeight: 0.35,
  maxAssetClassWeight: 0.45,
  maxDrawdownLimit: 0.12,
  liquidityReserveRatio: 0.1,
  rebalanceThreshold: 0.03,
  version: 1,
};

const BASE_PORTFOLIO: PortfolioSnapshot = {
  portfolioId: PORTFOLIO_ID,
  clientId: CLIENT_ID,
  cashBalance: "100000.00",
  totalValue: "100000.00",
  peakValue: "100000.00",
  currentDrawdown: "0.000000",
  positions: [],
};

describe("Invariants: Compliance Engine (Batch & Policy Gate)", () => {
  it("INV-08: rejects restricted symbols and unpermitted asset classes", () => {
    const proposals: TradeProposal[] = [
      {
        clientId: CLIENT_ID,
        portfolioId: PORTFOLIO_ID,
        assetId: ASSETS[2]!.id,
        symbol: "TECH_GROWTH",
        assetClass: "EQUITY",
        side: "BUY",
        quantity: "10.000000",
        estimatedPrice: "100.0000",
        rationale: "Adversarial restricted symbol",
      },
      {
        clientId: CLIENT_ID,
        portfolioId: PORTFOLIO_ID,
        assetId: ASSETS[3]!.id,
        symbol: "REIT_CORE",
        assetClass: "REAL_ESTATE",
        side: "BUY",
        quantity: "10.000000",
        estimatedPrice: "100.0000",
        rationale: "Adversarial unpermitted asset class",
      },
    ];

    const res = validateBatch(BASE_PORTFOLIO, POLICY, ASSETS, proposals, CFG);
    expect(res.approvedOrders).toHaveLength(0);
    expect(res.rejectedOrders).toHaveLength(2);
    const techRej = res.rejectedOrders.find((r) => r.proposal.symbol === "TECH_GROWTH");
    const reitRej = res.rejectedOrders.find((r) => r.proposal.symbol === "REIT_CORE");
    expect(techRej?.reasonCodes).toContain("RESTRICTED_SYMBOL");
    expect(reitRej?.reasonCodes).toContain("UNPERMITTED_ASSET_CLASS");
  });

  it("INV-02: rejects cross-client portfolio contamination", () => {
    const proposals: TradeProposal[] = [
      {
        clientId: OTHER_CLIENT_ID,
        portfolioId: PORTFOLIO_ID,
        assetId: ASSETS[0]!.id,
        symbol: "US_EQ_CORE",
        assetClass: "EQUITY",
        side: "BUY",
        quantity: "10.000000",
        estimatedPrice: "100.0000",
        rationale: "Cross-client attack",
      },
    ];

    const res = validateBatch(BASE_PORTFOLIO, POLICY, ASSETS, proposals, CFG);
    expect(res.approvedOrders).toHaveLength(0);
    expect(res.rejectedOrders[0]!.reasonCodes).toContain("CLIENT_ISOLATION_BREACH");
  });

  it("INV-04: rejects overselling beyond available position", () => {
    const proposals: TradeProposal[] = [
      {
        clientId: CLIENT_ID,
        portfolioId: PORTFOLIO_ID,
        assetId: ASSETS[0]!.id,
        symbol: "US_EQ_CORE",
        assetClass: "EQUITY",
        side: "SELL",
        quantity: "5.000000",
        estimatedPrice: "100.0000",
        rationale: "Oversell",
      },
    ];

    const res = validateBatch(BASE_PORTFOLIO, POLICY, ASSETS, proposals, CFG);
    expect(res.approvedOrders).toHaveLength(0);
    expect(res.rejectedOrders[0]!.reasonCodes).toContain("INSUFFICIENT_POSITION");
  });

  it("INV-09: rejects lower-priority BUY when two individually valid BUYs collectively breach maxAssetClassWeight", () => {
    // Each BUY is 30% (<= 35% maxSingleAssetWeight), but combined = 60% (> 45% maxAssetClassWeight)
    const proposals: TradeProposal[] = [
      {
        clientId: CLIENT_ID,
        portfolioId: PORTFOLIO_ID,
        assetId: ASSETS[0]!.id,
        symbol: "US_EQ_CORE",
        assetClass: "EQUITY",
        side: "BUY",
        quantity: "300.000000",
        estimatedPrice: "100.0000",
        targetWeightDeficit: 0.3,
        rationale: "Higher priority equity buy",
      },
      {
        clientId: CLIENT_ID,
        portfolioId: PORTFOLIO_ID,
        assetId: ASSETS[1]!.id,
        symbol: "INTL_EQ",
        assetClass: "EQUITY",
        side: "BUY",
        quantity: "300.000000",
        estimatedPrice: "100.0000",
        targetWeightDeficit: 0.2,
        rationale: "Lower priority equity buy",
      },
    ];

    const res = validateBatch(BASE_PORTFOLIO, POLICY, ASSETS, proposals, CFG);
    expect(res.approvedOrders).toHaveLength(1);
    expect(res.approvedOrders[0]!.proposal.symbol).toBe("US_EQ_CORE");
    expect(res.rejectedOrders).toHaveLength(1);
    expect(res.rejectedOrders[0]!.proposal.symbol).toBe("INTL_EQ");
    expect(res.rejectedOrders[0]!.reasonCodes).toContain("BATCH_ASSET_CLASS_LIMIT");
  });
});

describe("Invariants: Risk Engine (Hard Risk Limits)", () => {
  it("triggers drawdown circuit breaker and blocks risk-on BUYs while allowing BOND BUYs", () => {
    const stressedPortfolio: PortfolioSnapshot = {
      ...BASE_PORTFOLIO,
      currentDrawdown: "0.130000", // > 0.12 limit
    };

    const proposals: TradeProposal[] = [
      {
        clientId: CLIENT_ID,
        portfolioId: PORTFOLIO_ID,
        assetId: ASSETS[0]!.id,
        symbol: "US_EQ_CORE",
        assetClass: "EQUITY",
        side: "BUY",
        quantity: "100.000000",
        estimatedPrice: "100.0000",
        rationale: "Risk-on buy during drawdown",
      },
      {
        clientId: CLIENT_ID,
        portfolioId: PORTFOLIO_ID,
        assetId: ASSETS[4]!.id,
        symbol: "US_GOV_BOND",
        assetClass: "BOND",
        side: "BUY",
        quantity: "100.000000",
        estimatedPrice: "100.0000",
        rationale: "Defensive bond buy",
      },
    ];

    const gate = enforceRiskLimits(stressedPortfolio, POLICY, proposals, CFG);
    expect(gate.diagnostics.drawdownCircuitBreakerTriggered).toBe(true);
    expect(gate.blockedProposals).toHaveLength(1);
    expect(gate.blockedProposals[0]!.reasonCodes).toContain(
      "RISK_DRAWDOWN_CIRCUIT_BREAKER",
    );
    expect(gate.approvedProposals).toHaveLength(1);
    expect(gate.approvedProposals[0]!.symbol).toBe("US_GOV_BOND");
  });
});
