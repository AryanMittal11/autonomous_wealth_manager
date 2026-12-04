import { describe, expect, it } from "vitest";
import {
  computeAnnualizedVolatility,
  computeCumulativeReturn,
  computeExecutionPrice,
  computeFee,
  computeMaxDrawdown,
  computeMonthlyCashYield,
  computePeriodReturn,
  computeRealizedPnL,
  computeRebalanceProposals,
  computeSharpeRatio,
  computeTradeSettlement,
  computeWeightedAvgCostBasis,
  valuatePortfolio,
} from "@awm/financial-engine";
import { SimulationConfigSchema, type AssetInfo, type ClientPolicyData } from "@awm/domain";
import { D } from "@awm/shared";

const DEFAULT_CFG = SimulationConfigSchema.parse({});

describe("Financial Engine: Execution Math", () => {
  it("computes slippage-adjusted execution prices symmetrically for BUY and SELL", () => {
    expect(computeExecutionPrice("100.0000", "BUY", 5).toFixed(4)).toBe("100.0500");
    expect(computeExecutionPrice("100.0000", "SELL", 5).toFixed(4)).toBe("99.9500");
  });

  it("enforces minimum fee floor and bps calculation", () => {
    expect(computeFee("500.00", 5, 1.0).toFixed(2)).toBe("1.00");
    expect(computeFee("10000.00", 5, 1.0).toFixed(2)).toBe("5.00");
    expect(computeFee("0.00", 5, 1.0).toFixed(2)).toBe("0.00");
  });

  it("computes full trade settlement for BUY and SELL", () => {
    const buy = computeTradeSettlement("BUY", "100.000000", "100.0000", DEFAULT_CFG);
    expect(buy.executionPrice.toFixed(4)).toBe("100.0500");
    expect(buy.grossNotional.toFixed(2)).toBe("10005.00");
    expect(buy.fee.toFixed(2)).toBe("5.00");
    expect(buy.slippageCost.toFixed(2)).toBe("5.00");
    expect(buy.netCashDelta.toFixed(2)).toBe("-10010.00");

    const sell = computeTradeSettlement("SELL", "100.000000", "100.0000", DEFAULT_CFG);
    expect(sell.executionPrice.toFixed(4)).toBe("99.9500");
    expect(sell.grossNotional.toFixed(2)).toBe("9995.00");
    expect(sell.fee.toFixed(2)).toBe("5.00");
    expect(sell.netCashDelta.toFixed(2)).toBe("9990.00");
  });

  it("computes weighted average cost basis and realized PnL", () => {
    const avg = computeWeightedAvgCostBasis("10", "100.0000", "10", "120.0000");
    expect(avg.toFixed(4)).toBe("110.0000");

    const pnl = computeRealizedPnL("5", "110.0000", "120.0000", "3.00");
    expect(pnl.toFixed(2)).toBe("47.00");
  });

  it("computes monthly cash yield", () => {
    const y = computeMonthlyCashYield("120000.00", 0.035);
    expect(y.toFixed(2)).toBe("350.00");
    expect(computeMonthlyCashYield("0.00", 0.035).toFixed(2)).toBe("0.00");
  });
});

describe("Financial Engine: Valuation & Metrics", () => {
  it("valuates portfolio, peak, drawdown, weights, and HHI accurately", () => {
    const res = valuatePortfolio(
      "p1",
      "c1",
      "20000.00",
      [
        {
          assetId: "a1",
          symbol: "US_EQ_CORE",
          assetClass: "EQUITY",
          quantity: "500.000000",
          avgCostBasis: "100.0000",
        },
        {
          assetId: "a2",
          symbol: "US_GOV_BOND",
          assetClass: "BOND",
          quantity: "300.000000",
          avgCostBasis: "100.0000",
        },
      ],
      { US_EQ_CORE: "100.0000", US_GOV_BOND: "100.0000" },
      "125000.00",
    );

    expect(res.snapshot.totalValue).toBe("100000.00");
    expect(res.snapshot.peakValue).toBe("125000.00");
    expect(res.snapshot.currentDrawdown).toBe("0.200000");
    expect(res.assetWeights["US_EQ_CORE"]).toBe(0.5);
    expect(res.assetWeights["US_GOV_BOND"]).toBe(0.3);
    expect(res.assetClassWeights["CASH"]).toBe(0.2);
    expect(res.hhiConcentration).toBe(0.34); // 0.5^2 + 0.3^2
  });

  it("computes period return, cumulative return, max drawdown, volatility, and Sharpe", () => {
    expect(computePeriodReturn("105000", "100000").toFixed(6)).toBe("0.050000");
    expect(computeCumulativeReturn("120000", "100000").toFixed(6)).toBe("0.200000");
    expect(computeMaxDrawdown(["100", "120", "90", "110"]).toFixed(6)).toBe("0.250000");
    expect(computeAnnualizedVolatility([0.01, 0.02])).toBeNull();
    expect(computeSharpeRatio([0.01, 0.02], 0.035)).toBeNull();

    const vol = computeAnnualizedVolatility([0.01, -0.005, 0.02, 0.015]);
    const sharpe = computeSharpeRatio([0.01, -0.005, 0.02, 0.015], 0.035);
    expect(vol).not.toBeNull();
    expect(sharpe).not.toBeNull();
  });
});

describe("Financial Engine: Rebalancer", () => {
  const assets: AssetInfo[] = [
    {
      id: "00000000-0000-0000-0000-000000000001",
      symbol: "US_EQ_CORE",
      name: "US Equity",
      assetClass: "EQUITY",
      pricePrecision: 4,
      quantityPrecision: 6,
      isTradable: true,
    },
    {
      id: "00000000-0000-0000-0000-000000000002",
      symbol: "US_GOV_BOND",
      name: "US Bond",
      assetClass: "BOND",
      pricePrecision: 4,
      quantityPrecision: 6,
      isTradable: true,
    },
  ];

  const policy: ClientPolicyData = {
    clientId: "00000000-0000-0000-0000-000000000010",
    permittedAssetClasses: ["EQUITY", "BOND", "CASH_EQUIV"],
    restrictedSymbols: [],
    maxSingleAssetWeight: 0.6,
    maxAssetClassWeight: 0.7,
    maxDrawdownLimit: 0.2,
    liquidityReserveRatio: 0.05,
    rebalanceThreshold: 0.03,
    version: 1,
  };

  it("sizes initial deployment buys without breaching liquidity reserve", () => {
    const res = computeRebalanceProposals(
      {
        portfolioId: "00000000-0000-0000-0000-000000000020",
        clientId: policy.clientId,
        cashBalance: "100000.00",
        totalValue: "100000.00",
        peakValue: "100000.00",
        currentDrawdown: "0.000000",
        positions: [],
      },
      policy,
      assets,
      { US_EQ_CORE: "100.0000", US_GOV_BOND: "100.0000" },
      { US_EQ_CORE: 0.55, US_GOV_BOND: 0.40 },
      DEFAULT_CFG,
    );

    expect(res.rebalanceTriggered).toBe(true);
    expect(res.proposals).toHaveLength(2);

    let totalCost = D(0);
    for (const p of res.proposals) {
      const s = computeTradeSettlement(p.side, p.quantity, p.estimatedPrice, DEFAULT_CFG);
      totalCost = totalCost.plus(s.netCashDelta.abs());
    }
    // At least 5% ($5,000) liquidity reserve remains
    expect(D("100000.00").minus(totalCost).gte("5000.00")).toBe(true);
  });
});
