import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    globals: false,
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 30000,
    hookTimeout: 30000,
  },
  resolve: {
    alias: {
      "@awm/shared": path.resolve(__dirname, "packages/shared/src/index.ts"),
      "@awm/domain": path.resolve(__dirname, "packages/domain/src/index.ts"),
      "@awm/database": path.resolve(__dirname, "packages/database/src/index.ts"),
      "@awm/financial-engine": path.resolve(__dirname, "packages/financial-engine/src/index.ts"),
      "@awm/simulation-engine": path.resolve(__dirname, "packages/simulation-engine/src/index.ts"),
      "@awm/risk-engine": path.resolve(__dirname, "packages/risk-engine/src/index.ts"),
      "@awm/compliance-engine": path.resolve(__dirname, "packages/compliance-engine/src/index.ts"),
      "@awm/execution-engine": path.resolve(__dirname, "packages/execution-engine/src/index.ts"),
      "@awm/agents": path.resolve(__dirname, "packages/agents/src/index.ts"),
    },
  },
});
