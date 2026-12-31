import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const root = process.cwd();
const manifest = parse(readFileSync(resolve(root, "apm.yml"), "utf8")) as {
  name: string;
  version: string;
  dependencies: {
    mcp: Array<{
      name: string;
      registry?: boolean;
      transport: string;
      command?: string;
      args?: string[];
      url?: string;
    }>;
  };
};

describe("APM marketplace package", () => {
  it("parses the manifest and declares the expected local and remote MCP connections", () => {
    expect(manifest.name).toBe("centralmacatuba-mcp");
    expect(manifest.version).toBe("0.1.4");
    expect(manifest.dependencies.mcp).toHaveLength(2);

    const local = manifest.dependencies.mcp.find(({ name }) => name === "centralmacatuba-mcp");
    expect(local).toMatchObject({
      registry: false,
      transport: "stdio",
      command: "npx",
      args: ["--yes", "--package", "@centralmacatuba/mcp@0.1.4", "centralmacatuba-mcp", "--transport", "stdio"]
    });

    const remote = manifest.dependencies.mcp.find(({ name }) => name === "centralmacatuba-mcp-worker");
    expect(remote).toMatchObject({
      registry: false,
      transport: "streamable-http",
      url: "https://mcp.centralmacatuba.qzz.io/mcp"
    });
  });

  it("keeps the 0.1.4 release version in sync across manifests", async () => {
    const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as { version: string };
    const server = JSON.parse(readFileSync(resolve(root, "server.json"), "utf8")) as {
      version: string;
      packages: Array<{ version: string }>;
    };
    const lhm = JSON.parse(readFileSync(resolve(root, "lhm.plugin.json"), "utf8")) as {
      $schema?: string;
      identifier: string;
      version: string;
    };
    const gemini = JSON.parse(readFileSync(resolve(root, "gemini-extension.json"), "utf8")) as {
      name: string;
      version: string;
      mcpServers: Record<string, { command?: string; args?: string[]; httpUrl?: string }>;
    };
    const { PACKAGE_VERSION } = await import("../src/version.js");
    expect(gemini.name).toBe("centralmacatuba-mcp");
    expect(gemini.version).toBe("0.1.4");
    expect(gemini.mcpServers["centralmacatuba-mcp"]).toMatchObject({
      command: "npx",
      args: ["--yes", "--package", "@centralmacatuba/mcp@0.1.4", "centralmacatuba-mcp", "--transport", "stdio"]
    });
    expect(gemini.mcpServers["centralmacatuba-mcp-worker"]).toMatchObject({
      httpUrl: "https://mcp.centralmacatuba.qzz.io/mcp"
    });
    expect(lhm.$schema).toBe("./lhm.plugin.schema.json");
    expect(lhm.identifier).toBe("centralmacatuba-mcp");
    expect(lhm.version).toBe("0.1.4");
    expect(pkg.version).toBe("0.1.4");
    expect(manifest.version).toBe("0.1.4");
    expect(server.version).toBe("0.1.4");
    expect(server.packages[0]?.version).toBe("0.1.4");
    expect(PACKAGE_VERSION).toBe("0.1.4");
  });

  it("declares the Agent Plugins schema and explicit transports in .mcp.json", () => {
    const mcpJson = JSON.parse(readFileSync(resolve(root, ".mcp.json"), "utf8")) as {
      $schema?: string;
      mcpServers: Record<string, { type?: string; command?: string; url?: string }>;
    };
    expect(mcpJson.$schema).toBe("https://agent-plugins.org/schemas/1.0.0/mcp.schema.json");
    expect(mcpJson.mcpServers["centralmacatuba-mcp"]).toMatchObject({ type: "stdio", command: "npx" });
    // "http" is the Claude Code/Cursor dialect; the canonical Agent Plugins
    // value is "streamable-http" — kept as "http" by conscious decision.
    expect(mcpJson.mcpServers["centralmacatuba-mcp-worker"]).toMatchObject({
      type: "http",
      url: "https://mcp.centralmacatuba.qzz.io/mcp"
    });
  });

  it("documents the primary executable and its alias", () => {
    const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as { bin: Record<string, string> };
    expect(pkg.bin).toEqual({
      "centralmacatuba-mcp": "./dist/cli.js",
      "cm-mcp": "./dist/cli.js"
    });
  });

  it("documents SDK and MCP publication prerequisites and alternative implementations", () => {
    const readme = readFileSync(resolve(root, "README.md"), "utf8");
    const skill = readFileSync(resolve(root, ".apm/skills/centralmacatuba-mcp/SKILL.md"), "utf8");

    for (const content of [readme, skill]) {
      expect(content).toContain("@centralmacatuba/api@0.1.1");
      expect(content).toContain("@centralmacatuba/mcp@0.1.4");
      expect(content).toContain("centralmacatuba-mcp-worker");
    }

    expect(skill).toContain("two implementations");
    expect(skill).toContain("implementation-specific output formats");
    expect(readme).toContain("escolha uma por operação");
    expect(readme).toContain("cm-mcp");
  });
});
