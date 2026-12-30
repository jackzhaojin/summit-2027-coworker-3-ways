/**
 * Rebuilds the state of a run from its events. Used by the server (run summaries) and the
 * dashboard (every view, live and replayed). `applyEvent` mutates the view in place so a live
 * stream stays cheap; `reduceRun` builds a fresh view from a list (replay scrubbing).
 */
import type {
  Actor,
  CoworkerMode,
  EventOf,
  PlanStepInput,
  RunEvent,
  RunRequest,
  RunStatus,
  RunSummary,
  StepStatus,
  ToolCategory,
  ToolPolicyEntry,
  Usage,
} from "./events.js";
import { ASK_TOOL, isAskTool } from "./coworker.js";
import { TERMINAL_STATUSES } from "./events.js";

export interface StepView extends PlanStepInput {
  status: StepStatus;
  doing?: string;
  coworkerUse?: string;
  result?: string;
  startedTs?: string;
  endedTs?: string;
  /** Tool calls made while this step was the active one. */
  callIds: string[];
}

export interface CallView {
  callId: string;
  fq: string;
  server: string | null;
  tool: string;
  category: ToolCategory;
  input: unknown;
  ts: string;
  seq: number;
  stepId?: string;
  progressSec?: number;
  permission?: { requestId?: string; requestedTs?: string; decision?: "allow" | "deny"; by?: string; note?: string; decidedTs?: string };
  result?: EventOf<"tool.result">;
  coworker?: EventOf<"coworker.turn">;
}

export interface HumanView {
  request: EventOf<"human.request">;
  response?: EventOf<"human.response">;
}

export interface PermissionView {
  request: EventOf<"permission.request">;
  decision?: EventOf<"permission.decision">;
}

export type FeedItem =
  | { kind: "started"; seq: number; ts: string }
  | { kind: "plan"; seq: number; ts: string }
  | { kind: "step"; seq: number; ts: string; stepId: string; status: StepStatus; doing?: string; coworkerUse?: string; result?: string }
  | { kind: "text"; seq: number; ts: string; text: string }
  | { kind: "call"; seq: number; ts: string; callId: string }
  | { kind: "memory"; seq: number; ts: string; id: string }
  | { kind: "human"; seq: number; ts: string; requestId: string }
  | { kind: "permission"; seq: number; ts: string; requestId: string }
  | { kind: "outcome"; seq: number; ts: string }
  | { kind: "finished"; seq: number; ts: string }
  | { kind: "log"; seq: number; ts: string; level: string; message: string };

export interface RunView {
  runId: string;
  request?: RunRequest;
  app?: EventOf<"run.started">["app"];
  environment?: EventOf<"run.started">["environment"];
  status: RunStatus;
  statusDetail?: string;
  startedTs?: string;
  lastTs?: string;
  init?: EventOf<"sdk.init">;
  policies: EventOf<"policy.tools">[];
  goal?: string;
  /** The goal in the agent's own words, from set_plan. */
  planGoal?: string;
  steps: StepView[];
  activeStepId?: string;
  calls: Record<string, CallView>;
  callOrder: string[];
  memory: EventOf<"memory.add">[];
  humans: Record<string, HumanView>;
  permissions: Record<string, PermissionView>;
  texts: EventOf<"agent.text">[];
  thinking: EventOf<"agent.thinking">[];
  usageSoFar: Usage;
  assistantTurns: number;
  outcome?: EventOf<"outcome">;
  finished?: EventOf<"run.finished">;
  logs: EventOf<"log">[];
  feed: FeedItem[];
  eventCount: number;
  lastSeq: number;
}

const emptyUsage = (): Usage => ({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 });

export function createRunView(runId: string): RunView {
  return {
    runId,
    status: "starting",
    policies: [],
    steps: [],
    calls: {},
    callOrder: [],
    memory: [],
    humans: {},
    permissions: {},
    texts: [],
    thinking: [],
    usageSoFar: emptyUsage(),
    assistantTurns: 0,
    logs: [],
    feed: [],
    eventCount: 0,
    lastSeq: -1,
  };
}

