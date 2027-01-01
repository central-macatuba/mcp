import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkerHandler } from "../src/worker.js";
import { registeredToolNames } from "../src/tools.js";

const handler = createWorkerHandler({
  MCP_ALLOWED_HOSTS: "mcp.centralmacatuba.qzz.io",
  MCP_ALLOWED_ORIGINS: "https://client.example"
});

function mcpRequest(method: string, params: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  return new Request("https://mcp.centralmacatuba.qzz.io/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
      "mcp-method": method,
      ...headers
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params
    })
  });
}

async function rpc(response: Response) {
  const text = await response.text();
  const payload = text.startsWith("event:") || text.includes("\ndata:")
    ? text.split("\n").find((line) => line.startsWith("data:"))!.slice(5)
    : text;
  return JSON.parse(payload) as {
    result?: { tools?: Array<{ name: string; outputSchema?: unknown }>; nextCursor?: string; isError?: boolean; instructions?: string };
    error?: unknown;
  };
}

describe("Cloudflare Workers transport", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists the full 36-tool catalog over the Worker handler", async () => {
    const names: string[] = [];
    const withOutputSchema: string[] = [];
    let cursor: string | undefined;
    do {
      const response = await handler(mcpRequest("tools/list", cursor ? { cursor } : {}));
      expect(response.status).toBe(200);
      const body = await rpc(response);
      expect(body.error).toBeUndefined();
      names.push(...(body.result?.tools ?? []).map((tool) => tool.name));
      withOutputSchema.push(...(body.result?.tools ?? []).filter((tool) => tool.outputSchema).map((tool) => tool.name));
      cursor = body.result?.nextCursor;
    } while (cursor);
    expect(names).toHaveLength(36);
    expect(new Set(names)).toEqual(new Set(registeredToolNames));
    expect(new Set(withOutputSchema)).toEqual(new Set(registeredToolNames));
  });

  it("sends instructions on initialize", async () => {
    const response = await handler(mcpRequest("initialize", {
      protocolVersion: "2025-11-25",
      capabilities: {},
      clientInfo: { name: "test", version: "0.0.0" }
    }));
    expect(response.status).toBe(200);
    const body = await rpc(response);
    expect(body.result?.instructions).toContain("somente leitura");
    expect(body.result?.instructions).toContain("sem vínculo com a Prefeitura");
    expect(body.result?.instructions).toContain("190");
    expect(body.result?.instructions).toContain("193");
    expect(body.result?.instructions).toContain("192");
  });

  it("executes a data tool through the public API fetch", async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) =>
      new Response(JSON.stringify({ status: "ok", avisos: [] }), {
        status: 200,
        headers: { "content-type": "application/json" }
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    const response = await handler(
      mcpRequest("tools/call", { name: "avisos.verificar", arguments: {} }, { "mcp-name": "avisos.verificar" })
    );
    expect(response.status).toBe(200);
    const body = await rpc(response);
    expect(body.error).toBeUndefined();
    expect(body.result?.isError).not.toBe(true);
    expect(fetchMock).toHaveBeenCalled();
    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl).toContain("publica.api.centralmacatuba.qzz.io");
  });

  it("rejects other paths, unlisted hosts and unlisted origins", async () => {
    expect((await handler(new Request("https://mcp.centralmacatuba.qzz.io/other"))).status).toBe(404);
    expect((await handler(new Request("https://evil.example/mcp"))).status).toBe(421);
    const origin = await handler(
      mcpRequest("tools/list", {}, { origin: "https://evil.example" })
    );
    expect(origin.status).toBe(403);
  });

  it("gates dev requests by exact hostname before the MCP transport", async () => {
    const devHandler = createWorkerHandler({
      CM_ENV: "dev",
      CM_DEV_ALLOWED_HOSTS: "mcp.centralmacatuba.qzz.io",
      MCP_ALLOWED_HOSTS: "mcp.centralmacatuba.qzz.io,evil.example"
    });
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      const blocked = await devHandler(new Request("https://evil.example/mcp?token=segredo"));
      expect(blocked.status).toBe(403);
      expect(await blocked.json()).toEqual({ error: "dev_host_not_allowed" });
      const allowed = await devHandler(mcpRequest("tools/list"));
      expect(allowed.status).toBe(200);
      const lines = log.mock.calls.map((call) => String(call[0]));
      expect(lines).toHaveLength(2);
      expect(lines[0]).toMatch(/^\[centralmacatuba-mcp:dev\] GET \/mcp 403 \d+ms$/);
      expect(lines.join("\n")).not.toContain("segredo");
    } finally {
      log.mockRestore();
    }
  });

  it("keeps prod behavior unchanged and silent", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      expect((await handler(new Request("https://evil.example/mcp"))).status).toBe(421);
      expect((await handler(mcpRequest("tools/list"))).status).toBe(200);
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it("answers CORS preflight only for explicitly allowed origins", async () => {
    const response = await handler(
      new Request("https://mcp.centralmacatuba.qzz.io/mcp", {
        method: "OPTIONS",
        headers: { origin: "https://client.example" }
      })
    );
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("https://client.example");
  });
});
