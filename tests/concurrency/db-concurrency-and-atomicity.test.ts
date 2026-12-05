import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@awm/database";
import { SimulationConfigSchema } from "@awm/domain";
import { executeApprovedOrder } from "@awm/execution-engine";
import {
  InsufficientCashError,
  InsufficientPositionError,
  OrderAlreadyProcessedError,
} from "@awm/shared";

if (!process.env.DATABASE_URL) {
  const envPath = resolve(process.cwd(), ".env");
  if (existsSync(envPath)) {
    const match = readFileSync(envPath, "utf8").match(
      /^DATABASE_URL=["']?([^"'\r\n]+)["']?/m,
    );
    if (match?.[1]) process.env.DATABASE_URL = match[1];
  }
}

const CFG = SimulationConfigSchema.parse({});

describe("DB Concurrency & Atomicity (Live PostgreSQL)", () => {
  const testClientId = randomUUID();
  const testRunId = randomUUID();
  let testPortfolioId = "";
  let testAssetId = "";

  beforeAll(async () => {
    const asset = await prisma.asset.findUniqueOrThrow({
      where: { symbol: "US_EQ_CORE" },
    });
    testAssetId = asset.id;

    await prisma.simulationRun.create({
      data: {
        id: testRunId,
        name: "QA Concurrency Test Run",
        seed: 999999,
        totalPeriods: 1,
        status: "RUNNING",
        config: CFG,
      },
    });

    const client = await prisma.client.create({
      data: {
        id: testClientId,
        code: `QA-${testClientId.slice(0, 8)}`,
        name: "QA Concurrency Client",
        email: `qa-${testClientId.slice(0, 8)}@test.awm`,
        riskProfile: "BALANCED",
        investmentObjective: "BALANCED_GROWTH",
        horizonMonths: 24,
        startingCapital: "10000.00",
        portfolio: {
          create: {
            cashBalance: "10000.00",
            totalValue: "10000.00",
            costBasis: "10000.00",
            peakValue: "10000.00",
          },
        },
      },
      include: { portfolio: true },
    });
    testPortfolioId = client.portfolio!.id;
  });

  afterAll(async () => {
    await prisma.simulationRun.deleteMany({ where: { id: testRunId } });
    await prisma.client.deleteMany({ where: { id: testClientId } });
    await prisma.$disconnect();
  });

  it("serializes concurrent BUYs via FOR UPDATE so cash never goes negative", async () => {
    const orderAId = randomUUID();
    const orderBId = randomUUID();

    await prisma.tradeOrder.createMany({
      data: [
        {
          id: orderAId,
          runId: testRunId,
          periodIndex: 1,
          clientId: testClientId,
          portfolioId: testPortfolioId,
          assetId: testAssetId,
          side: "BUY",
          quantity: "60.000000",
          estimatedPrice: "100.0000",
          idempotencyKey: `qa-buy-a-${orderAId}`,
          status: "APPROVED",
          correlationId: randomUUID(),
        },
        {
          id: orderBId,
          runId: testRunId,
          periodIndex: 1,
          clientId: testClientId,
          portfolioId: testPortfolioId,
          assetId: testAssetId,
          side: "BUY",
          quantity: "60.000000",
          estimatedPrice: "100.0000",
          idempotencyKey: `qa-buy-b-${orderBId}`,
          status: "APPROVED",
          correlationId: randomUUID(),
        },
      ],
    });

    const results = await Promise.allSettled([
      executeApprovedOrder(prisma, {
        orderId: orderAId,
        runId: testRunId,
        periodIndex: 1,
        clientId: testClientId,
        portfolioId: testPortfolioId,
        assetId: testAssetId,
        symbol: "US_EQ_CORE",
        side: "BUY",
        quantity: "60.000000",
        marketPrice: "100.0000",
        idempotencyKey: `qa-buy-a-${orderAId}`,
        correlationId: randomUUID(),
        config: CFG,
      }),
      executeApprovedOrder(prisma, {
        orderId: orderBId,
        runId: testRunId,
        periodIndex: 1,
        clientId: testClientId,
        portfolioId: testPortfolioId,
        assetId: testAssetId,
        symbol: "US_EQ_CORE",
        side: "BUY",
        quantity: "60.000000",
        marketPrice: "100.0000",
        idempotencyKey: `qa-buy-b-${orderBId}`,
        correlationId: randomUUID(),
        config: CFG,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      InsufficientCashError,
    );

    const portfolio = await prisma.portfolio.findUniqueOrThrow({
      where: { id: testPortfolioId },
    });
    expect(Number(portfolio.cashBalance)).toBeGreaterThanOrEqual(0);
    // 10000 - (60 * 100.05 + 3.00) = 3994.00
    expect(portfolio.cashBalance.toFixed(2)).toBe("3994.00");
  });

  it("prevents duplicate execution of the same orderId under concurrent calls", async () => {
    const dupOrderId = randomUUID();
    await prisma.tradeOrder.create({
      data: {
        id: dupOrderId,
        runId: testRunId,
        periodIndex: 1,
        clientId: testClientId,
        portfolioId: testPortfolioId,
        assetId: testAssetId,
        side: "BUY",
        quantity: "10.000000",
        estimatedPrice: "100.0000",
        idempotencyKey: `qa-dup-${dupOrderId}`,
        status: "APPROVED",
        correlationId: randomUUID(),
      },
    });

    const req = {
      orderId: dupOrderId,
      runId: testRunId,
      periodIndex: 1,
      clientId: testClientId,
      portfolioId: testPortfolioId,
      assetId: testAssetId,
      symbol: "US_EQ_CORE",
      side: "BUY" as const,
      quantity: "10.000000",
      marketPrice: "100.0000",
      idempotencyKey: `qa-dup-${dupOrderId}`,
      correlationId: randomUUID(),
      config: CFG,
    };

    const results = await Promise.allSettled([
      executeApprovedOrder(prisma, req),
      executeApprovedOrder(prisma, req),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(
      (results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason,
    ).toBeInstanceOf(OrderAlreadyProcessedError);

    const fills = await prisma.tradeFill.findMany({ where: { orderId: dupOrderId } });
    expect(fills).toHaveLength(1);
  });

  it("prevents overselling under concurrent SELLs and leaves rejected orders unmutated", async () => {
    // Portfolio currently holds 70 shares (60 + 10). Submit two concurrent SELLs of 50 each.
    const sell1Id = randomUUID();
    const sell2Id = randomUUID();
    const rejId = randomUUID();

    await prisma.tradeOrder.createMany({
      data: [
        {
          id: sell1Id,
          runId: testRunId,
          periodIndex: 1,
          clientId: testClientId,
          portfolioId: testPortfolioId,
          assetId: testAssetId,
          side: "SELL",
          quantity: "50.000000",
          estimatedPrice: "100.0000",
          idempotencyKey: `qa-sell-1-${sell1Id}`,
          status: "APPROVED",
          correlationId: randomUUID(),
        },
        {
          id: sell2Id,
          runId: testRunId,
          periodIndex: 1,
          clientId: testClientId,
          portfolioId: testPortfolioId,
          assetId: testAssetId,
          side: "SELL",
          quantity: "50.000000",
          estimatedPrice: "100.0000",
          idempotencyKey: `qa-sell-2-${sell2Id}`,
          status: "APPROVED",
          correlationId: randomUUID(),
        },
        {
          id: rejId,
          runId: testRunId,
          periodIndex: 1,
          clientId: testClientId,
          portfolioId: testPortfolioId,
          assetId: testAssetId,
          side: "SELL",
          quantity: "10.000000",
          estimatedPrice: "100.0000",
          idempotencyKey: `qa-rej-${rejId}`,
          status: "REJECTED",
          correlationId: randomUUID(),
        },
      ],
    });

    const sellResults = await Promise.allSettled([
      executeApprovedOrder(prisma, {
        orderId: sell1Id,
        runId: testRunId,
        periodIndex: 1,
        clientId: testClientId,
        portfolioId: testPortfolioId,
        assetId: testAssetId,
        symbol: "US_EQ_CORE",
        side: "SELL",
        quantity: "50.000000",
        marketPrice: "100.0000",
        idempotencyKey: `qa-sell-1-${sell1Id}`,
        correlationId: randomUUID(),
        config: CFG,
      }),
      executeApprovedOrder(prisma, {
        orderId: sell2Id,
        runId: testRunId,
        periodIndex: 1,
        clientId: testClientId,
        portfolioId: testPortfolioId,
        assetId: testAssetId,
        symbol: "US_EQ_CORE",
        side: "SELL",
        quantity: "50.000000",
        marketPrice: "100.0000",
        idempotencyKey: `qa-sell-2-${sell2Id}`,
        correlationId: randomUUID(),
        config: CFG,
      }),
    ]);

    expect(sellResults.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(sellResults.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(
      (sellResults.find((r) => r.status === "rejected") as PromiseRejectedResult).reason,
    ).toBeInstanceOf(InsufficientPositionError);

    // Rejected order cannot execute
    await expect(
      executeApprovedOrder(prisma, {
        orderId: rejId,
        runId: testRunId,
        periodIndex: 1,
        clientId: testClientId,
        portfolioId: testPortfolioId,
        assetId: testAssetId,
        symbol: "US_EQ_CORE",
        side: "SELL",
        quantity: "10.000000",
        marketPrice: "100.0000",
        idempotencyKey: `qa-rej-${rejId}`,
        correlationId: randomUUID(),
        config: CFG,
      }),
    ).rejects.toBeInstanceOf(OrderAlreadyProcessedError);

    const pos = await prisma.position.findUniqueOrThrow({
      where: {
        portfolioId_assetId: { portfolioId: testPortfolioId, assetId: testAssetId },
      },
    });
    expect(pos.quantity.toFixed(6)).toBe("20.000000");
  });
});
