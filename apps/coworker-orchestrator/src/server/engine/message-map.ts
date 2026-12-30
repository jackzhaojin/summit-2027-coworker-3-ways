/**
 * Turns Agent SDK messages and hook calls into run events. Split out of run-engine.ts so it
 * can be tested with recorded message shapes, without starting the SDK.
 */
import type { HookCallback, SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { Usage } from "../../shared/events.js";
import { isAskTool, isRecord, metaFrom, parseCoworkerTurn, relayPrompt, resolvedAxesFrom, splitNotes, structuredFrom, suspendKind, toolResultText } from "../../shared/coworker.js";
import { COWORKER_AXES, episodeKey, type RunContext } from "./context.js";
import type { CallRegistry } from "./permissions.js";

export const MAX_TEXT = 20_000;
export const MAX_STRUCTURED = 60_000;

export type SDKResult = Extract<SDKMessage, { type: "result" }>;

export function capStructured(v: unknown): unknown {
  if (v === undefined) return undefined;
  const s = JSON.stringify(v);
  return s.length <= MAX_STRUCTURED ? v : { truncated: true, chars: s.length, preview: s.slice(0, 4000) };
}

export function toUsage(u: unknown): Usage {
  const r = isRecord(u) ? u : {};
  const n = (k: string) => (typeof r[k] === "number" ? (r[k] as number) : 0);
  return {
    inputTokens: n("input_tokens"),
    outputTokens: n("output_tokens"),
    cacheReadTokens: n("cache_read_input_tokens"),
    cacheCreationTokens: n("cache_creation_input_tokens"),
  };
}

/** PostToolUse / PostToolUseFailure: remember the exact execution time of each call. */
export function createDurationHook(ctx: RunContext): HookCallback {
  return async (input) => {
    if ("tool_use_id" in input && "duration_ms" in input && typeof input.duration_ms === "number") {
      ctx.durations.set(input.tool_use_id as string, input.duration_ms);
    }
    return { continue: true };
  };
}

export class MessageMapper {
  result?: SDKResult;
  private seenMessageIds = new Set<string>();
  private lastProgress = new Map<string, number>();

  constructor(
    private readonly ctx: RunContext,
    private readonly reg: CallRegistry,
    private readonly opts: { live: boolean },
  ) {}

  handle(m: SDKMessage) {
    const { ctx } = this;
    switch (m.type) {
      case "system":
        if (m.subtype === "init") {
          ctx.emit({
            type: "sdk.init",
            model: m.model,
            claudeCodeVersion: (m as { claude_code_version?: string }).claude_code_version,
            apiKeySource: m.apiKeySource,
            permissionMode: m.permissionMode,
            tools: m.tools,
            mcpServers: m.mcp_servers.map((s) => ({ name: s.name, status: s.status })),
          });
          const bad = m.mcp_servers.filter((s) => s.status !== "connected");
          if (bad.length) ctx.emit({ type: "log", level: "warn", message: `MCP server not connected: ${bad.map((s) => `${s.name} (${s.status})`).join(", ")}` });
        }
        break;
      case "assistant": {
        const id = m.message.id;
        if (id && !this.seenMessageIds.has(id)) {
          this.seenMessageIds.add(id);
          ctx.emit({ type: "usage.turn", model: m.message.model, usage: toUsage(m.message.usage) });
        }
        for (const b of m.message.content) {
          if (b.type === "text" && b.text.trim()) ctx.emit({ type: "agent.text", text: b.text.trim() });
          else if (b.type === "thinking" && typeof b.thinking === "string" && b.thinking.trim()) ctx.emit({ type: "agent.thinking", text: b.thinking.trim() });
          else if (b.type === "tool_use") this.reg.announce(b.id, b.name, b.input);
        }
        break;
      }
      case "user":
        this.toolResults(m);
        break;
      case "tool_progress": {
        const last = this.lastProgress.get(m.tool_use_id) ?? 0;
        if (m.elapsed_time_seconds - last >= 2) {
          this.lastProgress.set(m.tool_use_id, m.elapsed_time_seconds);
          ctx.emit({ type: "tool.progress", callId: m.tool_use_id, elapsedSec: Math.round(m.elapsed_time_seconds) });
        }
        break;
      }
      case "result":
        this.result = m;
        break;
      default:
        break;
    }
  }

  private toolResults(m: Extract<SDKMessage, { type: "user" }>) {
    const { ctx, reg } = this;
    const content = m.message.content;
    if (!Array.isArray(content)) return;
    const results = content.filter((b) => isRecord(b) && b.type === "tool_result") as Array<{ tool_use_id: string; content?: unknown; is_error?: boolean }>;
    for (const b of results) {
      const callId = b.tool_use_id;
      const call = reg.calls.get(callId);
      const text = toolResultText(b.content);
      // tool_use_result belongs to the message; only trust it when the message carries one result.
      const tur = results.length === 1 ? m.tool_use_result : undefined;
      const structured = structuredFrom(tur, text);
      const meta = metaFrom(tur);
      const wasDenied = ctx.deniedCalls.has(callId);
      ctx.emit({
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
      // A relayed reply that came back: the slot is free again. On an error the episode stays
      // suspended with the same reply, so the agent can retry with the person's words.
      const relayEp = reg.relayCalls.get(callId);
      if (relayEp !== undefined && ctx.relayInFlight.get(relayEp) === callId) ctx.relayInFlight.delete(relayEp);
      if (!call || call.server !== "coworker" || wasDenied) continue;
      ctx.lastCoworkerCallId = callId;
      if (!isAskTool(call.tool) || b.is_error) continue;
      const turn = parseCoworkerTurn(structured, meta);
      if (relayEp !== undefined) ctx.relayReplies.delete(relayEp); // Coworker received the reply
      if (!turn) {
        ctx.emit({ type: "log", level: "warn", message: `Coworker reply to ${callId} did not match the published output schema` });
        continue;
      }
      const sent = ctx.sentInputs.get(callId) ?? call.input;
      const { notice, notes, answer, artifactSummaries } = splitNotes(turn.response);
      ctx.emit({
        type: "coworker.turn",
        callId,
        message: String(sent.message ?? ""),
        orgId: typeof sent.org_id === "string" ? sent.org_id : undefined,
        continuing: episodeKey(sent.episode_id) !== undefined,
        turn,
        notice,
        notes,
        answer,
        artifactSummaries,
        resolvedAxes: resolvedAxesFrom(meta),
        durationMs: ctx.durations.get(callId),
        mock: !this.opts.live,
        relayed: relayEp !== undefined || undefined,
      });
      const ep = episodeKey(turn.episode_id);
      if (ep) {
        if (turn.status === "input_required") {
          const axes = Object.fromEntries(COWORKER_AXES.filter((k) => sent[k] !== undefined).map((k) => [k, sent[k]]));
          // What the person sees: Coworker's questions or plan, in its own words (relayPrompt).
          ctx.suspended.set(ep, { kind: suspendKind(turn) ?? "unknown", prompt: relayPrompt(turn), callId, axes });
          ctx.relayReplies.delete(ep);
        } else ctx.suspended.delete(ep);
      }
    }
  }
}
