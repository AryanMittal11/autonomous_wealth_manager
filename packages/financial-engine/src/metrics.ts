import { D, Decimal, ZERO, roundWeight } from "@awm/shared";

export function computePeriodReturn(
  navCurrent: Decimal.Value,
  navPrevious: Decimal.Value,
): Decimal {
  const prev = D(navPrevious);
  if (prev.lte(ZERO)) return ZERO;
  return roundWeight(D(navCurrent).minus(prev).div(prev));
}

export function computeCumulativeReturn(
  navCurrent: Decimal.Value,
  startingCapital: Decimal.Value,
): Decimal {
  const start = D(startingCapital);
  if (start.lte(ZERO)) return ZERO;
  return roundWeight(D(navCurrent).minus(start).div(start));
}

export function computeMaxDrawdown(navSeries: Decimal.Value[]): Decimal {
  if (navSeries.length === 0) return ZERO;
  let peak = ZERO;
  let maxDd = ZERO;

  for (const val of navSeries) {
    const nav = D(val);
    if (nav.gt(peak)) {
      peak = nav;
    }
    if (peak.gt(ZERO)) {
      const dd = peak.minus(nav).div(peak);
      if (dd.gt(maxDd)) {
        maxDd = dd;
      }
    }
  }
  return roundWeight(maxDd);
}

export function computeAnnualizedVolatility(periodReturns: number[]): number | null {
  const n = periodReturns.length;
  if (n < 3) return null;
  const mean = periodReturns.reduce((acc, r) => acc + r, 0) / n;
  const variance =
    periodReturns.reduce((acc, r) => acc + (r - mean) ** 2, 0) / (n - 1);
  return Number((Math.sqrt(variance) * Math.sqrt(12)).toFixed(6));
}

export function computeSharpeRatio(
  periodReturns: number[],
  annualRiskFreeRate: number,
): number | null {
  const vol = computeAnnualizedVolatility(periodReturns);
  if (vol === null || vol <= 1e-9) return null;
  const meanMonthly =
    periodReturns.reduce((acc, r) => acc + r, 0) / periodReturns.length;
  const annualizedReturn = meanMonthly * 12;
  return Number(((annualizedReturn - annualRiskFreeRate) / vol).toFixed(4));
}