export function applyEvent(v: RunView, e: RunEvent): RunView {
  v.eventCount++;
  v.lastSeq = e.seq;
  v.lastTs = e.ts;
  const at = { seq: e.seq, ts: e.ts };
  switch (e.type) {
    case "run.started":
      v.request = e.request;
      v.app = e.app;
      v.environment = e.environment;
      v.startedTs = e.ts;
      v.goal = e.request.goal;
      v.feed.push({ kind: "started", ...at });
      break;
    case "run.status":
      // A late status (a timer, a cancelled call) never reopens a finished run.
      if (!v.finished) {
        v.status = e.status;
        v.statusDetail = e.detail;
      }
      break;
    case "sdk.init":
      v.init = e;
      break;
    case "policy.tools":
      v.policies = v.policies.filter((p) => p.server !== e.server).concat(e);
      break;
    case "agent.text":
      v.texts.push(e);
      v.feed.push({ kind: "text", ...at, text: e.text });
      break;
    case "agent.thinking":
      v.thinking.push(e);
      break;
    case "plan.set": {
      v.planGoal = e.goal || v.planGoal;
      // A re-plan keeps what already happened to steps with the same id.
      const prev = new Map(v.steps.map((s) => [s.id, s]));
      v.steps = e.steps.map((s) => {
        const p = prev.get(s.id);
        return p ? { ...p, ...s, status: p.status, callIds: p.callIds } : { ...s, status: "pending" as const, callIds: [] };
      });
      v.feed.push({ kind: "plan", ...at });
      break;
    }
    case "step.update": {
      let s = v.steps.find((x) => x.id === e.stepId);
      if (!s) {
        s = { id: e.stepId, title: e.doing ?? e.stepId, owner: "claude", status: "pending", callIds: [] };
        v.steps.push(s);
      }
      s.status = e.status;
      if (e.doing) s.doing = e.doing;
      if (e.coworkerUse) s.coworkerUse = e.coworkerUse;
      if (e.result) s.result = e.result;
      if (e.status === "in_progress") {
        s.startedTs ??= e.ts;
        v.activeStepId = s.id;
      } else if (e.status !== "pending") {
        s.endedTs = e.ts;
        if (v.activeStepId === s.id) v.activeStepId = undefined;
      }
      v.feed.push({ kind: "step", ...at, stepId: s.id, status: e.status, doing: e.doing, coworkerUse: e.coworkerUse, result: e.result });
      break;
    }
    case "memory.add":
      v.memory.push(e);
      v.feed.push({ kind: "memory", ...at, id: e.id });
      break;
    case "tool.call": {
      const c: CallView = {
        callId: e.callId,
        fq: e.fq,
        server: e.server,
        tool: e.tool,
        category: e.category,
        input: e.input,
        ts: e.ts,
        seq: e.seq,
        stepId: v.activeStepId,
      };
      v.calls[e.callId] = c;
      v.callOrder.push(e.callId);
      if (v.activeStepId) v.steps.find((s) => s.id === v.activeStepId)?.callIds.push(e.callId);
      // Story tools are shown through the events they emit, not as calls.
      if (e.category !== "story") v.feed.push({ kind: "call", ...at, callId: e.callId });
      break;
    }
    case "tool.progress": {
      const c = v.calls[e.callId];
      if (c) c.progressSec = e.elapsedSec;
      break;
    }
    case "tool.result": {
      const c = v.calls[e.callId];
      if (c) c.result = e;
      break;
    }
    case "coworker.turn": {
      const c = v.calls[e.callId];
      if (c) c.coworker = e;
      break;
    }
    case "permission.request": {
      v.permissions[e.requestId] = { request: e };
      const c = v.calls[e.callId];
      if (c) c.permission = { requestId: e.requestId, requestedTs: e.ts };
      v.feed.push({ kind: "permission", ...at, requestId: e.requestId });
      break;
    }
    case "permission.decision": {
      if (e.requestId && v.permissions[e.requestId]) v.permissions[e.requestId]!.decision = e;
      const c = e.callId ? v.calls[e.callId] : undefined;
      if (c) c.permission = { ...(c.permission ?? {}), decision: e.decision, by: e.by, note: e.note, decidedTs: e.ts };
      break;
    }
    case "human.request":
      v.humans[e.requestId] = { request: e };
      v.feed.push({ kind: "human", ...at, requestId: e.requestId });
      break;
    case "human.response": {
      const h = v.humans[e.requestId];
      if (h) h.response = e;
      break;
    }
    case "usage.turn":
      v.assistantTurns++;
      v.usageSoFar.inputTokens += e.usage.inputTokens;
      v.usageSoFar.outputTokens += e.usage.outputTokens;
      v.usageSoFar.cacheReadTokens += e.usage.cacheReadTokens;
      v.usageSoFar.cacheCreationTokens += e.usage.cacheCreationTokens;
      break;
    case "outcome":
      v.outcome = e;
      v.feed.push({ kind: "outcome", ...at });
      break;
    case "run.finished":
      v.finished = e;
      v.status = e.status;
      v.activeStepId = undefined;
      v.feed.push({ kind: "finished", ...at });
      break;
    case "log":
      v.logs.push(e);
      if (e.level !== "info") v.feed.push({ kind: "log", ...at, level: e.level, message: e.message });
      break;
  }
  return v;
}

