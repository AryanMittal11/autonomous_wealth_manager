import type {
  AssetInfo,
  BatchComplianceResult,
  ClientPolicyData,
  ComplianceReasonCode,
  PortfolioSnapshot,
  SimulationConfig,
  TradeProposal,
} from "@awm/domain";
import { computeTradeSettlement } from "@awm/financial-engine";
import { D, Decimal, ZERO, roundMoney } from "@awm/shared";

interface ProjectedState {
  cash: Decimal;
  nav: Decimal;
  assetValues: Map<string, Decimal>;
  assetClassValues: Map<string, Decimal>;
  assetWeights: Record<string, number>;
  assetClassWeights: Record<string, number>;
  breaches: Array<{
    code: ComplianceReasonCode;
    symbol?: string;
    assetClass?: string;
    detail: string;
  }>;
}

function projectBatchPortfolio(
  portfolio: PortfolioSnapshot,
  assetsBySymbol: Map<string, AssetInfo>,
  sells: TradeProposal[],
  buys: TradeProposal[],
  policy: ClientPolicyData,
  config: SimulationConfig,
): ProjectedState {
  let cash = D(portfolio.cashBalance);
  const qtyMap = new Map<string, Decimal>();
  const priceMap = new Map<string, Decimal>();
  const classMap = new Map<string, AssetInfo["assetClass"]>();

  for (const pos of portfolio.positions) {
    qtyMap.set(pos.symbol, D(pos.quantity));
    priceMap.set(pos.symbol, D(pos.marketPrice));
    classMap.set(pos.symbol, pos.assetClass);
  }

  for (const order of [...sells, ...buys]) {
    const asset = assetsBySymbol.get(order.symbol);
    if (asset) classMap.set(order.symbol, asset.assetClass);
    if (!priceMap.has(order.symbol)) {
      priceMap.set(order.symbol, D(order.estimatedPrice));
    }
    const settlement = computeTradeSettlement(
      order.side,
      order.quantity,
      order.estimatedPrice,
      config,
    );
    cash = cash.plus(settlement.netCashDelta);
    const prevQty = qtyMap.get(order.symbol) ?? ZERO;
    qtyMap.set(
      order.symbol,
      order.side === "BUY"
        ? prevQty.plus(D(order.quantity))
        : prevQty.minus(D(order.quantity)),
    );
  }

  let positionsVal = ZERO;
  const assetValues = new Map<string, Decimal>();
  const assetClassValues = new Map<string, Decimal>();

  for (const [sym, qty] of qtyMap.entries()) {
    if (qty.lte(ZERO)) continue;
    const price = priceMap.get(sym) ?? ZERO;
    const val = roundMoney(qty.mul(price));
    assetValues.set(sym, val);
    positionsVal = positionsVal.plus(val);
    const cls = classMap.get(sym);
    if (cls) {
      assetClassValues.set(cls, (assetClassValues.get(cls) ?? ZERO).plus(val));
    }
  }

  const nav = roundMoney(cash.plus(positionsVal));
  const assetWeights: Record<string, number> = {};
  const assetClassWeights: Record<string, number> = {};
  const breaches: ProjectedState["breaches"] = [];

  if (cash.lt(ZERO)) {
    breaches.push({
      code: "BATCH_INSUFFICIENT_CASH",
      detail: `Post-batch cash ${cash.toFixed(2)} is negative`,
    });
  } else if (nav.gt(ZERO)) {
    const requiredCash = roundMoney(nav.mul(D(policy.liquidityReserveRatio)));
    // Allow 1 cent rounding tolerance
    if (cash.plus(D("0.01")).lt(requiredCash)) {
      breaches.push({
        code: "BATCH_LIQUIDITY_BREACH",
        detail: `Post-batch cash ${cash.toFixed(2)} below reserve ${requiredCash.toFixed(2)}`,
      });
    }
  }

  if (nav.gt(ZERO)) {
    for (const [sym, val] of assetValues.entries()) {
      const w = Number(val.div(nav).toFixed(6));
      assetWeights[sym] = w;
      if (w > policy.maxSingleAssetWeight + 1e-6) {
        breaches.push({
          code: "BATCH_SINGLE_ASSET_LIMIT",
          symbol: sym,
          detail: `Post-batch ${sym} weight ${(w * 100).toFixed(2)}% > ${(
            policy.maxSingleAssetWeight * 100
          ).toFixed(2)}%`,
        });
      }
    }
    for (const [cls, val] of assetClassValues.entries()) {
      const w = Number(val.div(nav).toFixed(6));
      assetClassWeights[cls] = w;
      if (w > policy.maxAssetClassWeight + 1e-6) {
        breaches.push({
          code: "BATCH_ASSET_CLASS_LIMIT",
          assetClass: cls,
          detail: `Post-batch ${cls} weight ${(w * 100).toFixed(2)}% > ${(
            policy.maxAssetClassWeight * 100
          ).toFixed(2)}%`,
        });
      }
    }
  }

  return {
    cash,
    nav,
    assetValues,
    assetClassValues,
    assetWeights,
    assetClassWeights,
    breaches,
  };
}

