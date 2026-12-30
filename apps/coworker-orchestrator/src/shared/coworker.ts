/**
 * Reading what Adobe CX Coworker returns. Shared by the server (to build coworker.turn
 * events) and the dashboard.
 *
 * The ask tool was called ask_aep_agent then. By 2026-12-30 Adobe had renamed it ask_coworker
 * (ASK_TOOL and LEGACY_ASK_TOOL below).
 *
 * Observed live (2026-12-04 and 2026-12-05, the ask tool called directly and through the SDK):
 *   - the ask tool: structuredContent {status, response, episode_id, turn_id, coworker_url},
 *     plus `suspend` on input_required; one text block holding only
 *     {status, response, episode_id, turn_id} as JSON (so the model never sees `suspend`);
 *     _meta["gateway/resolved_axes"]. episode_id is a 19-digit string; turn_id is null unless
 *     the turn is suspended.
 *   - Coworker streams working notes in front of its answer, run together without spaces
 *     ("...backing services.Schemas just needed loading.Checked the live services. Here's...").
 *   - input_required: `response` opens with a line for the calling agent ("Paused ... wait for
 *     the user's response.") and a blank line. For user_question the questions are only in
 *     suspend.questions (with suspend.context); `response` has no questions. For plan_approval
 *     the plan is in `response` and in suspend.plan_content.
 *   - core_list_*: a `content` array with one text block holding JSON.
 * Never observed live: `artifacts` (Coworker sends them to widget-capable hosts only) and the
 * suspend kinds entity_mutation, permission and needs_auth. Those are read per the tool's
 * published outputSchema and shown generically.
 *
 * Published on 2026-12-30 (tools/list), not yet seen in a reply here: `response` can end with
 * short summaries of the `artifacts` under a "**Coworker artifact summaries**" line
 * (splitArtifactSummaries); the outputSchema gained org_id, the org the conversation ran in, and
 * no longer lists coworker_url, which now arrives in the result's _meta (seen live that day).
 */
import type { CoworkerTurn, ResolvedAxes } from "./events.js";

/** The Coworker tool that runs a turn, as the live server names it (seen 2026-12-30). */
export const ASK_TOOL = "ask_coworker";
/** Its name until December 2026. Only recordings made then carry it; no new run may call it. */
export const LEGACY_ASK_TOOL = "ask_aep_agent";

/**
 * For reading a run (reduce, stage, report, checks, dashboard): is this call a Coworker turn,
 * under either name? Never use it to decide what a run may call: the policy knows ASK_TOOL only.
 */
export function isAskTool(name: string | null | undefined): boolean {
  return name === ASK_TOOL || name === LEGACY_ASK_TOOL;
}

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

/**
 * One Coworker turn. The link to the conversation was in the structured reply until December 2026
 * and is in the result's _meta since (seen live 2026-12-30), so pass `meta` too.
 */
export function parseCoworkerTurn(structured: unknown, meta?: unknown): CoworkerTurn | undefined {
  if (!isRecord(structured) || typeof structured.status !== "string") return undefined;
  const s = structured;
  return {
    status: s.status as string,
    response: typeof s.response === "string" ? s.response : null,
    episode_id: s.episode_id == null ? null : String(s.episode_id),
    turn_id: s.turn_id == null ? null : String(s.turn_id),
    coworker_url: [s.coworker_url, isRecord(meta) ? meta.coworker_url : undefined].find((u): u is string => typeof u === "string") ?? null,
    suspend: isRecord(s.suspend) ? s.suspend : null,
    artifacts: Array.isArray(s.artifacts) ? (s.artifacts.filter(isRecord) as Array<Record<string, unknown>>) : undefined,
    org_id: typeof s.org_id === "string" ? s.org_id : undefined,
  };
}

/**
 * Coworker opens a suspended turn's `response` with one line meant for the calling agent
 * ("Paused ... wait for the user's response."), then a blank line. Split it off, unchanged.
 */
