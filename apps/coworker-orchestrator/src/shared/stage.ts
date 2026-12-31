/**
 * The digital twin stage (pattern 2), as data: which beat a run is on, what to say about it,
 * and what Coworker's answer says about each campaign. Used by the stage page and its tests.
 *
 * Only Coworker's reply colours a campaign. The twin's own memory (calendar, people,
 * playbooks) carries no approval status, so before Coworker answers every campaign is uncoloured,
 * and an id Coworker's reply does not clearly place stays uncoloured too. Nothing is guessed.
 */
import { isAskTool, suspendQuestions } from "./coworker.js";
import type { CallView, RunView } from "./reduce.js";

// ---------------------------------------------------------------- the twin's memory (from /api/twin)

export interface TwinCampaign {
  id: string;
  name: string;
  launchDate: string;
}
export interface TwinPerson {
  name: string;
  role: string;
}
export interface TwinPlaybook {
  id: string;
  name: string;
  steps: string[];
  needsApprovalStatus?: number;
  /** Steps a run checks with a yes or no from Coworker: the work item's trigger source, and the step. */
  checks?: Record<string, number>;
}
export interface TwinMemory {
  firm: string;
  calendar: TwinCampaign[];
  people: TwinPerson[];
  playbooks: TwinPlaybook[];
}

// ---------------------------------------------------------------- reading Coworker's answer

export type ReadStatus = "ready" | "blocked" | "review" | "changes" | "draft" | "live";

export const STATUS_WORDS: Record<ReadStatus, string> = {
  ready: "ready to launch",
  blocked: "approved, blocked",
  review: "in review",
  changes: "changes requested",
  draft: "draft",
  live: "live",
};

/** Unicode dashes and non-breaking spaces read as plain ones. */
const plain = (s: string) => s.replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\u00a0/g, " ");

const idPattern = (id: string) => new RegExp(`(^|[^A-Za-z0-9-])${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9])`);

/** What one line says about a campaign, or undefined when it does not say. */
function classifyLine(line: string): ReadStatus | undefined {
  // "no open blockers" and "nothing blocking launch" say that it is not held back.
  const l = line.toLowerCase().replace(/\b(?:no|0|zero|without(?: any)?|nothing)\s+(?:open\s+|known\s+|other\s+)?(?:block(?:ers?|ing)|pending)\b/g, " ");
  if (/\blive\b|already launched/.test(l)) return "live";
  if (/changes? requested/.test(l)) return "changes";
  if (/\bdraft\b/.test(l)) return "draft";
  // Approved but held back ("Approved, not ready: 1 open blocker") is blocked; a campaign still
  // in review that also has a blocker ("In review (Legal) ... 1 open blocker") is in review.
  if (/\bapproved\b/.test(l) && /not ready|\bblock(ed|er|ers)?\b|on hold|\bpending\b|waiting/.test(l)) return "blocked";
  if (/in review|\bpending\b|awaiting|\breview\b/.test(l)) return "review";
  if (/not ready|\bblock(ed|er|ers)?\b|on hold/.test(l)) return "blocked";
  if (/ready to launch|\bready\b/.test(l)) return "ready";
  return undefined;
}

/** A heading or a lead-in line: "# Ready to launch (2)", "**Everything else**", "Not ready:". */
function sectionOf(line: string): string | undefined {
  const t = line.trim();
  const h = /^#{1,6}\s+(.+)$/.exec(t)?.[1] ?? /^\*\*([^*]+)\*\*:?$/.exec(t)?.[1] ?? (/^[^|].{0,80}:$/.test(t) ? t : undefined);
  return h?.toLowerCase();
}

const readySection = (s: string | undefined) => !!s && /ready/.test(s) && !/not ready|everything else|waiting|other/.test(s);

/**
 * What Coworker's answer says about each campaign id it mentions. For each id, the first table
 * row or list line that names it is read, without the campaign's own id and name: its words first (live, changes requested, draft,
 * blocked or not ready, in review), then the section it sits in ("Ready to launch"). An id
 * the answer does not clearly place is left out.
 */
