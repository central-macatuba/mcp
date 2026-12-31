---
"@centralmacatuba/mcp": patch
---

Atualiza o pin exato de `@centralmacatuba/api` para 0.1.2 (contrato público 1.2.0) e expõe o parâmetro opcional `formato` (`2d`, `3d` ou `360`) nas ferramentas `mapa.listar` e `mapa.filtrar`, que chamam `mapa/verificar`. Sem `formato`, o comportamento atual é mantido; `mapa.pesquisar` não muda.
