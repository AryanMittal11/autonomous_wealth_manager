import { describe, expect, it } from "vitest";
import { buildServer } from "../../apps/api/src/server.js";
import { signClientViewerToken } from "../../apps/api/src/auth.js";
import type { PrismaClient } from "@awm/database";

const MOCK_PRISMA = {} as unknown as PrismaClient;

describe("API Security: Authentication, Authorization & Zod Validation", () => {
  const app = buildServer({ prisma: MOCK_PRISMA });

  it("allows /health without authentication", async () => {
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
  });

  it("returns 401 Unauthorized when credentials are missing or invalid", async () => {
    const res1 = await app.inject({ method: "GET", url: "/api/overview" });
    expect(res1.statusCode).toBe(401);

    const res2 = await app.inject({
      method: "GET",
      url: "/api/overview",
      headers: { authorization: "Bearer wrong-token" },
    });
    expect(res2.statusCode).toBe(401);
  });

  it("returns 403 Forbidden when CLIENT_VIEWER accesses operator routes or another client", async () => {
    const clientA = "00000000-0000-0000-0000-000000000001";
    const clientB = "00000000-0000-0000-0000-000000000002";
    const tokenA = signClientViewerToken(clientA);

    const overviewRes = await app.inject({
      method: "GET",
      url: "/api/overview",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(overviewRes.statusCode).toBe(403);

    const otherClientRes = await app.inject({
      method: "GET",
      url: `/api/clients/${clientB}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(otherClientRes.statusCode).toBe(403);
  });

  it("returns 400 Bad Request on invalid Zod params or body", async () => {
    const opToken = process.env.API_OPERATOR_TOKEN || "awm-dev-operator-token-2026";

    const badUuid = await app.inject({
      method: "GET",
      url: "/api/clients/not-a-uuid",
      headers: { authorization: `Bearer ${opToken}` },
    });
    expect(badUuid.statusCode).toBe(400);

    const badReset = await app.inject({
      method: "POST",
      url: "/api/simulations/00000000-0000-0000-0000-000000000001/reset",
      headers: { authorization: `Bearer ${opToken}` },
      payload: { confirm: false },
    });
    expect(badReset.statusCode).toBe(400);
  });
});
