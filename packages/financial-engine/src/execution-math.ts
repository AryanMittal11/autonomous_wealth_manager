import type { OrderSide, SimulationConfig } from "@awm/domain";
import {
  D,
  Decimal,
  ONE,
  ZERO,
  bpsToRate,
  roundMoney,
  roundPrice,
} from "@awm/shared";

export interface TradeSettlementCalc {
  executionPrice: Decimal;
  grossNotional: Decimal;
  fee: Decimal;
  slippageCost: Decimal;
  netCashDelta: Decimal;
}

export function computeExecutionPrice(
  marketPrice: Decimal.Value,
  side: OrderSide,
  slippageBps: number,
): Decimal {
  const price = D(marketPrice);
  const slipRate = bpsToRate(slippageBps);
  const multiplier = side === "BUY" ? ONE.plus(slipRate) : ONE.minus(slipRate);
  return roundPrice(price.mul(multiplier));
}

export function computeFee(
  grossNotional: Decimal.Value,
  feeBps: number,
  minFeeUsd: number,
): Decimal {
  const notional = D(grossNotional);
  if (notional.lte(ZERO)) return ZERO;
  const pctFee = roundMoney(notional.mul(bpsToRate(feeBps)));
  const minFee = roundMoney(minFeeUsd);
  return Decimal.max(pctFee, minFee);
}

export function computeSlippageCost(
  marketPrice: Decimal.Value,
  executionPrice: Decimal.Value,
  quantity: Decimal.Value,
): Decimal {
  return roundMoney(D(executionPrice).minus(D(marketPrice)).abs().mul(D(quantity)));
}

export function computeTradeSettlement(
  side: OrderSide,
  quantity: Decimal.Value,
  marketPrice: Decimal.Value,
  config: Pick<SimulationConfig, "feeBps" | "minFeeUsd" | "slippageBps">,
): TradeSettlementCalc {
  const qty = D(quantity);
  const mkt = D(marketPrice);
  const executionPrice = computeExecutionPrice(mkt, side, config.slippageBps);
  const grossNotional = roundMoney(qty.mul(executionPrice));
  const fee = computeFee(grossNotional, config.feeBps, config.minFeeUsd);
  const slippageCost = computeSlippageCost(mkt, executionPrice, qty);
  const netCashDelta =
    side === "BUY" ? grossNotional.plus(fee).neg() : grossNotional.minus(fee);

  return {
    executionPrice,
    grossNotional,
    fee,
    slippageCost,
    netCashDelta,
  };
}

export function computeWeightedAvgCostBasis(
  oldQty: Decimal.Value,
  oldAvgCost: Decimal.Value,
  buyQty: Decimal.Value,
  executionPrice: Decimal.Value,
): Decimal {
  const qOld = D(oldQty);
  const qBuy = D(buyQty);
  const totalQty = qOld.plus(qBuy);
  if (totalQty.lte(ZERO)) return ZERO;
  const totalCost = qOld.mul(D(oldAvgCost)).plus(qBuy.mul(D(executionPrice)));
  return roundPrice(totalCost.div(totalQty));
}

export function computeRealizedPnL(
  sellQty: Decimal.Value,
  avgCostBasis: Decimal.Value,
  executionPrice: Decimal.Value,
  fee: Decimal.Value,
): Decimal {
  const grossPnL = D(sellQty).mul(D(executionPrice).minus(D(avgCostBasis)));
  return roundMoney(grossPnL.minus(D(fee)));
}

export function computeMonthlyCashYield(
  cashBalance: Decimal.Value,
  annualCashYield: number,
): Decimal {
  const cash = D(cashBalance);
  if (cash.lte(ZERO) || annualCashYield <= 0) return ZERO;
  return roundMoney(cash.mul(D(annualCashYield)).div(12));
}
