import type {
  AssetClass,
  ComplianceReasonCode,
  MarketRegime,
  OrderSide,
} from "./enums.js";
import type {
  ClientPolicyData,
  MarketSnapshot,
  SimulationConfig,
  TradeProposal,
} from "./schemas.js";

export interface AssetInfo {
  id: string;
  symbol: string;
  name: string;
  assetClass: AssetClass;
  pricePrecision: number;
  quantityPrecision: number;
  isTradable: boolean;
}

export interface PositionSnapshot {
  assetId: string;
  symbol: string;
  assetClass: AssetClass;
  quantity: string;
  avgCostBasis: string;
  marketPrice: string;
  marketValue: string;
  weight: string;
}

export interface PortfolioSnapshot {
  portfolioId: string;
  clientId: string;
  cashBalance: string;
  totalValue: string;
  peakValue: string;
  currentDrawdown: string;
  positions: PositionSnapshot[];
}

export interface RiskDiagnostics {
  clientId: string;
  hhiConcentration: number;
  currentDrawdown: number;
  liquidityRatio: number;
  maxSingleAssetWeight: number;
  maxAssetClassWeight: number;
  assetClassWeights: Record<string, number>;
  drawdownCircuitBreakerTriggered: boolean;
  recommendation: "PROCEED" | "RESIZE" | "HALT_BUYS";
  warnings: string[];
}

export interface RiskGateResult {
  diagnostics: RiskDiagnostics;
  approvedProposals: TradeProposal[];
  blockedProposals: Array<{
    proposal: TradeProposal;
    reasonCodes: ComplianceReasonCode[];
    explanation: string;
  }>;
  resizedCount: number;
}

export interface BatchComplianceResult {
  approvedOrders: Array<{
    proposal: TradeProposal;
    side: OrderSide;
    reasonCodes: ComplianceReasonCode[];
  }>;
  rejectedOrders: Array<{
    proposal: TradeProposal;
    reasonCodes: ComplianceReasonCode[];
    explanation: string;
  }>;
  projectedCash: string;
  projectedNav: string;
  projectedAssetWeights: Record<string, number>;
  projectedAssetClassWeights: Record<string, number>;
}

export interface MarketAnalysisOutput {
  regime: MarketRegime;
  equityTrend: number;
  bondTrend: number;
  averageVolatility: number;
  dataQualityOk: boolean;
  reasoning: string;
  tacticalEquityTilt: number; // e.g., -0.05 in stress, +0.02 in normal
}

export interface PortfolioManagerOutput {
  targetWeights: Record<string, number>;
  proposals: TradeProposal[];
  rebalanceTriggered: boolean;
  reasoning: string;
}

export interface PeriodMarketData {
  periodIndex: number;
  regime: MarketRegime;
  benchmarkReturn: string;
  assets: Array<{
    symbol: string;
    price: string;
    monthlyReturn: string;
  }>;
}

export interface ExecutionRequest {
  orderId: string;
  runId: string;
  periodIndex: number;
  clientId: string;
  portfolioId: string;
  assetId: string;
  symbol: string;
  side: OrderSide;
  quantity: string;
  marketPrice: string;
  idempotencyKey: string;
  correlationId: string;
  config: SimulationConfig;
}

export interface ExecutionOutcome {
  executed: boolean;
  orderId: string;
  fillId?: string;
  executionPrice?: string;
  grossNotional?: string;
  fee?: string;
  slippageCost?: string;
  netAmount?: string;
  cashAfter?: string;
  reason?: string;
}

export interface IMarketAnalysisAgent {
  analyze(snapshot: MarketSnapshot, history: MarketSnapshot[]): MarketAnalysisOutput;
}

export interface IPortfolioManagerAgent {
  propose(
    portfolio: PortfolioSnapshot,
    policy: ClientPolicyData,
    assets: AssetInfo[],
    market: MarketSnapshot,
    analysis: MarketAnalysisOutput,
    config: SimulationConfig,
  ): PortfolioManagerOutput;
}
