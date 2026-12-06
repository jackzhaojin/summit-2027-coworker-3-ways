// What the plugin gives Coworker, for the board's plugin card. Read from the plugin's own files
// (its manifest, its .mcp.json and its skills), the repo's marketplace file and the MCP server's
// source, so the card follows the repo and names nothing by hand.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { PluginInfo } from "./types.js";

export type PluginLoad = { ok: true; data: PluginInfo } | { ok: false; error: string };

const readJson = (file: string): any => JSON.parse(readFileSync(file, "utf8"));
const str = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

/** A skill's name from its front matter, and its title from its first heading. */
function readSkill(file: string, folder: string): { name: string; title: string } {
  const text = readFileSync(file, "utf8");
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const name = (front && /^name:\s*(.+)$/m.exec(front[1]!)?.[1]?.trim()) || folder;
  const body = front ? text.slice(front[0].length) : text;
  const title = /^#\s+(.+)$/m.exec(body)?.[1]?.trim() || name;
  return { name, title };
}

export function loadPlugin(pluginDir: string, marketplaceFile: string, serverSource: string): PluginLoad {
  try {
    const manifest = readJson(join(pluginDir, ".claude-plugin", "plugin.json"));
    if (!str(manifest?.name)) return { ok: false, error: "the plugin manifest has no name" };
    const mcp = readJson(join(pluginDir, ".mcp.json"));
    // Coworker reads mcp_servers.servers[]; Claude Code reads mcpServers. Prefer Coworker's shape.
    const coworkerShape: unknown[] = Array.isArray(mcp?.mcp_servers?.servers) ? mcp.mcp_servers.servers : [];
    let servers = coworkerShape.flatMap((s: any) => (str(s?.name) && str(s?.source) ? [{ name: s.name as string, url: s.source as string }] : []));
    if (!servers.length && mcp?.mcpServers && typeof mcp.mcpServers === "object") {
      servers = Object.entries(mcp.mcpServers as Record<string, any>).flatMap(([name, s]) => (str(s?.url) ? [{ name, url: s.url as string }] : []));
    }
    const skillsDir = join(pluginDir, "skills");
    const skills = existsSync(skillsDir)
      ? readdirSync(skillsDir, { withFileTypes: true })
          .filter((d) => d.isDirectory() && existsSync(join(skillsDir, d.name, "SKILL.md")))
          .map((d) => readSkill(join(skillsDir, d.name, "SKILL.md"), d.name))
      : [];
    let marketplace: string | null = null;
    if (existsSync(marketplaceFile)) {
      const market = readJson(marketplaceFile);
      const listed = Array.isArray(market?.plugins) && market.plugins.some((p: any) => p?.name === manifest.name);
      if (listed && str(market.name)) marketplace = market.name;
    }
    const tools = existsSync(serverSource) ? [...readFileSync(serverSource, "utf8").matchAll(/registerTool\(\s*["']([A-Za-z0-9_.-]+)["']/g)].map((m) => m[1]!) : [];
    return {
      ok: true,
      data: {
        name: manifest.name,
        displayName: str(manifest.displayName) ? manifest.displayName : manifest.name,
        version: str(manifest.version) ? manifest.version : null,
        marketplace,
        skills,
        servers,
        tools,
      },
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
