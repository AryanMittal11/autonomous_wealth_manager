-- CreateEnum
CREATE TYPE "RiskProfile" AS ENUM ('CONSERVATIVE', 'MODERATE', 'BALANCED', 'GROWTH', 'AGGRESSIVE');

-- CreateEnum
CREATE TYPE "InvestmentObjective" AS ENUM ('CAPITAL_PRESERVATION', 'INCOME', 'BALANCED_GROWTH', 'LONG_TERM_GROWTH');

-- CreateEnum
CREATE TYPE "AssetClass" AS ENUM ('EQUITY', 'BOND', 'COMMODITY', 'REAL_ESTATE', 'CASH_EQUIV');

-- CreateEnum
CREATE TYPE "OrderSide" AS ENUM ('BUY', 'SELL');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PROPOSED', 'APPROVED', 'REJECTED', 'EXECUTING', 'EXECUTED', 'FAILED');

-- CreateEnum
CREATE TYPE "SimulationStatus" AS ENUM ('CREATED', 'RUNNING', 'PAUSED', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "PeriodStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "AgentType" AS ENUM ('MARKET_ANALYSIS', 'PORTFOLIO_MANAGER', 'RISK_MANAGEMENT', 'COMPLIANCE', 'ORCHESTRATOR');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('INITIAL_DEPOSIT', 'BUY', 'SELL', 'CASH_YIELD', 'FEE');

-- CreateTable
CREATE TABLE "Client" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "riskProfile" "RiskProfile" NOT NULL,
    "investmentObjective" "InvestmentObjective" NOT NULL,
    "horizonMonths" INTEGER NOT NULL,
    "startingCapital" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientPolicy" (
    "id" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "permittedAssetClasses" "AssetClass"[],
    "restrictedSymbols" TEXT[],
    "maxSingleAssetWeight" DECIMAL(8,6) NOT NULL,
    "maxAssetClassWeight" DECIMAL(8,6) NOT NULL,
    "maxDrawdownLimit" DECIMAL(8,6) NOT NULL,
    "liquidityReserveRatio" DECIMAL(8,6) NOT NULL,
    "rebalanceThreshold" DECIMAL(8,6) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Asset" (
    "id" UUID NOT NULL,
    "symbol" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "assetClass" "AssetClass" NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "pricePrecision" INTEGER NOT NULL DEFAULT 4,
    "quantityPrecision" INTEGER NOT NULL DEFAULT 6,
    "isTradable" BOOLEAN NOT NULL DEFAULT true,
    "initialPrice" DECIMAL(18,4) NOT NULL,
    "annualizedReturn" DECIMAL(8,6) NOT NULL,
    "annualizedVolTarget" DECIMAL(8,6) NOT NULL,
    "equityBeta" DECIMAL(8,6) NOT NULL,
    "rateBeta" DECIMAL(8,6) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketPrice" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "periodIndex" INTEGER NOT NULL,
    "assetId" UUID NOT NULL,
    "price" DECIMAL(18,4) NOT NULL,
    "monthlyReturn" DECIMAL(12,8) NOT NULL,
    "benchmarkReturn" DECIMAL(12,8) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Portfolio" (
    "id" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "cashBalance" DECIMAL(18,2) NOT NULL,
    "totalValue" DECIMAL(18,2) NOT NULL,
    "costBasis" DECIMAL(18,2) NOT NULL,
    "accruedFees" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "peakValue" DECIMAL(18,2) NOT NULL,
    "currentDrawdown" DECIMAL(8,6) NOT NULL DEFAULT 0,
    "lastValuedPeriod" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Portfolio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Position" (
    "id" UUID NOT NULL,
    "portfolioId" UUID NOT NULL,
    "assetId" UUID NOT NULL,
    "quantity" DECIMAL(18,6) NOT NULL,
    "avgCostBasis" DECIMAL(18,4) NOT NULL,
    "marketValue" DECIMAL(18,2) NOT NULL,
    "weight" DECIMAL(8,6) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Position_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortfolioSnapshot" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "periodIndex" INTEGER NOT NULL,
    "clientId" UUID NOT NULL,
    "portfolioId" UUID NOT NULL,
    "nav" DECIMAL(18,2) NOT NULL,
    "cashBalance" DECIMAL(18,2) NOT NULL,
    "periodReturn" DECIMAL(12,8) NOT NULL,
    "cumulativeReturn" DECIMAL(12,8) NOT NULL,
    "benchmarkCumRet" DECIMAL(12,8) NOT NULL,
    "drawdown" DECIMAL(8,6) NOT NULL,
    "hhiConcentration" DECIMAL(8,6) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PortfolioSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SimulationRun" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "seed" INTEGER NOT NULL,
    "status" "SimulationStatus" NOT NULL DEFAULT 'CREATED',
    "currentPeriod" INTEGER NOT NULL DEFAULT 0,
    "totalPeriods" INTEGER NOT NULL DEFAULT 24,
    "config" JSONB NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SimulationRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SimulationPeriod" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "periodIndex" INTEGER NOT NULL,
    "status" "PeriodStatus" NOT NULL DEFAULT 'PENDING',
    "marketRegime" TEXT NOT NULL DEFAULT 'NORMAL',
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SimulationPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentDecision" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "periodIndex" INTEGER NOT NULL,
    "clientId" UUID NOT NULL,
    "agentType" "AgentType" NOT NULL,
    "correlationId" UUID NOT NULL,
    "inputSummary" JSONB NOT NULL,
    "outputDecision" JSONB NOT NULL,
    "reasoning" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TradeOrder" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "periodIndex" INTEGER NOT NULL,
    "clientId" UUID NOT NULL,
    "portfolioId" UUID NOT NULL,
    "assetId" UUID NOT NULL,
    "side" "OrderSide" NOT NULL,
    "quantity" DECIMAL(18,6) NOT NULL,
    "estimatedPrice" DECIMAL(18,4) NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PROPOSED',
    "rejectionReasons" JSONB NOT NULL DEFAULT '[]',
    "correlationId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TradeOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TradeFill" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "executedQuantity" DECIMAL(18,6) NOT NULL,
    "executionPrice" DECIMAL(18,4) NOT NULL,
    "grossNotional" DECIMAL(18,2) NOT NULL,
    "fee" DECIMAL(18,2) NOT NULL,
    "slippageCost" DECIMAL(18,2) NOT NULL,
    "netAmount" DECIMAL(18,2) NOT NULL,
    "executedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TradeFill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" UUID NOT NULL,
    "portfolioId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "runId" UUID,
    "periodIndex" INTEGER NOT NULL DEFAULT 0,
    "type" "TransactionType" NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "balanceAfter" DECIMAL(18,2) NOT NULL,
    "referenceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "periodIndex" INTEGER NOT NULL,
    "clientId" UUID,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "correlationId" UUID NOT NULL,
    "decision" TEXT NOT NULL,
    "reasonCodes" JSONB NOT NULL DEFAULT '[]',
    "payload" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Client_code_key" ON "Client"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Client_email_key" ON "Client"("email");

-- CreateIndex
CREATE UNIQUE INDEX "ClientPolicy_clientId_key" ON "ClientPolicy"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "Asset_symbol_key" ON "Asset"("symbol");

-- CreateIndex
CREATE INDEX "MarketPrice_runId_periodIndex_idx" ON "MarketPrice"("runId", "periodIndex");

-- CreateIndex
CREATE UNIQUE INDEX "MarketPrice_runId_periodIndex_assetId_key" ON "MarketPrice"("runId", "periodIndex", "assetId");

-- CreateIndex
CREATE UNIQUE INDEX "Portfolio_clientId_key" ON "Portfolio"("clientId");

-- CreateIndex
CREATE INDEX "Position_portfolioId_idx" ON "Position"("portfolioId");

-- CreateIndex
CREATE UNIQUE INDEX "Position_portfolioId_assetId_key" ON "Position"("portfolioId", "assetId");

-- CreateIndex
CREATE INDEX "PortfolioSnapshot_runId_periodIndex_idx" ON "PortfolioSnapshot"("runId", "periodIndex");

-- CreateIndex
CREATE INDEX "PortfolioSnapshot_clientId_periodIndex_idx" ON "PortfolioSnapshot"("clientId", "periodIndex");

-- CreateIndex
CREATE UNIQUE INDEX "PortfolioSnapshot_runId_periodIndex_clientId_key" ON "PortfolioSnapshot"("runId", "periodIndex", "clientId");

-- CreateIndex
CREATE INDEX "SimulationRun_status_idx" ON "SimulationRun"("status");

-- CreateIndex
CREATE UNIQUE INDEX "SimulationPeriod_runId_periodIndex_key" ON "SimulationPeriod"("runId", "periodIndex");

-- CreateIndex
CREATE INDEX "AgentDecision_runId_periodIndex_clientId_idx" ON "AgentDecision"("runId", "periodIndex", "clientId");

-- CreateIndex
CREATE INDEX "AgentDecision_correlationId_idx" ON "AgentDecision"("correlationId");

-- CreateIndex
CREATE UNIQUE INDEX "TradeOrder_idempotencyKey_key" ON "TradeOrder"("idempotencyKey");

-- CreateIndex
CREATE INDEX "TradeOrder_runId_periodIndex_clientId_idx" ON "TradeOrder"("runId", "periodIndex", "clientId");

-- CreateIndex
CREATE INDEX "TradeOrder_status_idx" ON "TradeOrder"("status");

-- CreateIndex
CREATE INDEX "TradeOrder_correlationId_idx" ON "TradeOrder"("correlationId");

-- CreateIndex
CREATE UNIQUE INDEX "TradeFill_orderId_key" ON "TradeFill"("orderId");

-- CreateIndex
CREATE INDEX "Transaction_portfolioId_periodIndex_idx" ON "Transaction"("portfolioId", "periodIndex");

-- CreateIndex
CREATE INDEX "Transaction_clientId_createdAt_idx" ON "Transaction"("clientId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_runId_periodIndex_idx" ON "AuditEvent"("runId", "periodIndex");

-- CreateIndex
CREATE INDEX "AuditEvent_clientId_createdAt_idx" ON "AuditEvent"("clientId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_correlationId_idx" ON "AuditEvent"("correlationId");

-- AddForeignKey
ALTER TABLE "ClientPolicy" ADD CONSTRAINT "ClientPolicy_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketPrice" ADD CONSTRAINT "MarketPrice_runId_fkey" FOREIGN KEY ("runId") REFERENCES "SimulationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketPrice" ADD CONSTRAINT "MarketPrice_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Portfolio" ADD CONSTRAINT "Portfolio_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Position" ADD CONSTRAINT "Position_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Position" ADD CONSTRAINT "Position_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioSnapshot" ADD CONSTRAINT "PortfolioSnapshot_runId_fkey" FOREIGN KEY ("runId") REFERENCES "SimulationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioSnapshot" ADD CONSTRAINT "PortfolioSnapshot_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioSnapshot" ADD CONSTRAINT "PortfolioSnapshot_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimulationPeriod" ADD CONSTRAINT "SimulationPeriod_runId_fkey" FOREIGN KEY ("runId") REFERENCES "SimulationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentDecision" ADD CONSTRAINT "AgentDecision_runId_fkey" FOREIGN KEY ("runId") REFERENCES "SimulationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentDecision" ADD CONSTRAINT "AgentDecision_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeOrder" ADD CONSTRAINT "TradeOrder_runId_fkey" FOREIGN KEY ("runId") REFERENCES "SimulationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeOrder" ADD CONSTRAINT "TradeOrder_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeOrder" ADD CONSTRAINT "TradeOrder_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeOrder" ADD CONSTRAINT "TradeOrder_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeFill" ADD CONSTRAINT "TradeFill_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "TradeOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "Portfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_runId_fkey" FOREIGN KEY ("runId") REFERENCES "SimulationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_runId_fkey" FOREIGN KEY ("runId") REFERENCES "SimulationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Database-level safety check constraints
ALTER TABLE "Portfolio" ADD CONSTRAINT "portfolio_cash_non_negative" CHECK ("cashBalance" >= 0);
ALTER TABLE "Position" ADD CONSTRAINT "position_quantity_non_negative" CHECK (quantity >= 0);
ALTER TABLE "TradeOrder" ADD CONSTRAINT "trade_order_quantity_positive" CHECK (quantity > 0);
