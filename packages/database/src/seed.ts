import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { prisma } from "./client.js";
import { generateSyntheticClients, SYNTHETIC_ASSETS } from "./seed-data.js";

if (!process.env.DATABASE_URL) {
  for (const candidate of [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")]) {
    if (existsSync(candidate)) {
      const match = readFileSync(candidate, "utf8").match(/^DATABASE_URL=["']?([^"'\r\n]+)["']?/m);
      if (match?.[1]) {
        process.env.DATABASE_URL = match[1];
        break;
      }
    }
  }
}

export async function seedDatabase(seed = 20260101): Promise<{
  assetsCount: number;
  clientsCount: number;
}> {
  for (const asset of SYNTHETIC_ASSETS) {
    await prisma.asset.upsert({
      where: { symbol: asset.symbol },
      update: {
        name: asset.name,
        assetClass: asset.assetClass,
        initialPrice: asset.initialPrice,
        annualizedReturn: asset.annualizedReturn,
        annualizedVolTarget: asset.annualizedVolTarget,
        equityBeta: asset.equityBeta,
        rateBeta: asset.rateBeta,
        isTradable: asset.isTradable,
      },
      create: asset,
    });
  }

  const clients = generateSyntheticClients(seed);
  for (const item of clients) {
    const existing = await prisma.client.findUnique({
      where: { code: item.code },
      include: { portfolio: true },
    });

    if (!existing) {
      await prisma.$transaction(
        async (tx) => {
          const created = await tx.client.create({
            data: {
              code: item.code,
              name: item.name,
              email: item.email,
              riskProfile: item.riskProfile,
              investmentObjective: item.investmentObjective,
              horizonMonths: item.horizonMonths,
              startingCapital: item.startingCapital,
              policy: {
                create: item.policy,
              },
              portfolio: {
                create: {
                  cashBalance: item.startingCapital,
                  totalValue: item.startingCapital,
                  costBasis: item.startingCapital,
                  peakValue: item.startingCapital,
                  currentDrawdown: "0",
                  lastValuedPeriod: 0,
                },
              },
            },
            include: { portfolio: true },
          });

          if (created.portfolio) {
            await tx.transaction.create({
              data: {
                portfolioId: created.portfolio.id,
                clientId: created.id,
                periodIndex: 0,
                type: "INITIAL_DEPOSIT",
                amount: item.startingCapital,
                balanceAfter: item.startingCapital,
                referenceId: `SEED-${item.code}`,
              },
            });
          }
        },
        { timeout: 20000, maxWait: 10000 },
      );
    }
  }

  return {
    assetsCount: SYNTHETIC_ASSETS.length,
    clientsCount: clients.length,
  };
}

const isMain =
  typeof process !== "undefined" &&
  process.argv[1] &&
  (process.argv[1].endsWith("seed.ts") || process.argv[1].endsWith("seed.js"));

if (isMain) {
  seedDatabase()
    .then((res) => {
      console.log(`Seeded ${res.assetsCount} assets and ${res.clientsCount} clients.`);
      return prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error("Seed failed:", err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
