import { Decimal } from "decimal.js";

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_EVEN,
});

export { Decimal };
export type DecimalInput = Decimal.Value;

export const ZERO = new Decimal(0);
export const ONE = new Decimal(1);
export const HUNDRED = new Decimal(100);
export const BPS_DIVISOR = new Decimal(10000);

export const MONEY_SCALE = 2;
export const PRICE_SCALE = 4;
export const QUANTITY_SCALE = 6;
export const WEIGHT_SCALE = 6;

export function D(value: DecimalInput): Decimal {
  return new Decimal(value);
}

/**
 * Round monetary values (cash, notional, fees, market value) to 2 decimal places using ROUND_HALF_EVEN.
 */
export function roundMoney(value: DecimalInput): Decimal {
  return new Decimal(value).toDecimalPlaces(MONEY_SCALE, Decimal.ROUND_HALF_EVEN);
}

/**
 * Round asset prices and average cost basis to 4 decimal places using ROUND_HALF_EVEN.
 */
export function roundPrice(value: DecimalInput): Decimal {
  return new Decimal(value).toDecimalPlaces(PRICE_SCALE, Decimal.ROUND_HALF_EVEN);
}

/**
 * Round asset quantities to 6 decimal places using ROUND_HALF_EVEN.
 */
export function roundQty(value: DecimalInput): Decimal {
  return new Decimal(value).toDecimalPlaces(QUANTITY_SCALE, Decimal.ROUND_HALF_EVEN);
}

/**
 * Floor asset quantities to 6 decimal places (ROUND_DOWN) for buy sizing so fees + notional never exceed cash.
 */
export function floorQty(value: DecimalInput): Decimal {
  return new Decimal(value).toDecimalPlaces(QUANTITY_SCALE, Decimal.ROUND_DOWN);
}

/**
 * Round portfolio weights and return ratios to 6 decimal places using ROUND_HALF_EVEN.
 */
export function roundWeight(value: DecimalInput): Decimal {
  return new Decimal(value).toDecimalPlaces(WEIGHT_SCALE, Decimal.ROUND_HALF_EVEN);
}

/**
 * Convert basis points (e.g. 5 bps) to decimal rate (0.0005).
 */
export function bpsToRate(bps: DecimalInput): Decimal {
  return new Decimal(bps).div(BPS_DIVISOR);
}
