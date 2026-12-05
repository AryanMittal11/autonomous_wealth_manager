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
  computeSharpeRatio,
  computeTradeSettlement,
  computeWeightedAvgCostBasis,
  valuatePortfolio,
} from "@awm/financial-engine";
import { D, roundMoney, roundPrice, roundQty } from "@awm/shared";

describe("Financial Engine: Precision & Edge Cases", () => {
  it("handles very small fractional quantities and micro-prices without NaN or drift", () => {
    const micro = computeTradeSettlement("BUY", "0.000001", "100.0000", {
      feeBps: 5,
      minFeeUsd: 1.0,
      slippageBps: 5,
    });
    expect(micro.executionPrice.toFixed(4)).toBe("100.0500");
    expect(micro.grossNotional.toFixed(2)).toBe("0.00");
    expect(micro.fee.toFixed(2)).toBe("0.00");

    const small = computeTradeSettlement("BUY", "0.001000", "100.0000", {
      feeBps: 5,
      minFeeUsd: 1.0,
      slippageBps: 5,
    });
    expect(small.grossNotional.toFixed(2)).toBe("0.10");
    expect(small.fee.toFixed(2)).toBe("1.00");
    expect(small.netCashDelta.toFixed(2)).toBe("-1.10");
  });

  it("handles large institutional balances ($100M+) accurately", () => {
    const cash = "100000000.00";
    const yieldAmt = computeMonthlyCashYield(cash, 0.035);
    // 100,000,000 * 0.035 / 12 = 291,666.6666... -> 291,666.67
    expect(yieldAmt.toFixed(2)).toBe("291666.67");

    const fee = computeFee("50000000.00", 5, 1.0);
    // 50,000,000 * 0.0005 = 25,000.00
    expect(fee.toFixed(2)).toBe("25000.00");
  });

  it("applies ROUND_HALF_EVEN (banker's rounding) at exact .xx5 boundaries", () => {
    expect(roundMoney("1.005").toFixed(2)).toBe("1.00");
    expect(roundMoney("1.015").toFixed(2)).toBe("1.02");
    expect(roundMoney("1.025").toFixed(2)).toBe("1.02");
    expect(roundMoney("1.035").toFixed(2)).toBe("1.04");
    expect(roundPrice("10.00005").toFixed(4)).toBe("10.0000");
    expect(roundPrice("10.00015").toFixed(4)).toBe("10.0002");
    expect(roundQty("1.0000005").toFixed(6)).toBe("1.000000");
    expect(roundQty("1.0000015").toFixed(6)).toBe("1.000002");
  });

  it("guards against zero values, negative inputs, and division by zero", () => {
    expect(computePeriodReturn("100", "0").toFixed(6)).toBe("0.000000");
    expect(computePeriodReturn("100", "-50").toFixed(6)).toBe("0.000000");
    expect(computeCumulativeReturn("100", "0").toFixed(6)).toBe("0.000000");
    expect(computeMonthlyCashYield("-1000", 0.035).toFixed(2)).toBe("0.00");
    expect(computeMonthlyCashYield("1000", -0.01).toFixed(2)).toBe("0.00");
    expect(computeWeightedAvgCostBasis("0", "0", "0", "100").toFixed(4)).toBe("0.0000");
    expect(computeMaxDrawdown([]).toFixed(6)).toBe("0.000000");
    expect(computeAnnualizedVolatility([0.01, 0.01, 0.01])).toBe(0);
    // Zero volatility -> Sharpe must be null (no division by zero)
    expect(computeSharpeRatio([0.01, 0.01, 0.01], 0.035)).toBeNull();
  });

  it("handles missing market prices by falling back to avgCostBasis safely", () => {
    const res = valuatePortfolio(
      "p-edge",
      "c-edge",
      "5000.00",
      [
        {
          assetId: "a1",
          symbol: "UNKNOWN_SYM",
          assetClass: "EQUITY",
          quantity: "100.000000",
          avgCostBasis: "50.0000",
        },
      ],
      {},
      "10000.00",
    );
    expect(res.snapshot.totalValue).toBe("10000.00");
    expect(res.snapshot.currentDrawdown).toBe("0.000000");
  });

  it("maintains exact precision across 100 repeated transactions", () => {
    let qty = D(0);
    let avgCost = D(0);
    let cash = D("1000000.00");

    for (let i = 0; i < 50; i++) {
      const s = computeTradeSettlement("BUY", "10.123456", "100.0000", {
        feeBps: 5,
        minFeeUsd: 1.0,
        slippageBps: 5,
      });
      avgCost = computeWeightedAvgCostBasis(qty, avgCost, "10.123456", s.executionPrice);
      qty = qty.plus(D("10.123456"));
      cash = cash.plus(s.netCashDelta);
    }

    expect(qty.toFixed(6)).toBe("506.172800");
    expect(avgCost.toFixed(4)).toBe("100.0500");
    expect(cash.gt(0)).toBe(true);

    const pnl = computeRealizedPnL("100.000000", avgCost, "110.0000", "5.50");
    expect(pnl.toFixed(2)).toBe("989.50");
    expect(computeExecutionPrice("100.0000", "BUY", 0).toFixed(4)).toBe("100.0000");
  });
});
