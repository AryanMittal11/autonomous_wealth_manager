import { describe, expect, it } from "vitest";
import { SYNTHETIC_ASSETS } from "@awm/database";
import { SimulationConfigSchema } from "@awm/domain";
import { generateMarketSeries } from "@awm/simulation-engine";

describe("Simulation Engine: Seeded Market Generator", () => {
  it("generates 24 deterministic periods and flags stress window", () => {
    const cfg = SimulationConfigSchema.parse({
      seed: 20260101,
      totalPeriods: 24,
      stressStartPeriod: 10,
      stressEndPeriod: 12,
    });

    const runA = generateMarketSeries(SYNTHETIC_ASSETS, cfg);
    const runB = generateMarketSeries(SYNTHETIC_ASSETS, cfg);

    expect(runA).toHaveLength(24);
    expect(runA).toEqual(runB);

    for (let p = 10; p <= 12; p++) {
      expect(runA[p - 1]?.regime).toBe("DRAWDOWN_STRESS");
    }

    for (const period of runA) {
      expect(period.assets).toHaveLength(SYNTHETIC_ASSETS.length);
      for (const a of period.assets) {
        expect(Number(a.price)).toBeGreaterThan(0);
      }
    }
  });
});
