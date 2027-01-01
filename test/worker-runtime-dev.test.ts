/// <reference types="@cloudflare/vitest-plugin/types" />
import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

// Runs inside workerd/miniflare with CM_ENV=dev bindings overriding the
// production wrangler.jsonc vars (see vitest.worker.config.ts).
describe("Worker runtime (workerd, dev bindings)", () => {
  it("rejects hosts outside CM_DEV_ALLOWED_HOSTS with 403 dev_host_not_allowed", async () => {
    const response = await SELF.fetch("https://evil.example/mcp", { method: "POST" });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "dev_host_not_allowed" });
  });

  it("gates modern server/discover outside CM_DEV_ALLOWED_HOSTS with 403", async () => {
    const response = await SELF.fetch("https://evil.example/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": "server/discover"
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "server/discover",
        params: {
          _meta: {
            "io.modelcontextprotocol/protocolVersion": "2026-07-28",
            "io.modelcontextprotocol/clientCapabilities": {}
          }
        }
      })
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "dev_host_not_allowed" });
  });

  it("lets the allowed dev host reach the MCP transport", async () => {
    const response = await SELF.fetch("https://mcp.centralmacatuba.qzz.io/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-11-25",
        "mcp-method": "tools/list"
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} })
    });
    expect(response.status).toBe(200);
  });
});