export function reduceRun(runId: string, events: RunEvent[]): RunView {
  const v = createRunView(runId);
  for (const e of events) applyEvent(v, e);
  return v;
}

// ---------------------------------------------------------------- derived values

export function isTerminal(status: RunStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

/** Questions still waiting for a person. None once the run has ended. */
export function pendingHumans(v: RunView): HumanView[] {
  if (v.finished) return [];
  return Object.values(v.humans).filter((h) => !h.response);
}

/** Approvals still waiting for a person. None once the run has ended. */
export function pendingPermissions(v: RunView): PermissionView[] {
  if (v.finished) return [];
  return Object.values(v.permissions).filter((p) => !p.decision);
}

export function coworkerCalls(v: RunView): CallView[] {
  return v.callOrder.map((id) => v.calls[id]!).filter((c) => c.category === "coworker");
}

/** Calls of the ask tool only, under either name: the conversation with Coworker. */
export function coworkerTurns(v: RunView): CallView[] {
  return coworkerCalls(v).filter((c) => isAskTool(c.tool));
}

/**
 * The ask tool's name as this run knew it: from the run's Coworker policy, else from its first
 * ask. A recording made before the rename keeps the old name; a run that says nothing yet is new.
 */
export function askToolOf(v: RunView): string {
  const inPolicy = v.policies.find((p) => p.server === "coworker")?.tools.map((t) => t.name).filter(isAskTool) ?? [];
  if (inPolicy.includes(ASK_TOOL)) return ASK_TOOL;
  return inPolicy[0] ?? coworkerTurns(v)[0]?.tool ?? ASK_TOOL;
}

/** Calls that are executing now (not finished, not waiting for an approval, not denied). */
export function runningCalls(v: RunView): CallView[] {
  if (v.finished) return [];
  return v.callOrder
    .map((id) => v.calls[id]!)
    .filter((c) => !c.result && !(c.permission?.requestId && !c.permission.decision) && c.permission?.decision !== "deny");
}

/** When a call actually started executing: after its approval, if it needed one. */
export function execStartTs(c: CallView): string {
  return c.permission?.decidedTs ?? c.ts;
}

export function policyFor(v: RunView, server: string, tool: string): ToolPolicyEntry | undefined {
  return v.policies.find((p) => p.server === server)?.tools.find((t) => t.name === tool);
}

export function elapsedMs(v: RunView, now = Date.now()): number {
  if (!v.startedTs) return 0;
  const end = v.finished ? Date.parse(v.finished.ts) : now;
  return Math.max(0, end - Date.parse(v.startedTs));
}

/** A one-line description of where the run is, for the presenter header. */
export function phaseOf(v: RunView): { label: string; actor?: Actor } {
  if (v.finished) {
    const s = v.finished.status;
    return { label: s === "completed" ? "Done" : s === "stopped" ? "Stopped" : s === "interrupted" ? "Interrupted" : "Failed" };
  }
  if (pendingPermissions(v).length || pendingHumans(v).length) return { label: "Waiting for you", actor: "human" };
  const running = runningCalls(v).filter((c) => c.category !== "story");
  if (running.some((c) => c.category === "coworker")) return { label: "Coworker is working", actor: "coworker" };
  if (running.length) return { label: "Calling Adobe", actor: "coworker" };
  if (!v.steps.length) return { label: v.init ? "Planning" : "Starting", actor: "claude" };
  const active = v.steps.find((s) => s.id === v.activeStepId);
  if (active) {
    const n = v.steps.indexOf(active) + 1;
    return { label: `Step ${n} of ${v.steps.length}`, actor: "claude" };
  }
  if (v.steps.every((s) => s.status !== "pending" && s.status !== "in_progress")) return { label: "Wrapping up", actor: "claude" };
  return { label: "Thinking", actor: "claude" };
}

export function summarize(v: RunView, opts: { fixture?: boolean } = {}): RunSummary {
  return {
    runId: v.runId,
    goal: v.goal ?? v.request?.goal ?? v.runId,
    status: v.status,
    trigger: v.request?.trigger ?? { kind: "manual" },
    coworker: (v.request?.coworker ?? "mock") as CoworkerMode,
    startedAt: v.startedTs ?? v.lastTs ?? new Date(0).toISOString(),
    endedAt: v.finished?.ts,
    durationMs: v.finished?.durationMs,
    coworkerCalls: coworkerCalls(v).length,
    costUsd: v.finished?.costUsd,
    outcome: v.outcome?.status,
    fixture: opts.fixture,
    waitingOnHuman: pendingHumans(v).length + pendingPermissions(v).length > 0,
  };
}
