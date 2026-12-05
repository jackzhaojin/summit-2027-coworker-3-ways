/**
 * Who may call what, enforced while the agent runs. Split out of run-engine.ts so it can be
 * tested without the Agent SDK.
 *
 *   buildToolSets     the run's policy as the SDK needs it: pre-approved names, denied names,
 *                     tools routed through canUseTool, and per-server MCP policies
 *   createCanUseTool  the canUseTool callback: denies what the policy denies, asks a person
 *                     for "ask" tools, and enforces two rules on every Coworker call:
 *
 * The relay rule. After Coworker answers status input_required, its turn waits for the end
 * user. The next call on that episode must carry the person's reply, word for word, with the
 * same org and sandbox as the call that got suspended. Only one reply is on its way at a time,
 * and the episode stays suspended until Coworker answers it (message-map.ts), so a failed or
 * duplicated call can never let the agent's own words through.
 *
 * The org pin. In live mode with COWORKER_ORG_ID set, every Coworker call that takes an org_id
 * runs in that org, whatever org_id the agent wrote. Read-only lookups are routed through
 * canUseTool for this, without asking anyone.
 */
import type { CanUseTool, PermissionResult } from "@anthropic-ai/claude-agent-sdk";
import type { CoworkerActions, ToolCategory, ToolPolicyEntry } from "../../shared/events.js";
import { isRecord } from "../../shared/coworker.js";
import type { Connection } from "../coworker/connect.js";
import type { McpTool } from "../coworker/mcp-http.js";
import { COWORKER_AXES, episodeKey, type RunContext } from "./context.js";
import { COWORKER_ACTION_TOOLS, decideTools, fqName, parseFq } from "./policy.js";
import { STORY_TOOL_NAMES } from "./story-tools.js";

export interface ToolSets {
  /** Pre-approved by exact name (never reach canUseTool). */
  allowed: Set<string>;
  /** In disallowedTools and always_deny. */
  denied: Set<string>;
  /** Routed through canUseTool on every call (always_ask): fq -> the run's decision. */
  routed: Map<string, "allow" | "ask">;
  /** Routed tools whose org_id is pinned (fq). */
  orgPinned: Set<string>;
  /** Per server: the policy entries shown in the dashboard and the MCP tool policies. */
  servers: Array<{ conn: Connection; entries: ToolPolicyEntry[]; mcpPolicies: Array<{ name: string; permission_policy: "always_ask" | "always_deny" }> }>;
}

/** Does the tool take an org_id? From its input schema; ask_aep_agent always does. */
export function takesOrgId(t: McpTool | undefined, name: string): boolean {
  if (name === "ask_aep_agent") return true;
  const props = isRecord(t?.inputSchema) && isRecord((t!.inputSchema as Record<string, unknown>).properties) ? ((t!.inputSchema as Record<string, unknown>).properties as Record<string, unknown>) : undefined;
  return !!props && "org_id" in props;
}

export function buildToolSets(conns: Connection[], actions: CoworkerActions, opts: { pinOrg?: boolean } = {}): ToolSets {
  const sets: ToolSets = {
    allowed: new Set(STORY_TOOL_NAMES.map((t) => fqName("story", t))),
    denied: new Set(),
    routed: new Map(),
    orgPinned: new Set(),
    servers: [],
  };
  for (const conn of conns) {
    const entries = decideTools(conn, actions);
    const mcpPolicies: ToolSets["servers"][number]["mcpPolicies"] = [];
    for (const e of entries) {
      const fq = fqName(conn.key, e.name);
      const pinned = !!opts.pinOrg && conn.key === "coworker" && takesOrgId(conn.tools.find((t) => t.name === e.name), e.name);
      if (e.decision === "deny") {
        sets.denied.add(fq);
        mcpPolicies.push({ name: e.name, permission_policy: "always_deny" });
        continue;
      }
      if (pinned) sets.orgPinned.add(fq);
      if ((conn.key === "coworker" && COWORKER_ACTION_TOOLS.has(e.name)) || pinned) {
        sets.routed.set(fq, e.decision as "allow" | "ask");
        mcpPolicies.push({ name: e.name, permission_policy: "always_ask" });
      } else {
        sets.allowed.add(fq);
      }
    }
    sets.servers.push({ conn, entries, mcpPolicies });
  }
  return sets;
}

export function categoryOf(server: string | null): ToolCategory {
  if (server === "coworker") return "coworker";
  if (server === "aem") return "adobe";
  if (server === "story") return "story";
  return "other";
}

export interface CallInfo {
  fq: string;
  server: string | null;
  tool: string;
  input: Record<string, unknown>;
}

/** Tool calls as the model made them, announced once as tool.call events. */
export class CallRegistry {
  readonly calls = new Map<string, CallInfo>();
  /** ask_aep_agent calls that carried a person's reply to a suspended Coworker turn: call id -> episode. */
  readonly relayCalls = new Map<string, string>();

  constructor(private readonly ctx: RunContext) {}

  announce(callId: string, fq: string, input: unknown) {
    const { server, tool } = parseFq(fq);
    if (!this.calls.has(callId)) this.calls.set(callId, { fq, server, tool, input: isRecord(input) ? input : {} });
    if (this.ctx.announcedCalls.has(callId)) return;
    this.ctx.announcedCalls.add(callId);
    this.ctx.emit({ type: "tool.call", callId, fq, server, tool, category: categoryOf(server), input });
  }
}

