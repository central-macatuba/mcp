/// <reference types="@cloudflare/vitest-plugin/types" />
import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

// Runs inside workerd/miniflare with the production wrangler.jsonc bindings
// (CM_ENV=prod). tools/list never calls the public API, so no external
// request leaves the test runtime.
describe("Worker runtime (workerd, prod bindings)", () => {
  it("lists tools over /mcp on the production host", async () => {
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
    const text = await response.text();
    const payload = text.includes("\ndata:")
      ? text.split("\n").find((line: string) => line.startsWith("data:"))!.slice(5)
      : text;
    const body = JSON.parse(payload) as { result?: { tools?: unknown[] }; error?: unknown };
    expect(body.error).toBeUndefined();
    expect(body.result?.tools?.length).toBeGreaterThan(0);
  });

  it("answers modern server/discover (2026-07-28) in workerd", async () => {
    const response = await SELF.fetch("https://mcp.centralmacatuba.qzz.io/mcp", {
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
    expect(response.status).toBe(200);
    const body = JSON.parse(await response.text()) as {
      result?: { supportedVersions?: string[]; instructions?: string };
      error?: unknown;
    };
    expect(body.error).toBeUndefined();
    expect(body.result?.supportedVersions).toContain("2026-07-28");
    expect(body.result?.instructions).toContain("somente leitura");
  });

  it("rejects hosts outside MCP_ALLOWED_HOSTS with 421", async () => {
    const response = await SELF.fetch("https://evil.example/mcp", { method: "POST" });
    expect(response.status).toBe(421);
  });
});
