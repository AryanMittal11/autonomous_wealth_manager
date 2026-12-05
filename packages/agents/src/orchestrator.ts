import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@awm/database";
import {
  SimulationConfigSchema,
  type AssetInfo,
  type ClientPolicyData,
  type MarketRegime,
  type MarketSnapshot,
  type SimulationConfig,
} from "@awm/domain";
import {
  computeMonthlyCashYield,
  computePeriodReturn,
  computeCumulativeReturn,
  valuatePortfolio,
} from "@awm/financial-engine";
import { enforceRiskLimits } from "@awm/risk-engine";
import { validateBatch } from "@awm/compliance-engine";
import { executeApprovedOrder } from "@awm/execution-engine";
import { generateMarketSeries } from "@awm/simulation-engine";
import { D, ZERO, Logger } from "@awm/shared";
import { MarketAnalysisAgent } from "./market-analysis-agent.js";
import { PortfolioManagerAgent } from "./portfolio-manager-agent.js";
import { RiskManagementAgent } from "./risk-management-agent.js";

const logger = new Logger("PortfolioOrchestrator");

export interface PeriodExecutionSummary {
  runId: string;
  periodIndex: number;
  skipped: boolean;
  clientsProcessed: number;
  ordersProposed: number;
  ordersApproved: number;
  ordersRejected: number;
  ordersExecuted: number;
}

