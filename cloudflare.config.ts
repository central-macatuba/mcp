import { bindings, defineConfig } from "cf/config";

/**
 * Migração guardada — merge só quando obrigatório.
 *
 * Este arquivo é a conversão fiel do `wrangler.jsonc` vigente, gerada com
 * `cf migrate` e revisada à mão. Enquanto este PR não mergear, o deploy de
 * produção continua sendo o `wrangler.jsonc` via Workers Builds
 * (`pnpm exec wrangler deploy`); nada aqui afeta o Worker em produção.
 *
 * Diferenças em relação ao gerado pelo `cf migrate`:
 * - O item `[required] previews` foi resolvido: as vars de preview são as
 *   mesmas de produção (como no bloco `previews` do wrangler.jsonc), mas o
 *   branch de preview não declara o custom domain — preview não reivindica
 *   `mcp.centralmacatuba.qzz.io`.
 * - `.env.example` foi detectado como secret-like e não migrado (info);
 *   o Worker não lê nenhum secret, só as vars abaixo.
 */

const env = {
	CM_API_BASE_URL: bindings.text("https://publica.api.centralmacatuba.qzz.io"),
	CM_API_TIMEOUT_MS: bindings.text("20000"),
	// Exact hosts allowed to reach /mcp: production plus the workers.dev
	// preview host used to prove each deploy before the route cutover.
	MCP_ALLOWED_HOSTS: bindings.text(
		"mcp.centralmacatuba.qzz.io,centralmacatuba-mcp.centralmacatuba.workers.dev",
	),
	// Empty: browser origins are rejected unless explicitly listed here.
	MCP_ALLOWED_ORIGINS: bindings.text(""),
};

export default defineConfig((ctx) => {
	if (ctx.isPreview) {
		return {
			worker: {
				name: "centralmacatuba-mcp",
				compatibilityDate: "2026-12-20",
				compatibilityFlags: ["nodejs_compat"],
				entrypoint: "src/worker.ts",
				workersDev: true,
				observability: {
					enabled: true,
				},
				env,
			},
		};
	}
	return {
		worker: {
			name: "centralmacatuba-mcp",
			compatibilityDate: "2026-12-20",
			compatibilityFlags: ["nodejs_compat"],
			entrypoint: "src/worker.ts",
			workersDev: true,
			observability: {
				enabled: true,
			},
			domains: ["mcp.centralmacatuba.qzz.io"],
			env,
		},
	};
});
