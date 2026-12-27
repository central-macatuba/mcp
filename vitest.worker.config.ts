import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Worker runtime tests (workerd/miniflare), separate from the Node suite in
// vitest.config.ts. Both projects read the production wrangler.jsonc;
// remoteBindings stays off so nothing reaches Cloudflare or the real API.
export default defineConfig({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest({
            remoteBindings: false,
            wrangler: { configPath: "./wrangler.jsonc" }
          })
        ],
        test: {
          name: "worker-prod",
          include: ["test/worker-runtime.test.ts"]
        }
      },
      {
        plugins: [
          cloudflareTest({
            remoteBindings: false,
            wrangler: { configPath: "./wrangler.jsonc" },
            miniflare: {
              bindings: {
                CM_ENV: "dev",
                CM_DEV_ALLOWED_HOSTS: "mcp.centralmacatuba.qzz.io"
              }
            }
          })
        ],
        test: {
          name: "worker-dev",
          include: ["test/worker-runtime-dev.test.ts"]
        }
      }
    ]
  }
});