/**
 * Deterministic final-authority Compliance Engine.
 * Evaluates per-order policy rules AND the complete post-batch portfolio state.
 * Never mutates portfolio state.
 */
export function validateBatch(
  portfolio: PortfolioSnapshot,
  policy: ClientPolicyData,
  assets: AssetInfo[],
  proposals: TradeProposal[],
  config: SimulationConfig,
): BatchComplianceResult {
  const assetsBySymbol = new Map(assets.map((a) => [a.symbol, a]));
  const remainingPosQty = new Map(
    portfolio.positions.map((p) => [p.symbol, D(p.quantity)]),
  );

  const rejectedOrders: BatchComplianceResult["rejectedOrders"] = [];

  // 1. Deterministic prioritization: SELLs first, then BUYs
  const rawSells = proposals
    .filter((p) => p.side === "SELL")
    .sort((a, b) => {
      const diff = (b.assetClassWeightExcess ?? 0) - (a.assetClassWeightExcess ?? 0);
      if (Math.abs(diff) > 1e-9) return diff;
      return a.symbol.localeCompare(b.symbol);
    });

  const rawBuys = proposals
    .filter((p) => p.side === "BUY")
    .sort((a, b) => {
      const diff = (b.targetWeightDeficit ?? 0) - (a.targetWeightDeficit ?? 0);
      if (Math.abs(diff) > 1e-9) return diff;
      return a.symbol.localeCompare(b.symbol);
    });

  const minNotional = Decimal.max(D(config.minFeeUsd).mul(2), D(1));

  const checkSingleOrder = (prop: TradeProposal): ComplianceReasonCode[] => {
    const reasons: ComplianceReasonCode[] = [];

    if (
      prop.clientId !== portfolio.clientId ||
      prop.portfolioId !== portfolio.portfolioId
    ) {
      reasons.push("CLIENT_ISOLATION_BREACH");
    }

    const asset = assetsBySymbol.get(prop.symbol);
    if (!asset || !asset.isTradable) {
      reasons.push("ASSET_NOT_TRADABLE");
    } else {
      if (policy.restrictedSymbols.includes(asset.symbol)) {
        reasons.push("RESTRICTED_SYMBOL");
      }
      if (!policy.permittedAssetClasses.includes(asset.assetClass)) {
        reasons.push("UNPERMITTED_ASSET_CLASS");
      }
    }

    let qty: Decimal;
    let estPrice: Decimal;
    try {
      qty = D(prop.quantity);
      estPrice = D(prop.estimatedPrice);
    } catch {
      reasons.push("INVALID_QUANTITY");
      return reasons;
    }

    if (!qty.isFinite() || qty.lte(ZERO) || !estPrice.isFinite() || estPrice.lte(ZERO)) {
      reasons.push("INVALID_QUANTITY");
      return reasons;
    }

    const settlement = computeTradeSettlement(prop.side, qty, estPrice, config);
    if (settlement.grossNotional.lt(minNotional)) {
      reasons.push("DUST_ORDER_NOTIONAL");
    }
    if (prop.side === "SELL" && settlement.netCashDelta.lte(ZERO)) {
      reasons.push("DUST_ORDER_NOTIONAL");
    }

    if (prop.side === "SELL") {
      const avail = remainingPosQty.get(prop.symbol) ?? ZERO;
      if (qty.gt(avail)) {
        reasons.push("INSUFFICIENT_POSITION");
      }
    }

    return reasons;
  };

  // 2. Per-order hard pre-checks
  const survivingSells: TradeProposal[] = [];
  for (const sell of rawSells) {
    const reasons = checkSingleOrder(sell);
    if (reasons.length > 0) {
      rejectedOrders.push({
        proposal: sell,
        reasonCodes: reasons,
        explanation: `Rejected SELL ${sell.symbol}: ${reasons.join(", ")}`,
      });
    } else {
      survivingSells.push(sell);
      const avail = remainingPosQty.get(sell.symbol) ?? ZERO;
      remainingPosQty.set(sell.symbol, avail.minus(D(sell.quantity)));
    }
  }

  let survivingBuys: TradeProposal[] = [];
  for (const buy of rawBuys) {
    const reasons = checkSingleOrder(buy);
    if (reasons.length > 0) {
      rejectedOrders.push({
        proposal: buy,
        reasonCodes: reasons,
        explanation: `Rejected BUY ${buy.symbol}: ${reasons.join(", ")}`,
      });
    } else {
      survivingBuys.push(buy);
    }
  }

  // 3. Batch-level post-trade state evaluation with deterministic reverse-priority rejection
  let projected = projectBatchPortfolio(
    portfolio,
    assetsBySymbol,
    survivingSells,
    survivingBuys,
    policy,
    config,
  );

  while (projected.breaches.length > 0 && survivingBuys.length > 0) {
    // Find lowest-priority BUY order contributing to a breach (or last BUY for cash/liquidity)
    let dropIndex = survivingBuys.length - 1;
    const assetBreach = projected.breaches.find((b) => b.symbol);
    const classBreach = projected.breaches.find((b) => b.assetClass);

    if (assetBreach?.symbol) {
      for (let i = survivingBuys.length - 1; i >= 0; i--) {
        if (survivingBuys[i]!.symbol === assetBreach.symbol) {
          dropIndex = i;
          break;
        }
      }
    } else if (classBreach?.assetClass) {
      for (let i = survivingBuys.length - 1; i >= 0; i--) {
        if (survivingBuys[i]!.assetClass === classBreach.assetClass) {
          dropIndex = i;
          break;
        }
      }
    }

    const [dropped] = survivingBuys.splice(dropIndex, 1);
    if (dropped) {
      const codes = Array.from(new Set(projected.breaches.map((b) => b.code)));
      rejectedOrders.push({
        proposal: dropped,
        reasonCodes: codes,
        explanation: `Batch compliance rejected BUY ${dropped.symbol}: ${projected.breaches
          .map((b) => b.detail)
          .join("; ")}`,
      });
    }

    projected = projectBatchPortfolio(
      portfolio,
      assetsBySymbol,
      survivingSells,
      survivingBuys,
      policy,
      config,
    );
  }

  // Note: survivingSells are always executed before survivingBuys
  const approvedOrders = [...survivingSells, ...survivingBuys].map((proposal) => ({
    proposal,
    side: proposal.side,
    reasonCodes: ["APPROVED"] as ComplianceReasonCode[],
  }));

  return {
    approvedOrders,
    rejectedOrders,
    projectedCash: projected.cash.toFixed(2),
    projectedNav: projected.nav.toFixed(2),
    projectedAssetWeights: projected.assetWeights,
    projectedAssetClassWeights: projected.assetClassWeights,
  };
}
