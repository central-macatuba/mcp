# @centralmacatuba/mcp

## 0.1.7

### Patch Changes

- 0e74853: Suporte dual-era ao protocolo MCP: moderno 2026-07-28 (`server/discover`, envelope `_meta` por pedido) e legado 2025-11-25 (`initialize`) no Worker, no HTTP Node e no stdio, via `createMcpHandler` (legado stateless) e `serveStdio` do SDK oficial. As 36 ferramentas, `outputSchema`, `instructions`, MCP Apps, allowlists de host/origin e o gate `CM_ENV=dev` seguem os mesmos nas duas eras; o HTTP Node também responde `GET /health`.

## 0.1.6

### Patch Changes

- a728157: Declara `outputSchema` nas 36 ferramentas (envelope honesto da API pública, schema fiel em `status.verificar` e metadados do arquivo em `calendario.gerar` binário) e envia `instructions` no `initialize` explicando o servidor somente leitura, o projeto independente sem vínculo com a Prefeitura e que o SOS não é emergência (190/193/192).

## 0.1.5

### Patch Changes

- b4eba7c: Atualiza o pin exato de `@centralmacatuba/api` para 0.1.2 (contrato público 1.2.0) e expõe o parâmetro opcional `formato` (`2d`, `3d` ou `360`) nas ferramentas `mapa.listar` e `mapa.filtrar`, que chamam `mapa/verificar`. Sem `formato`, o comportamento atual é mantido; `mapa.pesquisar` não muda.

## 0.1.4

### Patch Changes

- a5190ac: Adiciona a ferramenta somente leitura `status.verificar` (36ª), que consulta o estado público dos serviços da Central Macatuba via `@centralmacatuba/status` 0.1.0 (Upptime + WebSocket Monitor), com filtro opcional por grupo e por serviço.

## 0.1.3

### Patch Changes

- 79c286b: Adiciona o padrão `CM_ENV` (`prod` padrão, ou `dev`) ao Worker: em dev, `CM_DEV_ALLOWED_HOSTS` é obrigatória com hostnames exatos, requisições fora da lista recebem `403 dev_host_not_allowed` e logs diagnósticos sanitizados são emitidos. Produção e previews permanecem em `prod`, sem mudança de comportamento; stdio/HTTP Node apenas validam o valor.

## 0.1.2

### Patch Changes

- ca6cbb8: Adiciona o entrypoint Cloudflare Workers (`@centralmacatuba/mcp/worker`) com transporte Streamable HTTP WebStandard stateless, configuração pelo binding `env` e os 12 MCP Apps embutidos no bundle (sem leitura de disco). CLI/STDIO e o modo HTTP Node permanecem inalterados.

## 0.1.1

### Patch Changes

- 757b179: Adiciona o parâmetro `retorno` (`blob` ou `url`) à ferramenta `calendario.gerar`: para PDF/PNG, `retorno=url` devolve JSON com a URL pública padronizada do arquivo no R2 em vez do arquivo incorporado. O padrão continua sendo o arquivo (`blob`).

## 0.1.0

Primeira versão publicada do servidor MCP TypeScript da Central Macatuba.

### Minor Changes

- Adiciona cinco interfaces MCP Apps: Calendário, Novidades, Docs, Jogos e Streaming, com recursos UI e ferramentas associadas, totalizando doze interfaces autocontidas.

### Patch Changes

- Alinha as ferramentas e interfaces MCP ao OpenAPI público 1.1.2, incluindo listagem paginada de Serviços, validação de filtros geográficos e por categoria, controles de paginação nos MCP Apps e consentimento SOS pelo cabeçalho HTTP. A função `pendentes` de `links.verificar` não é exposta: solicitações pendentes são privadas, para moderação.
- Adiciona suporte a respostas PDF e PNG na ferramenta `calendario.gerar`.
- Publica sobre o SDK `@centralmacatuba/api@0.1.0` já disponível no npm, com `pnpm-lock.yaml` versionado e instalação frozen na CI.
