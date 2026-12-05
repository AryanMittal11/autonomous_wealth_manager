# Autonomous Wealth Manager

A deterministic, auditable multi-agent portfolio simulation for **Yubi Engineering Campus Challenge – Problem 5**. The system models 50 independent synthetic client accounts over 24 monthly periods. Agents propose portfolio actions; deterministic risk and compliance engines retain final authority over trade approval.

**Repository:** https://github.com/AryanMittal11/autonomous_wealth_manager

## What it includes

- Next.js dashboard with Overview, Clients, Analytics, Agent Activity, Risk Monitoring, Compliance Center and Simulation Control.
- Fastify API with Zod request validation.
- PostgreSQL persistence through Prisma.
- Redis + BullMQ background simulation workers.
- Modular market-analysis, portfolio-manager and risk-management agents.
- Deterministic financial, risk, compliance and execution engines.
- Seeded 24-month synthetic market simulation and automated tests.

## Architecture

```text
Next.js Dashboard
       |
       v
 Fastify API -------- PostgreSQL
       |                 ^
       v                 |
 Redis / BullMQ -> Worker
                      |
                Orchestrator
                      |
       Market Analysis Agent
                      |
       Portfolio Manager Agent
                      |
        Risk Management Agent
                      |
          Deterministic Risk
                      |
       Deterministic Compliance
                /         \\
          REJECT           APPROVE
             |                |
          Audit       Atomic Execution
                              |
                       Portfolio Ledger
                              |
                     PostgreSQL + Audit
```

Agents produce structured proposals; they cannot directly mutate cash, positions or ledger records. The deterministic compliance gate evaluates the complete post-batch portfolio state before execution.

## Technology

- TypeScript, pnpm workspaces
- Next.js App Router, Tailwind CSS, shadcn/ui, Recharts
- Fastify, Zod
- PostgreSQL, Prisma
- Redis, BullMQ
- `decimal.js`, Vitest, Docker Compose

## Financial and simulation assumptions

- Decimal precision: 28; rounding: `ROUND_HALF_EVEN`.
- Money: 2 decimal places; prices: 4; quantities: 6; weights/rates: 6.
- Slippage: 5 bps; transaction fee: 5 bps with $1 minimum.
- Idle cash yield: 3.5% annualized, accrued monthly.
- Synthetic market: seeded `mulberry32` PRNG, Box–Muller factor-correlated returns, 24 monthly periods and a configurable stress window in months 10–12.
- The synthetic model is for reproducible testing, not investment advice or a market forecast. It does not model taxes or dividends and uses monthly closes and linear slippage.

## Prerequisites

Use the Node.js and pnpm versions pinned/declared by the repository and Docker with Docker Compose. The documented benchmark environment used Node.js `v24.11.1`, pnpm `9.10.0`, and Docker `29.2.0`; confirm the current lockfile and package metadata before changing tool versions.

## Run the project

The exact clean-start command must match the checked-in `package.json` scripts and `docker-compose.yml`. From the repository root, inspect available scripts:

```bash
pnpm run
```

If the repository defines the expected Compose workflow, run:

```bash
docker compose up --build
```

Stop services with:

```bash
docker compose down
```

Do not claim this command completes the full sample evaluation within three minutes unless clean build-plus-evaluation has been measured on the target environment.

## Verification

The documented benchmark command is:

```bash
pnpm benchmark
```

The benchmark record reports 50 clients × 24 periods (1,200 client-period cycles), an in-memory simulation time of 839.817 ms, market generation of 12.044 ms, and compliance validation P50/P95/P99 of 0.166/0.542/0.978 ms on Node.js `v24.11.1`, `win32 x64`, seed `20260101`.

The documented automated test record is 7 Vitest suites and 24/24 passing tests. Re-run current repository scripts before relying on these figures; scripts and results can change between commits.

## Security and operational notes

The documented API uses Bearer/HMAC-SHA256 token validation, role separation (`OPERATOR` and `CLIENT_VIEWER`), cross-client authorization checks and Zod input schemas. Configure secrets through environment variables; never commit production secrets. This is a synthetic simulation system, not a live brokerage or investment-advisory service.

## Repository layout

```text
apps/       # web dashboard and API
packages/   # shared, domain, database, financial, simulation,
            # risk, compliance, execution and agent packages
workers/    # BullMQ worker
tests/      # unit, integration, invariant, concurrency and E2E tests
scripts/    # benchmark and evaluation scripts
```

## Reproducibility and submission

Use the committed pnpm lockfile and pinned runtime versions. Provide the exact frozen Git commit SHA alongside the public repository URL. The submission write-up is in [`SUBMISSION.md`](./SUBMISSION.md); architecture details are in [`ARCHITECTURE.md`](./ARCHITECTURE.md).

**Important:** The benchmark values above are in-memory measurements, not a claim about Docker cold-start time. Run the end-to-end sample workflow from a clean environment and record its actual elapsed time before asserting compliance with the three-minute mandate.
