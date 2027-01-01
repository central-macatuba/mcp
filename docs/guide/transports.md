# Transportes

O pacote oferece dois transportes oficiais, ambos **dual-era**: protocolo moderno **2026-07-28** (`server/discover`, envelope `_meta` por pedido) e legado **2025-11-25** (`initialize`), com as mesmas 36 ferramentas, `outputSchema`, `instructions` e MCP Apps nas duas eras.

## STDIO

Use STDIO para integrações locais em que o cliente inicia o processo do servidor. O protocolo trafega por entrada e saída padrão; mantenha stdout reservado às mensagens MCP.

```bash
npx @centralmacatuba/mcp --transport stdio
```

## Streamable HTTP

Use Streamable HTTP para executar o servidor como serviço acessível pela rede. O endpoint MCP é `/mcp`.

```bash
MCP_HTTP_PORT=3000 MCP_HTTP_HOST=0.0.0.0 MCP_ALLOWED_HOSTS=mcp.example.test node dist/cli.js --transport http
```

A implementação utiliza modo stateless (legado stateless no `createMcpHandler` do SDK). O transporte HTTP valida Host e Origin de acordo com as allowlists configuradas e, em `CM_ENV=dev`, rejeita hostnames fora de `CM_DEV_ALLOWED_HOSTS` com `403 dev_host_not_allowed` nas duas eras. O HTTP Node também responde `GET /health` com `{"status":"ok"}`, isento do gate dev. Em produção, utilize TLS e um proxy reverso corretamente configurado.

## Escolha do transporte

| Cenário | Transporte |
| --- | --- |
| Cliente desktop que inicia um processo local | STDIO |
| Servidor remoto compartilhado | Streamable HTTP |
| Ambiente de desenvolvimento local | Ambos |

Os transportes compartilham o mesmo registro de ferramentas, recursos e MCP Apps.
