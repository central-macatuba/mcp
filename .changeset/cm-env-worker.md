---
"@centralmacatuba/mcp": patch
---

Adiciona o padrão `CM_ENV` (`prod` padrão, ou `dev`) ao Worker: em dev, `CM_DEV_ALLOWED_HOSTS` é obrigatória com hostnames exatos, requisições fora da lista recebem `403 dev_host_not_allowed` e logs diagnósticos sanitizados são emitidos. Produção e previews permanecem em `prod`, sem mudança de comportamento; stdio/HTTP Node apenas validam o valor.
