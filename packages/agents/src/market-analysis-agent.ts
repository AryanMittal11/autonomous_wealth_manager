import type {
  IMarketAnalysisAgent,
  MarketAnalysisOutput,
  MarketSnapshot,
} from "@awm/domain";

export class MarketAnalysisAgent implements IMarketAnalysisAgent {
  analyze(snapshot: MarketSnapshot, history: MarketSnapshot[]): MarketAnalysisOutput {
    const prices = Object.values(snapshot.pricesBySymbol).map(Number);
    const returns = Object.values(snapshot.returnsBySymbol).map(Number);
    const dataQualityOk =
      prices.length > 0 &&
      prices.every((p) => Number.isFinite(p) && p > 0) &&
      returns.every((r) => Number.isFinite(r));

    const eqSymbols = ["US_EQ_CORE", "INTL_EQ", "EM_EQ", "TECH_GROWTH"];
    const bondSymbols = ["US_GOV_BOND", "IG_CORP_BOND", "HY_CORP_BOND"];

    const avg = (syms: string[]) => {
      const vals = syms
        .map((s) => Number(snapshot.returnsBySymbol[s] ?? 0))
        .filter((v) => Number.isFinite(v));
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    };

    const equityTrend = Number(avg(eqSymbols).toFixed(6));
    const bondTrend = Number(avg(bondSymbols).toFixed(6));

    const recentVol =
      history.length >= 2
        ? Math.sqrt(
            history
              .slice(-6)
              .reduce((acc, h) => acc + Number(h.benchmarkReturn) ** 2, 0) /
              Math.min(history.length, 6),
          ) * Math.sqrt(12)
        : snapshot.rollingPortfolioVol;

    let tacticalEquityTilt = 0;
    if (snapshot.regime === "DRAWDOWN_STRESS") {
      tacticalEquityTilt = -0.05;
    } else if (snapshot.regime === "ELEVATED_VOL") {
      tacticalEquityTilt = -0.02;
    }

    const reasoning = `Period ${snapshot.periodIndex} regime=${snapshot.regime}; eqAvgRet=${(
      equityTrend * 100
    ).toFixed(2)}%, bondAvgRet=${(bondTrend * 100).toFixed(
      2,
    )}%, tacticalEquityTilt=${(tacticalEquityTilt * 100).toFixed(1)}%`;

    return {
      regime: snapshot.regime,
      equityTrend,
      bondTrend,
      averageVolatility: Number(recentVol.toFixed(6)),
      dataQualityOk,
      reasoning,
      tacticalEquityTilt,
    };
  }
}
