import { spawn } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../src/config.js";
import { createNodeHttpHandler } from "../src/http.js";
import { registeredToolNames } from "../src/tools.js";
import { createWorkerHandler } from "../src/worker.js";

// Dual-era protocol proofs: modern 2026-07-28 (server/discover, per-request
// _meta envelope) and legacy 2025-11-25 (initialize handshake) on the
// Worker, Node HTTP and stdio surfaces.

const MODERN_META = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientCapabilities": {},
  "io.modelcontextprotocol/clientInfo": { name: "dual-era-test", version: "0.0.0" }
};

interface RpcBody {
  result?: {
    supportedVersions?: string[];
    capabilities?: Record<string, unknown>;
    instructions?: string;
    protocolVersion?: string;
    tools?: Array<{ name: string; outputSchema?: unknown }>;
    nextCursor?: string;
    isError?: boolean;
    structuredContent?: unknown;
  };
  error?: unknown;
}

function parseRpc(text: string): RpcBody {
  const payload = text.includes("\ndata:")
    ? text.split("\n").find((line) => line.startsWith("data:"))!.slice(5)
    : text;
  return JSON.parse(payload) as RpcBody;
}

function modernRequest(host: string, method: string, params: Record<string, unknown> = {}) {
  return new Request(`https://${host}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2026-07-28",
      "mcp-method": method,
      ...(typeof params.name === "string" ? { "mcp-name": params.name } : {})
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: MODERN_META } })
  });
}

function legacyInitializeRequest(host: string) {
  return new Request(`https://${host}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
      "mcp-method": "initialize"
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "dual-era-test", version: "0.0.0" }
      }
    })
  });
}

describe("dual-era Worker handler", () => {
  afterEach(() => vi.unstubAllGlobals());
  const handler = createWorkerHandler({ MCP_ALLOWED_HOSTS: "mcp.centralmacatuba.qzz.io" });
  const host = "mcp.centralmacatuba.qzz.io";

  it("answers server/discover with supportedVersions, capabilities and instructions", async () => {
    const response = await handler(modernRequest(host, "server/discover"));
    expect(response.status).toBe(200);
    const body = parseRpc(await response.text());
    expect(body.error).toBeUndefined();
    expect(body.result?.supportedVersions).toContain("2026-07-28");
    expect(body.result?.capabilities).toMatchObject({ tools: expect.anything(), resources: expect.anything() });
    expect(body.result?.instructions).toContain("somente leitura");
    expect(body.result?.instructions).toContain("190");
  });

  it("lists all 36 tools with outputSchema over the modern era", async () => {
    const names: string[] = [];
    let cursor: string | undefined;
    do {
      const response = await handler(modernRequest(host, "tools/list", cursor ? { cursor } : {}));
      expect(response.status).toBe(200);
      const body = parseRpc(await response.text());
      expect(body.error).toBeUndefined();
      for (const tool of body.result?.tools ?? []) {
        names.push(tool.name);
        expect(tool.outputSchema).toBeDefined();
      }
      cursor = body.result?.nextCursor;
    } while (cursor);
    expect(new Set(names)).toEqual(new Set(registeredToolNames));
    expect(names).toHaveLength(36);
  });

  it("executes a tool call over the modern era with structuredContent", async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) =>
      new Response(JSON.stringify({ status: "ok", avisos: [] }), {
        status: 200,
        headers: { "content-type": "application/json" }
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    const response = await handler(
      modernRequest(host, "tools/call", { name: "avisos.verificar", arguments: {} })
    );
    expect(response.status).toBe(200);
    const body = parseRpc(await response.text());
    expect(body.error).toBeUndefined();
    expect(body.result?.isError).not.toBe(true);
    expect(body.result?.structuredContent).toBeDefined();
    expect(fetchMock).toHaveBeenCalled();
  });

  it("keeps the legacy initialize handshake working", async () => {
    const response = await handler(legacyInitializeRequest(host));
    expect(response.status).toBe(200);
    const body = parseRpc(await response.text());
    expect(body.error).toBeUndefined();
    expect(body.result?.protocolVersion).toBe("2025-11-25");
    expect(body.result?.instructions).toContain("somente leitura");
  });

  it("gates dev hosts with 403 in both eras", async () => {
    const devHandler = createWorkerHandler({
      CM_ENV: "dev",
      CM_DEV_ALLOWED_HOSTS: "mcp.centralmacatuba.qzz.io",
      MCP_ALLOWED_HOSTS: "mcp.centralmacatuba.qzz.io,evil.example"
    });
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      const modern = await devHandler(modernRequest("evil.example", "server/discover"));
      expect(modern.status).toBe(403);
      expect(await modern.json()).toEqual({ error: "dev_host_not_allowed" });
      const legacy = await devHandler(legacyInitializeRequest("evil.example"));
      expect(legacy.status).toBe(403);
      expect(await legacy.json()).toEqual({ error: "dev_host_not_allowed" });
      const allowed = await devHandler(modernRequest(host, "server/discover"));
      expect(allowed.status).toBe(200);
    } finally {
      log.mockRestore();
    }
  });
});

