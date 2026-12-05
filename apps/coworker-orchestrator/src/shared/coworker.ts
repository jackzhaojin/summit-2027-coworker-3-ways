/**
 * Reading what Adobe CX Coworker returns. Shared by the server (to build coworker.turn
 * events) and the dashboard.
 *
 * What was observed live on 2026-12-04 (one ask_aep_agent call, one core_list_orgs call):
 *   - ask_aep_agent: structuredContent {status, response, episode_id, turn_id, coworker_url},
 *     an empty `content` array, and _meta["gateway/resolved_axes"]. The CLI handed the model
 *     the structured content serialized as one JSON string.
 *   - core_list_*: a `content` array with one text block holding JSON.
 *   - `response` starts with Coworker's own working notes, run together without spaces
 *     ("...listing tools.I'll pull the org inventory now.Now calling them..."), then the
 *     markdown answer.
 * Never observed live: `artifacts`, `suspend`, status input_required. Those are read per the
 * tool's published outputSchema and shown generically.
 */
import type { CoworkerTurn, ResolvedAxes } from "./events.js";

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Text the model saw, from a tool_result `content` (string or content blocks). */
export function toolResultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((b) => (isRecord(b) && typeof b.text === "string" ? b.text : isRecord(b) ? `[${String(b.type ?? "block")}]` : String(b)))
      .join("\n");
  }
  if (content == null) return "";
  return JSON.stringify(content);
}

function tryJson(text: string): unknown {
  const t = text.trim();
  if (!t.startsWith("{") && !t.startsWith("[")) return undefined;
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
}

/**
 * Structured result of an MCP tool call: structuredContent when the SDK passed it through
 * (tool_use_result), else JSON parsed from the text the model saw.
 */
export function structuredFrom(toolUseResult: unknown, text: string): unknown {
  if (isRecord(toolUseResult) && toolUseResult.structuredContent !== undefined) return toolUseResult.structuredContent;
  return tryJson(text);
}

export function metaFrom(toolUseResult: unknown): Record<string, unknown> | undefined {
  return isRecord(toolUseResult) && isRecord(toolUseResult._meta) ? toolUseResult._meta : undefined;
}

export function resolvedAxesFrom(meta: unknown): ResolvedAxes | undefined {
  if (!isRecord(meta)) return undefined;
  const axes = meta["gateway/resolved_axes"];
  return isRecord(axes) ? (axes as ResolvedAxes) : undefined;
}

export function parseCoworkerTurn(structured: unknown): CoworkerTurn | undefined {
  if (!isRecord(structured) || typeof structured.status !== "string") return undefined;
  const s = structured;
  return {
    status: s.status as string,
    response: typeof s.response === "string" ? s.response : null,
    episode_id: s.episode_id == null ? null : String(s.episode_id),
    turn_id: s.turn_id == null ? null : String(s.turn_id),
    coworker_url: typeof s.coworker_url === "string" ? s.coworker_url : null,
    suspend: isRecord(s.suspend) ? s.suspend : null,
    artifacts: Array.isArray(s.artifacts) ? (s.artifacts.filter(isRecord) as Array<Record<string, unknown>>) : undefined,
  };
}

/**
 * Split Coworker's run-together working notes from its answer.
 * The notes are the text before the first markdown heading, when that text is one short
 * paragraph. Sentences in it are glued without spaces, so split on ".X" boundaries.
 */
export function splitNotes(response: string | null | undefined): { notes: string[]; answer: string } {
  const text = (response ?? "").trim();
  if (!text) return { notes: [], answer: "" };
  const m = /(^|[.!?:)\]]|\n)(#{1,6} )/.exec(text);
  if (!m) return { notes: [], answer: text };
  const cut = m.index + m[1]!.length;
  const prefix = text.slice(0, cut).trim();
  if (!prefix || prefix.length > 1500 || /\n\s*\n/.test(prefix)) return { notes: [], answer: text };
  const notes = prefix
    .split(/(?<=[.!?…])(?=[A-Z])|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return { notes, answer: text.slice(cut).trim() };
}

/** Suspend kinds Coworker publishes for status input_required. */
export const SUSPEND_KINDS = ["user_question", "plan_approval", "entity_mutation", "permission", "needs_auth"] as const;

export function suspendKind(turn: CoworkerTurn | undefined): string | undefined {
  const k = turn?.suspend && typeof turn.suspend.kind === "string" ? turn.suspend.kind : undefined;
  return k ?? (turn?.status === "input_required" ? "unknown" : undefined);
}

export const SUSPEND_KIND_LABEL: Record<string, string> = {
  user_question: "Coworker has a question for you",
  plan_approval: "Coworker wants you to approve a plan",
  entity_mutation: "Coworker wants approval to change something in Adobe",
  permission: "Coworker asks for permission",
  needs_auth: "Coworker needs you to sign in to a connector",
  unknown: "Coworker is waiting for you",
};
