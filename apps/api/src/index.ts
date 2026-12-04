import { prisma } from "@awm/database";
import { Logger } from "@awm/shared";
import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { buildServer } from "./server.js";

const logger = new Logger("API");

async function main() {
  const redis = new Redis({
    host: process.env.REDIS_HOST || "localhost",
    port: Number(process.env.REDIS_PORT || "6379"),
    maxRetriesPerRequest: null,
  });

  const queue = new Queue<{ runId: string; periodIndex: number }>(
    "simulation-periods",
    { connection: redis },
  );

  const app = buildServer({ prisma, queue });
  const port = Number(process.env.API_PORT || "3001");
  const host = process.env.API_HOST || "0.0.0.0";

  await app.listen({ port, host });
  logger.info(`Fastify API listening on http://${host}:${port}`);

  const shutdown = async () => {
    await app.close();
    await queue.close();
    await redis.quit();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

main().catch((err) => {
  logger.error("Failed to start API server", { error: String(err) });
  process.exit(1);
});
