FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.10.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY workers/package.json ./workers/
COPY packages/shared/package.json ./packages/shared/
COPY packages/domain/package.json ./packages/domain/
COPY packages/database/package.json ./packages/database/
COPY packages/financial-engine/package.json ./packages/financial-engine/
COPY packages/simulation-engine/package.json ./packages/simulation-engine/
COPY packages/risk-engine/package.json ./packages/risk-engine/
COPY packages/compliance-engine/package.json ./packages/compliance-engine/
COPY packages/execution-engine/package.json ./packages/execution-engine/
COPY packages/agents/package.json ./packages/agents/
RUN pnpm install --frozen-lockfile

FROM deps AS builder
COPY . .
ENV DATABASE_URL="postgresql://awm:awm_password@localhost:5432/awm_db?schema=public"
RUN pnpm --filter @awm/database exec prisma generate
RUN pnpm -r --filter "!@awm/web" build
RUN pnpm --filter @awm/web build

FROM builder AS migrator
CMD ["sh", "-c", "pnpm --filter @awm/database db:migrate && pnpm --filter @awm/database db:seed"]

FROM builder AS api
EXPOSE 3001
CMD ["node", "apps/api/dist/index.js"]

FROM builder AS worker
CMD ["node", "workers/dist/worker.js"]

FROM builder AS web
EXPOSE 3000
CMD ["pnpm", "--filter", "@awm/web", "start"]
