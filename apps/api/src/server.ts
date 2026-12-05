import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import type { Queue } from "bullmq";
import { z } from "zod";
import type { PrismaClient } from "@awm/database";
import { PortfolioOrchestrator } from "@awm/agents";
import {
  CreateSimulationRunBodySchema,
  ResetSimulationBodySchema,
  SimulationConfigSchema,
} from "@awm/domain";
import {
  computeAnnualizedVolatility,
  computeMaxDrawdown,
  computeSharpeRatio,
} from "@awm/financial-engine";
import { computeRiskDiagnostics } from "@awm/risk-engine";
import { DomainError, NotFoundError } from "@awm/shared";
import {
  authenticateRequest,
  requireClientAccess,
  requireOperator,
} from "./auth.js";

export interface SimulationQueueAdapter {
  add: (name: string, data: { runId: string; periodIndex: number }, opts?: { jobId?: string }) => Promise<unknown>;
}

const UuidParamSchema = z.object({
  clientId: z.string().uuid(),
});

const RunIdParamSchema = z.object({
  runId: z.string().uuid(),
});

const ClientsQuerySchema = z.object({
  search: z.string().optional(),
  riskProfile: z
    .enum(["CONSERVATIVE", "MODERATE", "BALANCED", "GROWTH", "AGGRESSIVE"])
    .optional(),
  objective: z
    .enum(["CAPITAL_PRESERVATION", "INCOME", "BALANCED_GROWTH", "LONG_TERM_GROWTH"])
    .optional(),
});

