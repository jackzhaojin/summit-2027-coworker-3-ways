/**
 * Per-run state shared by the message loop, canUseTool, hooks and the story tools.
 */
import { randomUUID } from "node:crypto";
import type { RunEventBody } from "../../shared/events.js";

/** Who answered a person's question or approval. "script" = --answer / --approve / --deny in the CLI. */
export type AnsweredBy = "dashboard" | "cli" | "script" | "timeout" | "stopped";
export type DecidedBy = "human" | "script" | "timeout";

/** How the engine reaches a person: the dashboard (server) or the terminal (CLI). */
export interface PeopleGate {
  /** A question for the person. Resolves with their answer. */
  ask(req: { runId: string; requestId: string; question: string }, signal: AbortSignal): Promise<{ answer: string; by: AnsweredBy }>;
  /** An approval for one tool call. */
  approve(req: { runId: string; requestId: string; tool: string; input: unknown }, signal: AbortSignal): Promise<{ decision: "allow" | "deny"; note?: string; by: DecidedBy }>;
}

/** Context fields of a Coworker call that a relayed reply must keep. */
export const COWORKER_AXES = ["org_id", "sandbox_name", "sub_org_id", "dataview_id", "workfront_instance_url", "bot_id"] as const;

export interface SuspendedTurn {
  kind: string;
  /** Coworker's `response`, verbatim: the prompt the person must see. */
  prompt: string;
  callId: string;
  /** org_id, sandbox_name, ... as sent on the call that got suspended. The relay keeps them. */
  axes?: Record<string, unknown>;
}

export class RunContext {
  /** Latest Coworker tool call that returned, for linking learnings to evidence. */
  lastCoworkerCallId?: string;
  /** Coworker episodes whose turn is suspended on the end user (status input_required). */
  readonly suspended = new Map<string, SuspendedTurn>();
  /** The person's replies waiting to be relayed to Coworker, by episode id. */
  readonly relayReplies = new Map<string, string>();
  /** A relayed reply on its way to Coworker, by episode id: the call id. One at a time. */
  readonly relayInFlight = new Map<string, string>();
  /** Tool input as actually sent, when canUseTool changed it. */
  readonly sentInputs = new Map<string, Record<string, unknown>>();
  /** Calls a policy or a person denied. */
  readonly deniedCalls = new Set<string>();
  /** Execution time from the PostToolUse hook. */
  readonly durations = new Map<string, number>();
  /** tool.call events already emitted (canUseTool may run before the message loop sees the call). */
  readonly announcedCalls = new Set<string>();
  /** Set once run.finished is recorded: nothing is recorded after it. */
  finished = false;
  private waitingCount = 0;
  private secrets: string[] = [];

  constructor(
    readonly runId: string,
    private readonly sink: (body: RunEventBody) => void,
    readonly people: PeopleGate,
    readonly signal: AbortSignal,
  ) {}

  addSecrets(values: string[]) {
    this.secrets.push(...values.filter((v) => v && v.length > 16));
  }

  /**
   * Record an event, with every known secret scrubbed from it first. After run.finished
   * nothing more is recorded: a late callback (a timer, a cancelled tool) cannot rewrite the end.
   */
  emit(body: RunEventBody) {
    if (this.finished) return;
    if (body.type === "run.finished") this.finished = true;
    if (!this.secrets.length) return this.sink(body);
    let s = JSON.stringify(body);
    let hit = false;
    for (const secret of this.secrets) {
      if (s.includes(secret)) {
        hit = true;
        s = s.split(secret).join("<secret-redacted>");
      }
    }
    this.sink(hit ? (JSON.parse(s) as RunEventBody) : body);
  }

  newId(prefix: string) {
    return `${prefix}-${randomUUID().slice(0, 8)}`;
  }

  /** Mark the run as waiting on a person while `work` is pending. */
  async waitOnPerson<T>(detail: string, work: () => Promise<T>): Promise<T> {
    if (this.waitingCount++ === 0) this.emit({ type: "run.status", status: "waiting", detail });
    try {
      return await work();
    } finally {
      if (--this.waitingCount === 0 && !this.signal.aborted) this.emit({ type: "run.status", status: "running" });
    }
  }
}

/** A Coworker episode id as the guard compares it: any non-empty value, as a string. */
export function episodeKey(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  const s = String(v).trim();
  return s ? s : undefined;
}
