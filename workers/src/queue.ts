import { Queue } from "bullmq";
import { Redis } from "ioredis";

export const SIMULATION_QUEUE_NAME = "simulation-periods";

export interface SimulationPeriodJobData {
  runId: string;
  periodIndex: number;
}

export function createRedisConnection(): Redis {
  return new Redis({
    host: process.env.REDIS_HOST || "localhost",
    port: Number(process.env.REDIS_PORT || "6379"),
    maxRetriesPerRequest: null,
  });
}

export function createSimulationQueue(connection: Redis): Queue<SimulationPeriodJobData> {
  return new Queue<SimulationPeriodJobData>(SIMULATION_QUEUE_NAME, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: 200,
      removeOnFail: 200,
    },
  });
}

export async function enqueuePeriodJob(
  queue: Queue<SimulationPeriodJobData>,
  runId: string,
  periodIndex: number,
): Promise<void> {
  const jobId = `run-${runId}-period-${periodIndex}`;
  await queue.add(
    "process-period",
    { runId, periodIndex },
    { jobId },
  );
}
