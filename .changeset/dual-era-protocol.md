---
"@centralmacatuba/mcp": patch
---

Suporte dual-era ao protocolo MCP: moderno 2026-07-28 (`server/discover`, envelope `_meta` por pedido) e legado 2025-11-25 (`initialize`) no Worker, no HTTP Node e no stdio, via `createMcpHandler` (legado stateless) e `serveStdio` do SDK oficial. As 36 ferramentas, `outputSchema`, `instructions`, MCP Apps, allowlists de host/origin e o gate `CM_ENV=dev` seguem os mesmos nas duas eras; o HTTP Node também responde `GET /health`.