export class PortfolioOrchestrator {
  private readonly marketAgent = new MarketAnalysisAgent();
  private readonly riskAgent = new RiskManagementAgent();

  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Initializes MarketPrice and SimulationPeriod rows for a newly created SimulationRun.
   */
  async initializeRun(runId: string): Promise<void> {
    const run = await this.prisma.simulationRun.findUniqueOrThrow({
      where: { id: runId },
    });
    const config = SimulationConfigSchema.parse(run.config);
    const assets = await this.prisma.asset.findMany({ orderBy: { symbol: "asc" } });
    const marketSeries = generateMarketSeries(
      assets.map((a) => ({
        symbol: a.symbol,
        initialPrice: a.initialPrice.toString(),
        annualizedReturn: a.annualizedReturn.toString(),
        annualizedVolTarget: a.annualizedVolTarget.toString(),
        equityBeta: a.equityBeta.toString(),
        rateBeta: a.rateBeta.toString(),
      })),
      config,
    );
    const assetIdBySymbol = new Map(assets.map((a) => [a.symbol, a.id]));

    const periodRows = marketSeries.map((period) => ({
      runId,
      periodIndex: period.periodIndex,
      status: "PENDING" as const,
      marketRegime: period.regime,
    }));

    const priceRows = marketSeries.flatMap((period) =>
      period.assets
        .map((assetPrice) => {
          const assetId = assetIdBySymbol.get(assetPrice.symbol);
          if (!assetId) return null;
          return {
            runId,
            periodIndex: period.periodIndex,
            assetId,
            price: assetPrice.price,
            monthlyReturn: assetPrice.monthlyReturn,
            benchmarkReturn: period.benchmarkReturn,
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null),
    );

    await this.prisma.$transaction(
      async (tx) => {
        await tx.simulationPeriod.createMany({
          data: periodRows,
          skipDuplicates: true,
        });
        await tx.marketPrice.createMany({
          data: priceRows,
          skipDuplicates: true,
        });
      },
      { timeout: 30000, maxWait: 10000 },
    );
  }

  /**
   * Processes a single simulation period idempotently across all 50 clients.
   */
  async processPeriod(
    runId: string,
    periodIndex: number,
  ): Promise<PeriodExecutionSummary> {
    const run = await this.prisma.simulationRun.findUniqueOrThrow({
      where: { id: runId },
    });
    const config: SimulationConfig = SimulationConfigSchema.parse(run.config);

    // Idempotent period lock: PENDING -> PROCESSING
    const claimed = await this.prisma.$executeRaw`
      UPDATE "SimulationPeriod"
      SET status = 'PROCESSING'
      WHERE "runId" = ${runId}::uuid
        AND "periodIndex" = ${periodIndex}
        AND status = 'PENDING'
    `;
    if (claimed !== 1) {
      logger.info("Period already claimed or completed; skipping", {
        runId,
        periodIndex,
      });
      return {
        runId,
        periodIndex,
        skipped: true,
        clientsProcessed: 0,
        ordersProposed: 0,
        ordersApproved: 0,
        ordersRejected: 0,
        ordersExecuted: 0,
      };
    }

    try {
      const periodRecord = await this.prisma.simulationPeriod.findUniqueOrThrow({
        where: { runId_periodIndex: { runId, periodIndex } },
      });

      const assets = await this.prisma.asset.findMany({ orderBy: { symbol: "asc" } });
      const assetInfos: AssetInfo[] = assets.map((a) => ({
        id: a.id,
        symbol: a.symbol,
        name: a.name,
        assetClass: a.assetClass,
        pricePrecision: a.pricePrecision,
        quantityPrecision: a.quantityPrecision,
        isTradable: a.isTradable,
      }));

      const marketPrices = await this.prisma.marketPrice.findMany({
        where: { runId, periodIndex },
        include: { asset: true },
      });

      const pricesBySymbol: Record<string, string> = {};
      const returnsBySymbol: Record<string, string> = {};
      let benchmarkReturn = "0.00000000";

      for (const mp of marketPrices) {
        pricesBySymbol[mp.asset.symbol] = mp.price.toString();
        returnsBySymbol[mp.asset.symbol] = mp.monthlyReturn.toString();
        benchmarkReturn = mp.benchmarkReturn.toString();
      }

      const marketSnapshot: MarketSnapshot = {
        runId,
        periodIndex,
        regime: periodRecord.marketRegime as MarketRegime,
        benchmarkReturn,
        rollingPortfolioVol: 0.12,
        pricesBySymbol,
        returnsBySymbol,
        summary: `Period ${periodIndex} (${periodRecord.marketRegime})`,
      };

      const marketAnalysis = this.marketAgent.analyze(marketSnapshot, []);

      // Compute cumulative benchmark return up to this period
      const allBenchPrices = await this.prisma.marketPrice.findMany({
        where: { runId, periodIndex: { lte: periodIndex }, asset: { symbol: "US_EQ_CORE" } },
        orderBy: { periodIndex: "asc" },
      });
      let benchFactor = 1;
      for (const bp of allBenchPrices) {
        benchFactor *= 1 + Number(bp.benchmarkReturn);
      }
      const benchmarkCumRet = (benchFactor - 1).toFixed(8);

      const clients = await this.prisma.client.findMany({
        include: {
          policy: true,
          portfolio: {
            include: {
              positions: { include: { asset: true } },
            },
          },
        },
        orderBy: { code: "asc" },
      });

      let ordersProposed = 0;
      let ordersApproved = 0;
      let ordersRejected = 0;
      let ordersExecuted = 0;

      const processClient = async (client: (typeof clients)[number]) => {
        if (!client.policy || !client.portfolio) {
          return { proposed: 0, approved: 0, rejected: 0, executed: 0 };
        }
        let localProposed = 0;
        let localApproved = 0;
        let localRejected = 0;
        let localExecuted = 0;
        const correlationId = randomUUID();

        // 1. Accrue monthly cash yield before valuation & rebalancing
        const cashYield = computeMonthlyCashYield(
          client.portfolio.cashBalance.toString(),
          config.annualCashYield,
        );
        let startingCash = D(client.portfolio.cashBalance.toString());
        if (cashYield.gt(ZERO)) {
          startingCash = startingCash.plus(cashYield);
          await this.prisma.$transaction(
            async (tx) => {
              await tx.portfolio.update({
                where: { id: client.portfolio!.id },
                data: { cashBalance: startingCash.toFixed(2) },
            });
            await tx.transaction.create({
              data: {
                portfolioId: client.portfolio!.id,
                clientId: client.id,
                runId,
                periodIndex,
                type: "CASH_YIELD",
                amount: cashYield.toFixed(2),
                balanceAfter: startingCash.toFixed(2),
                referenceId: `YIELD-${runId}-p${periodIndex}-${client.code}`,
              },
            });
          },
          { timeout: 30000, maxWait: 10000 },
          );
        }

        // 2. Pre-trade valuation at current period market prices
        const prevNav = D(client.portfolio.totalValue.toString());
        const preValuation = valuatePortfolio(
          client.portfolio.id,
          client.id,
          startingCash,
          client.portfolio.positions.map((p) => ({
            assetId: p.assetId,
            symbol: p.asset.symbol,
            assetClass: p.asset.assetClass,
            quantity: p.quantity.toString(),
            avgCostBasis: p.avgCostBasis.toString(),
          })),
          pricesBySymbol,
          client.portfolio.peakValue.toString(),
        );

        const policyData: ClientPolicyData = {
          clientId: client.id,
          permittedAssetClasses: client.policy.permittedAssetClasses,
          restrictedSymbols: client.policy.restrictedSymbols,
          maxSingleAssetWeight: Number(client.policy.maxSingleAssetWeight),
          maxAssetClassWeight: Number(client.policy.maxAssetClassWeight),
          maxDrawdownLimit: Number(client.policy.maxDrawdownLimit),
          liquidityReserveRatio: Number(client.policy.liquidityReserveRatio),
          rebalanceThreshold: Number(client.policy.rebalanceThreshold),
          version: client.policy.version,
        };

        // 3. Portfolio Manager Agent proposes target weights & trades
        const pmAgent = new PortfolioManagerAgent(client.riskProfile);
        const pmOutput = pmAgent.propose(
          preValuation.snapshot,
          policyData,
          assetInfos,
          marketSnapshot,
          marketAnalysis,
          config,
        );

        // 4. Risk Management Agent (advisory) + RiskEngine (hard limits)
        const riskEval = this.riskAgent.evaluate(preValuation.snapshot, policyData);
        const riskGate = enforceRiskLimits(
          preValuation.snapshot,
          policyData,
          pmOutput.proposals,
          config,
        );

        // 5. Compliance Engine (final authority batch validation)
        const compliance = validateBatch(
          preValuation.snapshot,
          policyData,
          assetInfos,
          riskGate.approvedProposals,
          config,
        );

        localProposed += pmOutput.proposals.length;
        localApproved += compliance.approvedOrders.length;
        localRejected +=
          riskGate.blockedProposals.length + compliance.rejectedOrders.length;

        // 6. Persist AgentDecisions
        await this.prisma.agentDecision.createMany({
          data: [
            {
              runId,
              periodIndex,
              clientId: client.id,
              agentType: "MARKET_ANALYSIS",
              correlationId,
              inputSummary: { regime: marketSnapshot.regime, periodIndex },
              outputDecision: marketAnalysis as unknown as object,
              reasoning: marketAnalysis.reasoning,
              status: "COMPLETED",
            },
            {
              runId,
              periodIndex,
              clientId: client.id,
              agentType: "PORTFOLIO_MANAGER",
              correlationId,
              inputSummary: {
                nav: preValuation.snapshot.totalValue,
                riskProfile: client.riskProfile,
              },
              outputDecision: {
                targetWeights: pmOutput.targetWeights,
                proposalCount: pmOutput.proposals.length,
              },
              reasoning: pmOutput.reasoning,
              status: "COMPLETED",
            },
            {
              runId,
              periodIndex,
              clientId: client.id,
              agentType: "RISK_MANAGEMENT",
              correlationId,
              inputSummary: {
                drawdown: riskEval.diagnostics.currentDrawdown,
                hhi: riskEval.diagnostics.hhiConcentration,
              },
              outputDecision: {
                recommendation: riskEval.diagnostics.recommendation,
                resizedCount: riskGate.resizedCount,
                blockedCount: riskGate.blockedProposals.length,
              },
              reasoning: riskEval.reasoning,
              status: "COMPLETED",
            },
            {
              runId,
              periodIndex,
              clientId: client.id,
              agentType: "COMPLIANCE",
              correlationId,
              inputSummary: {
                candidateOrders: riskGate.approvedProposals.length,
              },
              outputDecision: {
                approvedCount: compliance.approvedOrders.length,
                rejectedCount: compliance.rejectedOrders.length,
              },
              reasoning: `Approved ${compliance.approvedOrders.length}, Rejected ${compliance.rejectedOrders.length}`,
              status: "COMPLETED",
            },
          ],
        });

        // 7. Persist blocked/rejected TradeOrders with AuditEvents (never executed)
        const allBlocked = [
          ...riskGate.blockedProposals.map((b) => ({
            proposal: b.proposal,
            reasonCodes: b.reasonCodes,
            explanation: b.explanation,
            actor: "RISK_ENGINE",
          })),
          ...compliance.rejectedOrders.map((r) => ({
            proposal: r.proposal,
            reasonCodes: r.reasonCodes,
            explanation: r.explanation,
            actor: "COMPLIANCE_ENGINE",
          })),
        ];

        for (let idx = 0; idx < allBlocked.length; idx++) {
          const item = allBlocked[idx]!;
          const idempotencyKey = `${runId}:p${periodIndex}:${client.id}:${item.proposal.symbol}:${item.proposal.side}:REJ:${idx}`;
          await this.prisma.tradeOrder.upsert({
            where: { idempotencyKey },
            update: {},
            create: {
              runId,
              periodIndex,
              clientId: client.id,
              portfolioId: client.portfolio.id,
              assetId: item.proposal.assetId,
              side: item.proposal.side,
              quantity: item.proposal.quantity,
              estimatedPrice: item.proposal.estimatedPrice,
              idempotencyKey,
              status: "REJECTED",
              rejectionReasons: item.reasonCodes,
              correlationId,
            },
          });

          await this.prisma.auditEvent.create({
            data: {
              runId,
              periodIndex,
              clientId: client.id,
              actor: item.actor,
              action: `REJECT_${item.proposal.side}`,
              correlationId,
              decision: "REJECTED",
              reasonCodes: item.reasonCodes,
              payload: {
                symbol: item.proposal.symbol,
                quantity: item.proposal.quantity,
                explanation: item.explanation,
              },
            },
          });
        }

        // 8. Persist & Execute APPROVED orders sequentially (SELLs first)
        for (const app of compliance.approvedOrders) {
          const idempotencyKey = `${runId}:p${periodIndex}:${client.id}:${app.proposal.symbol}:${app.proposal.side}`;
          const createdOrder = await this.prisma.tradeOrder.upsert({
            where: { idempotencyKey },
            update: {},
            create: {
              runId,
              periodIndex,
              clientId: client.id,
              portfolioId: client.portfolio.id,
              assetId: app.proposal.assetId,
              side: app.proposal.side,
              quantity: app.proposal.quantity,
              estimatedPrice: app.proposal.estimatedPrice,
              idempotencyKey,
              status: "APPROVED",
              rejectionReasons: [],
              correlationId,
            },
          });

          if (createdOrder.status === "APPROVED") {
            await executeApprovedOrder(this.prisma, {
              orderId: createdOrder.id,
              runId,
              periodIndex,
              clientId: client.id,
              portfolioId: client.portfolio.id,
              assetId: app.proposal.assetId,
              symbol: app.proposal.symbol,
              side: app.proposal.side,
              quantity: app.proposal.quantity,
              marketPrice: pricesBySymbol[app.proposal.symbol] ?? app.proposal.estimatedPrice,
              idempotencyKey,
              correlationId,
              config,
            });
            localExecuted += 1;
          }
        }

        // 9. Post-trade valuation & PortfolioSnapshot
        const refreshedPortfolio = await this.prisma.portfolio.findUniqueOrThrow({
          where: { id: client.portfolio.id },
          include: { positions: { include: { asset: true } } },
        });

        const postValuation = valuatePortfolio(
          refreshedPortfolio.id,
          client.id,
          refreshedPortfolio.cashBalance.toString(),
          refreshedPortfolio.positions.map((p) => ({
            assetId: p.assetId,
            symbol: p.asset.symbol,
            assetClass: p.asset.assetClass,
            quantity: p.quantity.toString(),
            avgCostBasis: p.avgCostBasis.toString(),
          })),
          pricesBySymbol,
          refreshedPortfolio.peakValue.toString(),
        );

        await this.prisma.$transaction(async (tx) => {
          await tx.portfolio.update({
            where: { id: refreshedPortfolio.id },
            data: {
              totalValue: postValuation.snapshot.totalValue,
              peakValue: postValuation.snapshot.peakValue,
              currentDrawdown: postValuation.snapshot.currentDrawdown,
              lastValuedPeriod: periodIndex,
            },
          });

          for (const pos of postValuation.snapshot.positions) {
            await tx.position.updateMany({
              where: { portfolioId: refreshedPortfolio.id, assetId: pos.assetId },
              data: {
                marketValue: pos.marketValue,
                weight: pos.weight,
              },
            });
          }

          const periodRet = computePeriodReturn(
            postValuation.snapshot.totalValue,
            prevNav,
          );
          const cumRet = computeCumulativeReturn(
            postValuation.snapshot.totalValue,
            client.startingCapital.toString(),
          );

          await tx.portfolioSnapshot.upsert({
            where: {
              runId_periodIndex_clientId: {
                runId,
                periodIndex,
                clientId: client.id,
              },
            },
            update: {},
            create: {
              runId,
              periodIndex,
              clientId: client.id,
              portfolioId: refreshedPortfolio.id,
              nav: postValuation.snapshot.totalValue,
              cashBalance: postValuation.snapshot.cashBalance,
              periodReturn: periodRet.toFixed(8),
              cumulativeReturn: cumRet.toFixed(8),
              benchmarkCumRet,
              drawdown: postValuation.snapshot.currentDrawdown,
              hhiConcentration: postValuation.hhiConcentration.toFixed(6),
            },
          });
        },
        { timeout: 30000, maxWait: 10000 },
        );

        return {
          proposed: localProposed,
          approved: localApproved,
          rejected: localRejected,
          executed: localExecuted,
        };
      };

      const BATCH_SIZE = 10;
      for (let i = 0; i < clients.length; i += BATCH_SIZE) {
        const chunk = clients.slice(i, i + BATCH_SIZE);
        const results = await Promise.all(chunk.map((c) => processClient(c)));
        for (const r of results) {
          ordersProposed += r.proposed;
          ordersApproved += r.approved;
          ordersRejected += r.rejected;
          ordersExecuted += r.executed;
        }
      }

      // Mark SimulationPeriod COMPLETED and advance SimulationRun
      await this.prisma.$transaction(async (tx) => {
        await tx.simulationPeriod.update({
          where: { runId_periodIndex: { runId, periodIndex } },
          data: { status: "COMPLETED", processedAt: new Date() },
        });
        await tx.simulationRun.update({
          where: { id: runId },
          data: {
            currentPeriod: periodIndex,
            ...(periodIndex >= config.totalPeriods
              ? { status: "COMPLETED", completedAt: new Date() }
              : {}),
          },
        });
      });

      return {
        runId,
        periodIndex,
        skipped: false,
        clientsProcessed: clients.length,
        ordersProposed,
        ordersApproved,
        ordersRejected,
        ordersExecuted,
      };
    } catch (err) {
      await this.prisma.simulationPeriod.updateMany({
        where: { runId, periodIndex },
        data: { status: "FAILED" },
      });
      throw err;
    }
  }
}
