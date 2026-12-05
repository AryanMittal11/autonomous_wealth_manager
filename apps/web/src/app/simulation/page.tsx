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
      setMessage("Simulation run initialized with 24 seeded market periods. Click Start (BullMQ) to run.");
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

      <Card className="mb-6">
        <div className="mb-3 text-sm font-semibold text-slate-100">
          1. Initialize New 24-Month Simulation Run
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-400">Run Name</label>
            <input
              value={runName}
              onChange={(e) => setRunName(e.target.value)}
              className="mt-1 w-64 rounded-xl border border-slate-700/80 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400">Deterministic Seed</label>
            <input
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              className="mt-1 w-36 rounded-xl border border-slate-700/80 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            disabled={busy}
            onClick={createRun}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-blue-600/20 hover:bg-blue-500 disabled:opacity-50"
          >
            <PlusCircle className="h-4 w-4" />
            Initialize Run (24 Periods)
          </button>
        </div>
        {message ? (
          <div className="mt-3 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs text-blue-300">
            {message}
          </div>
        ) : null}
      </Card>

      <div className="space-y-4">
        {runs.length === 0 ? (
          <Card className="text-sm text-slate-400">
            No simulation runs yet. Click &ldquo;Initialize Run (24 Periods)&rdquo; above to begin.
          </Card>
        ) : (
          runs.map((run) => (
            <Card key={run.id}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="text-base font-bold text-slate-100">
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
                  <div className="mt-1 text-xs text-slate-400">
                    Seed: <span className="font-mono text-slate-300">{run.seed}</span> • Progress:{" "}
                    <span className="font-semibold text-slate-200">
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
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Start (BullMQ)
                    </button>
                  ) : null}
                  {run.status === "RUNNING" ? (
                    <button
                      disabled={busy}
                      onClick={() => action(run.id, "pause")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      Pause
                    </button>
                  ) : null}
                  {run.status === "PAUSED" ? (
                    <button
                      disabled={busy}
                      onClick={() => action(run.id, "resume")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Resume
                    </button>
                  ) : null}
                  {run.currentPeriod < run.totalPeriods ? (
                    <button
                      disabled={busy}
                      onClick={() => action(run.id, "step")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      <StepForward className="h-3.5 w-3.5" />
                      Step +1 Period
                    </button>
                  ) : null}
                  <button
                    disabled={busy}
                    onClick={() => action(run.id, "reset")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-900/40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Run
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-12">
                {run.periods.map((p) => (
                  <div
                    key={p.periodIndex}
                    title={`Month ${p.periodIndex}: ${p.status} (${p.marketRegime})`}
                    className={`rounded-lg border px-2 py-1.5 text-center text-[11px] font-medium ${
                      p.status === "COMPLETED"
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                        : p.status === "PROCESSING"
                          ? "border-blue-500/40 bg-blue-500/10 text-blue-300 animate-pulse"
                          : "border-slate-800 bg-slate-900/80 text-slate-500"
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
