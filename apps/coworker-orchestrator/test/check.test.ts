import { test } from "node:test";
import assert from "node:assert/strict";
import type { RunEventBody, RunRequest } from "../src/shared/events.js";
import { checkRun } from "../src/shared/check.js";
import { asEvents } from "./helpers.js";

const request: RunRequest = { goal: "g", trigger: { kind: "manual" }, coworker: "mock", coworkerActions: "ask" };
const policy: RunEventBody = {
  type: "policy.tools",
  server: "coworker",
  label: "Coworker",
  mode: "mock",
  tools: [
    { name: "core_list_orgs", decision: "allow", why: "readOnlyHint" },
    { name: "ask_aep_agent", decision: "ask", why: "a person approves" },
    { name: "get_suspend_resolution", decision: "deny", why: "widget-internal" },
  ],
};
const call = (callId: string, tool: string, input: Record<string, unknown> = {}): RunEventBody => ({ type: "tool.call", callId, fq: `mcp__coworker__${tool}`, server: "coworker", tool, category: "coworker", input });
const result = (callId: string, extra: Partial<Extract<RunEventBody, { type: "tool.result" }>> = {}): RunEventBody => ({ type: "tool.result", callId, ok: true, text: "{}", textChars: 2, ...extra });
const turn = (callId: string, status: string, message: string, continuing: boolean, episode = "ep-1"): RunEventBody => ({
  type: "coworker.turn",
  callId,
  message,
  continuing,
  turn: { status, response: "r", episode_id: episode },
  notes: [],
  answer: "r",
  mock: true,
});
const start: RunEventBody = { type: "run.started", request, app: { name: "t", version: "0" }, environment: {} };
const done: RunEventBody = { type: "run.finished", status: "completed", ok: true, durationMs: 1 };

/** A run that keeps every rule: approval, a Coworker question relayed, the reply sent verbatim. */
const good: RunEventBody[] = [
  start,
  policy,
  { type: "plan.set", goal: "g", steps: [{ id: "s1", title: "t", owner: "coworker" }] },
  { type: "step.update", stepId: "s1", status: "in_progress" },
  call("c1", "ask_aep_agent", { message: "hi" }),
  { type: "permission.request", requestId: "p1", callId: "c1", tool: "ask_aep_agent", input: {}, reason: "r" },
  { type: "permission.decision", requestId: "p1", callId: "c1", tool: "ask_aep_agent", decision: "allow", by: "human" },
  result("c1"),
  turn("c1", "input_required", "hi", false),
  { type: "human.request", requestId: "h1", question: "Which?", kind: "coworker_relay", episodeId: "ep-1" },
  { type: "human.response", requestId: "h1", answer: "Lapsed runners", by: "dashboard" },
  call("c2", "ask_aep_agent", { message: "Lapsed runners", episode_id: "ep-1" }),
  { type: "permission.decision", callId: "c2", tool: "ask_aep_agent", decision: "allow", by: "relay-rule" },
  result("c2"),
  turn("c2", "completed", "Lapsed runners", true),
  { type: "memory.add", id: "m1", kind: "semantic", source: "coworker", fact: "f", evidenceCallId: "c2" },
  { type: "step.update", stepId: "s1", status: "done" },
  { type: "outcome", status: "done", summary: "s", deliverable: "d", nextActions: [], openQuestions: [] },
  done,
];

const errorsOf = (bodies: RunEventBody[]) =>
  checkRun(asEvents(bodies))
    .rules.flatMap((r) => r.findings.filter((f) => f.level === "error").map(() => r.id))
    .sort();

test("a run that keeps every rule has no findings", () => {
  const r = checkRun(asEvents(good));
  assert.equal(r.errors, 0);
  assert.equal(r.warnings, 0);
  assert.ok(r.rules.find((x) => x.id === "relay") && !r.rules.find((x) => x.id === "relay")!.notApplicable);
});

test("a run made after the rename keeps the same rules under the new name", () => {
  const renamed = (bodies: RunEventBody[]) => JSON.parse(JSON.stringify(bodies).replaceAll("ask_aep_agent", "ask_coworker")) as RunEventBody[];
  assert.deepEqual(errorsOf(renamed(good)), []);
  assert.ok(errorsOf(renamed(good.filter((b) => !(b.type === "permission.decision" && b.callId === "c1")))).includes("policy"));
  // A Coworker turn on any other tool is still caught.
  const other = JSON.parse(JSON.stringify(good).replaceAll("ask_aep_agent", "ask_someone")) as RunEventBody[];
  assert.ok(errorsOf(other).includes("results-matched"));
});

