# Portabilidade: fora do Cloudflare

O servidor MCP de produção roda hoje no Cloudflare Workers
(`wrangler.jsonc`, custom domain `mcp.centralmacatuba.qzz.io`). Como o
servidor é stateless e só consome a API pública, ele também roda em qualquer
host Node — Render, VPS ou Docker — sem mudança de código: é o mesmo
transporte Streamable HTTP (`--transport http`), com a mesma configuração,
as mesmas allowlists e o mesmo gate `CM_ENV=dev` do Worker.

> Esta página prepara uma migração futura. Nada aqui troca produção: o
> endereço público continua `https://mcp.centralmacatuba.qzz.io/mcp` e o
> Worker continua sendo o destino até uma decisão explícita de migração.

## Rodar fora do Cloudflare

Docker (imagem do `Dockerfile` da raiz, usuário não-root, healthcheck em
`GET /health`):

```bash
docker build -t centralmacatuba-mcp .
docker run --rm -p 3000:3000 \
  -e CM_ENV=prod \
  -e MCP_ALLOWED_HOSTS=mcp.centralmacatuba.qzz.io,localhost \
  centralmacatuba-mcp
```

Render (ou outro host Docker): aponte o serviço para o `Dockerfile` da raiz
e configure as variáveis de ambiente na plataforma (`CM_ENV=prod`,
`MCP_ALLOWED_HOSTS`, `MCP_ALLOWED_ORIGINS` e, se quiser, `CM_API_BASE_URL` /
`CM_API_TIMEOUT_MS`), com health check em `/health`. Nenhum valor secreto é
necessário — este serviço só usa a API pública. Não há blueprint
`render.yaml` neste repo, por decisão do projeto: o Dockerfile é o artefato
único de deploy.

Servidor próprio, sem Docker:

```bash
pnpm install --frozen-lockfile
pnpm build
CM_ENV=prod MCP_ALLOWED_HOSTS=mcp.centralmacatuba.qzz.io \
  node dist/cli.js --transport http
```

`GET /health` responde `{"status":"ok"}` para probes da plataforma e é a
única rota isenta do gate dev. Em `CM_ENV=dev`, o Node aplica o mesmo gate
por hostname do Worker (`403 dev_host_not_allowed` fora de
`CM_DEV_ALLOWED_HOSTS`) e os mesmos logs diagnósticos sanitizados.

## Checklist de migração futura (quando decidida)

1. Subir o serviço Node (Render/VPS) com `CM_ENV=prod` e
   `MCP_ALLOWED_HOSTS` incluindo o hostname temporário da plataforma e
   `mcp.centralmacatuba.qzz.io`.
2. Provar no hostname temporário: `GET /health`, `initialize` e
   `tools/list` com as 35 ferramentas, e uma chamada de ferramenta real.
3. Secrets: nenhum a migrar — o MCP só usa a API pública. Conferir apenas
   as variáveis de ambiente (`CM_API_BASE_URL`, `CM_API_TIMEOUT_MS`,
   `MCP_ALLOWED_HOSTS`, `MCP_ALLOWED_ORIGINS`).
4. DNS: `mcp.centralmacatuba.qzz.io` continua sendo o endereço público; a
   troca é só de destino — remover o custom domain do Worker e apontar o
   hostname para o novo serviço (CNAME/registro da plataforma), com TLS
   válido no novo destino antes da virada.
5. Provar de novo no endereço público e observar logs/erros.
6. Rollback: reapontar o DNS/custom domain de volta ao Worker
   (`wrangler.jsonc` permanece no repo) — nenhum cliente muda de URL.

Enquanto a migração não for decidida, `wrangler.jsonc` é a configuração
vigente de produção e este desenho fica guardado.