export function splitHostNotice(response: string | null | undefined): { notice?: string; rest: string } {
  const text = response ?? "";
  const m = /^\s*(Paused\b[^\n]*)\n[ \t]*\n/.exec(text);
  return m ? { notice: m[1]!.trim(), rest: text.slice(m[0].length) } : { rest: text };
}

/**
 * When a reply has artifacts, Coworker puts short summaries of them after its answer, under a
 * line that reads "**Coworker artifact summaries**" (tool description, 2026-12-30). Everything
 * before that line is the answer. No such line, no summaries.
 */
export function splitArtifactSummaries(response: string | null | undefined): { text: string; artifactSummaries?: string } {
  const text = response ?? "";
  const m = /^[ \t]*\*\*Coworker artifact summaries\*\*[ \t]*$/m.exec(text);
  if (!m) return { text };
  const artifactSummaries = text.slice(m.index + m[0].length).trim();
  return { text: text.slice(0, m.index).trimEnd(), ...(artifactSummaries ? { artifactSummaries } : {}) };
}

/**
 * Split a `response` into its parts: the line for the calling agent, Coworker's working notes,
 * its answer, and the artifact summaries after it (splitArtifactSummaries).
 *
 * The notes: Coworker streams a short segment of text
 * between its tool calls, and the segments arrive glued together without a space
 * ("...the org inventory now.Now calling them.# Overview"). In the first paragraph, every
 * sentence end followed directly by a capital letter or a heading is such a seam: the segments
 * before the last seam are notes, the rest is the answer. No seam means no notes.
 */
