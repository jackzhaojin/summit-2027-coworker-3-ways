/**
 * Gate 2: the Agent SDK (on CLAUDE_CODE_OAUTH_TOKEN, same isolation as Gate 1)
 * talks to Adobe's AEM MCP server over HTTP with your own Adobe bearer token.
 *
 *   npm run agent                         # list tools, show programs/environments, one read-only listing
 *   npm run agent -- --prompt "..."       # any read-only question
 *   npm run agent -- --login              # sign in first if no valid token is cached
 *   npm run agent -- --server coworker --allow ask_aep_agent --prompt "..."
 *                                         # Coworker; --allow names a non-read-only tool you approve
 *
 * Read-only is enforced three ways, independent of the prompt:
 *   1. the Adobe token carries only openid, AdobeID and *.read scopes;
 *   2. only tools the server marks readOnlyHint (or, with no annotation, read-verb names)
 *      are pre-approved by exact name; every other server tool is in disallowedTools
 *      and has permission_policy always_deny;
 *   3. canUseTool denies anything that was not pre-approved. No bypass permission mode.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { query, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { getServer } from "./adobe/servers.js";
import { getAccessToken, type BrowserMode } from "./adobe/oauth.js";
import { McpHttpError, McpHttpSession, type McpTool } from "./adobe/mcp-http.js";
import { assertOAuthToken, authVarNames, buildClaudeChildEnv, describeClaudeToken, readPocEnv } from "./lib/claude-env.js";
import { POC_ROOT } from "./lib/paths.js";
import { DEBUG_DIR } from "./lib/store.js";
import { classify } from "./lib/readonly.js";

const { values: args } = parseArgs({
  options: {
    server: { type: "string", default: "aem" },
    prompt: { type: "string" },
    login: { type: "boolean", default: false },
    browser: { type: "string", default: "chrome" },
    "max-turns": { type: "string", default: "24" },
    // Non-read-only tools you explicitly approve for this run (comma-separated exact names).
    // Destructive tools can never be allowed this way.
    allow: { type: "string", default: "" },
    "tool-timeout-sec": { type: "string", default: "600" },
    // Write the Claude Code CLI debug log to .debug/ (scan it before sharing: it is raw).
    debug: { type: "boolean", default: false },
  },
});

const line = (label: string, value: unknown) => console.log(`  ${label.padEnd(26)} ${value}`);
const SERVER_KEY = args.server ?? "aem"; // name inside mcpServers -> tools are mcp__<server>__<tool>

const DEFAULT_PROMPT = `You are connected to Adobe's AEM MCP server as the user's own Adobe account, through tools named mcp__${SERVER_KEY}__*.
You may ONLY use read-only tools. Never create, update, delete, publish, move or upload anything.

Do this, in order:
1. Name the AEM tools you have available (a short list).
2. Call ONE read-only tool that shows which AEM programs and environments this user can reach.
3. Pick the first author environment and list its sites (or, if there is no site listing, the top-level pages under /content).
   If the server works in "code mode" (lookup-api-spec, then read-api), follow its workflow: look up the endpoint first,
   then read with read-api. Keep it to the fewest calls you need.
Then report what you found in a short summary: the tool names you called and the key results.`;

async function main() {
  const server = getServer(args.server);
  if (!/^[a-z0-9-]+$/.test(SERVER_KEY)) throw new Error(`Bad server key ${SERVER_KEY}`);
  if (server.key !== "aem" && !args.prompt) throw new Error("The default prompt is for AEM; pass --prompt for this server.");
  console.log(`\n=== Agent SDK + ${server.label} ===`);

  // Claude side: identical isolation to Gate 1.
  const pocEnv = readPocEnv();
  assertOAuthToken(pocEnv.oauthToken);
  const env = buildClaudeChildEnv({
    oauthToken: pocEnv.oauthToken,
    // Undocumented CLI switch ('legacy' | 'auto'); see servers.ts legacyMcpHandshake.
    extra: server.legacyMcpHandshake ? { MCP_PROTOCOL_NEGOTIATION: "legacy" } : {},
  });
  if (server.legacyMcpHandshake) line("MCP handshake", "legacy (MCP_PROTOCOL_NEGOTIATION=legacy)");
  line("Claude credential", `CLAUDE_CODE_OAUTH_TOKEN (${describeClaudeToken(pocEnv.oauthToken)})`);
  line("child auth vars", authVarNames(env).join(", "));

  // Adobe side: cached / refreshed token, or a sign-in when --login.
  const { tokens, how } = await getAccessToken(server, { interactive: args.login, browser: args.browser as BrowserMode });
  line("Adobe token", `${how}, expires_at ${tokens.expires_at ?? "?"}, scope ${tokens.scope ?? tokens.scope_requested}`);
  const bearer = tokens.access_token;

  // Exact tool names from the server itself, then the read-only split.
  const raw = new McpHttpSession(server.mcpUrl, bearer);
  let tools: McpTool[];
  try {
    await raw.initialize();
    tools = await raw.listTools();
  } catch (e) {
    if (e instanceof McpHttpError) {
      line("raw MCP", `${e.message} ${e.wwwAuthenticate ?? ""} ${e.body.slice(0, 300)}`);
      throw new Error(`${server.label} refused the token before the SDK ran. Run \`npm run jwt -- --server ${server.key}\` and \`npm run adobe:login -- --server ${server.key}\`.`);
    }
    throw e;
  }
  const approved = new Set(args.allow.split(",").map((x) => x.trim()).filter(Boolean));
  for (const name of approved) {
    const t = tools.find((x) => x.name === name);
    if (!t) throw new Error(`--allow ${name}: the server has no such tool`);
    if (t.annotations?.destructiveHint) throw new Error(`--allow ${name}: destructive tools cannot be allowed`);
  }
  const why = (t: McpTool) => (approved.has(t.name) && !classify(t).readOnly ? "approved for this run via --allow" : classify(t).why);
  const allowed = tools.filter((t) => classify(t).readOnly || approved.has(t.name));
  const blocked = tools.filter((t) => !classify(t).readOnly && !approved.has(t.name));
  const fq = (n: string) => `mcp__${SERVER_KEY}__${n}`;
  line("server tools", `${tools.length} (read-only allowed: ${allowed.length}, blocked: ${blocked.length})`);
  for (const t of allowed) console.log(`    allow  ${t.name}  (${why(t)})`);
  for (const t of blocked) console.log(`    BLOCK  ${t.name}  (${why(t)})`);
  if (!allowed.length) throw new Error("No tool is provably read-only; refusing to run the agent.");

  const allowedSet = new Set(allowed.map((t) => fq(t.name)));
  const events: Array<Record<string, unknown>> = [];
  const toolCalls: Array<{ id: string; name: string; input: unknown; ok?: boolean; preview?: string }> = [];
  const denied: string[] = [];
  let mcpStatus = "?";

  const q = query({
    prompt: args.prompt ?? DEFAULT_PROMPT,
    options: {
      cwd: POC_ROOT,
      env,
      settingSources: [],
      tools: [], // no built-in tools: no Bash, no file access, no web
      mcpServers: {
        [SERVER_KEY]: {
          type: "http",
          url: server.mcpUrl,
          headers: { Authorization: `Bearer ${bearer}` },
          alwaysLoad: true,
          timeout: Number(args["tool-timeout-sec"]) * 1000,
          // Only pass a policy list when something is blocked.
          ...(blocked.length ? { tools: blocked.map((t) => ({ name: t.name, permission_policy: "always_deny" as const })) } : {}),
        },
      },
      strictMcpConfig: true,
      allowedTools: [...allowedSet],
      disallowedTools: blocked.map((t) => fq(t.name)),
      permissionMode: "default",
      canUseTool: async (toolName) => {
        if (allowedSet.has(toolName)) return { behavior: "allow" as const };
        denied.push(toolName);
        return { behavior: "deny" as const, message: `${toolName} is not on the POC's read-only allowlist.` };
      },
      maxTurns: Number(args["max-turns"]),
      persistSession: false,
      ...(args.debug ? { debugFile: join(DEBUG_DIR, `sdk-debug-${server.key}-${Date.now()}.log`) } : {}),
      model: pocEnv.values.CLAUDE_MODEL || undefined,
    },
  });

  const scrub = (v: unknown) => JSON.parse(JSON.stringify(v ?? null).split(bearer).join("<adobe-bearer-redacted>"));
  let result: { ok: boolean; text: string; cost?: number; turns?: number } = { ok: false, text: "" };
  for await (const m of q as AsyncIterable<SDKMessage>) {
    events.push(scrub(m));
    if (m.type === "system" && m.subtype === "init") {
      const s = m.mcp_servers.find((x) => x.name === SERVER_KEY);
      mcpStatus = s?.status ?? "missing";
      console.log("\n  -- SDK init --");
      line("apiKeySource", m.apiKeySource);
      line("model", m.model);
      line(`mcp server "${SERVER_KEY}"`, mcpStatus);
      line("tools visible to model", m.tools.filter((t) => t.startsWith(`mcp__${SERVER_KEY}__`)).length);
      const st = await q.mcpServerStatus().catch(() => []);
      const mine = st.find((x) => x.name === SERVER_KEY);
      const statusTools = (mine as { tools?: Array<{ name: string }> } | undefined)?.tools;
      line("mcpServerStatus() tools", statusTools ? `${statusTools.length}: ${statusTools.map((t) => t.name).join(", ")}` : "(not reported)");
      if (mcpStatus !== "connected" || !statusTools?.length) line("mcpServerStatus()", JSON.stringify(scrub({ ...mine, tools: undefined })).slice(0, 600));
      if (mine?.status) mcpStatus = mine.status;
    }
    if (m.type === "assistant") {
      for (const b of m.message.content) {
        if (b.type === "tool_use") {
          toolCalls.push({ id: b.id, name: b.name, input: b.input });
          console.log(`\n  >> tool_use ${b.name} ${JSON.stringify(b.input).slice(0, 300)}`);
        } else if (b.type === "text" && b.text.trim()) {
          console.log(`\n  ${b.text.trim().replace(/\n/g, "\n  ")}`);
        }
      }
    }
    if (m.type === "user" && Array.isArray(m.message.content)) {
      for (const b of m.message.content as unknown as Array<Record<string, unknown>>) {
        if (b.type !== "tool_result") continue;
        const text = JSON.stringify(b.content ?? "").slice(0, 400);
        const call = toolCalls.find((c) => c.id === b.tool_use_id);
        if (call) {
          call.ok = !b.is_error;
          call.preview = text;
        }
        console.log(`  << tool_result ${call?.name ?? "?"} ${b.is_error ? "ERROR " : ""}${text}`);
      }
    }
    if (m.type === "result") {
      result = {
        ok: m.subtype === "success" && !m.is_error,
        text: m.subtype === "success" ? m.result : (m.errors ?? []).join("; "),
        cost: m.total_cost_usd,
        turns: m.num_turns,
      };
    }
  }

  mkdirSync(DEBUG_DIR, { recursive: true, mode: 0o700 });
  const dump = join(DEBUG_DIR, `agent-run-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(dump, JSON.stringify(events, null, 2), { mode: 0o600 });

  const mcpCalls = toolCalls.filter((c) => c.name.startsWith(`mcp__${SERVER_KEY}__`));
  const okCalls = mcpCalls.filter((c) => c.ok);
  console.log("\n  -- verdict --");
  line("SDK run", result.ok ? "success" : `failed: ${result.text.slice(0, 200)}`);
  line("mcp server status", mcpStatus);
  line("MCP tool calls", `${mcpCalls.length} (${okCalls.length} returned without error)`);
  line("denied tool attempts", denied.length ? denied.join(", ") : "none");
  line("turns / notional cost", `${result.turns ?? "?"} / $${result.cost ?? "?"}`);
  line("full event log", dump);
  const pass = result.ok && mcpStatus === "connected" && okCalls.length >= 1 && denied.length === 0;
  line(server.key === "aem" ? "GATE 2" : "RUN", pass ? "PASS" : "FAIL");
  if (!pass) process.exitCode = 1;
}

main().catch((e) => {
  console.error(`\nERROR: ${(e as Error).message}`);
  process.exit(1);
});