export function createCanUseTool(ctx: RunContext, sets: ToolSets, reg: CallRegistry, opts: { live: boolean; orgId?: string }): CanUseTool {
  const deny = (callId: string, tool: string, by: "policy" | "relay-rule", note: string, message: string): PermissionResult => {
    ctx.deniedCalls.add(callId);
    ctx.emit({ type: "permission.decision", callId, tool, decision: "deny", by, note });
    return { behavior: "deny", message };
  };

  return async (toolName, input, o): Promise<PermissionResult> => {
    const callId = o.toolUseID;
    reg.announce(callId, toolName, input);
    const { tool } = parseFq(toolName);
    if (sets.allowed.has(toolName)) return { behavior: "allow", updatedInput: input };
    const route = sets.routed.get(toolName);
    if (!route) {
      return deny(callId, tool, "policy", sets.denied.has(toolName) ? "denied by the run's tool policy" : "not on the run's allowlist", `${toolName} is not allowed in this run.`);
    }

    const sent: Record<string, unknown> = { ...input };
    const notes: string[] = [];
    const isAction = COWORKER_ACTION_TOOLS.has(tool);

    // Relay rule (ask_aep_agent on a suspended episode).
    const episode = isAction ? episodeKey(input.episode_id) : undefined;
    if (episode && ctx.relayInFlight.has(episode)) {
      return deny(
        callId,
        tool,
        "relay-rule",
        "a reply to this suspended Coworker turn is already on its way",
        `A reply to Coworker episode ${episode} is already on its way. Wait for Coworker's answer before sending anything else on it.`,
      );
    }
    const suspended = episode ? ctx.suspended.get(episode) : undefined;
    if (episode && suspended) {
      const reply = ctx.relayReplies.get(episode);
      if (reply === undefined) {
        return deny(
          callId,
          tool,
          "relay-rule",
          "Coworker is waiting for the end user; the agent tried to continue without the person's reply",
          `Coworker episode ${episode} is waiting for the end user (${suspended.kind}). Call mcp__story__ask_human with kind "coworker_relay" and episode_id "${episode}" first. Never answer for the user.`,
        );
      }
      if (String(input.message ?? "") !== reply) {
        sent.message = reply;
        notes.push("message replaced with the person's verbatim reply (Coworker relay rule)");
      }
      // Same context as the turn that is waiting: the reply changes nothing else.
      for (const k of COWORKER_AXES) {
        const was = suspended.axes?.[k];
        if (sent[k] !== was) {
          if (was === undefined) delete sent[k];
          else sent[k] = was;
          notes.push(`${k} kept as on the suspended turn`);
        }
      }
    }
    // Coworker takes episode ids as strings ("to avoid precision loss").
    if (episode && sent.episode_id !== episode) sent.episode_id = episode;

    // Org pin (live): every org-scoped Coworker call runs in the configured org.
    if (opts.live && opts.orgId && sets.orgPinned.has(toolName) && sent.org_id !== opts.orgId) {
      notes.push(sent.org_id === undefined ? "org_id set to the pinned org (COWORKER_ORG_ID)" : "org_id replaced with the pinned org (COWORKER_ORG_ID)");
      sent.org_id = opts.orgId;
    }

    if (!isAction) {
      // A read-only lookup routed here only for the org pin: no approval, record only a change.
      if (notes.length) ctx.emit({ type: "permission.decision", callId, tool, decision: "allow", by: "policy", note: notes.join("; ") });
      ctx.sentInputs.set(callId, sent);
      return { behavior: "allow", updatedInput: sent };
    }

    const relay = !!(episode && suspended);
    let decision: "allow" | "deny" = "allow";
    let by: "policy" | "human" | "script" | "timeout" | "relay-rule" = relay ? "relay-rule" : "policy";
    let humanNote: string | undefined;
    // A relay carries the person's own reply: that reply is their consent, so no second approval.
    if (route === "ask" && !relay) {
      const requestId = ctx.newId("perm");
      ctx.emit({ type: "permission.request", requestId, callId, tool, input: sent, reason: "ask_aep_agent starts a Coworker conversation in Adobe. Approve this call?" });
      const res = await ctx.waitOnPerson("Waiting for your approval", () => ctx.people.approve({ runId: ctx.runId, requestId, tool, input: sent }, o.signal));
      decision = res.decision;
      by = res.by;
      humanNote = res.note;
      ctx.emit({ type: "permission.decision", requestId, callId, tool, decision, by, note: [res.note, ...notes].filter(Boolean).join("; ") || undefined });
    } else {
      const why = relay ? "continues Coworker's suspended turn with the person's own reply" : "named for this run";
      ctx.emit({ type: "permission.decision", callId, tool, decision: "allow", by, note: [why, ...notes].join("; ") });
    }
    if (decision === "deny") {
      ctx.deniedCalls.add(callId);
      return { behavior: "deny", message: `A person declined this Coworker call${humanNote ? `: ${humanNote}` : ""}. Do not retry it; continue without it.` };
    }
    if (relay) {
      // The episode stays suspended until Coworker answers (message-map.ts).
      ctx.relayInFlight.set(episode!, callId);
      reg.relayCalls.set(callId, episode!);
    }
    ctx.sentInputs.set(callId, sent);
    return { behavior: "allow", updatedInput: sent };
  };
}
