// @cloudflare/vitest-plugin requires Node >= 22.19. The package itself
// supports Node >= 20, so on older Node the workerd suite is skipped with a
// clear message instead of failing `pnpm test` (CI matrix: 20/22/24).
import { spawnSync } from "node:child_process";

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 19)) {
  console.log(
    `Skipping Worker runtime tests: @cloudflare/vitest-plugin requires Node >= 22.19 (current ${process.versions.node}).`
  );
  process.exit(0);
}

const result = spawnSync(
  "pnpm",
  ["exec", "vitest", "run", "--config", "vitest.worker.config.ts"],
  { stdio: "inherit" }
);
process.exit(result.status ?? 1);
