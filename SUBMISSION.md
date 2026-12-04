# Autonomous Wealth Manager — Technical Submission

## 1. Problem Definition & Workflow
Problem 5 requires managing 50 independent client accounts across a two-year (24-month) horizon with zero compliance breaches or unsuitable executed trades. Operators initialize the 10-asset universe and 50 synthetic client profiles (`CLI-001`–`CLI-050`), create a seeded `SimulationRun`, and execute 24 monthly periods via BullMQ workers or synchronous stepping. Each period accrues cash yield, valuates holdings, runs multi-agent proposals, enforces deterministic risk/compliance gates, settles approved trades atomically, and persists `PortfolioSnapshot` and `AuditEvent` records.

## 2. User Interface
The Next.js App Router dashboard (`apps/web`) provides seven live-data views proxied securely to Fastify: **Overview** (AUM, returns, executed/blocked counts, equity curve vs. 60/40 benchmark), **Clients** (50-account searchable table + per-client holdings, policy limits, orders, and return curves), **Analytics** (allocation, drawdown, volatility, Sharpe), **Agent Activity** (correlated reasoning traces), **Risk Monitoring** (HHI concentration, circuit breakers), **Compliance Center** (filterable orders + CSV export), and **Simulation Control** (create, start, pause, resume, step, reset).

## 3. Architecture & Financial Math
We use a **hybrid multi-agent architecture**: `MarketAnalysisAgent`, `PortfolioManagerAgent`, and `RiskManagementAgent` emit structured proposals, while deterministic `RiskEngine` and `ComplianceEngine` hold final authority. No agent or LLM can mutate cash or holdings.

All arithmetic uses `decimal.js` (`precision: 28`, `ROUND_HALF_EVEN`; 2 dp money, 4 dp prices, 6 dp quantities):
- **Execution price**: `price * (1 ± slippageBps/10000)` (`5 bps`).
- **Fee**: `max($1.00, round2(grossNotional * 5 bps))`.
- **Cash yield**: `round2(cash * 0.035 / 12)` monthly.
- **Metrics**: Period/cumulative returns, running-peak drawdown, annualized volatility, and Sharpe ratio (`N >= 3` guard).
- **Synthetic Market**: Seeded `mulberry32` + Box-Muller 2-factor model over 24 periods with a months 10–12 drawdown stress window. Limitations: stationary factor loadings outside stress, discrete monthly closes, linear slippage, and no tax/dividend modeling.

## 4. Invariants, Concurrency & Security
Twelve invariants (`INV-01`–`INV-12`) are enforced across engine and PostgreSQL layers:
- **Batch Compliance**: `ComplianceEngine.validateBatch` sorts `SELL`s before `BUY`s and evaluates the **complete post-batch portfolio state** so individually valid orders cannot collectively breach `maxAssetClassWeight`, `maxSingleAssetWeight`, or `liquidityReserveRatio`. Rejected orders never mutate state.
- **Concurrency & Idempotency**: `ExecutionSimulator` uses all-or-nothing fills inside `prisma.$transaction` with `SELECT ... FOR UPDATE` row locks on `Portfolio` and `Position`, conditional `UPDATE ... WHERE status = 'APPROVED'`, `idempotencyKey` uniqueness, PostgreSQL `CHECK` constraints (`"cashBalance" >= 0`, `quantity >= 0`), and `SimulationPeriod(runId, periodIndex)` conditional locks (`PENDING -> PROCESSING`) with deterministic BullMQ `jobId`s.
- **API Security**: Fastify `onRequest` hook validates Bearer/HMAC-SHA256 tokens (`OPERATOR` vs. `CLIENT_VIEWER` with `403` cross-client enforcement) and Zod schemas on all inputs.

## 5. Measured Benchmarks & Assumptions
Measured on Node.js `v24.11.1` (`win32 x64`), 50 clients × 24 periods (1,200 client-period cycles), 10 assets, `seed=20260101` (`pnpm benchmark`):
- **Market generation**: `12.044 ms`
- **Total in-memory simulation**: `839.817 ms` (`1,428.9` client-periods/sec; `596` approved orders, `0` executed breaches)
- **Compliance batch validation**: `P50 = 0.166 ms`, `P95 = 0.542 ms`, `P99 = 0.978 ms`
- **Client cycle**: `P50 = 0.528 ms`, `P95 = 1.443 ms`, `P99 = 2.544 ms`
- **Period (50 clients)**: `P50 = 30.585 ms`, `P95 = 56.963 ms`, `P99 = 119.578 ms`
- **Automated tests**: 7 Vitest suites, 24/24 tests passing (unit, invariant, integration, API security, 50×24 E2E).

## 6. Trade-offs & 10x Scalability
Using PostgreSQL `FOR UPDATE` row locks and all-or-nothing fills prioritizes financial correctness over lock-free throughput. At 10x scale (500+ clients), sequential per-client DB transactions inside one period job become the primary bottleneck. This is addressed by sharding period execution into per-client BullMQ sub-jobs (since portfolios are isolated), batching `AgentDecision`/`AuditEvent` inserts, and partitioning `PortfolioSnapshot`/`AuditEvent` tables by `runId`.

## 7. AI-Assistance Audit Log
AI coding assistance (Antigravity) was used to scaffold the monorepo, Prisma schema, engines, dashboard, and tests. Three concrete AI-generated errors were caught and fixed during verification:
1. **`decimal.js` `NodeNext` import**: `import Decimal from "decimal.js"` failed `tsc` under `NodeNext` resolution; diagnosed and fixed to named `import { Decimal } from "decimal.js"`.
2. **UTF-16LE migration encoding**: PowerShell redirection wrote `migration.sql` as UTF-16LE; detected via file inspection and converted to UTF-8 without BOM for PostgreSQL compatibility.
3. **Prisma `groupBy` & React `KpiCard` types**: `tsc` caught an optional `where` union in `apps/api/src/server.ts` and an unsupported `tone="info"` prop in `apps/web/src/app/risk/page.tsx`; both were fixed cleanly.
