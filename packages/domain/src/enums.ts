import { z } from "zod";

export const RiskProfileEnum = z.enum([
  "CONSERVATIVE",
  "MODERATE",
  "BALANCED",
  "GROWTH",
  "AGGRESSIVE",
]);
export type RiskProfile = z.infer<typeof RiskProfileEnum>;

export const InvestmentObjectiveEnum = z.enum([
  "CAPITAL_PRESERVATION",
  "INCOME",
  "BALANCED_GROWTH",
  "LONG_TERM_GROWTH",
]);
export type InvestmentObjective = z.infer<typeof InvestmentObjectiveEnum>;

export const AssetClassEnum = z.enum([
  "EQUITY",
  "BOND",
  "COMMODITY",
  "REAL_ESTATE",
  "CASH_EQUIV",
]);
export type AssetClass = z.infer<typeof AssetClassEnum>;

export const OrderSideEnum = z.enum(["BUY", "SELL"]);
export type OrderSide = z.infer<typeof OrderSideEnum>;

export const OrderStatusEnum = z.enum([
  "PROPOSED",
  "APPROVED",
  "REJECTED",
  "EXECUTING",
  "EXECUTED",
  "FAILED",
]);
export type OrderStatus = z.infer<typeof OrderStatusEnum>;

export const SimulationStatusEnum = z.enum([
  "CREATED",
  "RUNNING",
  "PAUSED",
  "COMPLETED",
  "FAILED",
]);
export type SimulationStatus = z.infer<typeof SimulationStatusEnum>;

export const PeriodStatusEnum = z.enum([
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
]);
export type PeriodStatus = z.infer<typeof PeriodStatusEnum>;

export const MarketRegimeEnum = z.enum([
  "NORMAL",
  "ELEVATED_VOL",
  "DRAWDOWN_STRESS",
]);
export type MarketRegime = z.infer<typeof MarketRegimeEnum>;

export const AgentTypeEnum = z.enum([
  "MARKET_ANALYSIS",
  "PORTFOLIO_MANAGER",
  "RISK_MANAGEMENT",
  "COMPLIANCE",
  "ORCHESTRATOR",
]);
export type AgentType = z.infer<typeof AgentTypeEnum>;

export const TransactionTypeEnum = z.enum([
  "INITIAL_DEPOSIT",
  "BUY",
  "SELL",
  "CASH_YIELD",
  "FEE",
]);
export type TransactionType = z.infer<typeof TransactionTypeEnum>;

export const ComplianceReasonCodeEnum = z.enum([
  "APPROVED",
  "CLIENT_ISOLATION_BREACH",
  "ASSET_NOT_TRADABLE",
  "RESTRICTED_SYMBOL",
  "UNPERMITTED_ASSET_CLASS",
  "INVALID_QUANTITY",
  "DUST_ORDER_NOTIONAL",
  "INSUFFICIENT_POSITION",
  "INSUFFICIENT_CASH",
  "LIQUIDITY_RESERVE_BREACH",
  "SINGLE_ASSET_LIMIT_BREACH",
  "ASSET_CLASS_LIMIT_BREACH",
  "BATCH_INSUFFICIENT_CASH",
  "BATCH_LIQUIDITY_BREACH",
  "BATCH_SINGLE_ASSET_LIMIT",
  "BATCH_ASSET_CLASS_LIMIT",
  "RISK_DRAWDOWN_CIRCUIT_BREAKER",
  "RISK_RESIZED",
]);
export type ComplianceReasonCode = z.infer<typeof ComplianceReasonCodeEnum>;
