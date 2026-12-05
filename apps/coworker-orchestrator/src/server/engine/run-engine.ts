/**
 * One run: a Claude Agent SDK query that owns a work item and uses Adobe CX Coworker as its
 * coworker. Everything it does becomes run events (see shared/events.ts).
 *
 * Claude side: same isolation as the POC (allowlisted child env, isolated config dir, no
 * settings, no built-in tools), on CLAUDE_CODE_OAUTH_TOKEN only.
 * Adobe side: the "coworker" MCP server, mock or live, plus AEM read-only when enabled.
 * Policy: read-only tools pre-approved by exact name; ask_aep_agent only when the run names
 * it, always through canUseTool (approval, relay rule, org pin); everything else denied.
 */
import { query, type CanUseTool, type HookCallback, type McpServerConfig, type Options, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { RunEventBody, RunRequest, RunStatus, ToolCategory, Usage } from "../../shared/events.js";
import { metaFrom, parseCoworkerTurn, resolvedAxesFrom, splitNotes, structuredFrom, suspendKind, toolResultText, isRecord } from "../../shared/coworker.js";
import { APP_NAME, APP_ROOT, APP_VERSION, SDK_VERSION, assertOAuthToken, type AppConfig } from "../config.js";
import { buildClaudeChildEnv } from "../claude-env.js";
import { liveAdobe, mockCoworker, type Connection } from "../coworker/connect.js";
import { getServer } from "../coworker/servers.js";
import type { RunContext } from "./context.js";
import { COWORKER_ACTION_TOOLS, decideTools, fqName, parseFq } from "./policy.js";
import { systemPrompt, workItemPrompt } from "./prompt.js";
import { createStoryServer, STORY_TOOL_NAMES } from "./story-tools.js";

const MAX_TEXT = 20_000;
const MAX_STRUCTURED = 60_000;

function categoryOf(server: string | null): ToolCategory {
  if (server === "coworker") return "coworker";
  if (server === "aem") return "adobe";
  if (server === "story") return "story";
  return "other";
}

function capStructured(v: unknown): unknown {
  if (v === undefined) return undefined;
  const s = JSON.stringify(v);
  return s.length <= MAX_STRUCTURED ? v : { truncated: true, chars: s.length, preview: s.slice(0, 4000) };
}

function toUsage(u: unknown): Usage {
  const r = isRecord(u) ? u : {};
  const n = (k: string) => (typeof r[k] === "number" ? (r[k] as number) : 0);
  return {
    inputTokens: n("input_tokens"),
    outputTokens: n("output_tokens"),
    cacheReadTokens: n("cache_read_input_tokens"),
    cacheCreationTokens: n("cache_creation_input_tokens"),
  };
}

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
  const allowed = new Set<string>(STORY_TOOL_NAMES.map((t) => fqName("story", t)));
  const denied = new Set<string>();
  const gated = new Map<string, "allow" | "ask">(); // fq -> decision, routed through canUseTool
  const mcpServers: Record<string, McpServerConfig> = { story: createStoryServer(ctx) };
  for (const c of conns) {
    const entries = decideTools(c, request.coworkerActions);
    emit({ type: "policy.tools", server: c.key, label: c.label, mode: c.mode, tools: entries });
    const policies: Array<{ name: string; permission_policy: "always_ask" | "always_deny" }> = [];
    for (const e of entries) {
      const fq = fqName(c.key, e.name);
      if (e.decision === "deny") {
        denied.add(fq);
        policies.push({ name: e.name, permission_policy: "always_deny" });
      } else if (c.key === "coworker" && COWORKER_ACTION_TOOLS.has(e.name)) {
        gated.set(fq, e.decision as "allow" | "ask");
        policies.push({ name: e.name, permission_policy: "always_ask" });
      } else if (e.decision === "allow") {
        allowed.add(fq);
      }
    }
    mcpServers[c.key] = policies.length ? ({ ...c.config, tools: policies } as McpServerConfig) : c.config;
  }

  // ------------------------------------------------------------ tool calls, as the model made them
  const calls = new Map<string, { fq: string; server: string | null; tool: string; input: Record<string, unknown> }>();
  const relayCalls = new Set<string>();
  const announce = (callId: string, fq: string, input: unknown) => {
    const { server, tool } = parseFq(fq);
    if (!calls.has(callId)) calls.set(callId, { fq, server, tool, input: isRecord(input) ? input : {} });
    if (ctx.announcedCalls.has(callId)) return;
    ctx.announcedCalls.add(callId);
    emit({ type: "tool.call", callId, fq, server, tool, category: categoryOf(server), input });
  };

  // ------------------------------------------------------------ permissions
  const canUseTool: CanUseTool = async (toolName, input, opts) => {
    const callId = opts.toolUseID;
    announce(callId, toolName, input);
    const { tool } = parseFq(toolName);
    if (allowed.has(toolName)) return { behavior: "allow", updatedInput: input };
    const gate = gated.get(toolName);
    if (!gate) {
      ctx.deniedCalls.add(callId);
      emit({ type: "permission.decision", callId, tool, decision: "deny", by: "policy", note: denied.has(toolName) ? "denied by the run's tool policy" : "not on the run's allowlist" });
      return { behavior: "deny", message: `${toolName} is not allowed in this run.` };
    }

    const sent: Record<string, unknown> = { ...input };
    const notes: string[] = [];
    // Relay rule: a suspended Coworker turn is answered by the person, verbatim.
    const episode = typeof input.episode_id === "string" ? input.episode_id : undefined;
    const suspended = episode ? ctx.suspended.get(episode) : undefined;
    if (episode && suspended) {
      const reply = ctx.relayReplies.get(episode);
      if (reply === undefined) {
        ctx.deniedCalls.add(callId);
        const msg = `Coworker episode ${episode} is waiting for the end user (${suspended.kind}). Call mcp__story__ask_human with kind "coworker_relay" and episode_id "${episode}" first. Never answer for the user.`;
        emit({ type: "permission.decision", callId, tool, decision: "deny", by: "relay-rule", note: "Coworker is waiting for the end user; the agent tried to continue without the person's reply" });
        return { behavior: "deny", message: msg };
      }
      if (String(input.message ?? "") !== reply) {
        sent.message = reply;
        notes.push("message replaced with the person's verbatim reply (Coworker relay rule)");
      }
    }
    // Org pin (live): every Coworker turn runs in the configured org.
    if (live && config.orgId && !input.org_id) {
      sent.org_id = config.orgId;
      notes.push("org_id added from COWORKER_ORG_ID");
    }

    const relay = !!(episode && suspended);
    let decision: "allow" | "deny" = "allow";
    let by: "policy" | "human" | "timeout" | "relay-rule" = relay ? "relay-rule" : "policy";
    let humanNote: string | undefined;
    // A relay carries the person's own reply: that reply is their consent, so no second approval.
    if (gate === "ask" && !relay) {
      const requestId = ctx.newId("perm");
      emit({ type: "permission.request", requestId, callId, tool, input: sent, reason: "ask_aep_agent starts a Coworker conversation in Adobe. Approve this call?" });
      const res = await ctx.waitOnPerson("Waiting for your approval", () => ctx.people.approve({ runId: ctx.runId, requestId, tool, input: sent }, opts.signal));
      decision = res.decision;
      by = res.by;
      humanNote = res.note;
      emit({ type: "permission.decision", requestId, callId, tool, decision, by, note: [res.note, ...notes].filter(Boolean).join("; ") || undefined });
    } else {
      const why = relay ? "continues Coworker's suspended turn with the person's own reply" : "named for this run";
      emit({ type: "permission.decision", callId, tool, decision: "allow", by, note: [why, ...notes].join("; ") });
    }
    if (decision === "deny") {
      ctx.deniedCalls.add(callId);
      return { behavior: "deny", message: `A person declined this Coworker call${humanNote ? `: ${humanNote}` : ""}. Do not retry it; continue without it.` };
    }
    if (relay) {
      ctx.relayReplies.delete(episode!);
      ctx.suspended.delete(episode!);
      relayCalls.add(callId);
    }
    ctx.sentInputs.set(callId, sent);
    return { behavior: "allow", updatedInput: sent };
  };

  // ------------------------------------------------------------ hooks: exact execution time
  const postToolUse: HookCallback = async (input) => {
    if ("tool_use_id" in input && "duration_ms" in input && typeof input.duration_ms === "number") {
      ctx.durations.set(input.tool_use_id as string, input.duration_ms);
    }
    return { continue: true };
  };

  // ------------------------------------------------------------ the query
  const needLegacy = conns.some((c) => c.legacyHandshake);
  const env = buildClaudeChildEnv({ oauthToken: config.oauthToken, extra: needLegacy ? { MCP_PROTOCOL_NEGOTIATION: "legacy" } : {} });
  const options: Options = {
    abortController: abort,
    cwd: APP_ROOT,
    env,
    settingSources: [],
    tools: [],
    systemPrompt: systemPrompt({ coworkerMode: request.coworker, actions: request.coworkerActions, orgId: live ? config.orgId : undefined, aem: live && config.aem }),
    mcpServers,
    strictMcpConfig: true,
    allowedTools: [...allowed],
    disallowedTools: [...denied],
    permissionMode: "default",
    canUseTool,
    hooks: { PostToolUse: [{ hooks: [postToolUse] }], PostToolUseFailure: [{ hooks: [postToolUse] }] },
    maxTurns: request.maxTurns ?? 40,
    persistSession: false,
    model: request.model || config.model || undefined,
  };

  let result: Extract<SDKMessage, { type: "result" }> | undefined;
  const seenMessageIds = new Set<string>();
  const lastProgress = new Map<string, number>();
  let status: RunStatus = "failed";
  let error: string | undefined;
  try {
    const q = query({ prompt: workItemPrompt(request), options });
    emit({ type: "run.status", status: "running" });
    for await (const m of q as AsyncIterable<SDKMessage>) {
      switch (m.type) {
        case "system":
          if (m.subtype === "init") {
            emit({
              type: "sdk.init",
              model: m.model,
              claudeCodeVersion: (m as { claude_code_version?: string }).claude_code_version,
              apiKeySource: m.apiKeySource,
              permissionMode: m.permissionMode,
              tools: m.tools,
              mcpServers: m.mcp_servers.map((s) => ({ name: s.name, status: s.status })),
            });
            const bad = m.mcp_servers.filter((s) => s.status !== "connected");
            if (bad.length) emit({ type: "log", level: "warn", message: `MCP server not connected: ${bad.map((s) => `${s.name} (${s.status})`).join(", ")}` });
          }
          break;
        case "assistant": {
          const id = m.message.id;
          if (id && !seenMessageIds.has(id)) {
            seenMessageIds.add(id);
            emit({ type: "usage.turn", model: m.message.model, usage: toUsage(m.message.usage) });
          }
          for (const b of m.message.content) {
            if (b.type === "text" && b.text.trim()) emit({ type: "agent.text", text: b.text.trim() });
            else if (b.type === "thinking" && typeof b.thinking === "string" && b.thinking.trim()) emit({ type: "agent.thinking", text: b.thinking.trim() });
            else if (b.type === "tool_use") announce(b.id, b.name, b.input);
          }
          break;
        }
        case "user": {
          const content = m.message.content;
          if (!Array.isArray(content)) break;
          const results = content.filter((b) => isRecord(b) && b.type === "tool_result") as Array<{ tool_use_id: string; content?: unknown; is_error?: boolean }>;
          for (const b of results) {
            const callId = b.tool_use_id;
            const call = calls.get(callId);
            const text = toolResultText(b.content);
            const tur = results.length === 1 ? m.tool_use_result : undefined;
            const structured = structuredFrom(tur, text);
            const meta = metaFrom(tur);
            const wasDenied = ctx.deniedCalls.has(callId);
            emit({
              type: "tool.result",
              callId,
              ok: !b.is_error,
              durationMs: ctx.durations.get(callId),
              text: text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n[... ${text.length - MAX_TEXT} more characters]` : text,
              textChars: text.length,
              structured: capStructured(structured),
              meta,
              denied: wasDenied || undefined,
            });
            if (!call || call.server !== "coworker" || wasDenied) continue;
            ctx.lastCoworkerCallId = callId;
            if (call.tool !== "ask_aep_agent" || b.is_error) continue;
            const turn = parseCoworkerTurn(structured);
            if (!turn) {
              emit({ type: "log", level: "warn", message: `Coworker reply to ${callId} did not match the published output schema` });
              continue;
            }
            const sent = ctx.sentInputs.get(callId) ?? call.input;
            const { notes, answer } = splitNotes(turn.response);
            emit({
              type: "coworker.turn",
              callId,
              message: String(sent.message ?? ""),
              orgId: typeof sent.org_id === "string" ? sent.org_id : undefined,
              continuing: typeof sent.episode_id === "string" && !!sent.episode_id,
              turn,
              notes,
              answer,
              resolvedAxes: resolvedAxesFrom(meta),
              durationMs: ctx.durations.get(callId),
              mock: !live,
              relayed: relayCalls.has(callId) || undefined,
            });
            if (turn.episode_id) {
              if (turn.status === "input_required") {
                ctx.suspended.set(turn.episode_id, { kind: suspendKind(turn) ?? "unknown", prompt: turn.response ?? "", callId });
              } else ctx.suspended.delete(turn.episode_id);
            }
          }
          break;
        }
        case "tool_progress": {
          const last = lastProgress.get(m.tool_use_id) ?? 0;
          if (m.elapsed_time_seconds - last >= 2) {
            lastProgress.set(m.tool_use_id, m.elapsed_time_seconds);
            emit({ type: "tool.progress", callId: m.tool_use_id, elapsedSec: Math.round(m.elapsed_time_seconds) });
          }
          break;
        }
        case "result":
          result = m;
          break;
        default:
          break;
      }
    }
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
