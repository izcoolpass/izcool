import react from "@vitejs/plugin-react";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { defineConfig } from "vitest/config";

/** Integration tests read .env.local (test project only — see tests/setup/integration-guard.ts). */
const integrationEnv = existsSync(".env.local") ? (parseEnv(readFileSync(".env.local", "utf8")) as Record<string, string>) : {};

export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["tests/unit/**/*.test.ts", "src/**/*.test.ts"],
          setupFiles: ["tests/setup/server-only.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "components",
          environment: "jsdom",
          include: ["tests/unit/**/*.test.tsx", "src/**/*.test.tsx"],
          setupFiles: ["tests/setup/server-only.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          environment: "node",
          env: integrationEnv,
          include: ["tests/integration/**/*.test.ts", "tests/authz-matrix/**/*.test.ts", "tests/security/**/*.test.ts"],
          setupFiles: ["tests/setup/server-only.ts", "tests/setup/integration-guard.ts"],
          fileParallelism: false,
          testTimeout: 30_000,
        },
      },
    ],
  },
});
