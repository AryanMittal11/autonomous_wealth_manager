import { z } from "zod";
import {
  AssetClassEnum,
  ComplianceReasonCodeEnum,
  InvestmentObjectiveEnum,
  MarketRegimeEnum,
  OrderSideEnum,
  RiskProfileEnum,
} from "./enums.js";

export const SimulationConfigSchema = z.object({
  seed: z.number().int().min(1).default(20260101),
  totalPeriods: z.number().int().min(1).max(120).default(24),
  feeBps: z.number().min(0).max(500).default(5),
  minFeeUsd: z.number().min(0).max(100).default(1.0),
  slippageBps: z.number().min(0).max(500).default(5),
  annualCashYield: z.number().min(0).max(0.25).default(0.035),
  stressStartPeriod: z.number().int().min(1).max(120).default(10),
  stressEndPeriod: z.number().int().min(1).max(120).default(12),
});
export type SimulationConfig = z.infer<typeof SimulationConfigSchema>;

export const ClientPolicySchema = z.object({
  clientId: z.string().uuid(),
  permittedAssetClasses: z.array(AssetClassEnum).min(1),
  restrictedSymbols: z.array(z.string()),
  maxSingleAssetWeight: z.number().gt(0).lte(1),
  maxAssetClassWeight: z.number().gt(0).lte(1),
  maxDrawdownLimit: z.number().gt(0).lte(1),
  liquidityReserveRatio: z.number().min(0).lt(1),
  rebalanceThreshold: z.number().min(0).lte(0.5),
  version: z.number().int().min(1).default(1),
});
export type ClientPolicyData = z.infer<typeof ClientPolicySchema>;

export const ClientProfileSchema = z.object({
  id: z.string().uuid(),
  code: z.string().min(3),
  name: z.string().min(1),
  email: z.string().email(),
  riskProfile: RiskProfileEnum,
  investmentObjective: InvestmentObjectiveEnum,
  horizonMonths: z.number().int().min(12),
  startingCapital: z.string(),
});
export type ClientProfileData = z.infer<typeof ClientProfileSchema>;

export const TradeProposalSchema = z.object({
  clientId: z.string().uuid(),
  portfolioId: z.string().uuid(),
  assetId: z.string().uuid(),
  symbol: z.string().min(1),
  assetClass: AssetClassEnum,
  side: OrderSideEnum,
  quantity: z.string(), // Decimal string
  estimatedPrice: z.string(), // Decimal string
  targetWeightDeficit: z.number().optional(),
  assetClassWeightExcess: z.number().optional(),
  rationale: z.string().min(1),
});
export type TradeProposal = z.infer<typeof TradeProposalSchema>;

export const MarketSnapshotSchema = z.object({
  runId: z.string().uuid(),
  periodIndex: z.number().int().min(1),
  regime: MarketRegimeEnum,
  benchmarkReturn: z.string(),
  rollingPortfolioVol: z.number(),
  pricesBySymbol: z.record(z.string(), z.string()),
  returnsBySymbol: z.record(z.string(), z.string()),
  summary: z.string(),
});
export type MarketSnapshot = z.infer<typeof MarketSnapshotSchema>;

export const OrderValidationResultSchema = z.object({
  proposal: TradeProposalSchema,
  approved: z.boolean(),
  reasonCodes: z.array(ComplianceReasonCodeEnum),
  adjustedQuantity: z.string().optional(),
  explanation: z.string(),
});
export type OrderValidationResult = z.infer<typeof OrderValidationResultSchema>;

export const CreateSimulationRunBodySchema = z.object({
  name: z.string().min(3).max(120),
  config: SimulationConfigSchema.partial().optional(),
});

export const ResetSimulationBodySchema = z.object({
  confirm: z.literal(true),
});
