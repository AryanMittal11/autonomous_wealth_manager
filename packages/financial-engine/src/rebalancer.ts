import type {
  AssetInfo,
  ClientPolicyData,
  PortfolioSnapshot,
  SimulationConfig,
  TradeProposal,
} from "@awm/domain";
import {
  D,
  Decimal,
  ONE,
  ZERO,
  bpsToRate,
  floorQty,
  roundMoney,
} from "@awm/shared";
import { computeExecutionPrice, computeTradeSettlement } from "./execution-math.js";

export interface RebalanceResult {
  rebalanceTriggered: boolean;
  maxDrift: number;
  proposals: TradeProposal[];
}

export function computeRebalanceProposals(
  portfolio: PortfolioSnapshot,
  policy: ClientPolicyData,
  assets: AssetInfo[],
  pricesBySymbol: Record<string, string>,
  targetWeights: Record<string, number>,
  config: SimulationConfig,
): RebalanceResult {
  const nav = D(portfolio.totalValue);
  if (nav.lte(ZERO)) {
    return { rebalanceTriggered: false, maxDrift: 0, proposals: [] };
  }

  const posBySymbol = new Map(portfolio.positions.map((p) => [p.symbol, p]));
  const assetBySymbol = new Map(assets.map((a) => [a.symbol, a]));

  // Compute max drift across all target and held assets
  const allSymbols = new Set<string>([
    ...Object.keys(targetWeights),
    ...portfolio.positions.map((p) => p.symbol),
  ]);

  let maxDrift = 0;
  for (const sym of allSymbols) {
    const currentW = Number(posBySymbol.get(sym)?.weight ?? "0");
    const targetW = targetWeights[sym] ?? 0;
    const drift = Math.abs(currentW - targetW);
    if (drift > maxDrift) maxDrift = drift;
  }

  const isInitialDeployment = portfolio.positions.length === 0;
  if (!isInitialDeployment && maxDrift < policy.rebalanceThreshold) {
    return { rebalanceTriggered: false, maxDrift, proposals: [] };
  }

  const minNotional = Decimal.max(D(config.minFeeUsd).mul(2), D(25));
  const feeRate = bpsToRate(config.feeBps);
  const sellProposals: TradeProposal[] = [];
  const buyCandidates: Array<{
    asset: AssetInfo;
    price: Decimal;
    targetDollars: Decimal;
    deficit: number;
  }> = [];

  let projectedCash = D(portfolio.cashBalance);
  const requiredReserve = roundMoney(nav.mul(D(policy.liquidityReserveRatio)));

  // Current asset-class weights for sell prioritization
  const classWeights: Record<string, number> = {};
  for (const pos of portfolio.positions) {
    classWeights[pos.assetClass] =
      (classWeights[pos.assetClass] ?? 0) + Number(pos.weight);
  }

  // Phase 1: Sells (overweight or non-target positions)
  for (const sym of allSymbols) {
    const asset = assetBySymbol.get(sym);
    const priceStr = pricesBySymbol[sym];
    if (!asset || !asset.isTradable || !priceStr) continue;

    const price = D(priceStr);
    const pos = posBySymbol.get(sym);
    const currentQty = pos ? D(pos.quantity) : ZERO;
    const currentVal = pos ? D(pos.marketValue) : ZERO;
    const targetW = D(targetWeights[sym] ?? 0);
    const targetVal = roundMoney(nav.mul(targetW));
    const deltaVal = targetVal.minus(currentVal);

    if (deltaVal.lt(minNotional.neg()) && currentQty.gt(ZERO)) {
      const execPrice = computeExecutionPrice(price, "SELL", config.slippageBps);
      const rawQty = floorQty(deltaVal.abs().div(execPrice));
      const sellQty = Decimal.min(rawQty, currentQty);
      if (sellQty.gt(ZERO)) {
        const settlement = computeTradeSettlement("SELL", sellQty, price, config);
        if (settlement.grossNotional.gte(minNotional)) {
          projectedCash = projectedCash.plus(settlement.netCashDelta);
          const excess = Math.max(
            0,
            (classWeights[asset.assetClass] ?? 0) - policy.maxAssetClassWeight,
          );
          sellProposals.push({
            clientId: portfolio.clientId,
            portfolioId: portfolio.portfolioId,
            assetId: asset.id,
            symbol: asset.symbol,
            assetClass: asset.assetClass,
            side: "SELL",
            quantity: sellQty.toFixed(6),
            estimatedPrice: price.toFixed(4),
            assetClassWeightExcess: excess,
            rationale: `Rebalance overweight ${asset.symbol} toward target weight ${(
              targetW.toNumber() * 100
            ).toFixed(1)}%`,
          });
        }
      }
    } else if (deltaVal.gt(minNotional)) {
      const currentW = pos ? Number(pos.weight) : 0;
      buyCandidates.push({
        asset,
        price,
        targetDollars: deltaVal,
        deficit: targetW.toNumber() - currentW,
      });
    }
  }

  // Deterministic sell sort: assetClassWeightExcess DESC, symbol ASC
  sellProposals.sort((a, b) => {
    const diff = (b.assetClassWeightExcess ?? 0) - (a.assetClassWeightExcess ?? 0);
    if (Math.abs(diff) > 1e-9) return diff;
    return a.symbol.localeCompare(b.symbol);
  });

  // Deterministic buy sort: targetWeightDeficit DESC, symbol ASC
  buyCandidates.sort((a, b) => {
    const diff = b.deficit - a.deficit;
    if (Math.abs(diff) > 1e-9) return diff;
    return a.asset.symbol.localeCompare(b.asset.symbol);
  });

  // Phase 2: Buys bounded by available investable cash above liquidityReserve
  let investableCash = Decimal.max(ZERO, projectedCash.minus(requiredReserve));
  const buyProposals: TradeProposal[] = [];

  for (const cand of buyCandidates) {
    if (investableCash.lt(minNotional)) break;

    const desiredGross = Decimal.min(cand.targetDollars, investableCash);
    const execPrice = computeExecutionPrice(cand.price, "BUY", config.slippageBps);
    // Reserve fee headroom: qty <= desiredGross / (execPrice * (1 + feeRate))
    const maxQty = floorQty(
      desiredGross.minus(D(config.minFeeUsd)).div(execPrice.mul(ONE.plus(feeRate))),
    );
    if (maxQty.lte(ZERO)) continue;

    const settlement = computeTradeSettlement("BUY", maxQty, cand.price, config);
    const totalCashNeeded = settlement.netCashDelta.abs();

    if (
      settlement.grossNotional.gte(minNotional) &&
      totalCashNeeded.lte(investableCash)
    ) {
      investableCash = investableCash.minus(totalCashNeeded);
      buyProposals.push({
        clientId: portfolio.clientId,
        portfolioId: portfolio.portfolioId,
        assetId: cand.asset.id,
        symbol: cand.asset.symbol,
        assetClass: cand.asset.assetClass,
        side: "BUY",
        quantity: maxQty.toFixed(6),
        estimatedPrice: cand.price.toFixed(4),
        targetWeightDeficit: Number(cand.deficit.toFixed(6)),
        rationale: `Allocate underweight ${cand.asset.symbol} (deficit ${(
          cand.deficit * 100
        ).toFixed(1)}%)`,
      });
    }
  }

  return {
    rebalanceTriggered: sellProposals.length > 0 || buyProposals.length > 0,
    maxDrift: Number(maxDrift.toFixed(6)),
    proposals: [...sellProposals, ...buyProposals],
  };
}
