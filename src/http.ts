import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { toNodeHandler, type NodeIncomingMessageLike } from "@modelcontextprotocol/node";
import { loadConfig, type McpConfig } from "./config.js";
import { createMcpServer } from "./server.js";

const MAX_REQUEST_BODY_SIZE = 1_048_576;

/**
 * Extracts a lowercase hostname without IPv6 brackets from the HTTP Host header.
 * Returns undefined for a missing header or a value that cannot be parsed as a URL.
 */
function requestHost(request: IncomingMessage): string | undefined {
  const raw = request.headers.host;
  if (!raw) return undefined;
  try {
    const hostname = new URL(`http://${raw}`).hostname.toLowerCase();
    return hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
  } catch {
    return undefined;
  }
}

/** Sends a small JSON error response without caching it. */
function reject(response: ServerResponse, status: number, message: string): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  response.end(JSON.stringify({ error: message }));
}

/** Adds the MCP browser transport headers only for an explicitly allowed origin. */
function applyCorsHeaders(response: ServerResponse, origin: string): void {
  response.setHeader("access-control-allow-origin", origin);
  response.setHeader("access-control-allow-methods", "GET, POST, DELETE, OPTIONS");
  response.setHeader(
    "access-control-allow-headers",
    "authorization, content-type, last-event-id, mcp-method, mcp-name, mcp-protocol-version, mcp-session-id"
  );
  response.setHeader("access-control-expose-headers", "mcp-protocol-version, mcp-session-id");
  response.setHeader("vary", "Origin");
}

type NodeRequestHandler = (request: IncomingMessage, response: ServerResponse) => Promise<void>;

/**
 * Builds the Node HTTP request handler bound to one config: dual-era MCP
 * (modern 2026-07-28 via `server/discover` and per-request `_meta`, legacy
 * 2025-11-25 via `initialize`) at /mcp through the SDK's `createMcpHandler`
 * with the stateless legacy leg, adapted by `toNodeHandler`, plus
 * `GET /health`. Host and origin allowlists guard /mcp; in CM_ENV=dev only
 * exact CM_DEV_ALLOWED_HOSTS hostnames reach /mcp (either era), while
 * /health stays exempt, and one sanitized log line is emitted per /mcp
 * request (method, pathname, status, duration — never query, body or
 * headers).
 */
export function createNodeHttpHandler(config: McpConfig): NodeRequestHandler {
  const mcpHandler = createMcpHandler(() => createMcpServer(config), {
    legacy: "stateless",
    maxRequestBodySize: MAX_REQUEST_BODY_SIZE,
    // Reporting only; the handler already shapes the error response.
    // Stay silent so request details never reach the logs.
    onerror: () => undefined
  });
  const nodeHandler = toNodeHandler(mcpHandler, {
    maxRequestBodySize: MAX_REQUEST_BODY_SIZE,
    onerror: () => undefined
  });

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const pathname = request.url?.split("?")[0];
    if (pathname === "/health") {
      if (request.method !== "GET") {
        response.setHeader("allow", "GET");
        reject(response, 405, "Method not allowed");
        return;
      }
      response.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store"
      });
      response.end(JSON.stringify({ status: "ok" }));
      return;
    }
    if (pathname !== "/mcp") {
      reject(response, 404, "Not found");
      return;
    }

    const host = requestHost(request);
    // Dev gate first, before host/origin checks, in either protocol era.
    if (config.env === "dev" && (!host || !config.devAllowedHosts.has(host))) {
      reject(response, 403, "dev_host_not_allowed");
      return;
    }
    if (!host || (!config.allowedHosts.has("*") && !config.allowedHosts.has(host))) {
      reject(response, 421, "Misdirected request");
      return;
    }

    const origin = request.headers.origin?.toLowerCase();
    if (origin && !config.allowedOrigins.has(origin)) {
      reject(response, 403, "Origin not allowed");
      return;
    }
    if (origin) applyCorsHeaders(response, origin);

    if (request.method === "OPTIONS") {
      response.writeHead(204, { "cache-control": "no-store" });
      response.end();
      return;
    }

    if (!["GET", "POST", "DELETE"].includes(request.method ?? "")) {
      response.setHeader("allow", "GET, POST, DELETE, OPTIONS");
      reject(response, 405, "Method not allowed");
      return;
    }

    try {
      await nodeHandler(request as NodeIncomingMessageLike, response);
    } catch {
      if (!response.headersSent) reject(response, 500, "MCP request failed");
      else if (!response.writableEnded) response.end();
    }
  }

  return async (request, response) => {
    if (config.env !== "dev" || request.url?.split("?")[0] !== "/mcp") {
      await handle(request, response);
      return;
    }
    const startedAt = Date.now();
    await handle(request, response);
    console.log(
      `[centralmacatuba-mcp:dev] ${request.method} /mcp ${response.statusCode} ${Date.now() - startedAt}ms`
    );
  };
}

/**
 * Starts the dual-era Streamable HTTP transport at /mcp (plus GET /health)
 * with host and origin checks. Resolves when listening; rejects
 * configuration and listener startup errors. Browser preflight is
 * supported only for explicitly allowed origins.
 */
export async function startHttpServer(): Promise<void> {
  const config = loadConfig();
  const handler = createNodeHttpHandler(config);
  const httpServer = createServer((request, response) => {
    void handler(request, response).catch(() => {
      if (!response.headersSent) reject(response, 500, "MCP request failed");
      else if (!response.writableEnded) response.end();
    });
  });

  await new Promise<void>((resolve, rejectPromise) => {
    const onError = (error: Error) => {
      httpServer.off("error", onError);
      rejectPromise(error);
    };
    httpServer.once("error", onError);
    httpServer.listen(config.httpPort, config.httpHost, () => {
      httpServer.off("error", onError);
      resolve();
    });
  });

  const shutdown = () => {
    httpServer.close(() => process.exit(0));
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}
