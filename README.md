# Autonomous Wealth Manager (Yubi Engineering Challenge — Problem 5)

A hybrid multi-agent autonomous portfolio management platform that manages **50 isolated synthetic client portfolios** over a **24-month simulated horizon** with **zero executed compliance breaches**.

## Architecture

- **Advisory / Proposal Layer** (`packages/agents`):
  - `MarketAnalysisAgent`: Computes regime signals (`NORMAL`, `ELEVATED_VOL`, `DRAWDOWN_STRESS`) and tactical tilts.
  - `PortfolioManagerAgent`: Maps `riskProfile`, `investmentObjective`, and policy constraints into target weights and drift-triggered `TradeProposal[]`.
  - `RiskManagementAgent`: Produces diagnostic HHI concentration, liquidity, and drawdown warnings.
- **Deterministic Enforcement Core** (`packages/risk-engine`, `packages/compliance-engine`):
  - `RiskEngine`: Enforces hard quantitative limits (drawdown circuit breaker, concentration caps).
  - `ComplianceEngine`: Final-authority policy gate validating the **complete post-batch portfolio state** with deterministic prioritization (`SELL`s before `BUY`s). Rejected orders never mutate state.
- **Atomic Settlement & Ledger** (`packages/execution-engine`, `packages/database`):
  - All-or-nothing fills inside `prisma.$transaction` using PostgreSQL `SELECT ... FOR UPDATE` row locks, conditional state transitions (`APPROVED -> EXECUTING -> EXECUTED`), `TradeOrder.idempotencyKey`, and `CHECK` constraints (`"cashBalance" >= 0`, `quantity >= 0`).
- **API, Workers & Dashboard** (`apps/api`, `workers`, `apps/web`):
  - Fastify REST API with Bearer/HMAC-SHA256 authentication, client-scoped authorization, and Zod validation.
  - BullMQ + Redis worker with deterministic `jobId` deduplication and `SimulationPeriod` conditional locking.
  - Next.js App Router institutional dark-first dashboard with Recharts across 7 views (`/`, `/clients`, `/clients/[id]`, `/analytics`, `/agents`, `/risk`, `/compliance`, `/simulation`).

## One-Command Startup (Docker)

```bash
docker compose up --build
```

This starts PostgreSQL 16, Redis 7, runs Prisma migrations, seeds 10 synthetic assets and 50 isolated clients, and launches:
- **Dashboard**: `http://localhost:3000`
- **Fastify API**: `http://localhost:3001` (health check: `GET /health`)

Navigate to `http://localhost:3000/simulation` to initialize and run a 24-month simulation.

## Local Development & Verification

```bash
pnpm install
pnpm build
pnpm test          # Unit, invariant, integration, API security, and E2E 50x24 tests
pnpm benchmark     # Measured P50/P95/P99 latencies and throughput
```

## Financial Assumptions

- `decimal.js` (`precision: 28`, `ROUND_HALF_EVEN`): 2 dp money, 4 dp prices, 6 dp quantities (`ROUND_DOWN` on buy sizing).
- Fees: `max($1.00, 5 bps * grossNotional)`; Slippage: `5 bps` adverse to trade side; Cash yield: `3.5%` annualized accrued monthly.
- Seeded 2-factor synthetic market (`seed=20260101`) with a mid-horizon stress window (months 10–12).
