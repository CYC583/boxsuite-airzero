import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    globals: false,
    // The benchmark and ML tests are CPU-bound for tens of seconds. Child processes (instead of
    // worker threads) keep Vitest's worker RPC responsive on 2-core CI runners.
    pool: "forks",
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
