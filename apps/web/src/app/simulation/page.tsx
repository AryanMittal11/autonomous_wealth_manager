"use client";

import { useEffect, useState } from "react";
import { Pause, Play, PlusCircle, RotateCcw, StepForward } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Badge, Card, PageHeader } from "@/components/ui";

interface SimulationRunRow {
  id: string;
  name: string;
  seed: number;
  status: string;
  currentPeriod: number;
  totalPeriods: number;
  periods: Array<{
    periodIndex: number;
    status: string;
    marketRegime: string;
  }>;
}

export default function SimulationPage() {
  const [runs, setRuns] = useState<SimulationRunRow[]>([]);
  const [runName, setRunName] = useState("2-Year Institutional Evaluation");
  const [seed, setSeed] = useState("20260101");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = () => {
    apiFetch<{ runs: SimulationRunRow[] }>("/simulations")
      .then((res) => setRuns(res.runs))
      .catch(() => {});
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);

  const createRun = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch("/simulations", {
        method: "POST",
        body: JSON.stringify({
          name: runName,
          config: { seed: Number(seed), totalPeriods: 24 },
        }),
      });
      setMessage(
        "Simulation run initialized with 24 seeded market periods. Click Start (BullMQ) to run.",
      );
      load();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const action = async (
    runId: string,
    op: "start" | "pause" | "resume" | "step" | "reset",
  ) => {
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch(`/simulations/${runId}/${op}`, {
        method: "POST",
        body: op === "reset" ? JSON.stringify({ confirm: true }) : "{}",
      });
      setMessage(`Action '${op}' executed.`);
      load();
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Simulation Control"
        subtitle="Initialize a seeded 24-month run, dispatch asynchronous BullMQ period jobs, or step period-by-period"
      />

      <Card variant="cream" className="mb-6">
        <div className="mb-3 text-sm font-extrabold text-[#09090b]">
          1. Initialize New 24-Month Simulation Run
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-zinc-700">
              Run Name
            </label>
            <input
              value={runName}
              onChange={(e) => setRunName(e.target.value)}
              className="mt-1 w-64 rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-[#09090b] focus:border-[#6c47ff] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700">
              Deterministic Seed
            </label>
            <input
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              className="mt-1 w-36 rounded-full border border-zinc-300 bg-white px-4 py-2 font-mono text-sm font-medium text-[#09090b] focus:border-[#6c47ff] focus:outline-none"
            />
          </div>
          <button
            disabled={busy}
            onClick={createRun}
            className="inline-flex items-center gap-2 rounded-full bg-[#09090b] px-5 py-2.5 text-xs font-bold text-[#c8f542] transition hover:opacity-90 disabled:opacity-50"
          >
            <PlusCircle className="h-4 w-4" />
            Initialize Run (24 Periods)
          </button>
        </div>
        {message ? (
          <div className="mt-3 rounded-xl bg-zinc-900/10 px-4 py-2 text-xs font-semibold text-zinc-900">
            {message}
          </div>
        ) : null}
      </Card>

      <div className="space-y-4">
        {runs.length === 0 ? (
          <Card className="text-sm text-zinc-400">
            No simulation runs yet. Click &ldquo;Initialize Run (24 Periods)&rdquo; above to begin.
          </Card>
        ) : (
          runs.map((run) => (
            <Card key={run.id}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-base font-extrabold text-white">
                      {run.name}
                    </span>
                    <Badge
                      variant={
                        run.status === "COMPLETED"
                          ? "success"
                          : run.status === "RUNNING"
                            ? "info"
                            : "warning"
                      }
                    >
                      {run.status}
                    </Badge>
                  </div>
                  <div className="mt-1 text-xs text-zinc-400">
                    Seed: <span className="font-mono text-zinc-200">{run.seed}</span> • Progress:{" "}
                    <span className="font-semibold text-[#c8f542]">
                      {run.currentPeriod}/{run.totalPeriods}
                    </span>{" "}
                    months
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {run.status === "CREATED" ? (
                    <button
                      disabled={busy}
                      onClick={() => action(run.id, "start")}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#c8f542] px-4 py-2 text-xs font-bold text-[#09090b] hover:opacity-90"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Start (BullMQ)
                    </button>
                  ) : null}
                  {run.status === "RUNNING" ? (
                    <button
                      disabled={busy}
                      onClick={() => action(run.id, "pause")}
                      className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-2 text-xs font-bold text-[#09090b] hover:opacity-90"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      Pause
                    </button>
                  ) : null}
                  {run.status === "PAUSED" ? (
                    <button
                      disabled={busy}
                      onClick={() => action(run.id, "resume")}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#6c47ff] px-4 py-2 text-xs font-bold text-white hover:opacity-90"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Resume
                    </button>
                  ) : null}
                  {run.currentPeriod < run.totalPeriods ? (
                    <button
                      disabled={busy}
                      onClick={() => action(run.id, "step")}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      <StepForward className="h-3.5 w-3.5" />
                      Step +1 Period
                    </button>
                  ) : null}
                  <button
                    disabled={busy}
                    onClick={() => action(run.id, "reset")}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Run
                  </button>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-6 gap-2 sm:grid-cols-12">
                {run.periods.map((p) => (
                  <div
                    key={p.periodIndex}
                    title={`Month ${p.periodIndex}: ${p.status} (${p.marketRegime})`}
                    className={`rounded-xl border px-2 py-2 text-center font-mono text-[11px] font-bold transition-all ${
                      p.status === "COMPLETED"
                        ? "border-[#c8f542]/40 bg-[#c8f542]/15 text-[#c8f542]"
                        : p.status === "PROCESSING"
                          ? "border-[#6c47ff] bg-[#6c47ff]/25 text-white animate-pulse"
                          : "border-white/[0.06] bg-white/[0.03] text-zinc-500"
                    }`}
                  >
                    M{p.periodIndex}
                  </div>
                ))}
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
