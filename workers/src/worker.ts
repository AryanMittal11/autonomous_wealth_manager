import { Worker } from "bullmq";
import { prisma } from "@awm/database";
import { PortfolioOrchestrator } from "@awm/agents";
import { SimulationConfigSchema } from "@awm/domain";
import { Logger } from "@awm/shared";
import {
  SIMULATION_QUEUE_NAME,
  createRedisConnection,
  createSimulationQueue,
  enqueuePeriodJob,
  type SimulationPeriodJobData,
} from "./queue.js";

const logger = new Logger("SimulationWorker");

export function startSimulationWorker(): {
  worker: Worker<SimulationPeriodJobData>;
  shutdown: () => Promise<void>;
} {
  const connection = createRedisConnection();
  const queue = createSimulationQueue(connection);
  const orchestrator = new PortfolioOrchestrator(prisma);

  const worker = new Worker<SimulationPeriodJobData>(
    SIMULATION_QUEUE_NAME,
    async (job) => {
      const { runId, periodIndex } = job.data;
      const run = await prisma.simulationRun.findUnique({
        where: { id: runId },
      });
      if (!run) {
        logger.warn("SimulationRun not found; skipping job", { runId, periodIndex });
        return;
      }
      if (run.status === "PAUSED" || run.status === "COMPLETED" || run.status === "FAILED") {
        logger.info("SimulationRun not RUNNING; halting progression", {
          runId,
          status: run.status,
          periodIndex,
        });
        return;
      }

      const startMs = Date.now();
      const summary = await orchestrator.processPeriod(runId, periodIndex);
      const durationMs = Date.now() - startMs;

      logger.info("Processed simulation period", {
        ...summary,
        durationMs,
      });

      const cfg = SimulationConfigSchema.parse(run.config);
      if (!summary.skipped && periodIndex < cfg.totalPeriods) {
        const refreshed = await prisma.simulationRun.findUnique({
          where: { id: runId },
        });
        if (refreshed?.status === "RUNNING") {
          await enqueuePeriodJob(queue, runId, periodIndex + 1);
        }
      }
    },
    {
      connection,
      concurrency: 2,
    },
  );

  worker.on("failed", (job, err) => {
    logger.error("Simulation job failed", {
      jobId: job?.id,
      error: err.message,
    });
  });

  const shutdown = async () => {
    await worker.close();
    await queue.close();
    await connection.quit();
    await prisma.$disconnect();
  };

  return { worker, shutdown };
}

const isMain =
  typeof process !== "undefined" &&
  process.argv[1] &&
  (process.argv[1].endsWith("worker.ts") || process.argv[1].endsWith("worker.js"));

if (isMain) {
  const { shutdown } = startSimulationWorker();
  logger.info("Simulation worker started");
  process.on("SIGINT", () => void shutdown().then(() => process.exit(0)));
  process.on("SIGTERM", () => void shutdown().then(() => process.exit(0)));
}
