// The Cloudflare Worker: the MCP endpoint at /mcp (Streamable HTTP, stateless), plus / and /health.
// No sign-in: the company is made up and nothing is stored. Because anyone can call it and each
// model review spends a free daily request, the model is capped per minute (wrangler.jsonc), only
// free models can be configured (src/agent.ts), and copy is limited in length (src/server.ts).
import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  localhostAllowedOrigins,
  originValidationResponse,
} from "@modelcontextprotocol/server";
import { POLICIES } from "./policies";
import type { Review } from "./review";
import { INSTRUCTIONS, SERVER_INFO, createServer } from "./server";

interface Env {
  /** The Worker's public hostname, from wrangler.jsonc. */
  MCP_HOSTNAME?: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_BASE_URL?: string;
  OPENROUTER_MODELS?: string;
  /** Tests shorten the agent's time budget with it. */
  AGENT_BUDGET_MS?: string;
  AGENT_CALL_MS?: string;
  MODEL_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

/** DNS rebinding protection for /mcp: 403 for a foreign Host, or a browser page from another origin.
 *  A server-side client such as Coworker's sends no Origin header and is not affected. */
function rejectForeign(request: Request, env: Env): Response | undefined {
  const own = env.MCP_HOSTNAME ? [env.MCP_HOSTNAME] : [];
  return (
    hostHeaderValidationResponse(request, [...own, ...localhostAllowedHostnames()]) ??
    originValidationResponse(request, [...own, ...localhostAllowedOrigins()])
  );
}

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

/** The JSON-RPC method and tool, for the log line. The copy itself is never logged, only its length. */
function describe(body: unknown): { method?: string; tool?: string; copyChars?: number } {
  const first = Array.isArray(body) ? body[0] : body;
  if (!first || typeof first !== "object") return {};
  const msg = first as { method?: unknown; params?: { name?: unknown; arguments?: { copy?: unknown } } };
  const method = typeof msg.method === "string" ? msg.method : undefined;
  if (method !== "tools/call") return { method };
  const copy = msg.params?.arguments?.copy;
  return { method, tool: String(msg.params?.name), ...(typeof copy === "string" ? { copyChars: copy.length } : {}) };
}

/** What a review came to, for the log line: enough to show the agent worked, none of the copy. */
const outcome = (r: Review) => ({
  decision: r.decision,
  findings: r.findings.map((f) => `${f.policyId}:${f.foundBy}`),
  reviewer: r.reviewer.kind,
  model: r.reviewer.model,
  modelCalls: r.reviewer.modelCalls,
  policiesRead: r.reviewer.policiesRead,
  note: r.reviewer.note ?? undefined,
});

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return withCors(new Response(null, { status: 204 }));

    if (url.pathname === "/mcp") {
      const started = Date.now();
      const rejected = rejectForeign(request, env);
      let body: unknown;
      if (!rejected && request.method === "POST") body = await request.clone().json().catch(() => undefined);
      const line = (extra: Record<string, unknown>) => {
        const cf = (request as Request & { cf?: Record<string, unknown> }).cf;
        console.log(
          JSON.stringify({
            at: new Date().toISOString(),
            ...describe(body),
            ...extra,
            protocol: request.headers.get("mcp-protocol-version") ?? undefined,
            userAgent: request.headers.get("user-agent") ?? undefined,
            network: cf?.asOrganization,
            ms: Date.now() - started,
          }),
        );
      };
      const mcp = createMcpHandler(
        () =>
          createServer(
            {
              apiKey: env.OPENROUTER_API_KEY,
              baseUrl: env.OPENROUTER_BASE_URL,
              models: env.OPENROUTER_MODELS,
              budgetMs: env.AGENT_BUDGET_MS ? Number(env.AGENT_BUDGET_MS) : undefined,
              callMs: env.AGENT_CALL_MS ? Number(env.AGENT_CALL_MS) : undefined,
              allowModel: env.MODEL_LIMIT ? async () => (await env.MODEL_LIMIT!.limit({ key: "model" })).success : undefined,
            },
            // The reply can start before the review ends, so a review gets its own log line.
            (r) => line({ review: outcome(r) }),
          ),
        { onerror: (error) => console.error(JSON.stringify({ level: "error", message: error.message })) },
      );
      const response = rejected ?? (await mcp.fetch(request));
      line({ http: `${request.method} ${response.status}` });
      return withCors(response);
    }

    if (url.pathname === "/" || url.pathname === "") {
      return json({
        ...SERVER_INFO,
        about: INSTRUCTIONS,
        mcp: { endpoint: `${url.origin}/mcp`, transport: "Streamable HTTP (stateless)", auth: "none" },
        tools: ["review_marketing_copy", "list_legal_policies"],
        data: { company: POLICIES.company, policies: POLICIES.policies.length, updatedAt: POLICIES.updatedAt },
      });
    }
    if (url.pathname === "/health") {
      return json({ ok: true, version: SERVER_INFO.version, policies: POLICIES.policies.length, agent: env.OPENROUTER_API_KEY ? "ready" : "rules only (no model key)" });
    }
    return json({ error: "Not found", mcp: `${url.origin}/mcp` }, 404);
  },
};
