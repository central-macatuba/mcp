import { beforeEach, describe, expect, it, vi } from "vitest";
import type { McpServer } from "@modelcontextprotocol/server";
import type { CentralMacatubaSDK } from "@centralmacatuba/api";
import { registerApiTools, registeredToolNames, registeredToolOutputSchemas } from "../src/tools.js";

type ToolResult = {
  isError?: boolean;
  content: Array<{ type: string; text?: string; data?: string; resource?: { blob: string; uri: string; mimeType: string } }>;
  structuredContent?: unknown;
};
type Handler = (args: unknown) => Promise<ToolResult>;

describe("registered API tool handlers", () => {
  const handlers = new Map<string, Handler>();
  const configs = new Map<string, { outputSchema?: { parse: (value: unknown) => unknown } }>();
  const requestWithMetadata = vi.fn();
  const statusFetcher = vi.fn();

  beforeEach(() => {
    handlers.clear();
    configs.clear();
    requestWithMetadata.mockReset();
    statusFetcher.mockReset();
    const server = {
      registerTool: (name: string, config: { outputSchema?: { parse: (value: unknown) => unknown } }, handler: Handler) => {
        handlers.set(name, handler);
        configs.set(name, config);
      }
    } as unknown as McpServer;
    registerApiTools(server, { requestWithMetadata } as unknown as CentralMacatubaSDK, statusFetcher);
  });

  async function call(name: string, args: unknown = {}) {
    const handler = handlers.get(name);
    if (!handler) throw new Error(`Missing tool: ${name}`);
    return handler(args);
  }

  it("registers every public tool and forwards validated queries with fixed operations", async () => {
    expect([...handlers.keys()]).toEqual(registeredToolNames);
    requestWithMetadata.mockResolvedValue({ data: { items: ["example"] }, headers: new Headers() });
    const result = await call("servicos.obter", { id: 7, funcao: "tudo", ignored: "value" });
    expect(requestWithMetadata).toHaveBeenCalledWith("/api/servicos/verificar", { id: 7, funcao: "uma" });
    expect(result).toEqual({
      content: [{ type: "text", text: JSON.stringify({ items: ["example"] }, null, 2) }],
      structuredContent: { items: ["example"] }
    });
  });

  it("answers status.verificar from the status SDK without calling the public API", async () => {
    const payload = {
      overallState: "degraded",
      total: 1,
      services: [{ id: "site", name: "Site", state: "degraded", stale: false }]
    };
    statusFetcher.mockResolvedValue(payload);
    const result = await call("status.verificar", { grupo: "core", servico: "site" });
    expect(statusFetcher).toHaveBeenCalledWith("core", "site");
    expect(requestWithMetadata).not.toHaveBeenCalled();
    expect(result).toEqual({
      content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
      structuredContent: payload
    });
    await call("status.verificar", {});
    expect(statusFetcher).toHaveBeenLastCalledWith("all", undefined);
  });

  it("sanitizes status.verificar failures and rejects an invalid group", async () => {
    statusFetcher.mockRejectedValue(new Error("detalhe interno da fonte"));
    expect(await call("status.verificar", {})).toEqual({
      isError: true,
      content: [{ type: "text", text: "A consulta ao estado público dos serviços falhou. Tente novamente mais tarde." }]
    });
    statusFetcher.mockClear();
    expect((await call("status.verificar", { grupo: "tudo" })).isError).toBe(true);
    expect(statusFetcher).not.toHaveBeenCalled();
  });

  it("forwards the new paginated services search contract", async () => {
    requestWithMetadata.mockResolvedValue({ data: { items: [] }, headers: new Headers() });
    await call("servicos.pesquisar", { q: "cultura", campo: "nome", page: 2, limit: 50 });
    expect(requestWithMetadata).toHaveBeenCalledWith("/api/servicos/pesquisar", { q: "cultura", campo: "nome", page: 2, limit: 50 });
  });

  it("forwards mapa formato only on verificar tools and omits it when absent", async () => {
    requestWithMetadata.mockResolvedValue({ data: { items: [] }, headers: new Headers() });
    await call("mapa.listar", { formato: "3d" });
    expect(requestWithMetadata).toHaveBeenLastCalledWith("/api/mapa/verificar", { formato: "3d" });
    await call("mapa.filtrar", { tipo: "praça", formato: "360" });
    expect(requestWithMetadata).toHaveBeenLastCalledWith("/api/mapa/verificar", { tipo: "praça", formato: "360" });
    await call("mapa.listar", {});
    expect(requestWithMetadata).toHaveBeenLastCalledWith("/api/mapa/verificar", {});
    await call("mapa.pesquisar", { q: "praça", formato: "3d" });
    expect(requestWithMetadata).toHaveBeenLastCalledWith("/api/mapa/pesquisar", { q: "praça" });
  });

  it("maps explicit SOS notification consent to the OpenAPI header, never a cookie or query parameter", async () => {
    requestWithMetadata.mockResolvedValue({ items: [] });
    await call("sos.listar", { page: 2, limit: 30, notificacaoAceita: true });
    expect(requestWithMetadata).toHaveBeenCalledWith("/api/sos/listar_alertas", { page: 2, limit: 30 }, {
      headers: { "X-CM-SOS-PERMISSION": "granted" }
    });
    requestWithMetadata.mockClear();
    await call("sos.listar", { page: 1, notificacaoAceita: false });
    expect(requestWithMetadata).toHaveBeenCalledWith("/api/sos/listar_alertas", { page: 1 });
  });

  it.each([
    ["jornal.pesquisar", {}],
    ["servicos.obter", { nome: "  " }],
    ["links.verificar", { funcao: "uma" }],
    ["calendario.gerar", { ano: 10000 }],
    ["calendario.gerar", { formato: "json", retorno: "url" }]
  ])("rejects invalid %s arguments without calling the API", async (name, args) => {
    expect(await call(name, args)).toEqual({
      isError: true,
      content: [{ type: "text", text: "Os parâmetros informados não são válidos para esta ferramenta." }]
    });
    expect(requestWithMetadata).not.toHaveBeenCalled();
  });

  it.each([
    [null, "null"],
    [[1, 2], "[\n  1,\n  2\n]"],
    [42, "42"],
    [undefined, "undefined"]
  ])("wraps a non-object result in structured content", async (value, text) => {
    requestWithMetadata.mockResolvedValue({ data: value, headers: new Headers() });
    expect(await call("ping", null)).toEqual({ content: [{ type: "text", text }], structuredContent: { data: value } });
    expect(requestWithMetadata).toHaveBeenCalledWith("/", {});
  });

  it("serializes bigint values in text output", async () => {
    requestWithMetadata.mockResolvedValue({ data: { count: 12n }, headers: new Headers() });
    const result = await call("ping");
    expect(result.content[0]?.text).toBe('{\n  "count": "12"\n}');
  });

  it("bounds serialized output at 100,000 characters", async () => {
    requestWithMetadata.mockResolvedValue({ data: "x".repeat(99_998), headers: new Headers() });
    expect((await call("ping")).isError).toBeUndefined();
    requestWithMetadata.mockResolvedValue({ data: "x".repeat(99_999), headers: new Headers() });
    expect(await call("ping")).toEqual({
      isError: true,
      content: [{ type: "text", text: "A resposta excedeu o limite de tamanho permitido para uma ferramenta MCP." }]
    });
  });

  it("converts calendar binary output and rejects unexpected or unsupported files", async () => {
    requestWithMetadata.mockResolvedValue({ data: new Blob(["png"], { type: "image/png" }), headers: new Headers() });
    const png = await call("calendario.gerar", { ano: 2026, formato: "png" });
    const data = Buffer.from("png").toString("base64");
    expect(requestWithMetadata).toHaveBeenCalledWith("/api/calendario/gerar", { ano: 2026, formato: "png" });
    expect(png.structuredContent).toEqual({ ano: 2026, formato: "png", mimeType: "image/png" });
    expect(png.content).toEqual([
      { type: "image", data, mimeType: "image/png" },
      { type: "resource", resource: { uri: "urn:centralmacatuba:calendario:calendario-2026.png", mimeType: "image/png", blob: data } }
    ]);
    expect(await call("ping")).toMatchObject({ isError: true, content: [{ text: expect.stringContaining("não oferece") }] });
    requestWithMetadata.mockResolvedValue({ data: new Blob(["x"], { type: "text/plain" }), headers: new Headers() });
    expect(await call("calendario.gerar")).toMatchObject({ isError: true, content: [{ text: "Formato binário de calendário não suportado." }] });
  });

  it("returns the standardized calendar file URL as structured JSON when retorno=url", async () => {
    const payload = { ano: 2026, formato: "png", url: "https://centralmacatuba.qzz.io/ARQUIVOS/IMAGENS/CALENDARIO/2026.png" };
    requestWithMetadata.mockResolvedValue({ data: payload, headers: new Headers() });
    const result = await call("calendario.gerar", { ano: 2026, formato: "png", retorno: "url" });
    expect(requestWithMetadata).toHaveBeenCalledWith("/api/calendario/gerar", { ano: 2026, formato: "png", retorno: "url" });
    expect(result).toEqual({
      content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
      structuredContent: payload
    });
  });

  it.each([
    [{ status: 503, message: "sensitive details" }, " (HTTP 503)"],
    [new Error("sensitive details"), ""],
    [{ status: "503" }, ""]
  ])("returns a sanitized API failure", async (error, status) => {
    requestWithMetadata.mockRejectedValue(error);
    expect(await call("ping")).toEqual({
      isError: true,
      content: [{ type: "text", text: `A consulta à API pública falhou${status}. Verifique os parâmetros ou tente novamente mais tarde.` }]
    });
  });
});

