import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    // Worker runtime tests run in workerd via vitest.worker.config.ts.
    exclude: ["**/node_modules/**", "test/worker-runtime*.test.ts"],
    coverage: { reporter: ["text", "lcov"] }
  }
});