export function splitNotes(response: string | null | undefined): { notice?: string; notes: string[]; answer: string; artifactSummaries?: string } {
  const { text: main, artifactSummaries } = splitArtifactSummaries(response);
  const { notice, rest } = splitHostNotice(main);
  const out = (notes: string[], answer: string) => ({ ...(notice ? { notice } : {}), notes, answer, ...(artifactSummaries ? { artifactSummaries } : {}) });
  const text = rest.trim();
  if (!text) return out([], "");
  const nl = text.indexOf("\n");
  const firstPara = text.slice(0, Math.min(2000, nl === -1 ? text.length : nl));
  const seams = [...firstPara.matchAll(/[.!?\u2026](?=[A-Z#])/g)].map((m) => m.index! + 1);
  if (!seams.length) return out([], text);
  const notes: string[] = [];
  let from = 0;
  for (const at of seams) {
    const seg = text.slice(from, at).trim();
    if (seg) notes.push(seg);
    from = at;
  }
  return out(notes, text.slice(from).trim());
}

export interface SuspendOption {
  label: string;
  description?: string;
}

export interface SuspendQuestion {
  id?: string;
  question: string;
  header?: string;
  /** Live options are {label, description} objects; plain strings are accepted too. */
  options?: SuspendOption[];
  multiSelect: boolean;
  /** False when Coworker marks the question optional. */
  required: boolean;
}

function option(o: unknown): SuspendOption | undefined {
  if (typeof o === "string") return o.trim() ? { label: o } : undefined;
  if (!isRecord(o)) return undefined;
  const label = ["label", "value", "text", "title", "name"].map((k) => o[k]).find((v): v is string => typeof v === "string" && v.trim() !== "");
  if (!label) return undefined;
  return typeof o.description === "string" && o.description.trim() ? { label, description: o.description.trim() } : { label };
}

/** The questions a user_question turn carries in suspend.questions (seen live). */
export function suspendQuestions(suspend: Record<string, unknown> | null | undefined): SuspendQuestion[] {
  const qs = suspend && Array.isArray(suspend.questions) ? suspend.questions : [];
  return qs
    .filter(isRecord)
    .filter((q) => typeof q.question === "string" && q.question.trim() !== "")
    .map((q) => ({
      id: typeof q.id === "string" || typeof q.id === "number" ? String(q.id) : undefined,
      question: String(q.question),
      header: typeof q.header === "string" && q.header.trim() ? q.header.trim() : undefined,
      options: Array.isArray(q.options) ? q.options.map(option).filter((o): o is SuspendOption => !!o) : undefined,
      multiSelect: q.multi_select === true,
      required: q.required !== false,
    }));
}

/**
 * What a person must see to answer a suspended Coworker turn, in Coworker's own words: for a
 * question, suspend.context and suspend.questions (the `response` holds no questions); for a
 * plan or anything else, the response after the line meant for the calling agent, plus
 * suspend.plan_content if the response does not already carry it. Only numbering and labels are
 * added; nothing is paraphrased. A response that is shown keeps its artifact summaries too.
 */
export function relayPrompt(turn: Pick<CoworkerTurn, "response" | "suspend">): string {
  const { rest } = splitHostNotice(turn.response);
  const s = turn.suspend ?? undefined;
  const qs = suspendQuestions(s);
  if (qs.length) {
    const context = s && typeof s.context === "string" ? s.context.trim() : "";
    const lines = qs.map((q, i) => {
      // Labels can contain "/" ("SMS / push"), so options are separated by semicolons.
      const opts = q.options?.map((o) => (o.description ? `${o.label} (${o.description})` : o.label)).join("; ");
      const options = opts ? `\n   Options${q.multiSelect ? " (pick one or more)" : ""}: ${opts}` : "";
      return `${i + 1}. ${q.header ? `**${q.header}:** ` : ""}${q.question}${q.required ? "" : " (optional)"}${options}`;
    });
    const block = [context, lines.join("\n")].filter(Boolean).join("\n\n");
    // Seen live: a user_question's response holds no questions, only notes. Any other kind
    // keeps its own text too, so the person always sees what they are asked to approve.
    return s?.kind === "user_question" ? block : [rest.trim(), block].filter(Boolean).join("\n\n");
  }
  let text = rest.trim();
  const plan = s && typeof s.plan_content === "string" ? s.plan_content.trim() : "";
  if (plan && !text.includes(plan.slice(0, 60))) text = [text, plan].filter(Boolean).join("\n\n");
  return text || (turn.response ?? "").trim();
}

/**
 * The person's reply to a question form, as the text that goes to Coworker word for word:
 * one answer as is, several as "Header: answer" lines. Blank answers are left out.
 */
export function composeReply(questions: SuspendQuestion[], answers: string[]): string {
  const filled = questions.map((q, i) => ({ q, a: (answers[i] ?? "").trim(), i })).filter((x) => x.a);
  if (questions.length === 1) return filled[0]?.a ?? "";
  return filled.map(({ q, a, i }) => `${q.header ?? `Question ${i + 1}`}: ${a}`).join("\n");
}

/** Suspend kinds Coworker publishes for status input_required. */
export const SUSPEND_KINDS = ["user_question", "plan_approval", "entity_mutation", "permission", "needs_auth"] as const;

export function suspendKind(turn: CoworkerTurn | undefined): string | undefined {
  const k = turn?.suspend && typeof turn.suspend.kind === "string" ? turn.suspend.kind : undefined;
  return k ?? (turn?.status === "input_required" ? "unknown" : undefined);
}

/**
 * One-click replies on a person's card. On a Coworker relay the reply is the person's own, so only
 * the app's fixed replies are offered, never options the agent wrote. Live (2026-12-05), a plain
 * approval ran a plan and any other words made Coworker revise it. Other kinds get none until their
 * replies have been seen live.
 */
export const RELAY_QUICK: Partial<Record<string, string[]>> = {
  plan_approval: ["Approve.", "No, do not run it."],
};

export function quickReplies(r: { kind: string; coworkerKind?: string; options?: string[] }): string[] {
  return r.kind === "coworker_relay" ? [...(RELAY_QUICK[r.coworkerKind ?? ""] ?? [])] : [...(r.options ?? [])];
}

export const SUSPEND_KIND_LABEL: Record<string, string> = {
  user_question: "Coworker has a question for you",
  plan_approval: "Coworker wants you to approve a plan",
  entity_mutation: "Coworker wants approval to change something in Adobe",
  permission: "Coworker asks for permission",
  needs_auth: "Coworker needs you to sign in to a connector",
  unknown: "Coworker is waiting for you",
};
