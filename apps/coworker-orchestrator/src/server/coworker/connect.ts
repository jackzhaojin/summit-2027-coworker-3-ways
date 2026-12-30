/**
 * The Adobe MCP connections a run gets. Mock and live keep the same server key ("coworker")
 * and the same tool names, so the agent, the policy and the dashboard run one code path;
 * only the mcpServers entry differs.
 */
import type { McpServerConfig } from "@anthropic-ai/claude-agent-sdk";
import type { AppConfig } from "../config.js";
import { getServer } from "./servers.js";
import { getAccessToken } from "./oauth.js";
import { McpHttpError, McpHttpSession, type McpTool } from "./mcp-http.js";
import { createMockCoworker, MOCK_TOOLS } from "./mock.js";

export interface Connection {
  /** Key in mcpServers, so tools are mcp__<key>__<tool>. */
  key: "coworker" | "aem";
  label: string;
  mode: "mock" | "live";
  url?: string;
  tools: McpTool[];
  config: McpServerConfig;
  /** Run the CLI with MCP_PROTOCOL_NEGOTIATION=legacy (servers.ts legacyMcpHandshake; off since 2026-12-30). */
  legacyHandshake: boolean;
  tokenExpiresAt?: string;
  /** Secret values to scrub from anything logged. Never emitted. */
  secrets: string[];
}

const TOOL_TIMEOUT_MS = 10 * 60_000; // a Coworker turn took about 27 s live; leave room

export function mockCoworker(cfg: AppConfig): Connection {
  return {
    key: "coworker",
    label: "Adobe CX Enterprise Coworker (mock)",
    mode: "mock",
    tools: MOCK_TOOLS,
    config: { ...createMockCoworker({ latency: cfg.mockLatency }), timeout: TOOL_TIMEOUT_MS },
    legacyHandshake: false,
    secrets: [],
  };
}

/** Live Adobe MCP server: cached or refreshed token, then a raw tools/list for the policy. */
export async function liveAdobe(key: "coworker" | "aem"): Promise<Connection> {
  const server = getServer(key);
  const { tokens } = await getAccessToken(server, { interactive: false, browser: "chrome" }).catch((e: Error) => {
    throw new Error(`${server.label}: ${e.message} (run \`npm run adobe:login -- --server ${key}\`)`);
  });
  const bearer = tokens.access_token;
  const raw = new McpHttpSession(server.mcpUrl, bearer);
  let tools: McpTool[];
  try {
    await raw.initialize();
    tools = await raw.listTools();
  } catch (e) {
    if (e instanceof McpHttpError) {
      throw new Error(`${server.label} refused the token before the run started: ${e.message} ${e.body.slice(0, 200)}`);
    }
    throw e;
  }
  return {
    key,
    label: server.label,
    mode: "live",
    url: server.mcpUrl,
    tools,
    config: {
      type: "http",
      url: server.mcpUrl,
      headers: { Authorization: `Bearer ${bearer}` },
      alwaysLoad: true,
      timeout: TOOL_TIMEOUT_MS,
    },
    legacyHandshake: !!server.legacyMcpHandshake,
    tokenExpiresAt: tokens.expires_at,
    secrets: [bearer, tokens.refresh_token].filter((s): s is string => typeof s === "string" && s.length > 16),
  };
}
