import { McpServer } from "@modelcontextprotocol/server";
import { createApiClient } from "./api.js";
import { registerApiTools } from "./tools.js";
import { registerAppResources } from "./apps.js";
import { PACKAGE_VERSION } from "./version.js";
import { loadConfig, type McpConfig } from "./config.js";

/** Instruções enviadas ao cliente no initialize (legado) e no server/discover (moderno). */
export const SERVER_INSTRUCTIONS = [
  "Servidor MCP oficial da Central Macatuba, projeto independente sem vínculo com a Prefeitura Municipal de Macatuba; não é um canal oficial da administração municipal.",
  "Todas as ferramentas são somente leitura e consultam dados públicos de Macatuba/SP: Jornal, Tempo, Mapa, SOS, Informações, Serviços, calendário, domínios, páginas e estado dos serviços.",
  "O módulo SOS apenas lista alertas públicos: não é atendimento nem despacho de emergência e não recebe chamadas emergenciais. Em emergência, ligue 190 (Polícia Militar), 193 (Bombeiros) ou 192 (SAMU).",
  "Prefira as ferramentas de pesquisa/listagem para descobrir itens e as de obter/verificar com id ou nome para o detalhe. Respostas trazem structuredContent conforme o outputSchema de cada ferramenta, além do texto equivalente."
].join("\n");

/**
 * Creates an MCP server and registers its public API tools and UI resources.
 * Pass a config built from the runtime env (Cloudflare Workers binding);
 * defaults to loading from process.env on Node.
 */
export function createMcpServer(config: McpConfig = loadConfig()) {
  const server = new McpServer({
    name: "centralmacatuba-mcp",
    version: PACKAGE_VERSION,
    title: "Central Macatuba - MCP"
  }, {
    instructions: SERVER_INSTRUCTIONS
  });

  registerAppResources(server);
  registerApiTools(server, createApiClient(config));
  return server;
}
