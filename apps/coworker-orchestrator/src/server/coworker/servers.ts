/**
 * Adobe MCP servers this app knows (copied from the POC), with URLs taken from Adobe's own docs
 * (see README "Sources"). Each entry is probed at runtime: the OAuth details
 * (authorization server, registration endpoint, scopes) are discovered from
 * the server's WWW-Authenticate header and .well-known metadata, not hardcoded.
 */
export interface AdobeMcpServer {
  key: string;
  label: string;
  mcpUrl: string;
  /**
   * Which scopes to request. "read-only" = openid + AdobeID + every
   * `*.read` scope the server advertises, nothing that can write.
   */
  scopePolicy: "read-only" | "advertised";
  /**
   * Force the Claude Code CLI's legacy MCP handshake (MCP_PROTOCOL_NEGOTIATION=legacy).
   * No server needs it today, so none sets it. Coworker did on 2026-12-04: under the CLI's
   * default "modern" negotiation (protocol 2026-07-28) it answered as "CXCoworker" with no tools
   * capability. On 2026-12-30 the default negotiation saw all 7 tools (CLI 2.1.337 and 2.1.353).
   * Set it on a server's entry if its tools go missing again.
   */
  legacyMcpHandshake?: boolean;
  docs: string;
  note?: string;
}

export const SERVERS: Record<string, AdobeMcpServer> = {
  aem: {
    key: "aem",
    label: "AEM MCP Server (unified)",
    mcpUrl: "https://mcp.adobeaemcloud.com/adobe/mcp/aem",
    scopePolicy: "read-only",
    docs: "https://experienceleague.adobe.com/en/docs/experience-manager-cloud-service/content/ai-in-aem/mcp-support/using-mcp-with-aem-as-a-cloud-service",
  },
  coworker: {
    key: "coworker",
    label: "Adobe CX Enterprise Coworker",
    // Same URL as the claude.ai "Adobe CX Enterprise Coworker" plugin's connector (and Adobe's ai-platforms doc).
    mcpUrl: "https://mcp.coworker.experience.adobe.io",
    scopePolicy: "advertised",
    docs: "https://experienceleague.adobe.com/en/docs/coworker/content/ai-platforms",
    note: "Same URL as the claude.ai plugin's connector. Adobe's docs list the supported AI platforms; check them before relying on a custom client.",
  },
  "coworker-gateway": {
    key: "coworker-gateway",
    label: "Adobe CX Coworker Gateway",
    mcpUrl: "https://cx-coworker-gateway.adobe.io/mcp",
    scopePolicy: "advertised",
    docs: "https://experienceleague.adobe.com/en/docs/cx-enterprise-ai/experience-cloud-ai/mcp/overview",
    note: "Adobe's docs say the org must be enabled for the gateway. Not exercised by this POC so far.",
  },
};

/** Fixed loopback callback: registered once per server, reused on every sign-in. */
export const CALLBACK_PORT = 33418;
export const REDIRECT_URI = `http://localhost:${CALLBACK_PORT}/callback`;
export const CLIENT_NAME = "coworker-orchestrator (local Claude Agent SDK client, github.com/jackzhaojin/summit-2027-coworker-3-ways)";

export function getServer(key: string | undefined): AdobeMcpServer {
  const k = key ?? "aem";
  const s = SERVERS[k];
  if (!s) throw new Error(`Unknown server "${k}". Known: ${Object.keys(SERVERS).join(", ")}`);
  return s;
}