export function readStatuses(text: string, campaigns: Array<{ id: string; name?: string }>): Record<string, ReadStatus> {
  const lines = plain(text).split(/\r?\n/);
  const sections: Array<string | undefined> = [];
  let section: string | undefined;
  for (const line of lines) {
    const s = sectionOf(line);
    if (s !== undefined && !/^\s*\|/.test(line)) section = s;
    sections.push(section);
  }
  const out: Record<string, ReadStatus> = {};
  for (const { id, name } of campaigns) {
    const re = idPattern(id);
    const hits = lines.map((line, i) => ({ line, i })).filter(({ line }) => re.test(line));
    const row = hits.find(({ line }) => /^\s*(\||[-*+]\s|\d+\.\s)/.test(line)) ?? hits[0];
    if (!row) continue;
    // Read the row without the campaign's own name, which may hold a status word ("Holiday ... Live").
    const own = name ? row.line.split(plain(name)).join(" ") : row.line;
    const status = classifyLine(own.replace(re, " ")) ?? (readySection(sections[row.i]) ? "ready" : undefined);
    if (status) out[id] = status;
  }
  return out;
}

/** The ready count Coworker's own heading gives ("# Approved and ready to launch (2)"), if any. */
export function readyCountClaimed(text: string): number | undefined {
  for (const line of plain(text).split(/\r?\n/)) {
    const h = /^\s*(#{1,6}\s+|\*\*)(.*)$/.exec(line)?.[2];
    if (!h || !/ready/i.test(h) || /not ready|everything else|waiting|others?\b/i.test(h)) continue;
    const n = /\((\d+)\)/.exec(h)?.[1];
    if (n !== undefined) return Number(n);
  }
  return undefined;
}

/** The sentences of an answer, without markdown, headings and tables, in order. */
export function sentences(text: string): string[] {
  return plain(text)
    .split(/\r?\n/)
    .filter((l) => l.trim() && !/^\s*(#|\|)/.test(l))
    .map((l) => l.replace(/\*\*|`|^\s*[-*]\s+/g, "").trim())
    .flatMap((l) => l.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/))
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * What an answer says to a yes or no question, from its opening sentence only. "Yes, but it is not
 * published" is a no: the step is not done. Anything that does not open with a clear yes or no is
 * left undefined, and nothing on the stage is ticked or coloured from it.
 */
export function yesOrNo(text: string): "yes" | "no" | undefined {
  const first = (sentences(text)[0] ?? "").toLowerCase();
  if (/^(no\b|not yet\b|there is no\b|there isn't\b|there's no\b)/.test(first)) return "no";
  if (/^yes\b/.test(first)) return /\bnot (yet )?published\b|\bunpublished\b|\bdraft\b/.test(first) ? "no" : "yes";
  return undefined;
}

/** People named in a text, by their full name. */
export function namedPeople(text: string, people: TwinPerson[]): string[] {
  const t = plain(text);
  return people.filter((p) => new RegExp(`\\b${p.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t)).map((p) => p.name);
}

// ---------------------------------------------------------------- the beats

export type BeatKey = "signal" | "plan" | "ask" | "approve" | "answer" | "learn" | "done";
export type BeatState = "todo" | "done" | "person" | "warn" | "bad" | "skip";

export const BEATS: Array<{ key: BeatKey; label: string }> = [
  { key: "signal", label: "Signal" },
  { key: "plan", label: "Plan" },
  { key: "ask", label: "Ask" },
  { key: "approve", label: "Approve" },
  { key: "answer", label: "Answer" },
  { key: "learn", label: "Learn" },
  { key: "done", label: "Done" },
];

export interface Beat {
  key: BeatKey;
  label: string;
  state: BeatState;
  /** This beat is where the run is now. */
  current: boolean;
  /** Something is under way here: a call in flight, a person to wait for. */
  waiting: boolean;
}

/** A piece of the Now line; `em` pieces are emphasised (green, or red for Coworker). */
export type SayPart = string | { em: string; tone?: "red" };

export interface StageCall {
  call: CallView;
  message: string;
  askedTs: string;
  decision?: { decision: "allow" | "deny"; by: string };
  permissionPending: boolean;
  working: boolean;
  answer?: string;
  durationMs?: number;
  suspended?: { kind: string; questions: string[] };
  /** This call carried a person's reply to Coworker's question or plan, word for word. */
  relayed: boolean;
  url?: string;
  mock: boolean;
}

export interface StageModel {
  beats: Beat[];
  current: BeatKey;
  /** 0 to 1: how far along the beat line the run is. */
  progress: number;
  say: SayPart[];
  sayLabel: string;
  focus?: { campaign: TwinCampaign; days: number; signal: boolean };
  calls: StageCall[];
  last?: StageCall;
  statuses: Record<string, ReadStatus>;
  /** Every campaign on the calendar was placed by Coworker's answer. */
  allRead: boolean;
  readyIds: string[];
  headline?: string;
  litPeople: string[];
  /** The playbook step this run is about. A yes or no step also has what Coworker's answer says. */
  check?: { step: number; name: string; yesNo: boolean; read?: "yes" | "no" };
  learned?: string;
  failed?: string;
}

const DAY = 86_400_000;
const dayOf = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

/** The campaign this run is about: the work item's ref when it names one, else the next launch. */
export function focusOf(view: RunView, twin: TwinMemory | undefined): StageModel["focus"] {
  if (!twin?.calendar.length || !view.startedTs) return undefined;
  // The firm's calendar day when the run started, in US Eastern, where the firm (and the talk) is.
  const startDay = dayOf(new Date(Date.parse(view.startedTs)).toLocaleDateString("en-CA", { timeZone: "America/New_York" }));
  const ref = view.request?.trigger.ref;
  const byRef = ref ? twin.calendar.find((c) => c.id === ref) : undefined;
  const campaign = byRef ?? twin.calendar.find((c) => dayOf(c.launchDate) >= startDay);
  if (!campaign) return undefined;
  return { campaign, days: Math.round((dayOf(campaign.launchDate) - startDay) / DAY), signal: !!byRef };
}

function stageCall(view: RunView, c: CallView): StageCall {
  const t = c.coworker;
  const input = (c.input ?? {}) as { message?: string };
  const perm = Object.values(view.permissions).find((p) => p.request.callId === c.callId);
  const decided = c.permission?.decision ?? perm?.decision?.decision;
  const by = c.permission?.by ?? perm?.decision?.by;
  const suspendedKind = t?.turn.status === "input_required" ? String(t.turn.suspend?.kind ?? "question") : undefined;
  return {
    call: c,
    message: t?.message ?? input.message ?? "",
    askedTs: c.ts,
    decision: decided ? { decision: decided, by: by ?? "policy" } : c.result || t ? { decision: "allow", by: "policy" } : undefined,
    permissionPending: !!perm && !perm.decision && !decided,
    // Under way once allowed, until Coworker's turn arrives (its tool result lands a moment before).
    working: decided === "allow" && !t && !(c.result && !c.result.ok) && !view.finished,
    answer: t?.answer,
    durationMs: t?.durationMs ?? c.result?.durationMs,
    suspended: suspendedKind
      ? { kind: suspendedKind, questions: suspendQuestions(t?.turn.suspend).map((q) => q.question).filter(Boolean) }
      : undefined,
    relayed: !!t?.relayed,
    url: t?.turn.coworker_url && /^https:\/\//.test(t.turn.coworker_url) ? t.turn.coworker_url : undefined,
    mock: t?.mock ?? view.request?.coworker === "mock",
  };
}

/** Days to a launch, in words. A demo data file ages, so a launch date can be behind the run. */
export function launchWhen(days: number): string {
  if (days === 0) return "today";
  const n = Math.abs(days);
  const span = `${n} day${n === 1 ? "" : "s"}`;
  return days > 0 ? `in ${span}` : `${span} ago`;
}

const secs = (ms?: number) => (ms === undefined ? "" : `${(ms / 1000).toFixed(1)} s`);
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).replace(/[\s.,;:!?]+$/, "")}...` : s);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function stageModel(view: RunView, twin: TwinMemory | undefined): StageModel {
  const calls = view.callOrder
    .map((id) => view.calls[id]!)
    .filter((c) => isAskTool(c.tool))
    .map((c) => stageCall(view, c));
  const last = calls[calls.length - 1];
  const answered = calls.filter((c) => c.answer !== undefined && !c.suspended);
  const ids = twin?.calendar.map((c) => c.id) ?? [];
  let statuses: Record<string, ReadStatus> = {};
  for (const c of calls) if (c.answer) Object.assign(statuses, readStatuses(c.answer, twin?.calendar ?? []));
  // A check on the reading: when Coworker's own heading gives a ready count ("Approved and ready
  // to launch (2)"), the campaigns read as ready must number the same, or nothing is coloured.
  const claimed = answered.length ? readyCountClaimed(answered[answered.length - 1]!.answer!) : undefined;
  const readCount = Object.values(statuses).filter((s) => s === "ready").length;
  if (claimed !== undefined && claimed !== readCount) statuses = {};
  const focus = focusOf(view, twin);
  // Which step of the playbook this run is about, by the work item's source. A yes or no step is
  // read from the opening of Coworker's last answer, and can only hold back the campaign it is about.
  const pb = twin?.playbooks[0];
  const yesNoStep = pb?.checks?.[view.request?.trigger.source ?? ""];
  const step = yesNoStep ?? pb?.needsApprovalStatus;
  const read = yesNoStep !== undefined && answered.length ? yesOrNo(answered[answered.length - 1]!.answer!) : undefined;
  const check: StageModel["check"] = pb && step !== undefined ? { step, name: pb.steps[step] ?? "", yesNo: yesNoStep !== undefined, read } : undefined;
  if (check?.yesNo) statuses = focus && read === "no" ? { [focus.campaign.id]: "blocked" } : {};
  const allRead = ids.length > 0 && ids.every((id) => statuses[id]);
  const readyIds = (twin?.calendar ?? []).filter((c) => statuses[c.id] === "ready").map((c) => c.id);
  const answerText = calls.map((c) => c.answer ?? "").join("\n");
  // On a yes or no step the twin itself says whom to tell: it knows the people, Coworker does not.
  const litPeople = twin ? namedPeople(check?.yesNo ? (view.outcome?.summary ?? "") : answerText, twin.people) : [];
  const learned = view.memory.filter((m) => m.source === "coworker").at(-1)?.fact;
  const failed = view.finished && !view.finished.ok ? view.statusDetail ?? `The run ended: ${view.finished.status}` : undefined;

  const firstLine = (s: string) =>
    plain(s)
      .split(/\r?\n/)
      .map((l) => l.replace(/^#+\s*|\*\*/g, "").trim())
      .find((l) => l && !/^\|/.test(l)) ?? "";
  const headline = allRead
    ? `${readyIds.length} of ${ids.length} campaigns ${readyIds.length === 1 ? "is" : "are"} ready to launch`
    : answered.length && check?.yesNo
      ? clip(sentences(answered[answered.length - 1]!.answer!)[0] ?? "", 96)
    : answered.length
      ? clip(firstLine(answered[answered.length - 1]!.answer!), 70)
      : undefined;

  // ---- beat states
  const state: Record<BeatKey, BeatState> = { signal: "todo", plan: "todo", ask: "todo", approve: "todo", answer: "todo", learn: "todo", done: "todo" };
  const waiting: Partial<Record<BeatKey, boolean>> = {};
  if (view.request) state.signal = "done";
  if (view.steps.length) state.plan = "done";
  if (last) {
    state.ask = "done";
    if (last.permissionPending) waiting.approve = true;
    else if (last.decision?.decision === "deny") state.approve = "bad";
    else if (last.decision) state.approve = last.decision.by === "human" ? "person" : "done";
    if (last.working) waiting.answer = true;
    if (last.suspended) state.answer = "warn";
    else if (last.answer !== undefined) state.answer = "done";
  }
  if (learned) state.learn = "done";
  if (view.outcome) state.done = view.outcome.status === "done" ? "done" : "warn";
  if (failed) state.done = "bad";
  if (view.finished) {
    // A finished run skips what it never did.
    for (const b of BEATS) if (state[b.key] === "todo" && b.key !== "done") state[b.key] = "skip";
    if (state.done === "todo") state.done = "warn";
  }

  const current: BeatKey = (["done", "learn", "answer", "approve", "ask", "plan", "signal"] as BeatKey[]).find((k) => waiting[k] || (state[k] !== "todo" && state[k] !== "skip")) ?? "signal";
  const idx = BEATS.findIndex((b) => b.key === current);
  const beats: Beat[] = BEATS.map((b) => ({ ...b, state: state[b.key], current: b.key === current, waiting: !!waiting[b.key] && b.key === current }));

  // ---- the Now line
  let say: SayPart[];
  const goal = view.goal ?? view.request?.goal ?? "";
  switch (current) {
    case "signal":
      say = focus?.signal
        ? [`${focus.campaign.name} ${focus.days < 0 ? "was due to launch" : "launches"} `, { em: launchWhen(focus.days) }, ". The twin starts its launch readiness playbook."]
        : ["Work arrived: ", { em: clip(goal, 90) }];
      break;
    case "plan": {
      const forCoworker = view.steps.filter((s) => s.owner === "coworker").length;
      say = ["The twin knows the firm, but not what Adobe holds. Its plan: ", { em: plural(view.steps.length, "step") }, forCoworker ? `, ${forCoworker} for Coworker.` : "."];
      break;
    }
    case "ask":
      say = last?.relayed
        ? ["The twin passes a person's reply to Coworker, ", { em: "word for word" }, "."]
        : ["The twin writes one question for Coworker, ", { em: "over MCP", tone: "red" }, "."];
      break;
    case "approve":
      say = waiting.approve
        ? ["The question waits at the edge of the firm. ", { em: "A person approves it" }, " before it leaves."]
        : state.approve === "bad"
          ? ["A person ", { em: "denied", tone: "red" }, " the call. It never left the firm."]
          : state.approve === "person"
            ? [{ em: "A person approved" }, " the call. It leaves the firm, over MCP."]
            : ["This run's policy allowed the call. It leaves the firm, ", { em: "over MCP", tone: "red" }, "."];
      break;
    case "answer":
      say = waiting.answer
        ? [{ em: "Coworker is working", tone: "red" }, " inside Adobe, with its own skills and tools."]
        : last?.suspended
          ? ["Coworker has a question ", { em: "only a person can answer" }, ". The twin passes it on, word for word."]
          : check?.read
            ? [`Coworker answered in ${secs(last?.durationMs)}. ${check.name}: `, { em: check.read === "yes" ? "yes" : "not yet" }, "."]
          : allRead
            ? [`Coworker answered in ${secs(last?.durationMs)}. `, { em: `${readyIds.length} of ${ids.length}` }, " campaigns are ready to launch."]
            : [`Coworker answered${last?.durationMs !== undefined ? ` in ${secs(last.durationMs)}` : ""}. `, { em: "The twin reads the answer." }];
      break;
    case "learn":
      say = ["The twin remembers: ", { em: clip(learned ?? "", 110) }];
      break;
    case "done":
      say = failed ? [{ em: clip(failed, 110), tone: "red" }] : [{ em: clip(view.outcome?.summary ?? "Done.", 130) }];
      break;
  }
  const sayLabel = `step ${idx + 1} of ${BEATS.length}`;

  return {
    beats,
    current,
    progress: idx / (BEATS.length - 1),
    say,
    sayLabel,
    focus,
    calls,
    last,
    statuses,
    allRead,
    readyIds,
    headline,
    litPeople,
    check,
    learned,
    failed,
  };
}

/** The first event index at which a run reaches a beat (for "pause at a beat"), or -1. */
export function beatIndex(beatsAt: BeatKey[], beat: BeatKey): number {
  const order = BEATS.map((b) => b.key);
  const want = order.indexOf(beat);
  return beatsAt.findIndex((k) => order.indexOf(k) >= want);
}
