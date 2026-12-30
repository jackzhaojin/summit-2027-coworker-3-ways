import { test } from "node:test";
import assert from "node:assert/strict";
import { storyHandlers } from "../src/server/engine/story-tools.js";
import { makeCtx } from "./helpers.js";

const text = (r: { content: Array<{ text: string }> }) => r.content[0]!.text;

test("set_plan and update_step drive the plan and the 'now' line", async () => {
  const t = makeCtx();
  const h = storyHandlers(t.ctx);
  const r = await h.set_plan({ goal: "Do it", steps: [{ id: "s1", title: "Ask", owner: "coworker", why: "It knows" }] });
  assert.match(text(r), /Start step s1/);
  await h.update_step({ step_id: "s1", status: "in_progress", doing: "Asking", coworker_use: "For audiences" });
  assert.deepEqual(t.of("step.update")[0], { type: "step.update", stepId: "s1", status: "in_progress", doing: "Asking", coworkerUse: "For audiences", result: undefined });
});

test("note_learning links Coworker learnings to the latest Coworker call only", async () => {
  const t = makeCtx();
  const h = storyHandlers(t.ctx);
  t.ctx.lastCoworkerCallId = "call-7";
  await h.note_learning({ kind: "semantic", fact: "Two sandboxes", source: "coworker" });
  await h.note_learning({ kind: "procedural", fact: "Briefs go to brand review", source: "human" });
  const [a, b] = t.of("memory.add");
  assert.equal(a!.evidenceCallId, "call-7");
  assert.equal(b!.evidenceCallId, undefined);
});

test("a plain question waits for the person and returns their answer", async () => {
  const t = makeCtx({ answers: ["Use email"] });
  const h = storyHandlers(t.ctx);
  const r = await h.ask_human({ question: "Which channel?", kind: "question" });
  assert.equal(text(r), 'The person answered: "Use email"');
  assert.equal(t.of("human.request")[0]!.question, "Which channel?");
  assert.deepEqual(
    t.of("run.status").map((s) => s.status),
    ["waiting", "running"],
  );
});

test("a relay shows Coworker's own prompt verbatim and stores the reply for the next turn", async () => {
  const t = makeCtx({ answers: ["approve"] });
  t.ctx.suspended.set("ep-1", { kind: "plan_approval", prompt: "Plan: 1. A 2. B. Approve?", callId: "c1" });
  const h = storyHandlers(t.ctx);
  const r = await h.ask_human({ question: "Coworker wants approval (my summary)", kind: "coworker_relay", episode_id: "ep-1" });
  const req = t.of("human.request")[0]!;
  assert.equal(req.question, "Plan: 1. A 2. B. Approve?");
  assert.equal(req.context, "Coworker wants approval (my summary)");
  assert.equal(req.coworkerKind, "plan_approval");
  assert.equal(req.callId, "c1");
  assert.equal(t.ctx.relayReplies.get("ep-1"), "approve");
  assert.match(text(r), /Send exactly that text/);
  // The model never sees suspend.questions, so the result says what the person was asked.
  assert.ok(text(r).startsWith("Coworker asked the person:\nPlan: 1. A 2. B. Approve?\n\nThe person replied: \"approve\""));
});

test("a relay for an episode that is not waiting asks nobody", async () => {
  const t = makeCtx({ answers: ["x"] });
  const h = storyHandlers(t.ctx);
  const r1 = await h.ask_human({ question: "?", kind: "coworker_relay", episode_id: "ep-x" });
  const r2 = await h.ask_human({ question: "?", kind: "coworker_relay" });
  assert.match(text(r1), /not waiting for the user/);
  assert.match(text(r2), /needs the episode_id/);
  assert.equal(t.of("human.request").length, 0);
  assert.equal(t.asked.length, 0);
});

test("no answer (timeout, stop or empty) is never treated as a reply", async () => {
  const t = makeCtx({ answers: [{ by: "timeout" }, { by: "stopped" }, "  "] });
  t.ctx.suspended.set("ep-1", { kind: "user_question", prompt: "Which?", callId: "c1" });
  const h = storyHandlers(t.ctx);
  for (let i = 0; i < 3; i++) {
    const r = await h.ask_human({ question: "?", kind: "coworker_relay", episode_id: "ep-1" });
    assert.match(text(r), /Do not guess their answer/);
  }
  assert.equal(t.ctx.relayReplies.size, 0);
  assert.deepEqual(
    t.of("human.response").map((x) => x.by),
    ["timeout", "stopped", "dashboard"],
  );
});

test("needs_auth relays tell the agent to resume only after the person signed in", async () => {
  const t = makeCtx({ answers: ["done, signed in"] });
  t.ctx.suspended.set("ep-2", { kind: "needs_auth", prompt: "Sign in: https://example.com/x", callId: "c2" });
  const r = await storyHandlers(t.ctx).ask_human({ question: "?", kind: "coworker_relay", episode_id: "ep-2" });
  assert.match(text(r), /If they finished signing in, call ask_coworker again/);
});

test("finish records the outcome", async () => {
  const t = makeCtx();
  await storyHandlers(t.ctx).finish({ status: "partial", summary: "S", deliverable_markdown: "# D", next_actions: ["a"], open_questions: [] });
  assert.deepEqual(t.of("outcome")[0], { type: "outcome", status: "partial", summary: "S", deliverable: "# D", nextActions: ["a"], openQuestions: [] });
});
