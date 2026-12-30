import { test } from "node:test";
import assert from "node:assert/strict";
import type { RunEvent, RunEventBody } from "../src/shared/events.js";
import { askToolOf, coworkerTurns, pendingHumans, pendingPermissions, phaseOf, reduceRun, runningCalls, summarize } from "../src/shared/reduce.js";
import { runReport } from "../src/shared/report.js";

function events(bodies: RunEventBody[]): RunEvent[] {
  const t0 = Date.parse("2026-12-05T00:00:00Z");
  return bodies.map((b, i) => ({ ...b, v: 1, runId: "run-test-0001", seq: i, ts: new Date(t0 + i * 1000).toISOString() }) as RunEvent);
}

const base: RunEventBody[] = [
  {
    type: "run.started",
    request: { goal: "Ticket goal", trigger: { kind: "sample", ref: "MKT-1" }, coworker: "mock", coworkerActions: "ask" },
    app: { name: "t", version: "0" },
    environment: {},
  },
  { type: "run.status", status: "running" },
  { type: "plan.set", goal: "Agent's goal", steps: [{ id: "s1", title: "Ask Coworker", owner: "coworker" }, { id: "s2", title: "Write", owner: "claude" }] },
  { type: "step.update", stepId: "s1", status: "in_progress", doing: "Asking", coworkerUse: "For audiences" },
  { type: "tool.call", callId: "c1", fq: "mcp__coworker__ask_aep_agent", server: "coworker", tool: "ask_aep_agent", category: "coworker", input: { message: "hi" } },
  { type: "permission.request", requestId: "p1", callId: "c1", tool: "ask_aep_agent", input: { message: "hi" }, reason: "r" },
];

test("the ticket goal stays the run's goal; the agent's wording is planGoal", () => {
  const v = reduceRun("run-test-0001", events(base));
  assert.equal(v.goal, "Ticket goal");
  assert.equal(v.planGoal, "Agent's goal");
  assert.equal(v.activeStepId, "s1");
  assert.deepEqual(v.steps[0]!.callIds, ["c1"]);
});

test("a call waiting for approval is not running, and the phase says so", () => {
  const v = reduceRun("run-test-0001", events(base));
  assert.equal(pendingPermissions(v).length, 1);
  assert.equal(runningCalls(v).length, 0);
  assert.deepEqual(phaseOf(v), { label: "Waiting for you", actor: "human" });
  assert.equal(summarize(v).waitingOnHuman, true);
});