describe("outputSchema declarations", () => {
  it("declares an outputSchema for all 36 tools and validates structuredContent against it", async () => {
    const handlers = new Map<string, Handler>();
    const configs = new Map<string, { outputSchema?: { parse: (value: unknown) => unknown } }>();
    const requestWithMetadata = vi.fn(async () => ({
      data: { status: "sucesso", total: 1, dados: [{ id: 1 }] },
      headers: new Headers({ "x-page": "1", "x-total-count": "1" })
    }));
    const statusFetcher = vi.fn(async () => ({
      overallState: "operational",
      total: 1,
      services: [{ id: "site", name: "Site", state: "operational", stale: false }],
      unavailableSources: ["websocket-monitor"]
    }));
    const server = {
      registerTool: (name: string, config: { outputSchema?: { parse: (value: unknown) => unknown } }, handler: Handler) => {
        handlers.set(name, handler);
        configs.set(name, config);
      }
    } as unknown as McpServer;
    registerApiTools(server, { requestWithMetadata } as unknown as CentralMacatubaSDK, statusFetcher as never);
    expect(handlers.size).toBe(36);
    for (const name of registeredToolNames) {
      expect(configs.get(name)?.outputSchema, name).toBeDefined();
      expect(registeredToolOutputSchemas[name]).toBeDefined();
    }
    const apiResult = await handlers.get("jornal.listar")!({});
    expect(() => configs.get("jornal.listar")!.outputSchema!.parse(apiResult.structuredContent)).not.toThrow();
    const statusResult = await handlers.get("status.verificar")!({});
    expect(() => configs.get("status.verificar")!.outputSchema!.parse(statusResult.structuredContent)).not.toThrow();
    const errorResult = await handlers.get("jornal.pesquisar")!({});
    expect(errorResult.isError).toBe(true);
    expect(errorResult.structuredContent).toBeUndefined();
  });
});
