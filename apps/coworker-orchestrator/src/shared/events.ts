/**
 * The run event schema: one append-only stream per run. It is the product.
 *
 * The engine turns Agent SDK messages, hooks and the in-process story tools into these
 * events. The server persists them as JSONL (.runs/<run-id>.jsonl) and streams them over
 * SSE. The dashboard rebuilds everything it shows from them with `reduceRun`, so a page
 * refresh, a late-joining viewer and a replay all see the same thing.
 *
 * Rules for whatever lands in an event:
 *   - never a token, a secret or a bearer header;
 *   - no machine paths or session ids from the SDK;
 *   - Adobe run data (org ids, episode ids) may appear: run logs are local and gitignored,
 *     and the dashboard can mask ids for recordings (see redact.ts).
 */

export const EVENT_SCHEMA_VERSION = 1;

/** Where Coworker answers come from in this run. */
export type CoworkerMode = "mock" | "live";

/**
 * Policy for Coworker tools that start work inside Adobe (ask_coworker creates a Coworker
 * conversation). off = blocked; ask = a person approves each call in the dashboard;
 * allow = named for this run, every call allowed. Read-only tools are always allowed.
 */
export type CoworkerActions = "off" | "ask" | "allow";

export type TriggerKind = "manual" | "sample" | "webhook" | "cli";

/** Everything needed to start a run. Triggers (form, webhook, CLI) normalize into this. */
export interface RunRequest {
  /** What the agent must achieve, one line (ticket title). */
  goal: string;
  /** Details: description, acceptance criteria, links, constraints. */
  context?: string;
  trigger: {
    kind: TriggerKind;
    /** Name of the source system or sample, e.g. "webhook:generic" or "sample:campaign-brief". */
    source?: string;
    /** Id of the ticket or record in the source system. */
    ref?: string;
    url?: string;
    requester?: string;
  };
  coworker: CoworkerMode;
  coworkerActions: CoworkerActions;
  model?: string;
  maxTurns?: number;
}

export type RunStatus =
  | "starting"
  | "running"
  | "waiting" // paused on a person (approval or question)
  | "completed"
  | "failed"
  | "stopped"
  | "interrupted"; // the server stopped while the run was active

export const TERMINAL_STATUSES: RunStatus[] = ["completed", "failed", "stopped", "interrupted"];

export type StepStatus = "pending" | "in_progress" | "done" | "skipped" | "blocked";
export type Actor = "claude" | "coworker" | "human";

export interface PlanStepInput {
  id: string;
  title: string;
  owner: Actor;
  why?: string;
}

/** What kind of tool a call was, for colors and filters. */
export type ToolCategory = "coworker" | "adobe" | "story" | "other";

export type MemoryKind = "semantic" | "procedural" | "episodic";
export type MemorySource = "coworker" | "human" | "claude" | "work-item";

/** Parsed result of the ask tool (ask_coworker; ask_aep_agent in older runs), as its outputSchema publishes it. */
export interface CoworkerTurn {
  status: "completed" | "input_required" | string;
  response?: string | null;
  episode_id?: string | null;
  turn_id?: string | null;
  /** Link to the conversation in Coworker. Sent on 2026-12-05; not in the outputSchema of 2026-12-30. */
  coworker_url?: string | null;
  suspend?: Record<string, unknown> | null;
  artifacts?: Array<Record<string, unknown>>;
  /** The org the conversation ran in, as Coworker's gateway resolved it (published 2026-12-30). */
  org_id?: string;
}

/** How Coworker's gateway resolved org / sub-org / sandbox / dataview for a call (_meta). */
export type ResolvedAxes = Record<string, { value?: string; label?: string; source?: string }>;

export interface ToolPolicyEntry {
  name: string;
  title?: string;
  decision: "allow" | "ask" | "deny";
  why: string;
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
}

