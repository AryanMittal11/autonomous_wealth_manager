import type {
  MarketRegime,
  PeriodMarketData,
  SimulationConfig,
} from "@awm/domain";
import { D, ONE, SeededRandom, roundPrice } from "@awm/shared";

export interface MarketAssetInput {
  symbol: string;
  initialPrice: string;
  annualizedReturn: string;
  annualizedVolTarget: string;
  equityBeta: string;
  rateBeta: string;
}

/**
 * Generates deterministic monthly market prices and returns for all configured assets
 * using a 2-factor model (equity factor + rate factor + idiosyncratic noise) and a
 * configurable mid-horizon stress window.
 */
export function generateMarketSeries(
  assets: readonly MarketAssetInput[],
  config: SimulationConfig,
): PeriodMarketData[] {
  const rng = new SeededRandom(config.seed);
  const currentPrices = new Map<string, string>(
    assets.map((a) => [a.symbol, a.initialPrice]),
  );
  const periods: PeriodMarketData[] = [];

  for (let p = 1; p <= config.totalPeriods; p++) {
    const inStress =
      p >= config.stressStartPeriod && p <= config.stressEndPeriod;
    const eqFactorShock = rng.nextNormal();
    const rateFactorShock = rng.nextNormal();

    const equityStressDrift = inStress ? -0.045 : 0;
    const volMultiplier = inStress ? 1.8 : 1.0;

    const assetOutputs: PeriodMarketData["assets"] = [];
    const returnsBySymbol: Record<string, number> = {};

    for (const asset of assets) {
      const muMonthly = Number(asset.annualizedReturn) / 12;
      const sigmaMonthly =
        (Number(asset.annualizedVolTarget) / Math.sqrt(12)) * volMultiplier;
      const eqBeta = Number(asset.equityBeta);
      const rateBeta = Number(asset.rateBeta);
      const idioShock = rng.nextNormal();

      // Combine systematic factors + idiosyncratic component
      const factorMix =
        0.65 * eqBeta * eqFactorShock +
        0.25 * rateBeta * rateFactorShock +
        0.55 * idioShock;

      const rawReturn =
        muMonthly +
        (eqBeta > 0.3 ? equityStressDrift * eqBeta : 0) +
        sigmaMonthly * factorMix;

      // Clamp extreme single-month move to [-0.35, +0.35] for numerical stability
      const clampedReturn = Math.max(-0.35, Math.min(0.35, rawReturn));
      const prevPrice = D(currentPrices.get(asset.symbol) ?? asset.initialPrice);
      const nextPrice = roundPrice(prevPrice.mul(ONE.plus(D(clampedReturn))));
      const safePrice = nextPrice.lt(D("0.01")) ? D("0.0100") : nextPrice;

      currentPrices.set(asset.symbol, safePrice.toFixed(4));
      returnsBySymbol[asset.symbol] = clampedReturn;

      assetOutputs.push({
        symbol: asset.symbol,
        price: safePrice.toFixed(4),
        monthlyReturn: clampedReturn.toFixed(8),
      });
    }

    // 60/40 Benchmark return (US_EQ_CORE + US_GOV_BOND)
    const eqRet = returnsBySymbol["US_EQ_CORE"] ?? 0;
    const bondRet = returnsBySymbol["US_GOV_BOND"] ?? 0;
    const benchmarkReturn = 0.6 * eqRet + 0.4 * bondRet;

    let regime: MarketRegime = "NORMAL";
    if (inStress || eqRet <= -0.04) {
      regime = "DRAWDOWN_STRESS";
    } else if (Math.abs(eqFactorShock) > 1.5) {
      regime = "ELEVATED_VOL";
    }

    periods.push({
      periodIndex: p,
      regime,
      benchmarkReturn: benchmarkReturn.toFixed(8),
      assets: assetOutputs,
    });
  }

  return periods;
}
