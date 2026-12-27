import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

/**
 * Só para o bundler Vite do `cf` (migração guardada — merge só quando
 * obrigatório). O build dos MCP Apps usa Vite programaticamente em
 * scripts/build-apps.ts e não lê este arquivo; o pacote npm segue tsup.
 */
export default defineConfig({
	plugins: [cloudflare()],
});
