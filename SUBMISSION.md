# Problem 5 – Autonomous Portfolio Management System

**Candidate Name:** Aryan 
**Institution & Roll Identifier:** VIT Bhopal University | 23BSA10041  
**GitHub Repository:** https://github.com/AryanMittal11/autonomous_wealth_manager  
**Target Commit Hash:** `2530e195b0d650f01c15056676e14511cc1b7fe3`

## 1. Problem Definition

The system manages 50 independent synthetic client portfolios over 24 monthly periods while preserving client-specific investment policies and preventing unsuitable or non-compliant executed trades. The core challenge is ensuring every proposed trade is checked against the complete resulting portfolio state, while concurrent or repeated execution cannot corrupt financial state.

## 2. Solution Approach and Use Case

An operator initializes the 10-instrument asset universe and 50 seeded client profiles, then creates a reproducible simulation run. The operator can execute the run through the dashboard or API/worker workflow. Each monthly period accrues cash yield, updates valuations, gathers agent proposals, evaluates risk and compliance, executes approved orders, and records portfolio snapshots and audit events.

The design separates decision-making from authority: agents recommend actions, but deterministic risk and compliance components decide whether orders may proceed. This favors explainability and enforceable safety over unconstrained agent autonomy.

## 3. User Interface

The Next.js dashboard exposes seven views: Overview, Clients, Analytics, Agent Activity, Risk Monitoring, Compliance Center, and Simulation Control. It presents portfolio metrics, client holdings and policies, decision traces, risk signals, order outcomes, and simulation controls through the Fastify API.

## 4. System Architecture and Technical Approach

The implementation is a TypeScript pnpm monorepo. The web application uses Next.js App Router, Tailwind, shadcn/ui and Recharts; the API uses Fastify with Zod validation; PostgreSQL is accessed through Prisma; Redis and BullMQ provide background simulation jobs. Domain, financial, simulation, risk, compliance, execution, and agent logic are separated into packages.

Three agents—Market Analysis, Portfolio Manager, and Risk Management—produce structured proposals. The deterministic Risk Engine and Compliance Engine retain final authority. The execution simulator uses PostgreSQL transactions, row locks, conditional state transitions and unique idempotency keys to settle approved orders atomically.

Financial arithmetic uses `decimal.js` with precision 28 and `ROUND_HALF_EVEN`. Money is rounded to two decimal places, prices to four, quantities to six, and weights/rates to six. The simulator uses seeded `mulberry32` random generation and Box–Muller factor-correlated returns across 24 monthly periods, including a configurable stress window in months 10–12. Execution assumptions include 5 bps slippage, 5 bps fees with a $1 minimum, and 3.5% annual cash yield accrued monthly.

## 5. Invariants, Concurrency and Edge Conditions

The design enforces client/portfolio isolation, policy-compliant asset eligibility, single-asset and asset-class exposure limits, liquidity reserves, drawdown controls, non-negative cash and positions, no overselling, no duplicate execution, and atomic ledger updates. Batch compliance evaluates the complete post-batch portfolio state rather than validating orders independently. Rejected orders must not mutate portfolio state.

Concurrency controls include row locking, conditional order/period state transitions, unique idempotency keys and database constraints. The documented test plan covers financial precision, restricted assets, overspending/overselling, concentration limits, cross-client access, duplicate jobs and concurrent execution.

## 6. Empirical Benchmarks and Performance

The repository's documented benchmark uses Node.js `v24.11.1` on `win32 x64`, 50 clients, 24 periods, 10 assets and seed `20260101`. It reports 1,200 client-period cycles, 839.817 ms for the in-memory simulation, 12.044 ms for market generation, and compliance batch validation latency of P50 0.166 ms, P95 0.542 ms and P99 0.978 ms. The documented suite reports 7 Vitest suites and 24/24 passing tests.

These figures are in-memory benchmark results; they are not a clean Docker build-plus-run measurement. The synthetic market model is an evaluation workload, not a forecast: it uses stationary factor loadings outside the stress window, monthly closes, linear slippage, and omits tax and dividend modeling.

## 7. Trade-Off Analysis and Scalability Limits

PostgreSQL row locks and all-or-nothing fills prioritize correctness and auditability over maximum write throughput. At 10× scale (approximately 500 clients), sequential per-client database transactions within a period job are an expected bottleneck. Proposed next steps are per-client BullMQ sub-jobs, batched decision/audit writes, and partitioning snapshot and audit tables by run.

## 8. AI Assistance Audit Log

Antigravity was used to scaffold and implement the monorepo, Prisma schema, engines, dashboard and tests. ChatGPT was used for architecture planning, review prompts and documentation support. During verification, three Antigravity-generated issues were identified and corrected: (1) a `decimal.js` default import incompatible with the project's `NodeNext` TypeScript resolution was changed to a named `Decimal` import; (2) a PowerShell-generated UTF-16LE migration was converted to UTF-8; and (3) TypeScript errors involving a Prisma `groupBy` filter union and an unsupported `KpiCard` prop were corrected after compiler diagnostics.
