/**
 * Conformance checks over one run's events: the rules the run must have kept, checked from
 * the trace alone. Used by the tests, by `npm run check:runs` over every log, and by the
 * dashboard's Trace tab, so anyone can see the run kept its rules.
 */
import { isAskTool } from "./coworker.js";
import type { EventOf, RunEvent, ToolPolicyEntry } from "./events.js";

export interface CheckFinding {
  level: "error" | "warn";
  message: string;
  seq?: number;
}

export interface CheckRule {
  id: string;
  title: string;
  findings: CheckFinding[];
  /** Nothing in this run exercised the rule (for example no Coworker question was asked). */
  notApplicable?: boolean;
}

export interface CheckResult {
  rules: CheckRule[];
  errors: number;
  warnings: number;
}

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/sk-ant-(?:oat|api|ort)\d\d-[A-Za-z0-9_-]{8,}/, "a Claude token"],
  [/Bearer [A-Za-z0-9._~+/-]{20,}/, "a bearer token"],
  [/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, "a JWT"],
  [/"(?:access_token|refresh_token|client_secret)"\s*:\s*"[^"]{8,}"/, "a token field"],
];

export function checkRun(events: RunEvent[]): CheckResult {
  const rules: CheckRule[] = [];
  const rule = (id: string, title: string) => {
    const r: CheckRule = { id, title, findings: [] };
    rules.push(r);
    return r;
  };
  const of = <T extends RunEvent["type"]>(t: T) => events.filter((e) => e.type === t) as Array<EventOf<T>>;
  const finished = of("run.finished")[0];
  const endedEarly = !finished || finished.status !== "completed";

  // 1. sequence
  const seq = rule("sequence", "Events are numbered in order under one run id, schema v1, and time never goes back");
  const runId = events[0]?.runId;
  events.forEach((e, i) => {
    if (e.seq !== i) seq.findings.push({ level: "error", seq: e.seq, message: `event ${i} has seq ${e.seq}` });
    if (e.runId !== runId) seq.findings.push({ level: "error", seq: e.seq, message: `run id ${e.runId} differs from ${runId}` });
    if (e.v !== 1) seq.findings.push({ level: "error", seq: e.seq, message: `schema version ${String(e.v)}` });
    if (i > 0 && Date.parse(e.ts) < Date.parse(events[i - 1]!.ts)) seq.findings.push({ level: "error", seq: e.seq, message: "time goes back" });
  });

  // 2. lifecycle
  const life = rule("lifecycle", "Starts with run.started and ends with exactly one run.finished");
  if (events[0]?.type !== "run.started") life.findings.push({ level: "error", message: "first event is not run.started" });
  const fins = of("run.finished");
  if (fins.length === 0) life.findings.push({ level: "warn", message: "no run.finished (still running, or cut off)" });
  if (fins.length > 1) life.findings.push({ level: "error", message: `${fins.length} run.finished events` });
  if (fins.length === 1 && events[events.length - 1] !== fins[0]) life.findings.push({ level: "error", seq: fins[0]!.seq, message: "events after run.finished" });

  // Calls and results
  const calls = new Map(of("tool.call").map((c) => [c.callId, c]));
  const results = new Map<string, EventOf<"tool.result">>();
  const matched = rule("results-matched", "Every result, Coworker turn and approval belongs to a call made before it");
  for (const r of of("tool.result")) {
    const c = calls.get(r.callId);
    if (!c || c.seq > r.seq) matched.findings.push({ level: "error", seq: r.seq, message: `result for unknown or later call ${r.callId}` });
    if (results.has(r.callId)) matched.findings.push({ level: "error", seq: r.seq, message: `second result for ${r.callId}` });
    results.set(r.callId, r);
  }
  for (const t of of("coworker.turn")) {
    const r = results.get(t.callId);
    if (!r || r.seq > t.seq) matched.findings.push({ level: "error", seq: t.seq, message: `Coworker turn without an earlier result for ${t.callId}` });
    if (!isAskTool(calls.get(t.callId)?.tool)) matched.findings.push({ level: "error", seq: t.seq, message: "Coworker turn for a call that is not the ask tool (ask_coworker, or ask_aep_agent in older runs)" });
  }
  for (const p of of("permission.request")) {
    const c = calls.get(p.callId);
    if (!c || c.seq > p.seq) matched.findings.push({ level: "error", seq: p.seq, message: `approval request for unknown or later call ${p.callId}` });
  }

  // 3. every call closed
  const closed = rule("calls-closed", "Every tool call got a result");
  for (const c of calls.values()) {
    if (!results.has(c.callId)) closed.findings.push({ level: endedEarly ? "warn" : "error", seq: c.seq, message: `${c.tool} (${c.callId}) has no result${endedEarly ? " (the run ended early)" : ""}` });
  }

  // 4. policy
  const policy = rule("policy", "No call ran that the run's policy denies, and every call that needed approval got it");
  const policies = new Map<string, ToolPolicyEntry>();
  for (const p of of("policy.tools")) for (const t of p.tools) policies.set(`${p.server}/${t.name}`, t);
  const decisions = new Map<string, EventOf<"permission.decision">>();
  for (const d of of("permission.decision")) if (d.callId) decisions.set(d.callId, d);
  for (const c of calls.values()) {
    if (!c.server || c.category === "story") continue;
    const p = policies.get(`${c.server}/${c.tool}`);
    const r = results.get(c.callId);
    const ran = !!r && !r.denied;
    if (!p) {
      if (ran) policy.findings.push({ level: "error", seq: c.seq, message: `${c.tool} ran but is not in the run's policy` });
      continue;
    }
    if (p.decision === "deny" && ran) policy.findings.push({ level: "error", seq: c.seq, message: `${c.tool} ran although the policy denies it` });
    if (p.decision === "ask" && ran) {
      const d = decisions.get(c.callId);
      // A person (dashboard or terminal), a scripted person (CLI --approve) or the relay rule.
      if (!d || d.decision !== "allow" || !["human", "script", "relay-rule"].includes(d.by)) {
        policy.findings.push({ level: "error", seq: c.seq, message: `${c.tool} ran without a person's approval` });
      }
    }
  }
  if (!policies.size) policy.notApplicable = true;

  // 5. relay rule
  const relay = rule("relay", "Coworker's questions went to a person, and the person's reply was sent word for word");
  const turns = of("coworker.turn");
  const suspensions = turns.filter((t) => t.turn.status === "input_required" && t.turn.episode_id);
  if (!suspensions.length) relay.notApplicable = true;
  for (const s of suspensions) {
    const ep = s.turn.episode_id!;
    const next = turns.find((t) => t.seq > s.seq && t.turn.episode_id === ep && t.continuing);
    if (!next) continue; // the conversation was not continued: nothing was answered for the user
    const asks = of("human.request").filter((h) => h.episodeId === ep && h.seq > s.seq && h.seq < next.seq);
    const answers = of("human.response").filter((r) => asks.some((a) => a.requestId === r.requestId) && r.seq < next.seq);
    const last = answers[answers.length - 1];
    if (!last) relay.findings.push({ level: "error", seq: next.seq, message: `episode ${ep} was continued without asking a person` });
    else if (next.message !== last.answer) relay.findings.push({ level: "error", seq: next.seq, message: `the message sent to Coworker differs from the person's reply` });
  }

  // 6. people answered
  const people = rule("people-answered", "Every question and approval was resolved");
  const responded = new Set(of("human.response").map((r) => r.requestId));
  for (const h of of("human.request")) if (!responded.has(h.requestId)) people.findings.push({ level: endedEarly ? "warn" : "error", seq: h.seq, message: `question ${h.requestId} has no answer` });
  const decided = new Set(of("permission.decision").map((d) => d.requestId).filter(Boolean));
  for (const p of of("permission.request")) if (!decided.has(p.requestId)) people.findings.push({ level: endedEarly ? "warn" : "error", seq: p.seq, message: `approval ${p.requestId} has no decision` });
  if (!of("human.request").length && !of("permission.request").length) people.notApplicable = true;

  // 7. widget-internal tool
  const never = rule("never-called", "get_suspend_resolution never ran (Coworker reserves it for its widget)");
  for (const c of calls.values()) {
    const r = results.get(c.callId);
    if (c.tool === "get_suspend_resolution" && r && !r.denied) never.findings.push({ level: "error", seq: c.seq, message: "get_suspend_resolution ran" });
  }

  // 8. steps closed
  const steps = rule("steps-closed", "Every step was closed before the run completed");
  const plan = of("plan.set");
  if (!plan.length) steps.notApplicable = true;
  else if (finished?.status === "completed") {
    const status = new Map<string, string>();
    for (const s of plan[plan.length - 1]!.steps) status.set(s.id, "pending");
    for (const u of of("step.update")) status.set(u.stepId, u.status);
    for (const [id, st] of status) if (st === "in_progress" || st === "pending") steps.findings.push({ level: "warn", message: `step ${id} is still ${st}` });
  }

  // 9. outcome
  const outcome = rule("outcome", "A completed run recorded exactly one outcome");
  const outcomes = of("outcome");
  if (finished?.status === "completed" && !outcomes.length) outcome.findings.push({ level: "warn", message: "completed without an outcome" });
  if (outcomes.length > 1) outcome.findings.push({ level: "warn", message: `${outcomes.length} outcomes` });

  // 10. evidence
  const evidence = rule("evidence", "Learnings from Coworker point at the Coworker call they came from");
  const mem = of("memory.add").filter((m) => m.source === "coworker");
  if (!mem.length) evidence.notApplicable = true;
  for (const m of mem) {
    const c = m.evidenceCallId ? calls.get(m.evidenceCallId) : undefined;
    if (!c || c.server !== "coworker") evidence.findings.push({ level: "warn", seq: m.seq, message: `learning "${m.fact.slice(0, 60)}" has no Coworker call as evidence` });
  }

  // 11. secrets
  const secrets = rule("no-secrets", "No token, bearer or secret anywhere in the log");
  for (const e of events) {
    const s = JSON.stringify(e);
    for (const [re, what] of SECRET_PATTERNS) if (re.test(s)) secrets.findings.push({ level: "error", seq: e.seq, message: `looks like ${what}` });
  }

  let errors = 0;
  let warnings = 0;
  for (const r of rules) for (const f of r.findings) f.level === "error" ? errors++ : warnings++;
  return { rules, errors, warnings };
}
