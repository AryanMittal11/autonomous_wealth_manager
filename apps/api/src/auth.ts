import { createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyRequest } from "fastify";
import { ForbiddenClientAccessError, UnauthorizedError } from "@awm/shared";

export type AuthRole = "OPERATOR" | "CLIENT_VIEWER";

export interface AuthContext {
  role: AuthRole;
  clientId?: string;
}

declare module "fastify" {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

function getOperatorToken(): string {
  return process.env.API_OPERATOR_TOKEN || "awm-dev-operator-token-2026";
}

function getHmacSecret(): string {
  return process.env.API_JWT_SECRET || "awm-dev-hmac-secret-2026";
}

export function signClientViewerToken(clientId: string): string {
  const sig = createHmac("sha256", getHmacSecret())
    .update(clientId)
    .digest("hex");
  return `client:${clientId}:${sig}`;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function parseAuthToken(rawToken: string | undefined): AuthContext | null {
  if (!rawToken) return null;
  const token = rawToken.startsWith("Bearer ") ? rawToken.slice(7).trim() : rawToken.trim();
  if (!token) return null;

  if (safeEqual(token, getOperatorToken())) {
    return { role: "OPERATOR" };
  }

  if (token.startsWith("client:")) {
    const parts = token.split(":");
    if (parts.length === 3) {
      const clientId = parts[1]!;
      const sig = parts[2]!;
      const expected = createHmac("sha256", getHmacSecret())
        .update(clientId)
        .digest("hex");
      if (safeEqual(sig, expected)) {
        return { role: "CLIENT_VIEWER", clientId };
      }
    }
  }

  return null;
}

export function authenticateRequest(request: FastifyRequest): AuthContext {
  const headerToken =
    (request.headers.authorization as string | undefined) ||
    (request.headers["x-api-key"] as string | undefined);
  const ctx = parseAuthToken(headerToken);
  if (!ctx) {
    throw new UnauthorizedError("Missing or invalid API credentials");
  }
  request.auth = ctx;
  return ctx;
}

export function requireOperator(request: FastifyRequest): void {
  if (!request.auth || request.auth.role !== "OPERATOR") {
    throw new ForbiddenClientAccessError("operator-only");
  }
}

export function requireClientAccess(request: FastifyRequest, clientId: string): void {
  if (!request.auth) {
    throw new UnauthorizedError();
  }
  if (request.auth.role === "OPERATOR") return;
  if (request.auth.clientId !== clientId) {
    throw new ForbiddenClientAccessError(clientId);
  }
}
