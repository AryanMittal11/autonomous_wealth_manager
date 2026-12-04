export function fmtUsd(value: number | string): string {
  const num = typeof value === "string" ? Number(value) : value;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(num) ? num : 0);
}

export function fmtPct(value: number | string, digits = 2): string {
  const num = typeof value === "string" ? Number(value) : value;
  const pct = (Number.isFinite(num) ? num : 0) * 100;
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(digits)}%`;
}

export function fmtNum(value: number | string, digits = 2): string {
  const num = typeof value === "string" ? Number(value) : value;
  return (Number.isFinite(num) ? num : 0).toFixed(digits);
}