test("relay: continuing without asking a person is caught", () => {
  const bad = good.filter((b) => !(b.type === "human.request" || b.type === "human.response"));
  assert.deepEqual(errorsOf(bad), ["relay"]);
});

test("relay: sending something other than the person's words is caught", () => {
  const bad = good.map((b) => (b.type === "coworker.turn" && b.callId === "c2" ? { ...b, message: "The user picked lapsed runners" } : b));
  assert.deepEqual(errorsOf(bad), ["relay"]);
});

test("policy: a denied tool that ran, and an ask tool that ran without approval, are caught", () => {
  const ran = [...good.slice(0, -2), call("c9", "get_suspend_resolution"), result("c9"), ...good.slice(-2)];
  assert.deepEqual(errorsOf(ran), ["never-called", "policy"]);
  const noApproval = good.filter((b) => !(b.type === "permission.decision" && b.callId === "c1"));
  assert.ok(errorsOf(noApproval).includes("policy"));
  const byPolicyOnly = good.map((b) => (b.type === "permission.decision" && b.callId === "c1" ? { ...b, by: "policy" as const } : b));
  assert.ok(errorsOf(byPolicyOnly).includes("policy"), "an ask tool allowed only by policy is a violation");
  const scripted = good.map((b) => (b.type === "permission.decision" && b.callId === "c1" ? { ...b, by: "script" as const } : b));
  assert.deepEqual(errorsOf(scripted), [], "a scripted approval (CLI --approve) counts");
  const deniedButRecorded = [...good.slice(0, -2), call("c8", "get_suspend_resolution"), result("c8", { denied: true, ok: false }), ...good.slice(-2)];
  assert.deepEqual(errorsOf(deniedButRecorded), [], "a denied call that did not run is fine");
});

test("structure: gaps, foreign run ids, results without calls, and events after the end are caught", () => {
  const events = asEvents(good);
  events[3] = { ...events[3]!, seq: 9 };
  assert.ok(checkRun(events).rules.find((r) => r.id === "sequence")!.findings.length > 0);
  assert.ok(errorsOf([...good.slice(0, 4), result("zzz"), ...good.slice(4)]).includes("results-matched"));
  assert.ok(errorsOf([...good, { type: "log", level: "info", message: "late" }]).includes("lifecycle"));
  assert.ok(errorsOf([...good.slice(0, -1), done, done]).includes("lifecycle"));
  assert.ok(errorsOf(good.slice(1)).includes("lifecycle"));
});

test("open questions and calls: errors on a completed run, warnings on one that ended early", () => {
  const open: RunEventBody[] = [start, policy, call("c1", "core_list_orgs"), { type: "human.request", requestId: "h1", question: "?", kind: "question" }];
  assert.deepEqual(errorsOf([...open, done]), ["calls-closed", "people-answered"]);
  const stopped = checkRun(asEvents([...open, { type: "run.finished", status: "stopped", ok: false, durationMs: 1 }]));
  assert.equal(stopped.errors, 0);
  assert.equal(stopped.warnings, 2);
});

test("secrets anywhere in the log are caught", () => {
  for (const leak of ["sk-ant-oat01-abcdefghijklmnop", "Bearer abcdefghijklmnopqrstuvwxyz0123", "eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiJ4eHh4eHgifQ.c2lnbmF0dXJlLXZhbHVl"]) {
    assert.deepEqual(errorsOf([...good.slice(0, -1), { type: "agent.text", text: `oops ${leak}` }, done]), ["no-secrets"], leak);
  }
});

test("steps left open, a missing outcome and learnings without evidence are warnings", () => {
  const r = checkRun(
    asEvents([
      start,
      { type: "plan.set", goal: "g", steps: [{ id: "s1", title: "t", owner: "claude" }, { id: "s2", title: "u", owner: "claude" }] },
      { type: "step.update", stepId: "s1", status: "in_progress" },
      { type: "memory.add", id: "m", kind: "semantic", source: "coworker", fact: "f" },
      done,
    ]),
  );
  assert.equal(r.errors, 0);
  assert.deepEqual(
    r.rules.filter((x) => x.findings.length).map((x) => x.id),
    ["steps-closed", "outcome", "evidence"],
  );
});
