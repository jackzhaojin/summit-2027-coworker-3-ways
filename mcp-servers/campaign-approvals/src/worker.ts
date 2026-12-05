// The Cloudflare Worker: the MCP endpoint at /mcp (Streamable HTTP, stateless, so each request
// gets a fresh server instance and nothing is kept between requests), plus / and /health for
// people and checks. No sign-in: the data is made up and every tool is read-only.
import { createMcpHandler } from "@modelcontextprotocol/server";
import { DATA } from "./data";
import { INSTRUCTIONS, SERVER_INFO, createServer } from "./server";

const mcp = createMcpHandler(() => createServer(), {
  onerror: (error) => console.error(JSON.stringify({ level: "error", message: error.message })),
});

const CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-allow-headers": "content-type, accept, authorization, mcp-session-id, mcp-protocol-version, last-event-id",
  "access-control-expose-headers": "mcp-session-id, mcp-protocol-version",
  "access-control-max-age": "86400",
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function json(body: unknown, status = 200): Response {
  return withCors(new Response(JSON.stringify(body, null, 2), { status, headers: { "content-type": "application/json; charset=utf-8" } }));
}

/** What the request asked for, for the log line: the JSON-RPC method and, for a tool call, the tool. */
function describe(body: unknown): { method?: string; tool?: string; args?: unknown } {
  const first = Array.isArray(body) ? body[0] : body;
  if (!first || typeof first !== "object") return {};
  const msg = first as { method?: unknown; params?: { name?: unknown; arguments?: unknown } };
  const method = typeof msg.method === "string" ? msg.method : undefined;
  if (method === "tools/call") return { method, tool: String(msg.params?.name), args: msg.params?.arguments };
  return { method };
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return withCors(new Response(null, { status: 204 }));

    if (url.pathname === "/mcp") {
      const started = Date.now();
      let body: unknown;
      if (request.method === "POST") body = await request.clone().json().catch(() => undefined);
      const response = await mcp.fetch(request);
      // One line per MCP request, read with `wrangler tail`: who called (the client's user agent
      // and network) and what for. No IP address is logged.
      const cf = (request as Request & { cf?: Record<string, unknown> }).cf;
      console.log(
        JSON.stringify({
          at: new Date().toISOString(),
          http: `${request.method} ${response.status}`,
          ...describe(body),
          protocol: request.headers.get("mcp-protocol-version") ?? undefined,
          userAgent: request.headers.get("user-agent") ?? undefined,
          network: cf?.asOrganization,
          colo: cf?.colo,
          ms: Date.now() - started,
        }),
      );
      return withCors(response);
    }

    if (url.pathname === "/" || url.pathname === "") {
      return json({
        ...SERVER_INFO,
        about: INSTRUCTIONS,
        mcp: { endpoint: `${url.origin}/mcp`, transport: "Streamable HTTP (stateless)", auth: "none" },
        tools: ["list_campaign_approvals", "get_campaign_approval"],
        data: { brand: DATA.brand, campaigns: DATA.campaigns.length, updatedAt: DATA.updatedAt },
      });
    }
    if (url.pathname === "/health") return json({ ok: true, campaigns: DATA.campaigns.length, updatedAt: DATA.updatedAt, version: SERVER_INFO.version });
    return json({ error: "Not found", mcp: `${url.origin}/mcp` }, 404);
  },
};
