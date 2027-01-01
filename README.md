# @centralmacatuba/mcp

[![Central Macatuba - MCP — listed on Serverdex](https://serverdex.io/brand/badge.svg)](https://serverdex.io/server/io-qzz-centralmacatuba-mcp?utm_source=badge) [![Central Macatuba MCP connector](https://glama.ai/mcp/connectors/io.qzz.centralmacatuba/mcp/badges/score.svg)](https://glama.ai/mcp/connectors/io.qzz.centralmacatuba/mcp) [![Central Macatuba MCP on mcprush](https://mcprush.com/badge/centralmacatuba-mcp/score.svg)](https://mcprush.com/centralmacatuba/centralmacatuba-mcp) [![Central Macatuba MCP on mcptry](https://mcptry.com/badge/io.qzz.centralmacatuba/mcp)](https://mcptry.com/servers/io.qzz.centralmacatuba/mcp) [![Central Macatuba MCP on LobeHub](https://lobehub.com/badge/mcp/centralmacatuba-mcp)](https://lobehub.com/mcp/centralmacatuba-mcp) [![MCP Index](https://pc.zp.ua/index/server/io.qzz.centralmacatuba/mcp/badge.svg)](https://pc.zp.ua/index/server/io.qzz.centralmacatuba/mcp/) [![Wellknown](https://wellknown.network/agents/central-macatuba-mcp/badge.svg)](https://wellknown.network/agents/central-macatuba-mcp)

Servidor MCP oficial da **Central Macatuba**, escrito em TypeScript. Expõe **36 ferramentas somente leitura** e **12 MCP Apps** de consulta aos serviços públicos (jornal, tempo, mapa, avisos, calendário, links e serviços de Macatuba/SP), por meio do SDK oficial do Model Context Protocol e do SDK cliente `@centralmacatuba/api`.

> **Status:** versão publicada **0.1.7**. O endpoint público `https://mcp.centralmacatuba.qzz.io/mcp` é servido por este pacote em um Cloudflare Worker (entrypoint `@centralmacatuba/mcp/worker`, custom domain no host inteiro, deploy pelo Workers Builds a partir da branch `principal`). A implementação PHP anterior permanece no repositório do site como fallback; o rollback é remover o custom domain e recriar o DNS.

Documentação completa: [docs.mcp.centralmacatuba.qzz.io](https://docs.mcp.centralmacatuba.qzz.io/).

## Instalação e uso

### Servidor remoto (sem instalar nada)

Streamable HTTP, somente leitura e público, **dual-era**: protocolo moderno **2026-07-28** (`server/discover`, envelope `_meta` por pedido) e legado **2025-11-25** (`initialize`), nas três superfícies (Worker, HTTP Node e STDIO):

```text
https://mcp.centralmacatuba.qzz.io/mcp
```

### Servidor local via STDIO

Requer Node.js 20 ou superior. O executável principal é `centralmacatuba-mcp`; `cm-mcp` é um alias para o mesmo comando. Ambos aceitam `--transport stdio` (padrão) e `--transport http`.

```bash
npx --yes --package @centralmacatuba/mcp@0.1.7 centralmacatuba-mcp --transport stdio
```

Ou instale o pacote no seu projeto:

```bash
pnpm add @centralmacatuba/mcp@0.1.7
```

### Gemini CLI

```bash
gemini extensions install https://github.com/central-macatuba/mcp
```

O [`gemini-extension.json`](./gemini-extension.json) declara os dois servidores: o local via STDIO e o remoto via `httpUrl`.

### APM e Agent Marketplace

O repositório inclui um manifesto APM ([`apm.yml`](./apm.yml)) e uma skill instalável em `.apm/skills/centralmacatuba-mcp/`. A integração declara duas conexões MCP:

- `centralmacatuba-mcp`: pacote TypeScript local via STDIO, iniciado pelo executável principal `centralmacatuba-mcp` (com alias `cm-mcp`) via `npx --package @centralmacatuba/mcp@0.1.7`, publicado no npm sobre o SDK `@centralmacatuba/api@0.1.2`.
- `centralmacatuba-mcp-worker`: implementação de produção em Cloudflare Worker via Streamable HTTP em `https://mcp.centralmacatuba.qzz.io/mcp`.

Instale pelo catálogo `central-macatuba/agent-marketplace` como `centralmacatuba-mcp`. As duas conexões expõem as mesmas ferramentas; escolha uma por operação para evitar chamadas duplicadas. A configuração APM não publica o pacote npm nem altera o endpoint de produção.

### Streamable HTTP local (Node)

```bash
MCP_HTTP_PORT=3000 MCP_ALLOWED_HOSTS=localhost,127.0.0.1 node dist/cli.js --transport http
```

Endpoint local: `http://localhost:3000/mcp`, em modo stateless e dual-era (2026-07-28 + 2025-11-25); `GET http://localhost:3000/health` responde `{"status":"ok"}`.

### Cloudflare Workers

O subpath `@centralmacatuba/mcp/worker` exporta um handler `fetch` stateless dual-era (`createMcpHandler` do SDK, legado stateless) que lê a configuração do binding `env` (`CM_API_BASE_URL`, `CM_API_TIMEOUT_MS`, `MCP_ALLOWED_HOSTS`, `MCP_ALLOWED_ORIGINS`), com os MCP Apps embutidos no bundle (sem leitura de disco). Este repositório traz o [`wrangler.jsonc`](./wrangler.jsonc) do deploy de produção (`nodejs_compat`, custom domain `mcp.centralmacatuba.qzz.io`); para hospedar o seu, importe o handler no seu Worker e configure os hosts permitidos.

Consulte [configuração de clientes](docs/clientes.md) para exemplos de conexão via STDIO e Streamable HTTP.

## Ferramentas

As 36 ferramentas são somente leitura: 35 mapeiam para endpoints presentes na allowlist do SDK público e `status.verificar` consulta o estado público dos serviços via `@centralmacatuba/status` (Upptime + WebSocket Monitor). Consulte a [matriz de compatibilidade](docs/compatibilidade.md) para ver o que foi preservado, redesenhado ou excluído da implementação PHP anterior.

Os argumentos das ferramentas são recebidos no nível superior, preservando os contratos legados quando há equivalência. Os schemas acompanham o contrato público OpenAPI 1.2.0, incluindo paginação `page`/`limit`, o endpoint específico de pesquisa do catálogo de serviços e o cabeçalho HTTP de autorização SOS. Campos de texto são limitados a 2.048 caracteres e respostas MCP a 100.000 caracteres. O servidor não aceita caminhos arbitrários nem nomes de endpoint fornecidos pelo cliente.

Todas as 36 ferramentas declaram `outputSchema` e o servidor envia `instructions` no `initialize` (legado) e no `server/discover` (moderno). Os cabeçalhos HTTP de paginação também são preservados em `structuredContent.pagination` por meio de `requestWithMetadata()` do SDK. O método `request()` mantém seu retorno original, apenas com os dados.

## MCP Apps

As 12 interfaces usam o SDK oficial `@modelcontextprotocol/ext-apps` e são associadas às ferramentas correspondentes: Tempo, Serviços, Mapa, Jornal, Informações, Cursos, SOS, Calendário, Novidades, Docs, Jogos e Streaming. Cada interface é empacotada em um HTML autocontido, sem depender de CDN em tempo de execução. Clientes compatíveis recebem uma experiência interativa; clientes sem suporte a Apps continuam recebendo conteúdo textual e `structuredContent` das ferramentas. A exceção são os formatos binários de `calendario.gerar`: PDF é retornado como conteúdo `resource` com `blob` em base64, e PNG como conteúdo `image` e também como `resource`; esses arquivos não são duplicados em texto; o `structuredContent` traz apenas os metadados (`ano`, `formato`, `mimeType`), portanto clientes que dependem exclusivamente desses campos não receberão o arquivo.

## Configuração

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `CM_ENV` | `prod` | Ambiente (`prod` ou `dev`); valor inválido impede a inicialização |
| `CM_DEV_ALLOWED_HOSTS` | — | Obrigatória em `CM_ENV=dev`: hostnames exatos separados por vírgula, sem scheme, porta ou wildcard; ignorada em `prod` |
| `CM_API_BASE_URL` | `https://publica.api.centralmacatuba.qzz.io` | URL base do gateway público |
| `CM_API_TIMEOUT_MS` | `20000` | Timeout das chamadas ao SDK |
| `PORT` | `3000` | Porta HTTP |
| `MCP_HTTP_PORT` | `3000` | Porta HTTP alternativa |
| `MCP_HTTP_HOST` | `0.0.0.0` | Interface de escuta |
| `MCP_ALLOWED_HOSTS` | localhost / loopback | Hosts HTTP permitidos, separados por vírgula |
| `MCP_ALLOWED_ORIGINS` | vazio | Origens browser explicitamente permitidas; vazio rejeita requisições que enviem Origin |

Em produção, configure `MCP_ALLOWED_HOSTS` com os hostnames exatos do serviço. `CM_ENV=dev` exige `CM_DEV_ALLOWED_HOSTS` e, no Worker e no HTTP Node, rejeita hostnames fora da lista com `403 dev_host_not_allowed` nas duas eras do protocolo (o `GET /health` do HTTP Node é isento) e emite logs diagnósticos sanitizados (método, caminho, status e duração — nunca query, corpo ou headers); ele nunca relaxa as demais verificações. No stdio, `CM_ENV` é apenas validado, sem gate de hostname. Os previews do Workers Builds são públicos e permanecem em `prod`. O servidor usa somente as operações disponibilizadas pelo SDK público.

## Arquitetura

```text
Cliente MCP
    │ MCP / Streamable HTTP ou STDIO
    ▼
@centralmacatuba/mcp
    │ métodos e allowlist do SDK
    ▼
@centralmacatuba/api
    │ HTTPS
    ▼
API Pública Central Macatuba
```

Este pacote não implementa uma segunda camada HTTP para os endpoints de dados. Toda consulta passa pelo SDK público. Não há acesso a APIs privadas/administrativas nem uso de credenciais internas do gateway.

Requisitos: Node.js 20 ou superior; pnpm 12.12.1 para desenvolvimento; MCP TypeScript SDK v2 (`@modelcontextprotocol/server` e `@modelcontextprotocol/node`); SDK `@centralmacatuba/api@0.1.2` (dependência exata, já publicado no npm).

## Distribuição e manifestos

O pacote local e o servidor remoto são modalidades de distribuição do servidor Central Macatuba MCP e compartilham o identificador oficial `io.qzz.centralmacatuba/mcp`. Os manifestos versionados neste repositório, todos alinhados à versão publicada (0.1.7) e travados por teste:

- [`server.json`](./server.json) — MCP Registry: distribuição híbrida, instalação npm via STDIO e conexão remota Streamable HTTP. O pacote declara o mesmo identificador em `mcpName` para comprovar a propriedade do pacote npm no registro.
- [`apm.yml`](./apm.yml) e [`.mcp.json`](./.mcp.json) — APM / Agent Plugin, com as duas conexões (local e Worker).
- [`lhm.plugin.json`](./lhm.plugin.json) — LobeHub Marketplace, validado pelo schema local [`lhm.plugin.schema.json`](./lhm.plugin.schema.json).
- [`gemini-extension.json`](./gemini-extension.json) — extensão do Gemini CLI.

A publicação no MCP Registry é executada pelo workflow `Publish MCP Registry` após a publicação da versão no npm (ou manualmente por `workflow_dispatch`). Configure o secret `MCP_DNS_PRIVATE_KEY` com a chave privada Ed25519 em hexadecimal de 64 caracteres, correspondente ao TXT DNS já publicado para `centralmacatuba.qzz.io`, e a variável de repositório `MCP_REGISTRY_PUBLISH_ENABLED=true` para habilitar o disparo automático após um release npm. A chave privada nunca deve ser versionada. O workflow também pode ser executado manualmente informando uma versão que já exista no npm.

Após a publicação no MCP Registry oficial, a descoberta por catálogos downstream, incluindo o GitHub MCP Registry, depende da sincronização e dos critérios próprios desses catálogos. A documentação do GitHub também orienta solicitar a inclusão pelo canal `partnerships@github.com`; a publicação no registro oficial, isoladamente, não deve ser tratada como confirmação de listagem no catálogo GitHub.

### Bundles APM

O workflow **Build and publish APM bundles** instala os recursos locais da skill, resolve as declarações MCP do manifesto para o formato Agent Plugin e gera dois formatos usando o APM CLI fixado em `0.39.4`. A configuração `.mcp.json` é a fonte explícita para o Claude plugin e deve permanecer alinhada aos dois servidores declarados em `apm.yml`.

- **Claude plugin** (`centralmacatuba-mcp-claude-plugin.zip`): inclui o manifesto do plugin, a configuração Claude Code mantida em `.mcp.json` e os recursos da skill.
- **Agent Plugin v1** (`centralmacatuba-mcp-agent-plugin.zip`): formato portátil para hosts compatíveis com Agent Plugins, com manifesto, configuração MCP resolvida pelo APM a partir de `apm.yml` e skill.

Os arquivos ZIP e `SHA256SUMS.txt` são anexados à GitHub Release da versão (`v<versão>`); o workflow roda na publicação da release e também pode ser executado manualmente para reanexar os artefatos.

Os bundles transportam configuração e recursos do plugin; **não incluem o runtime npm**. A instalação do servidor TypeScript continua dependendo da publicação independente de `@centralmacatuba/mcp` e de sua dependência `@centralmacatuba/api`. A geração dos bundles não publica nem altera versões no npm, não migra o endpoint de produção e não inclui credenciais.

## Documentação

A documentação completa está em [docs.mcp.centralmacatuba.qzz.io](https://docs.mcp.centralmacatuba.qzz.io/), com guias de instalação, configuração, transportes, desenvolvimento, referência de ferramentas e MCP Apps. Para executar localmente: `pnpm docs:dev`; para validar e gerar o site: `pnpm docs:test` e `pnpm docs:build`.

## Desenvolvimento

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm docs:test
pnpm docs:build
pnpm build
pnpm test:package
```

O projeto utiliza pnpm 12.12.1. Os quatro Apps de Serviços ficam em `apps/servicos/{cursos,docs,jogos,streaming}.html`, seguindo a mesma hierarquia de diretórios e URIs do catálogo do projeto. O `pnpm-lock.yaml` é versionado e a CI instala com `--frozen-lockfile`, resolvendo `@centralmacatuba/api@0.1.2` diretamente do npm. O build compila as doze interfaces e as embute (gzip+base64) em `src/apps-html.ts`, servidas da memória em qualquer runtime.

## Listado em

- [Serverdex](https://serverdex.io/server/io-qzz-centralmacatuba-mcp)
- [Glama — connector](https://glama.ai/mcp/connectors/io.qzz.centralmacatuba/mcp)
- [Glama — server](https://glama.ai/mcp/servers/centralmacatuba/mcp)
- [mcprush](https://mcprush.com/centralmacatuba/centralmacatuba-mcp)
- [mcptry](https://mcptry.com/servers/io.qzz.centralmacatuba/mcp)
- [MCP Central](https://mcpcentral.io/servers/io.qzz.centralmacatuba/mcp)
- [mcpservers.org](https://mcpservers.org/pt-BR/servers/docs-mcp-centralmacatuba-qzz-io)
- [MCP Stat](https://mcpstat.com/connections/central-macatuba-mcp-100778)
- [LobeHub](https://lobehub.com/mcp/centralmacatuba-mcp)
- [ConnectorCrew — servidor](https://connectorcrew.com/c/mcp-centralmacatuba-qzz-io)
- [ConnectorCrew — diretório](https://connectorcrew.com/directory/central-macatuba)
- [Grok Bot Directory](https://grok-bot.directory/apps/mcp-5)
- [Grok Build Directory](https://grok-build.directory/plugins/mcp-5)
- [Stoa](https://stoa.assert.gr/catalog/mcp/io.qzz.centralmacatuba/mcp)
- [pc.zp.ua](https://pc.zp.ua/index/server/io.qzz.centralmacatuba/mcp/#publisher)
- [BestAgent AI](https://bestagent-ai.com/mcp-search/mcp-d0dad5560814)
- [APIs.io](https://apis.io/providers/qzz-io/)
- [Wellknown](https://wellknown.network/agents/central-macatuba-mcp)

## Projeto e licença

A Central Macatuba é um projeto independente desenvolvido por **Desenvolvedor EE (Dev EE)**, sem relação ou vínculo institucional com a Prefeitura Municipal de Macatuba.

MIT. Consulte [LICENSE](LICENSE).
