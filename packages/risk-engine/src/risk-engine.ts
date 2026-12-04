import type {
  ClientPolicyData,
  ComplianceReasonCode,
  PortfolioSnapshot,
  RiskDiagnostics,
  RiskGateResult,
  SimulationConfig,
  TradeProposal,
} from "@awm/domain";
import { computeExecutionPrice, computeTradeSettlement } from "@awm/financial-engine";
import { D, Decimal, ONE, ZERO, bpsToRate, floorQty, roundMoney } from "@awm/shared";

const RISK_ON_CLASSES = new Set(["EQUITY", "REAL_ESTATE", "COMMODITY"]);

export function computeRiskDiagnostics(
  portfolio: PortfolioSnapshot,
  policy: ClientPolicyData,
): RiskDiagnostics {
  const nav = D(portfolio.totalValue);
  const cash = D(portfolio.cashBalance);
  const liquidityRatio = nav.gt(ZERO) ? Number(cash.div(nav).toFixed(6)) : 1;
  const currentDrawdown = Number(portfolio.currentDrawdown);

  let hhi = 0;
  let maxSingleAssetWeight = 0;
  const assetClassWeights: Record<string, number> = {};

  for (const pos of portfolio.positions) {
    const w = Number(pos.weight);
    hhi += w * w;
    if (w > maxSingleAssetWeight) maxSingleAssetWeight = w;
    assetClassWeights[pos.assetClass] = Number(
      ((assetClassWeights[pos.assetClass] ?? 0) + w).toFixed(6),
    );
  }

  const maxAssetClassWeight = Object.values(assetClassWeights).reduce(
    (max, w) => Math.max(max, w),
    0,
  );

  const drawdownCircuitBreakerTriggered = currentDrawdown >= policy.maxDrawdownLimit;
  const warnings: string[] = [];

  if (drawdownCircuitBreakerTriggered) {
    warnings.push(
      `Drawdown ${(currentDrawdown * 100).toFixed(2)}% reached limit ${(
        policy.maxDrawdownLimit * 100
      ).toFixed(2)}%`,
    );
  }
  if (liquidityRatio < policy.liquidityReserveRatio) {
    warnings.push(
      `Liquidity ${(liquidityRatio * 100).toFixed(2)}% below reserve ${(
        policy.liquidityReserveRatio * 100
      ).toFixed(2)}%`,
    );
  }
  if (maxSingleAssetWeight > policy.maxSingleAssetWeight) {
    warnings.push(
      `Single asset weight ${(maxSingleAssetWeight * 100).toFixed(2)}% exceeds ${(
        policy.maxSingleAssetWeight * 100
      ).toFixed(2)}%`,
    );
  }
  if (maxAssetClassWeight > policy.maxAssetClassWeight) {
    warnings.push(
      `Asset class weight ${(maxAssetClassWeight * 100).toFixed(2)}% exceeds ${(
        policy.maxAssetClassWeight * 100
      ).toFixed(2)}%`,
    );
  }

  let recommendation: RiskDiagnostics["recommendation"] = "PROCEED";
  if (drawdownCircuitBreakerTriggered) {
    recommendation = "HALT_BUYS";
  } else if (warnings.length > 0) {
    recommendation = "RESIZE";
  }

  return {
    clientId: portfolio.clientId,
    hhiConcentration: Number(hhi.toFixed(6)),
    currentDrawdown,
    liquidityRatio,
    maxSingleAssetWeight,
    maxAssetClassWeight,
    assetClassWeights,
    drawdownCircuitBreakerTriggered,
    recommendation,
    warnings,
  };
}

/**
 * Deterministic hard RiskEngine gate: enforces drawdown circuit breaker and
 * caps/resizes buy orders against single-asset and asset-class risk ceilings.
 */
