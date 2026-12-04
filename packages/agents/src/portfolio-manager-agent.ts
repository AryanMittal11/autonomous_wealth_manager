import type {
  AssetClass,
  AssetInfo,
  ClientPolicyData,
  IPortfolioManagerAgent,
  MarketAnalysisOutput,
  MarketSnapshot,
  PortfolioManagerOutput,
  PortfolioSnapshot,
  RiskProfile,
  SimulationConfig,
} from "@awm/domain";
import { computeRebalanceProposals } from "@awm/financial-engine";

const BASE_CLASS_WEIGHTS: Record<RiskProfile, Record<AssetClass, number>> = {
  CONSERVATIVE: {
    EQUITY: 0.2,
    BOND: 0.55,
    COMMODITY: 0.0,
    REAL_ESTATE: 0.0,
    CASH_EQUIV: 0.25,
  },
  MODERATE: {
    EQUITY: 0.4,
    BOND: 0.42,
    COMMODITY: 0.05,
    REAL_ESTATE: 0.0,
    CASH_EQUIV: 0.13,
  },
  BALANCED: {
    EQUITY: 0.55,
    BOND: 0.28,
    COMMODITY: 0.06,
    REAL_ESTATE: 0.06,
    CASH_EQUIV: 0.05,
  },
  GROWTH: {
    EQUITY: 0.7,
    BOND: 0.15,
    COMMODITY: 0.05,
    REAL_ESTATE: 0.07,
    CASH_EQUIV: 0.03,
  },
  AGGRESSIVE: {
    EQUITY: 0.82,
    BOND: 0.05,
    COMMODITY: 0.05,
    REAL_ESTATE: 0.06,
    CASH_EQUIV: 0.02,
  },
};

export class PortfolioManagerAgent implements IPortfolioManagerAgent {
  constructor(private readonly riskProfile: RiskProfile) {}

  propose(
    portfolio: PortfolioSnapshot,
    policy: ClientPolicyData,
    assets: AssetInfo[],
    market: MarketSnapshot,
    analysis: MarketAnalysisOutput,
    config: SimulationConfig,
  ): PortfolioManagerOutput {
    const base = { ...BASE_CLASS_WEIGHTS[this.riskProfile] };

    // Apply tactical equity tilt from MarketAnalysisAgent, shifting into BOND/CASH_EQUIV
    const tilt = analysis.tacticalEquityTilt;
    if (tilt < 0) {
      const shift = Math.min(base.EQUITY, Math.abs(tilt));
      base.EQUITY = Number((base.EQUITY - shift).toFixed(6));
      base.BOND = Number((base.BOND + shift * 0.6).toFixed(6));
      base.CASH_EQUIV = Number((base.CASH_EQUIV + shift * 0.4).toFixed(6));
    }

    const investableTotal = Math.max(0, 1 - policy.liquidityReserveRatio);
    const eligibleAssets = assets.filter(
      (a) =>
        a.isTradable &&
        policy.permittedAssetClasses.includes(a.assetClass) &&
        !policy.restrictedSymbols.includes(a.symbol),
    );

    // Group eligible assets by asset class
    const byClass = new Map<AssetClass, AssetInfo[]>();
    for (const a of eligibleAssets) {
      const list = byClass.get(a.assetClass) ?? [];
      list.push(a);
      byClass.set(a.assetClass, list);
    }

    // Filter out classes with no eligible assets and renormalize class weights
    const activeClassWeights: Partial<Record<AssetClass, number>> = {};
    let activeSum = 0;
    for (const [cls, w] of Object.entries(base) as Array<[AssetClass, number]>) {
      if ((byClass.get(cls)?.length ?? 0) > 0 && w > 0) {
        const capped = Math.min(w * investableTotal, policy.maxAssetClassWeight);
        activeClassWeights[cls] = capped;
        activeSum += capped;
      }
    }

    const targetWeights: Record<string, number> = {};
    if (activeSum > 0) {
      for (const [cls, clsWeight] of Object.entries(activeClassWeights) as Array<
        [AssetClass, number]
      >) {
        const classAssets = byClass.get(cls) ?? [];
        const normalizedClsWeight = (clsWeight / activeSum) * investableTotal;
        const cappedClsWeight = Math.min(normalizedClsWeight, policy.maxAssetClassWeight);
        const perAsset = Math.min(
          cappedClsWeight / classAssets.length,
          policy.maxSingleAssetWeight,
        );
        for (const a of classAssets) {
          targetWeights[a.symbol] = Number(perAsset.toFixed(6));
        }
      }
    }

    const rebalance = computeRebalanceProposals(
      portfolio,
      policy,
      assets,
      market.pricesBySymbol,
      targetWeights,
      config,
    );

    const reasoning = rebalance.rebalanceTriggered
      ? `Max drift ${(rebalance.maxDrift * 100).toFixed(2)}% >= threshold ${(
          policy.rebalanceThreshold * 100
        ).toFixed(2)}%; proposed ${rebalance.proposals.length} orders for ${this.riskProfile} profile`
      : `Max drift ${(rebalance.maxDrift * 100).toFixed(2)}% within threshold ${(
          policy.rebalanceThreshold * 100
        ).toFixed(2)}%; holding current allocation`;

    return {
      targetWeights,
      proposals: rebalance.proposals,
      rebalanceTriggered: rebalance.rebalanceTriggered,
      reasoning,
    };
  }
}
