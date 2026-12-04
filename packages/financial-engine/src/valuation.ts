import type { AssetClass, PortfolioSnapshot, PositionSnapshot } from "@awm/domain";
import { D, Decimal, ZERO, roundMoney, roundWeight } from "@awm/shared";

export interface RawPositionInput {
  assetId: string;
  symbol: string;
  assetClass: AssetClass;
  quantity: Decimal.Value;
  avgCostBasis: Decimal.Value;
}

export interface ValuationResult {
  snapshot: PortfolioSnapshot;
  positionsMarketValue: Decimal;
  assetWeights: Record<string, number>;
  assetClassWeights: Record<string, number>;
  hhiConcentration: number;
}

export function valuatePortfolio(
  portfolioId: string,
  clientId: string,
  cashBalance: Decimal.Value,
  positions: RawPositionInput[],
  pricesBySymbol: Record<string, Decimal.Value>,
  previousPeakValue: Decimal.Value,
): ValuationResult {
  const cash = roundMoney(cashBalance);
  let positionsMarketValue = ZERO;

  const valuedPositions = positions
    .filter((p) => D(p.quantity).gt(ZERO))
    .map((p) => {
      const mktPrice = D(pricesBySymbol[p.symbol] ?? p.avgCostBasis);
      const qty = D(p.quantity);
      const mktVal = roundMoney(qty.mul(mktPrice));
      positionsMarketValue = positionsMarketValue.plus(mktVal);
      return {
        ...p,
        marketPrice: mktPrice.toFixed(4),
        marketValue: mktVal,
      };
    });

  const totalValue = roundMoney(cash.plus(positionsMarketValue));
  const peakValue = Decimal.max(roundMoney(previousPeakValue), totalValue);
  const currentDrawdown = peakValue.gt(ZERO)
    ? roundWeight(peakValue.minus(totalValue).div(peakValue))
    : ZERO;

  const assetWeights: Record<string, number> = {};
  const assetClassWeights: Record<string, number> = {};
  let hhi = ZERO;

  const positionSnapshots: PositionSnapshot[] = valuedPositions.map((p) => {
    const weightDec = totalValue.gt(ZERO)
      ? roundWeight(p.marketValue.div(totalValue))
      : ZERO;
    const weightNum = weightDec.toNumber();
    assetWeights[p.symbol] = weightNum;
    assetClassWeights[p.assetClass] = Number(
      ((assetClassWeights[p.assetClass] ?? 0) + weightNum).toFixed(6),
    );
    hhi = hhi.plus(weightDec.pow(2));

    return {
      assetId: p.assetId,
      symbol: p.symbol,
      assetClass: p.assetClass,
      quantity: D(p.quantity).toFixed(6),
      avgCostBasis: D(p.avgCostBasis).toFixed(4),
      marketPrice: p.marketPrice,
      marketValue: p.marketValue.toFixed(2),
      weight: weightDec.toFixed(6),
    };
  });

  if (totalValue.gt(ZERO)) {
    const cashWeight = roundWeight(cash.div(totalValue)).toNumber();
    assetClassWeights.CASH = cashWeight;
  }

  return {
    snapshot: {
      portfolioId,
      clientId,
      cashBalance: cash.toFixed(2),
      totalValue: totalValue.toFixed(2),
      peakValue: peakValue.toFixed(2),
      currentDrawdown: currentDrawdown.toFixed(6),
      positions: positionSnapshots,
    },
    positionsMarketValue,
    assetWeights,
    assetClassWeights,
    hhiConcentration: roundWeight(hhi).toNumber(),
  };
}
