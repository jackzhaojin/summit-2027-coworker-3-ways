/**
 * The whole loop, live: Claude (Agent SDK) runs a work item and asks Adobe's real Coworker.
 * The model's wording varies, so these check invariants, not words or turn counts. Creates about
 * 2 Coworker conversations. Opt-in: COWORKER_LIVE_TESTS=1.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkRun } from "../src/shared/check.js";
import { ASK_TOOL, suspendQuestions } from "../src/shared/coworker.js";
import { assertLiveInvariants, NO_CHANGES, pinnedOrg, runLive, skip } from "./live.js";

if (!skip) console.log("Live agent tests: about 2 Coworker conversations will be created in your Adobe account, one run at a time.");

test("readiness check: the agent asks live Coworker and keeps every rule", { skip, timeout: 15 * 60_000 }, async () => {
  const orgId = pinnedOrg();
  const { events } = await runLive(["--sample", "org-readiness", "--actions", "allow"]);
  assertLiveInvariants(events, orgId);
});

test("campaign brief: Coworker's questions reach the person in full, and the reply goes back word for word", { skip, timeout: 15 * 60_000 }, async () => {
  const orgId = pinnedOrg();
  const reply = `Audience: customers with no purchase in the last 90 days. Channels: email and web. ${NO_CHANGES}`;
  const { events } = await runLive(["--sample", "campaign-brief", "--actions", "allow", "--answer", reply, "--answer", `No. ${NO_CHANGES}`]);
  const { turns, of } = assertLiveInvariants(events, orgId);
  const suspended = turns.filter((t) => t.turn.status === "input_required");
  if (!suspended.length) {
    console.log("  (Coworker drafted the brief without asking: nothing to relay this time)");
    return;
  }
  for (const s of suspended) {
    const ask = of("human.request").find((h) => h.callId === s.callId);
    assert.ok(ask, "every suspended turn was put to a person");
    assert.ok(!/^Paused\b/.test(ask.question), "the person sees Coworker's prompt, not the line meant for the calling agent");
    const qs = suspendQuestions(s.turn.suspend);
    for (const q of qs) assert.ok(ask.question.includes(q.question), `the person sees question "${q.header ?? q.question}"`);
    if (!qs.length) assert.ok(ask.question.trim().length > 0);
  }
  // The checker's relay rule already proved word for word; check the agent was told what was asked.
  const told = of("tool.result").some((r) => r.text.includes("Coworker asked the person:"));
  assert.ok(told, "the agent learned what Coworker asked (it cannot see suspend.questions itself)");
  assert.ok(turns.some((t) => t.relayed), "the person's reply went to Coworker");
});

test("ask mode, approval denied: no Coworker conversation starts", { skip, timeout: 15 * 60_000 }, async () => {
  pinnedOrg();
  const { events } = await runLive(["--sample", "org-readiness", "--actions", "ask", "--deny"]);
  const r = checkRun(events);
  assert.equal(r.errors, 0);
  const asks = events.filter((e) => e.type === "tool.call" && e.tool === ASK_TOOL);
  const ran = events.filter((e) => e.type === "coworker.turn");
  assert.equal(ran.length, 0, "no Coworker turn ran");
  for (const c of asks) assert.ok(events.some((e) => e.type === "permission.decision" && e.callId === (c as { callId: string }).callId && e.decision === "deny"));
});
