import { describe, expect, it } from "vitest";
import {
  D,
  SeededRandom,
  floorQty,
  roundMoney,
  roundPrice,
  roundQty,
  roundWeight,
} from "@awm/shared";
import { SimulationConfigSchema } from "@awm/domain";
import { SYNTHETIC_ASSETS, generateSyntheticClients } from "@awm/database";

describe("Foundation: Decimal & PRNG", () => {
  it("applies ROUND_HALF_EVEN (banker's rounding) for monetary values", () => {
    expect(roundMoney("10.125").toFixed(2)).toBe("10.12");
    expect(roundMoney("10.135").toFixed(2)).toBe("10.14");
    expect(roundPrice("100.12345").toFixed(4)).toBe("100.1234");
    expect(roundQty("1.1234565").toFixed(6)).toBe("1.123456");
    expect(floorQty("1.1234569").toFixed(6)).toBe("1.123456");
    expect(roundWeight("0.1234567").toFixed(6)).toBe("0.123457");
  });

  it("produces bit-identical sequences from SeededRandom", () => {
    const a = new SeededRandom(20260101);
    const b = new SeededRandom(20260101);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });
});

describe("Foundation: Domain & Seeder", () => {
  it("parses default SimulationConfig", () => {
    const cfg = SimulationConfigSchema.parse({});
    expect(cfg.seed).toBe(20260101);
    expect(cfg.totalPeriods).toBe(24);
    expect(cfg.feeBps).toBe(5);
    expect(cfg.slippageBps).toBe(5);
  });

  it("generates 10 synthetic assets and 50 deterministic clients with valid policies", () => {
    expect(SYNTHETIC_ASSETS).toHaveLength(10);
    const clientsA = generateSyntheticClients(20260101);
    const clientsB = generateSyntheticClients(20260101);
    expect(clientsA).toHaveLength(50);
    expect(clientsA).toEqual(clientsB);

    const codes = new Set(clientsA.map((c) => c.code));
    expect(codes.size).toBe(50);

    for (const c of clientsA) {
      expect(D(c.startingCapital).gte(50000)).toBe(true);
      expect(c.policy.permittedAssetClasses.length).toBeGreaterThan(0);
      expect(D(c.policy.maxSingleAssetWeight).lte(c.policy.maxAssetClassWeight)).toBe(true);
    }
  });
});