export type RunEventBody =
  | {
      type: "run.started";
      request: RunRequest;
      app: { name: string; version: string; sdkVersion?: string };
      /** Live-mode facts, never secrets: whether the org is pinned, token expiry. */
      environment: { coworkerUrl?: string; orgPinned?: boolean; aem?: boolean; adobeTokenExpiresAt?: string };
    }
  | { type: "run.status"; status: RunStatus; detail?: string }
  | {
      type: "sdk.init";
      model: string;
      claudeCodeVersion?: string;
      apiKeySource?: string;
      permissionMode?: string;
      tools: string[];
      mcpServers: Array<{ name: string; status: string }>;
    }
  | { type: "policy.tools"; server: string; label: string; mode: CoworkerMode | "live"; tools: ToolPolicyEntry[] }
  | { type: "agent.text"; text: string }
  | { type: "agent.thinking"; text: string }
  | { type: "plan.set"; goal: string; steps: PlanStepInput[] }
  | {
      type: "step.update";
      stepId: string;
      status: StepStatus;
      /** What the agent is trying to do at this point. */
      doing?: string;
      /** How it is using Coworker at this point. */
      coworkerUse?: string;
      result?: string;
    }
  | {
      type: "memory.add";
      id: string;
      kind: MemoryKind;
      source: MemorySource;
      fact: string;
      /** The tool call this fact came from (the latest Coworker call when source is coworker). */
      evidenceCallId?: string;
    }
  | {
      type: "tool.call";
      callId: string;
      /** Fully qualified name the model used, e.g. mcp__coworker__ask_coworker. */
      fq: string;
      server: string | null;
      tool: string;
      category: ToolCategory;
      input: unknown;
    }
  | { type: "tool.progress"; callId: string; elapsedSec: number }
  | {
      type: "tool.result";
      callId: string;
      ok: boolean;
      /** Execution time reported by the PostToolUse hook, when there was one. */
      durationMs?: number;
      /** Text the model saw, truncated for the log. */
      text: string;
      textChars: number;
      structured?: unknown;
      meta?: unknown;
      denied?: boolean;
    }
  | {
      type: "coworker.turn";
      callId: string;
      message: string;
      orgId?: string;
      continuing: boolean;
      turn: CoworkerTurn;
      /** The line Coworker addresses to the calling agent at the top of a suspended turn. */
      notice?: string;
      /** Coworker's own working notes that precede its answer in `response`, split out. */
      notes: string[];
      answer: string;
      /** Short summaries of the reply's artifacts, which Coworker puts after its answer. */
      artifactSummaries?: string;
      resolvedAxes?: ResolvedAxes;
      durationMs?: number;
      mock: boolean;
      /** This turn carried a person's reply to a suspended Coworker turn, word for word. */
      relayed?: boolean;
    }
  | {
      type: "permission.request";
      requestId: string;
      callId: string;
      tool: string;
      input: unknown;
      reason: string;
    }
  | {
      type: "permission.decision";
      requestId?: string;
      callId?: string;
      tool: string;
      decision: "allow" | "deny";
      /** policy = the run's tool policy; human = a person; script = --approve/--deny in the CLI. */
      by: "policy" | "human" | "script" | "timeout" | "relay-rule";
      note?: string;
    }
  | {
      type: "human.request";
      requestId: string;
      callId?: string;
      /** Verbatim text to show the person. */
      question: string;
      context?: string;
      kind: "question" | "coworker_relay";
      /** For coworker_relay: Coworker's suspend kind (user_question, plan_approval, ...). */
      coworkerKind?: string;
      episodeId?: string;
      options?: string[];
    }
  | { type: "human.response"; requestId: string; answer: string; by: "dashboard" | "cli" | "script" | "timeout" | "stopped" }
  | { type: "usage.turn"; model?: string; usage: Usage }
  | {
      type: "outcome";
      status: "done" | "partial" | "blocked";
      summary: string;
      deliverable: string;
      nextActions: string[];
      openQuestions: string[];
    }
  | {
      type: "run.finished";
      status: RunStatus;
      ok: boolean;
      durationMs: number;
      apiDurationMs?: number;
      turns?: number;
      costUsd?: number;
      usage?: Usage;
      error?: string;
      permissionDenials?: number;
      /** The agent's final text, from the SDK result message. */
      resultText?: string;
    }
  | { type: "log"; level: "info" | "warn" | "error"; message: string };

export type RunEventType = RunEventBody["type"];

export type RunEvent = RunEventBody & {
  v: typeof EVENT_SCHEMA_VERSION;
  runId: string;
  seq: number;
  /** ISO time the event was recorded. */
  ts: string;
};

export type EventOf<T extends RunEventType> = Extract<RunEvent, { type: T }>;

/** One line per run for lists. Computed from events by the reducer. */
export interface RunSummary {
  runId: string;
  goal: string;
  status: RunStatus;
  trigger: RunRequest["trigger"];
  coworker: CoworkerMode;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  coworkerCalls: number;
  costUsd?: number;
  outcome?: "done" | "partial" | "blocked";
  /** A recorded run shipped in fixtures/, read-only, for replay. */
  fixture?: boolean;
  /** Being written by another process (the CLI); followed read-only. */
  external?: boolean;
  waitingOnHuman: boolean;
}

/** Messages on the global /api/stream feed. */
export type GlobalFeedMessage = { type: "run.summary"; summary: RunSummary } | { type: "hello"; activeRunId?: string };