test("a full Coworker turn, a relay and the outcome reduce to the right summary and report", () => {
  const v = reduceRun(
    "run-test-0001",
    events([
      ...base,
      { type: "permission.decision", requestId: "p1", callId: "c1", tool: "ask_aep_agent", decision: "allow", by: "human" },
      { type: "tool.result", callId: "c1", ok: true, durationMs: 4000, text: "{}", textChars: 2 },
      {
        type: "coworker.turn",
        callId: "c1",
        message: "hi",
        continuing: false,
        turn: { status: "input_required", response: "Which audience?", episode_id: "ep1", suspend: { kind: "user_question" } },
        notes: [],
        answer: "Which audience?",
        mock: true,
      },
      { type: "human.request", requestId: "h1", question: "Which audience?", kind: "coworker_relay", coworkerKind: "user_question", episodeId: "ep1" },
      { type: "human.response", requestId: "h1", answer: "Lapsed runners", by: "dashboard" },
      { type: "memory.add", id: "m1", kind: "semantic", source: "coworker", fact: "Four audiences exist", evidenceCallId: "c1" },
      { type: "step.update", stepId: "s1", status: "done", result: "Got it" },
      { type: "outcome", status: "done", summary: "Done.", deliverable: "# Brief", nextActions: ["Ship"], openQuestions: [] },
      { type: "run.finished", status: "completed", ok: true, durationMs: 15000, turns: 7, costUsd: 0.05 },
    ]),
  );
  assert.equal(pendingHumans(v).length, 0);
  assert.equal(coworkerTurns(v).length, 1);
  assert.equal(v.calls.c1!.permission?.decision, "allow");
  const s = summarize(v);
  assert.equal(s.status, "completed");
  assert.equal(s.coworkerCalls, 1);
  assert.equal(s.outcome, "done");
  assert.equal(phaseOf(v).label, "Done");
  const md = runReport(v);
  assert.match(md, /# Run report: Ticket goal/);
  assert.match(md, /Lapsed runners/);
  assert.match(md, /\(semantic, from coworker\) Four audiences exist/);
  assert.match(md, /## Outcome: done/);
});

test("a run is shown under the ask tool's name it used: old recordings keep the old one", () => {
  const policy = (name: string): RunEventBody => ({ type: "policy.tools", server: "coworker", label: "Coworker", mode: "mock", tools: [{ name: "core_list_orgs", decision: "allow", why: "w" }, { name, decision: "ask", why: "w" }] });
  const rename = (bodies: RunEventBody[], name: string) => JSON.parse(JSON.stringify(bodies).replaceAll("ask_aep_agent", name)) as RunEventBody[];
  for (const [name, other] of [["ask_aep_agent", "ask_coworker"], ["ask_coworker", "ask_aep_agent"]] as const) {
    // From the policy alone (a run with the tool off), from the calls alone, and from both.
    for (const bodies of [[base[0]!, policy(name)], rename(base, name), [...rename(base, name), policy(name)]]) {
      const v = reduceRun("run-test-0001", events(bodies));
      assert.equal(askToolOf(v), name);
      assert.ok(runReport(v).includes(`; ${name} policy: ask`));
      assert.ok(!runReport(v).includes(other));
    }
    assert.equal(coworkerTurns(reduceRun("run-test-0001", events(rename(base, name)))).length, 1);
    assert.match(runReport(reduceRun("run-test-0001", events(rename(base, name)))), new RegExp(`### ${name}: no reply`));
  }
  assert.equal(askToolOf(reduceRun("run-test-0001", events([base[0]!]))), "ask_coworker", "a run that says nothing yet is new");
});

test("the report keeps Coworker's artifact summaries, after its answer", () => {
  const turn: RunEventBody = { type: "coworker.turn", callId: "c1", message: "hi", continuing: false, turn: { status: "completed" }, notes: [], answer: "The answer.", artifactSummaries: "- Brief: spring", mock: true };
  const md = runReport(reduceRun("run-test-0001", events([...base, turn])));
  assert.match(md, /The answer\.\n\n\*\*Coworker's summaries of its artifacts:\*\*\n\n- Brief: spring/);
});

test("when a run ends, open questions, approvals and calls close, and a late status cannot reopen it", () => {
  const v = reduceRun(
    "run-test-0001",
    events([
      ...base, // a call waiting for approval
      { type: "human.request", requestId: "h1", question: "?", kind: "question" },
      { type: "tool.call", callId: "c2", fq: "mcp__coworker__core_list_orgs", server: "coworker", tool: "core_list_orgs", category: "coworker", input: {} },
      { type: "run.finished", status: "interrupted", ok: false, durationMs: 9 },
      { type: "run.status", status: "running" },
    ]),
  );
  assert.equal(v.status, "interrupted");
  assert.equal(pendingHumans(v).length, 0);
  assert.equal(pendingPermissions(v).length, 0);
  assert.equal(runningCalls(v).length, 0);
  assert.equal(summarize(v).waitingOnHuman, false);
  assert.equal(phaseOf(v).label, "Interrupted");
});

test("a re-plan keeps what already happened to a step", () => {
  const v = reduceRun(
    "run-test-0001",
    events([
      ...base.slice(0, 4),
      { type: "step.update", stepId: "s1", status: "done", result: "Got the audiences" },
      { type: "plan.set", goal: "Re-planned", steps: [{ id: "s1", title: "Ask Coworker (renamed)", owner: "coworker" }, { id: "s3", title: "New", owner: "claude" }] },
    ]),
  );
  const s1 = v.steps.find((s) => s.id === "s1")!;
  assert.equal(s1.title, "Ask Coworker (renamed)");
  assert.equal(s1.status, "done");
  assert.equal(s1.result, "Got the audiences");
  assert.equal(s1.doing, "Asking");
  assert.ok(s1.startedTs && s1.endedTs);
  assert.equal(v.steps.find((s) => s.id === "s3")!.status, "pending");
});
