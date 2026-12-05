# Architecture and Engineering Notes

## 1. System boundaries

The system is organized as a pnpm monorepo with a Next.js presentation layer, Fastify API, PostgreSQL persistence, Redis/BullMQ job transport, and TypeScript domain packages. The dashboard communicates with the API; the API validates requests and controls simulation state; workers process period jobs.

## 2. Decision pipeline

1. The simulation engine produces deterministic monthly market observations.
2. `MarketAnalysisAgent` interprets market conditions and emits a structured view.
3. `PortfolioManagerAgent` proposes target allocations and candidate orders.
4. `RiskManagementAgent` contributes risk recommendations.
5. The deterministic Risk Engine checks exposure, liquidity and drawdown constraints.
6. `ComplianceEngine` evaluates orders against each client's policy using the complete post-batch portfolio state.
7. Approved orders are passed to the execution simulator; rejected orders are recorded with reason codes.
8. Execution, ledger and audit records are committed atomically.

Agents are advisory components. They do not directly change balances or positions.

## 3. Financial conventions

The documented implementation uses `decimal.js` with precision 28 and `ROUND_HALF_EVEN`. Monetary amounts use two decimal places, prices four, quantities six, and weights/rates six. Execution applies 5 bps slippage and 5 bps fees with a $1 minimum. Idle cash accrues at a 3.5% annual rate divided monthly.

For a buy, execution price is market price multiplied by `1 + slippageBps / 10000`; for a sell it is multiplied by `1 - slippageBps / 10000`. Fee is the greater of the minimum fee and the rounded notional fee. Period return is `(endingNAV - startingNAV) / startingNAV`; drawdown is measured from the running peak. Annualized volatility uses monthly return standard deviation multiplied by `sqrt(12)`. Sharpe calculation is guarded until at least three observations exist.

## 4. Market simulation

The documented market generator uses a seeded `mulberry32` pseudo-random generator and Box–Muller normal sampling with a two-factor correlated-return model. It simulates 10 instruments over 24 monthly periods and includes a configurable stress regime in months 10–12. Reusing the same seed and configuration is intended to reproduce the same synthetic path.

Limitations: the model is synthetic, uses monthly closes and linear slippage, assumes stationary factor loadings outside the stress window, and does not model taxes or dividends. It is not a calibrated real-market forecasting model.

## 5. Persistence and concurrency

The documented execution path uses PostgreSQL transactions, row locks on portfolio and position records, conditional state transitions, unique idempotency keys and database checks for non-negative cash/quantity. Simulation periods are uniquely identified by run and period. These mechanisms are intended to prevent duplicate processing and concurrent balance corruption.

The reported fill model is all-or-nothing. Partial fills are outside the current model and should be described as a future extension rather than implied as supported.

## 6. Security model

The project documentation describes Bearer/HMAC-SHA256 token validation, `OPERATOR` and `CLIENT_VIEWER` roles, cross-client access enforcement, and Zod validation. Before production use, secrets management, token rotation, key storage, rate limiting, observability, backup/recovery, and a formal threat model would require further review.

## 7. Scale considerations

At roughly 10× client volume, sequential per-client database transactions within a period job are an expected bottleneck. Proposed improvements are independent per-client BullMQ sub-jobs, batched `AgentDecision` and `AuditEvent` inserts, and partitioning snapshot and audit tables by simulation run. Any parallelization must preserve per-portfolio serialization and idempotency.
