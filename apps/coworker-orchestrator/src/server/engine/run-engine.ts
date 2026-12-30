/**
 * One run: a Claude Agent SDK query that owns a work item and uses Adobe CX Coworker as its
 * coworker. Everything it does becomes run events (see shared/events.ts).
 *
 * Claude side: same isolation as the POC (allowlisted child env, isolated config dir, no
 * settings, no built-in tools), on CLAUDE_CODE_OAUTH_TOKEN only.
 * Adobe side: the "coworker" MCP server, mock or live, plus AEM read-only when enabled.
 * Policy (permissions.ts): read-only tools pre-approved by exact name; ask_coworker only when
 * the run names it, always through canUseTool (approval, relay rule, org pin); the rest denied.
 * Messages to events: message-map.ts.
 */
import { query, type McpServerConfig, type Options, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { RunEventBody, RunRequest, RunStatus } from "../../shared/events.js";
import { APP_NAME, APP_ROOT, APP_VERSION, SDK_VERSION, assertOAuthToken, type AppConfig } from "../config.js";
import { buildClaudeChildEnv } from "../claude-env.js";
import { liveAdobe, mockCoworker, type Connection } from "../coworker/connect.js";
import { getServer } from "../coworker/servers.js";
import type { RunContext } from "./context.js";
import { createDurationHook, MessageMapper, toUsage } from "./message-map.js";
import { buildToolSets, CallRegistry, createCanUseTool } from "./permissions.js";
import { askToolProblem } from "./policy.js";
import { systemPrompt, workItemPrompt } from "./prompt.js";
import { createStoryServer } from "./story-tools.js";

export async function runAgent(p: { request: RunRequest; config: AppConfig; ctx: RunContext; abort: AbortController }): Promise<RunStatus> {
  const { request, config, ctx, abort } = p;
  const t0 = Date.now();
  const live = request.coworker === "live";
  const emit = (b: RunEventBody) => ctx.emit(b);

  emit({
    type: "run.started",
    request,
    app: { name: APP_NAME, version: APP_VERSION, sdkVersion: SDK_VERSION },
    environment: {
      coworkerUrl: live ? getServer("coworker").mcpUrl : undefined,
      orgPinned: live ? !!config.orgId : undefined,
      aem: live && config.aem,
    },
  });
  emit({ type: "run.status", status: "starting", detail: live ? "Connecting to Adobe CX Coworker" : "Starting the mock Coworker" });

  const fail = (error: string): RunStatus => {
    emit({ type: "log", level: "error", message: error });
    emit({ type: "run.finished", status: "failed", ok: false, durationMs: Date.now() - t0, error });
    return "failed";
  };

  // ------------------------------------------------------------ Claude credential
  try {
    assertOAuthToken(config.oauthToken);
  } catch (e) {
    return fail((e as Error).message);
  }
  ctx.addSecrets([config.oauthToken!]);

  // ------------------------------------------------------------ Adobe connections
  const conns: Connection[] = [];
  try {
    conns.push(live ? await liveAdobe("coworker") : mockCoworker(config));
    if (live && config.aem) conns.push(await liveAdobe("aem"));
  } catch (e) {
    return fail((e as Error).message);
  }
  for (const c of conns) {
    ctx.addSecrets(c.secrets);
    emit({
      type: "log",
      level: "info",
      message: `${c.label}: ${c.mode}, ${c.tools.length} tools${c.tokenExpiresAt ? `, Adobe token valid until ${c.tokenExpiresAt}` : ""}${c.legacyHandshake ? ", legacy MCP handshake" : ""}`,
    });
  }

  // ------------------------------------------------------------ tool policy
  const problem = conns.map(askToolProblem).find(Boolean);
  if (problem) return fail(problem);
  const sets = buildToolSets(conns, request.coworkerActions, { pinOrg: live && !!config.orgId });
  const mcpServers: Record<string, McpServerConfig> = { story: createStoryServer(ctx) };
  for (const s of sets.servers) {
    emit({ type: "policy.tools", server: s.conn.key, label: s.conn.label, mode: s.conn.mode, tools: s.entries });
    mcpServers[s.conn.key] = s.mcpPolicies.length ? ({ ...s.conn.config, tools: s.mcpPolicies } as McpServerConfig) : s.conn.config;
  }
  const reg = new CallRegistry(ctx);
  const mapper = new MessageMapper(ctx, reg, { live });
  const durationHook = createDurationHook(ctx);

  // ------------------------------------------------------------ the query
  const needLegacy = conns.some((c) => c.legacyHandshake);
  const options: Options = {
    abortController: abort,
    cwd: APP_ROOT,
    env: buildClaudeChildEnv({ oauthToken: config.oauthToken, extra: needLegacy ? { MCP_PROTOCOL_NEGOTIATION: "legacy" } : {} }),
    settingSources: [],
    tools: [],
    systemPrompt: systemPrompt({ coworkerMode: request.coworker, actions: request.coworkerActions, orgId: live ? config.orgId : undefined, aem: live && config.aem }),
    mcpServers,
    strictMcpConfig: true,
    allowedTools: [...sets.allowed],
    disallowedTools: [...sets.denied],
    permissionMode: "default",
    canUseTool: createCanUseTool(ctx, sets, reg, { live, orgId: config.orgId }),
    hooks: { PostToolUse: [{ hooks: [durationHook] }], PostToolUseFailure: [{ hooks: [durationHook] }] },
    maxTurns: request.maxTurns ?? 40,
    persistSession: false,
    model: request.model || config.model || undefined,
  };

  let status: RunStatus = "failed";
  let error: string | undefined;
  try {
    const q = query({ prompt: workItemPrompt(request), options });
    emit({ type: "run.status", status: "running" });
    for await (const m of q as AsyncIterable<SDKMessage>) mapper.handle(m);
    const result = mapper.result;
    if (abort.signal.aborted) status = "stopped";
    else if (result && result.subtype === "success" && !result.is_error) status = "completed";
    else {
      status = "failed";
      error = result ? (result.subtype === "success" ? result.result : (result.errors ?? []).join("; ") || result.subtype) : "The SDK ended without a result";
    }
  } catch (e) {
    if (abort.signal.aborted) status = "stopped";
    else {
      status = "failed";
      error = (e as Error).message;
    }
  }

  const result = mapper.result;
  emit({
    type: "run.finished",
    status,
    ok: status === "completed",
    durationMs: Date.now() - t0,
    apiDurationMs: result?.duration_api_ms,
    turns: result?.num_turns,
    costUsd: result?.total_cost_usd,
    usage: result ? toUsage(result.usage) : undefined,
    error,
    permissionDenials: result?.permission_denials?.length,
    resultText: result && result.subtype === "success" ? result.result : undefined,
  });
  return status;
}