export function enforceRiskLimits(
  portfolio: PortfolioSnapshot,
  policy: ClientPolicyData,
  proposals: TradeProposal[],
  config: SimulationConfig,
): RiskGateResult {
  const diagnostics = computeRiskDiagnostics(portfolio, policy);
  const nav = D(portfolio.totalValue);
  const approvedProposals: TradeProposal[] = [];
  const blockedProposals: RiskGateResult["blockedProposals"] = [];
  let resizedCount = 0;

  const posMap = new Map(portfolio.positions.map((p) => [p.symbol, D(p.marketValue)]));
  const classValMap = new Map<string, Decimal>();
  for (const p of portfolio.positions) {
    classValMap.set(
      p.assetClass,
      (classValMap.get(p.assetClass) ?? ZERO).plus(D(p.marketValue)),
    );
  }

  const feeRate = bpsToRate(config.feeBps);
  const minNotional = Decimal.max(D(config.minFeeUsd).mul(2), D(25));

  for (const prop of proposals) {
    if (prop.side === "SELL") {
      // Sells reduce risk/exposure; pass through to ComplianceEngine
      approvedProposals.push(prop);
      const curVal = posMap.get(prop.symbol) ?? ZERO;
      const sellVal = roundMoney(D(prop.quantity).mul(D(prop.estimatedPrice)));
      posMap.set(prop.symbol, Decimal.max(ZERO, curVal.minus(sellVal)));
      classValMap.set(
        prop.assetClass,
        Decimal.max(ZERO, (classValMap.get(prop.assetClass) ?? ZERO).minus(sellVal)),
      );
      continue;
    }

    // Drawdown circuit breaker halts new risk-on buys
    if (
      diagnostics.drawdownCircuitBreakerTriggered &&
      RISK_ON_CLASSES.has(prop.assetClass)
    ) {
      blockedProposals.push({
        proposal: prop,
        reasonCodes: ["RISK_DRAWDOWN_CIRCUIT_BREAKER"],
        explanation: `Blocked risk-on BUY for ${prop.symbol}: drawdown circuit breaker triggered`,
      });
      continue;
    }

    const curAssetVal = posMap.get(prop.symbol) ?? ZERO;
    const curClassVal = classValMap.get(prop.assetClass) ?? ZERO;
    const maxAssetDollars = roundMoney(nav.mul(D(policy.maxSingleAssetWeight)));
    const maxClassDollars = roundMoney(nav.mul(D(policy.maxAssetClassWeight)));

    const assetHeadroom = Decimal.max(ZERO, maxAssetDollars.minus(curAssetVal));
    const classHeadroom = Decimal.max(ZERO, maxClassDollars.minus(curClassVal));
    const maxBuyDollars = Decimal.min(assetHeadroom, classHeadroom);

    const execPrice = computeExecutionPrice(
      prop.estimatedPrice,
      "BUY",
      config.slippageBps,
    );
    const requestedGross = roundMoney(D(prop.quantity).mul(execPrice));

    if (maxBuyDollars.lt(minNotional)) {
      const reasons: ComplianceReasonCode[] = [];
      if (assetHeadroom.lt(minNotional)) reasons.push("SINGLE_ASSET_LIMIT_BREACH");
      if (classHeadroom.lt(minNotional)) reasons.push("ASSET_CLASS_LIMIT_BREACH");
      blockedProposals.push({
        proposal: prop,
        reasonCodes: reasons.length > 0 ? reasons : ["SINGLE_ASSET_LIMIT_BREACH"],
        explanation: `Blocked BUY for ${prop.symbol}: zero risk headroom under policy limits`,
      });
      continue;
    }

    if (requestedGross.gt(maxBuyDollars)) {
      const resizedQty = floorQty(
        maxBuyDollars.div(execPrice.mul(ONE.plus(feeRate))),
      );
      const settlement = computeTradeSettlement(
        "BUY",
        resizedQty,
        prop.estimatedPrice,
        config,
      );
      if (resizedQty.lte(ZERO) || settlement.grossNotional.lt(minNotional)) {
        blockedProposals.push({
          proposal: prop,
          reasonCodes: ["SINGLE_ASSET_LIMIT_BREACH"],
          explanation: `Blocked BUY for ${prop.symbol}: resized quantity below minimum notional`,
        });
        continue;
      }

      resizedCount += 1;
      approvedProposals.push({
        ...prop,
        quantity: resizedQty.toFixed(6),
        rationale: `${prop.rationale} [RISK_RESIZED from ${prop.quantity}]`,
      });
      posMap.set(prop.symbol, curAssetVal.plus(settlement.grossNotional));
      classValMap.set(prop.assetClass, curClassVal.plus(settlement.grossNotional));
    } else {
      approvedProposals.push(prop);
      posMap.set(prop.symbol, curAssetVal.plus(requestedGross));
      classValMap.set(prop.assetClass, curClassVal.plus(requestedGross));
    }
  }

  return {
    diagnostics,
    approvedProposals,
    blockedProposals,
    resizedCount,
  };
}