const ComplianceQuerySchema = z.object({
  status: z.enum(["APPROVED", "REJECTED", "EXECUTED", "PROPOSED"]).optional(),
  clientId: z.string().uuid().optional(),
  periodIndex: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

const AgentsQuerySchema = z.object({
  agentType: z
    .enum([
      "MARKET_ANALYSIS",
      "PORTFOLIO_MANAGER",
      "RISK_MANAGEMENT",
      "COMPLIANCE",
      "ORCHESTRATOR",
    ])
    .optional(),
  clientId: z.string().uuid().optional(),
  periodIndex: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const res = schema.safeParse(input);
  if (!res.success) {
    throw new DomainError("VALIDATION_ERROR", "Invalid request input", 400, {
      issues: res.error.issues,
    });
  }
  return res.data;
}

export function buildServer(deps: {
  prisma: PrismaClient;
  queue?: SimulationQueueAdapter | Queue<{ runId: string; periodIndex: number }>;
}): FastifyInstance {
  const app = Fastify({ logger: false });
  const { prisma, queue } = deps;
  const orchestrator = new PortfolioOrchestrator(prisma);

  app.register(cors, { origin: true });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof DomainError) {
      return reply.status(err.statusCode).send({
        error: err.code,
        message: err.message,
        details: err.details,
      });
    }
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    return reply.status(status).send({
      error: "INTERNAL_ERROR",
      message: err.message || "Internal server error",
    });
  });

  app.get("/health", async () => ({ status: "ok" }));

  // Auth hook for all /api/* routes
  app.addHook("onRequest", async (request) => {
    if (request.url.startsWith("/api/")) {
      authenticateRequest(request);
    }
  });

  // A. Overview Dashboard
  app.get("/api/overview", async (request) => {
    requireOperator(request);

    const [clients, latestRun] = await Promise.all([
      prisma.client.findMany({
        include: { portfolio: true },
        orderBy: { code: "asc" },
      }),
      prisma.simulationRun.findFirst({
        orderBy: { createdAt: "desc" },
      }),
    ]);

    const orderCounts = latestRun
      ? await prisma.tradeOrder.groupBy({
          by: ["status"],
          where: { runId: latestRun.id },
          _count: { _all: true },
        })
      : [];

    const totalAum = clients.reduce(
      (sum, c) => sum + Number(c.portfolio?.totalValue ?? c.startingCapital),
      0,
    );
    const totalStartingCapital = clients.reduce(
      (sum, c) => sum + Number(c.startingCapital),
      0,
    );
    const aggregateReturn =
      totalStartingCapital > 0
        ? (totalAum - totalStartingCapital) / totalStartingCapital
        : 0;

    const countsMap: Record<string, number> = {};
    for (const row of orderCounts) {
      countsMap[row.status] = row._count._all;
    }

    // Aggregate equity curve from PortfolioSnapshots of latestRun
    let equityCurve: Array<{
      periodIndex: number;
      totalAum: number;
      aggregateReturn: number;
      benchmarkReturn: number;
    }> = [];

    if (latestRun) {
      const snaps = await prisma.portfolioSnapshot.findMany({
        where: { runId: latestRun.id },
        orderBy: { periodIndex: "asc" },
      });
      const byPeriod = new Map<
        number,
        { totalNav: number; benchCumRet: number }
      >();
      for (const s of snaps) {
        const entry = byPeriod.get(s.periodIndex) ?? {
          totalNav: 0,
          benchCumRet: Number(s.benchmarkCumRet),
        };
        entry.totalNav += Number(s.nav);
        byPeriod.set(s.periodIndex, entry);
      }
      equityCurve = Array.from(byPeriod.entries()).map(([periodIndex, data]) => ({
        periodIndex,
        totalAum: Number(data.totalNav.toFixed(2)),
        aggregateReturn:
          totalStartingCapital > 0
            ? Number(
                ((data.totalNav - totalStartingCapital) / totalStartingCapital).toFixed(
                  6,
                ),
              )
            : 0,
        benchmarkReturn: data.benchCumRet,
      }));
    }

    // Count executed orders that ever had non-empty rejectionReasons (invariant: always 0)
    const executedBreaches = latestRun
      ? await prisma.tradeOrder.count({
          where: {
            runId: latestRun.id,
            status: "EXECUTED",
            NOT: { rejectionReasons: { equals: [] } },
          },
        })
      : 0;

    return {
      totalAum: Number(totalAum.toFixed(2)),
      totalStartingCapital: Number(totalStartingCapital.toFixed(2)),
      activeClients: clients.length,
      aggregateReturn: Number(aggregateReturn.toFixed(6)),
      executedTrades: countsMap.EXECUTED ?? 0,
      rejectedTrades: countsMap.REJECTED ?? 0,
      complianceBreaches: executedBreaches,
      simulation: latestRun
        ? {
            id: latestRun.id,
            name: latestRun.name,
            status: latestRun.status,
            currentPeriod: latestRun.currentPeriod,
            totalPeriods: latestRun.totalPeriods,
            seed: latestRun.seed,
          }
        : null,
      equityCurve,
    };
  });

  // B. Client Management List
  app.get("/api/clients", async (request) => {
    requireOperator(request);
    const query = parseOrThrow(ClientsQuerySchema, request.query);

    const clients = await prisma.client.findMany({
      where: {
        ...(query.riskProfile ? { riskProfile: query.riskProfile } : {}),
        ...(query.objective ? { investmentObjective: query.objective } : {}),
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: "insensitive" } },
                { code: { contains: query.search, mode: "insensitive" } },
                { email: { contains: query.search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        portfolio: true,
        policy: true,
        _count: {
          select: {
            tradeOrders: true,
          },
        },
      },
      orderBy: { code: "asc" },
    });

    return {
      clients: clients.map((c) => {
        const startCap = Number(c.startingCapital);
        const nav = Number(c.portfolio?.totalValue ?? startCap);
        const cumReturn = startCap > 0 ? (nav - startCap) / startCap : 0;
        return {
          id: c.id,
          code: c.code,
          name: c.name,
          email: c.email,
          riskProfile: c.riskProfile,
          investmentObjective: c.investmentObjective,
          horizonMonths: c.horizonMonths,
          startingCapital: startCap,
          portfolioValue: nav,
          cashBalance: Number(c.portfolio?.cashBalance ?? startCap),
          cumulativeReturn: Number(cumReturn.toFixed(6)),
          currentDrawdown: Number(c.portfolio?.currentDrawdown ?? 0),
          totalOrders: c._count.tradeOrders,
          restrictedSymbols: c.policy?.restrictedSymbols ?? [],
        };
      }),
    };
  });

  // B2. Client Detail (enforces client-scoped authorization)
  app.get("/api/clients/:clientId", async (request) => {
    const { clientId } = parseOrThrow(UuidParamSchema, request.params);
    requireClientAccess(request, clientId);

    const client = await prisma.client.findUnique({
      where: { id: clientId },
      include: {
        policy: true,
        portfolio: {
          include: {
            positions: { include: { asset: true } },
          },
        },
        tradeOrders: {
          include: { asset: true, fill: true },
          orderBy: [{ periodIndex: "desc" }, { createdAt: "desc" }],
          take: 100,
        },
        transactions: {
          orderBy: [{ periodIndex: "desc" }, { createdAt: "desc" }],
          take: 100,
        },
        snapshots: {
          orderBy: { periodIndex: "asc" },
        },
        auditEvents: {
          orderBy: { createdAt: "desc" },
          take: 100,
        },
      },
    });

    if (!client) {
      throw new NotFoundError("Client", clientId);
    }

    return { client };
  });

  // C. Portfolio Analytics
  app.get("/api/analytics", async (request) => {
    requireOperator(request);

    const latestRun = await prisma.simulationRun.findFirst({
      orderBy: { createdAt: "desc" },
    });

    const positions = await prisma.position.findMany({
      include: { asset: true },
      where: { quantity: { gt: 0 } },
    });
    const portfolios = await prisma.portfolio.findMany();

    const totalCash = portfolios.reduce((s, p) => s + Number(p.cashBalance), 0);
    const totalValue = portfolios.reduce((s, p) => s + Number(p.totalValue), 0);

    const classTotals: Record<string, number> = { CASH: totalCash };
    for (const pos of positions) {
      classTotals[pos.asset.assetClass] =
        (classTotals[pos.asset.assetClass] ?? 0) + Number(pos.marketValue);
    }

    const assetAllocation = Object.entries(classTotals).map(([assetClass, value]) => ({
      assetClass,
      value: Number(value.toFixed(2)),
      weight: totalValue > 0 ? Number((value / totalValue).toFixed(6)) : 0,
    }));

    let series: Array<{
      periodIndex: number;
      nav: number;
      periodReturn: number;
      cumulativeReturn: number;
      benchmarkCumRet: number;
      drawdown: number;
    }> = [];

    if (latestRun) {
      const snaps = await prisma.portfolioSnapshot.findMany({
        where: { runId: latestRun.id },
        orderBy: { periodIndex: "asc" },
      });
      const grouped = new Map<
        number,
        { nav: number; periodRets: number[]; cumRets: number[]; bench: number; dd: number[] }
      >();
      for (const s of snaps) {
        const g = grouped.get(s.periodIndex) ?? {
          nav: 0,
          periodRets: [],
          cumRets: [],
          bench: Number(s.benchmarkCumRet),
          dd: [],
        };
        g.nav += Number(s.nav);
        g.periodRets.push(Number(s.periodReturn));
        g.cumRets.push(Number(s.cumulativeReturn));
        g.dd.push(Number(s.drawdown));
        grouped.set(s.periodIndex, g);
      }

      series = Array.from(grouped.entries()).map(([periodIndex, g]) => ({
        periodIndex,
        nav: Number(g.nav.toFixed(2)),
        periodReturn: Number(
          (g.periodRets.reduce((a, b) => a + b, 0) / g.periodRets.length).toFixed(6),
        ),
        cumulativeReturn: Number(
          (g.cumRets.reduce((a, b) => a + b, 0) / g.cumRets.length).toFixed(6),
        ),
        benchmarkCumRet: g.bench,
        drawdown: Number((g.dd.reduce((a, b) => a + b, 0) / g.dd.length).toFixed(6)),
      }));
    }

    const periodReturns = series.map((s) => s.periodReturn);
    const navs = series.map((s) => s.nav);

    return {
      assetAllocation,
      series,
      metrics: {
        maxDrawdown: navs.length > 0 ? Number(computeMaxDrawdown(navs).toFixed(6)) : 0,
        annualizedVolatility: computeAnnualizedVolatility(periodReturns),
        sharpeRatio: computeSharpeRatio(periodReturns, 0.035),
      },
    };
  });

  // D. Agent Activity
  app.get("/api/agents", async (request) => {
    requireOperator(request);
    const query = parseOrThrow(AgentsQuerySchema, request.query);

    const decisions = await prisma.agentDecision.findMany({
      where: {
        ...(query.agentType ? { agentType: query.agentType } : {}),
        ...(query.clientId ? { clientId: query.clientId } : {}),
        ...(query.periodIndex ? { periodIndex: query.periodIndex } : {}),
      },
      include: {
        client: { select: { code: true, name: true, riskProfile: true } },
      },
      orderBy: [{ createdAt: "desc" }],
      take: query.limit,
    });

    return { decisions };
  });

  // E. Risk Monitoring
  app.get("/api/risk", async (request) => {
    requireOperator(request);

    const clients = await prisma.client.findMany({
      include: {
        policy: true,
        portfolio: {
          include: { positions: { include: { asset: true } } },
        },
      },
      orderBy: { code: "asc" },
    });

    const diagnosticsList = clients
      .filter((c) => c.policy && c.portfolio)
      .map((c) => {
        const snap = {
          portfolioId: c.portfolio!.id,
          clientId: c.id,
          cashBalance: c.portfolio!.cashBalance.toString(),
          totalValue: c.portfolio!.totalValue.toString(),
          peakValue: c.portfolio!.peakValue.toString(),
          currentDrawdown: c.portfolio!.currentDrawdown.toString(),
          positions: c.portfolio!.positions.map((p) => ({
            assetId: p.assetId,
            symbol: p.asset.symbol,
            assetClass: p.asset.assetClass,
            quantity: p.quantity.toString(),
            avgCostBasis: p.avgCostBasis.toString(),
            marketPrice: "0",
            marketValue: p.marketValue.toString(),
            weight: p.weight.toString(),
          })),
        };
        const policy = {
          clientId: c.id,
          permittedAssetClasses: c.policy!.permittedAssetClasses,
          restrictedSymbols: c.policy!.restrictedSymbols,
          maxSingleAssetWeight: Number(c.policy!.maxSingleAssetWeight),
          maxAssetClassWeight: Number(c.policy!.maxAssetClassWeight),
          maxDrawdownLimit: Number(c.policy!.maxDrawdownLimit),
          liquidityReserveRatio: Number(c.policy!.liquidityReserveRatio),
          rebalanceThreshold: Number(c.policy!.rebalanceThreshold),
          version: c.policy!.version,
        };
        const diag = computeRiskDiagnostics(snap, policy);
        return {
          clientCode: c.code,
          clientName: c.name,
          riskProfile: c.riskProfile,
          ...diag,
        };
      });

    const blockedOrders = await prisma.tradeOrder.findMany({
      where: { status: "REJECTED" },
      include: {
        client: { select: { code: true, name: true } },
        asset: { select: { symbol: true, assetClass: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return {
      clientRisk: diagnosticsList,
      alerts: diagnosticsList.filter((d) => d.warnings.length > 0),
      blockedOrders,
    };
  });

  // F. Compliance Center
  app.get("/api/compliance", async (request) => {
    requireOperator(request);
    const query = parseOrThrow(ComplianceQuerySchema, request.query);

    const [orders, auditEvents] = await Promise.all([
      prisma.tradeOrder.findMany({
        where: {
          ...(query.status ? { status: query.status } : {}),
          ...(query.clientId ? { clientId: query.clientId } : {}),
          ...(query.periodIndex ? { periodIndex: query.periodIndex } : {}),
        },
        include: {
          client: { select: { code: true, name: true, riskProfile: true } },
          asset: { select: { symbol: true, assetClass: true } },
          fill: true,
        },
        orderBy: [{ periodIndex: "desc" }, { createdAt: "desc" }],
        take: query.limit,
      }),
      prisma.auditEvent.findMany({
        where: {
          ...(query.clientId ? { clientId: query.clientId } : {}),
          ...(query.periodIndex ? { periodIndex: query.periodIndex } : {}),
        },
        include: {
          client: { select: { code: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: query.limit,
      }),
    ]);

    return { orders, auditEvents };
  });

  // G. Simulation Control
  app.get("/api/simulations", async (request) => {
    requireOperator(request);
    const runs = await prisma.simulationRun.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        periods: { orderBy: { periodIndex: "asc" } },
      },
    });
    return { runs };
  });

  app.post("/api/simulations", async (request, reply) => {
    requireOperator(request);
    const body = parseOrThrow(CreateSimulationRunBodySchema, request.body);
    const config = SimulationConfigSchema.parse(body.config ?? {});

    const run = await prisma.simulationRun.create({
      data: {
        name: body.name,
        seed: config.seed,
        totalPeriods: config.totalPeriods,
        status: "CREATED",
        config,
      },
    });

    await orchestrator.initializeRun(run.id);

    return reply.status(201).send({ run });
  });

  app.post("/api/simulations/:runId/start", async (request) => {
    requireOperator(request);
    const { runId } = parseOrThrow(RunIdParamSchema, request.params);

    const run = await prisma.simulationRun.findUnique({ where: { id: runId } });
    if (!run) throw new NotFoundError("SimulationRun", runId);

    const updated = await prisma.simulationRun.update({
      where: { id: runId },
      data: { status: "RUNNING", startedAt: run.startedAt ?? new Date() },
    });

    const nextPeriod = updated.currentPeriod + 1;
    if (queue && nextPeriod <= updated.totalPeriods) {
      await queue.add(
        "process-period",
        { runId, periodIndex: nextPeriod },
        { jobId: `run-${runId}-period-${nextPeriod}` },
      );
    }

    return { run: updated };
  });

  app.post("/api/simulations/:runId/pause", async (request) => {
    requireOperator(request);
    const { runId } = parseOrThrow(RunIdParamSchema, request.params);
    const run = await prisma.simulationRun.update({
      where: { id: runId },
      data: { status: "PAUSED" },
    });
    return { run };
  });

  app.post("/api/simulations/:runId/resume", async (request) => {
    requireOperator(request);
    const { runId } = parseOrThrow(RunIdParamSchema, request.params);
    const run = await prisma.simulationRun.update({
      where: { id: runId },
      data: { status: "RUNNING" },
    });
    const nextPeriod = run.currentPeriod + 1;
    if (queue && nextPeriod <= run.totalPeriods) {
      await queue.add(
        "process-period",
        { runId, periodIndex: nextPeriod },
        { jobId: `run-${runId}-period-${nextPeriod}` },
      );
    }
    return { run };
  });

  app.post("/api/simulations/:runId/step", async (request) => {
    requireOperator(request);
    const { runId } = parseOrThrow(RunIdParamSchema, request.params);
    const run = await prisma.simulationRun.findUnique({ where: { id: runId } });
    if (!run) throw new NotFoundError("SimulationRun", runId);

    const nextPeriod = run.currentPeriod + 1;
    if (nextPeriod > run.totalPeriods) {
      return { completed: true, currentPeriod: run.currentPeriod };
    }

    if (run.status === "CREATED") {
      await prisma.simulationRun.update({
        where: { id: runId },
        data: { status: "RUNNING", startedAt: new Date() },
      });
    }

    const summary = await orchestrator.processPeriod(runId, nextPeriod);
    return { summary };
  });

  app.post("/api/simulations/:runId/reset", async (request) => {
    requireOperator(request);
    const { runId } = parseOrThrow(RunIdParamSchema, request.params);
    parseOrThrow(ResetSimulationBodySchema, request.body);

    const run = await prisma.simulationRun.findUnique({ where: { id: runId } });
    if (!run) throw new NotFoundError("SimulationRun", runId);

    await prisma.$transaction(
      async (tx) => {
        await tx.simulationRun.delete({ where: { id: runId } });
        await tx.position.deleteMany({});
        await tx.transaction.deleteMany({
          where: { NOT: { type: "INITIAL_DEPOSIT" } },
        });
        const clients = await tx.client.findMany({
          select: { id: true, startingCapital: true },
        });
        for (const c of clients) {
          await tx.portfolio.updateMany({
            where: { clientId: c.id },
            data: {
              cashBalance: c.startingCapital,
              totalValue: c.startingCapital,
              costBasis: c.startingCapital,
              accruedFees: "0.00",
              peakValue: c.startingCapital,
              currentDrawdown: "0.000000",
              lastValuedPeriod: 0,
            },
          });
        }
      },
      { timeout: 30000, maxWait: 10000 },
    );
    return { reset: true, runId };
  });

  return app;
}