describe("dual-era Node HTTP handler", () => {
  async function withServer<T>(
    env: Record<string, string>,
    run: (base: string) => Promise<T>
  ): Promise<T> {
    const config = loadConfig({ MCP_ALLOWED_HOSTS: "127.0.0.1", ...env });
    const server = createServer(createNodeHttpHandler(config));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      return await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  function post(base: string, request: Request): Promise<Response> {
    return fetch(`${base}/mcp`, {
      method: "POST",
      headers: request.headers,
      body: request.body,
      // Node fetch requires duplex for streaming bodies.
      duplex: "half"
    } as RequestInit);
  }

  it("serves server/discover, legacy initialize and /health", async () => {
    await withServer({}, async (base) => {
      const discover = await post(base, modernRequest("127.0.0.1", "server/discover"));
      expect(discover.status).toBe(200);
      const discoverBody = parseRpc(await discover.text());
      expect(discoverBody.result?.supportedVersions).toContain("2026-07-28");
      expect(discoverBody.result?.instructions).toContain("somente leitura");

      const legacy = await post(base, legacyInitializeRequest("127.0.0.1"));
      expect(legacy.status).toBe(200);
      expect(parseRpc(await legacy.text()).result?.protocolVersion).toBe("2025-11-25");

      const health = await fetch(`${base}/health`);
      expect(health.status).toBe(200);
      expect(await health.json()).toEqual({ status: "ok" });
    });
  });

  it("gates dev hosts with 403 in both eras and exempts /health", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      await withServer(
        { CM_ENV: "dev", CM_DEV_ALLOWED_HOSTS: "dev.example" },
        async (base) => {
          const modern = await post(base, modernRequest("127.0.0.1", "server/discover"));
          expect(modern.status).toBe(403);
          expect(await modern.json()).toEqual({ error: "dev_host_not_allowed" });
          const legacy = await post(base, legacyInitializeRequest("127.0.0.1"));
          expect(legacy.status).toBe(403);
          const health = await fetch(`${base}/health`);
          expect(health.status).toBe(200);
          expect(await health.json()).toEqual({ status: "ok" });
        }
      );
    } finally {
      log.mockRestore();
    }
  });
});

describe("dual-era stdio transport", () => {
  function stdioExchange(message: Record<string, unknown>): Promise<RpcBody> {
    return new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        ["node_modules/tsx/dist/cli.mjs", "src/cli.ts", "--transport", "stdio"],
        { stdio: ["pipe", "pipe", "pipe"] }
      );
      let buffer = "";
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`stdio timeout; received: ${buffer}`));
      }, 30_000);
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (chunk: string) => {
        buffer += chunk;
        const line = buffer.split("\n").find((item) => item.trim().startsWith("{"));
        if (!line) return;
        clearTimeout(timer);
        child.kill();
        resolve(JSON.parse(line) as RpcBody);
      });
      child.on("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.stdin.write(`${JSON.stringify(message)}\n`);
    });
  }

  it("answers server/discover over stdio", async () => {
    const body = await stdioExchange({
      jsonrpc: "2.0",
      id: 1,
      method: "server/discover",
      params: { _meta: MODERN_META }
    });
    expect(body.error).toBeUndefined();
    expect(body.result?.supportedVersions).toContain("2026-07-28");
    expect(body.result?.instructions).toContain("somente leitura");
  }, 40_000);

  it("keeps the legacy initialize handshake over stdio", async () => {
    const body = await stdioExchange({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "dual-era-test", version: "0.0.0" }
      }
    });
    expect(body.error).toBeUndefined();
    expect(body.result?.protocolVersion).toBe("2025-11-25");
    expect(body.result?.instructions).toContain("somente leitura");
  }, 40_000);
});
