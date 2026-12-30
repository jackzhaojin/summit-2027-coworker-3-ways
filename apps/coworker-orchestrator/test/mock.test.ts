import { test } from "node:test";
import assert from "node:assert/strict";
import { askResult, MockCoworkerBrain, MOCK_HOST_NOTICE, MOCK_ORG_ID, MOCK_TOOLS, planReply } from "../src/server/coworker/mock.js";
import { relayPrompt, suspendQuestions } from "../src/shared/coworker.js";

test("the mock exposes the live server's tool names and annotations", () => {
  assert.deepEqual(
    MOCK_TOOLS.map((t) => t.name).sort(),
    ["ask_coworker", "core_list_dataviews", "core_list_orgs", "core_list_sandboxes", "core_list_sub_orgs", "core_list_workfront_instances", "get_suspend_resolution"],
  );
  const ask = MOCK_TOOLS.find((t) => t.name === "ask_coworker")!;
  assert.equal(ask.annotations?.readOnlyHint, false);
});

test("a vague brief request suspends with a user_question; the reply completes it in the same episode", () => {
  const b = new MockCoworkerBrain();
  const first = b.reply({ message: "Please draft the campaign brief. Include objective, audience, creative requirements." });
  assert.equal(first.turn.status, "input_required");
  assert.equal(first.turn.suspend?.kind, "user_question");
  const second = b.reply({ message: "Lapsed trail runners, email and web", episode_id: first.turn.episode_id });
  assert.equal(second.turn.status, "completed");
  assert.equal(second.turn.episode_id, first.turn.episode_id);
  assert.match(second.turn.response ?? "", /Campaign brief/);
});

test('"creative" does not count as "create": a brief is not an audience creation', () => {
  const b = new MockCoworkerBrain();
  const r = b.reply({ message: "Draft a brief for lapsed trail runners via email with creative guidance" });
  assert.equal(r.turn.status, "completed");
  assert.match(r.turn.response ?? "", /Campaign brief/);
});

test("creating an audience needs plan approval; approve and decline both complete", () => {
  const b = new MockCoworkerBrain();
  const plan = b.reply({ message: "Create an audience of lapsed runners in prod" });
  assert.equal(plan.turn.suspend?.kind, "plan_approval");
  const yes = b.reply({ message: "approve", episode_id: plan.turn.episode_id });
  assert.match(yes.turn.response ?? "", /Audience created/);
  const plan2 = b.reply({ message: "Build a segment of gold members" });
  const no = b.reply({ message: "no, not now", episode_id: plan2.turn.episode_id });
  assert.match(no.turn.response ?? "", /did not create anything/);
});

test("a new AEM Assets collection: a plan first, a plain approval runs it, more words revise it, a no stops it", () => {
  const b = new MockCoworkerBrain();
  const ask = 'In AEM Assets, create one new, empty collection named "Spring review (demo)" with the description "Safe to delete." Show me your plan first.';
  const plan = b.reply({ message: ask });
  assert.equal(plan.turn.status, "input_required");
  assert.equal(plan.turn.suspend?.kind, "plan_approval");
  const content = String(plan.turn.suspend?.plan_content);
  assert.match(content, /Spring review \(demo\)/);
  assert.match(content, /Safe to delete\./);
  assert.ok(relayPrompt(plan.turn).includes(content), "the person sees the whole plan");
  assert.doesNotMatch(plan.turn.response ?? "", /Brand assets/, "an asset list is not a plan");

  // Like live: extra words read as changes, and the plan comes back in the same episode.
  const revised = b.reply({ message: "Approve. Run only that one call and stop if it fails.", episode_id: plan.turn.episode_id });
  assert.equal(revised.turn.status, "input_required");
  assert.equal(revised.turn.suspend?.kind, "plan_approval");
  assert.equal(revised.turn.episode_id, plan.turn.episode_id);
  assert.equal(revised.turn.suspend?.plan_content, content);
  assert.match(revised.turn.response ?? "", /taken as changes/);

  const yes = b.reply({ message: "Approve.", episode_id: plan.turn.episode_id });
  assert.equal(yes.turn.status, "completed");
  assert.match(yes.turn.response ?? "", /Collection created/);
  assert.match(yes.turn.response ?? "", /Spring review \(demo\)/);

  const again = b.reply({ message: ask });
  const no = b.reply({ message: "No, do not run it.", episode_id: again.turn.episode_id });
  assert.equal(no.turn.status, "completed");
  assert.match(no.turn.response ?? "", /did not create anything/);
});

test("how a reply to a plan reads: plain yes runs, a no stops, an approval with conditions revises", () => {
  for (const m of ["approve", "Approve.", "Yes, go ahead", "approved", "I approve"]) assert.equal(planReply(m), "run", m);
  for (const m of ["no", "No, do not run it.", "Do not create it", "Please cancel, not now", "No, I don't approve this"]) assert.equal(planReply(m), "decline", m);
  for (const m of [
    "Approve. Run only that one create call for the empty collection. If it does not succeed, stop and tell me the error; do not try another way.",
    "Yes, but do not create it",
    "Change the name to Spring picks",
  ]) assert.equal(planReply(m), "revise", m);
});

test("resolved axes say where the org came from", () => {
  const b = new MockCoworkerBrain();
  assert.equal(b.reply({ message: "help" }).axes.org_id?.source, "default");
  assert.equal(b.reply({ message: "help", org_id: "X" }).axes.org_id?.source, "argument");
  assert.equal(b.reply({ message: "help" }).turn.org_id, MOCK_ORG_ID, "the reply says which org it ran in");
  assert.equal(b.reply({ message: "help", org_id: "X" }).turn.org_id, "X");
});

test("asking what Coworker can do is not a brief request, even when it mentions briefs", () => {
  const b = new MockCoworkerBrain();
  const r = b.reply({ message: "What can you help a campaign team with, for example campaign briefs or performance reviews?" });
  assert.equal(r.turn.status, "completed");
  assert.match(r.turn.response ?? "", /What I can do/);
});

test("every Coworker suspend kind can be produced and resumed", () => {
  const b = new MockCoworkerBrain();
  const cases: Array<[string, string, string, RegExp]> = [
    ["Rename the gold tier audience to Gold loyalty members", "entity_mutation", "approve", /Audience renamed/],
    ["Export the newsletter subscriber profiles for the agency", "permission", "No, do not export", /did not export/],
    ["Pull last quarter's pipeline from our Salesforce connector", "needs_auth", "Done, I signed in", /Pipeline, last quarter/],
    ["Create an audience of lapsed runners", "plan_approval", "approve", /Audience created/],
    ["Please draft the campaign brief", "user_question", "Lapsed runners, email", /Campaign brief/],
  ];
  for (const [ask, kind, reply, after] of cases) {
    const first = b.reply({ message: ask });
    assert.equal(first.turn.status, "input_required", ask);
    assert.equal(first.turn.suspend?.kind, kind, ask);
    const next = b.reply({ message: reply, episode_id: first.turn.episode_id });
    assert.equal(next.turn.status, "completed", ask);
    assert.match(next.turn.response ?? "", after, ask);
  }
});

test("suspended turns have the live shapes: a line for the caller, questions or a plan in suspend", () => {
  const b = new MockCoworkerBrain();
  const q = b.reply({ message: "Please draft the campaign brief" }).turn;
  assert.ok(q.response?.startsWith(`${MOCK_HOST_NOTICE}\n\n`));
  assert.deepEqual(suspendQuestions(q.suspend).map((x) => x.header), ["Audience", "Channels"]);
  assert.ok(!/Which audience/.test(q.response ?? ""), "like live, the response holds no questions");
  assert.equal(q.suspend?.episode_id, q.episode_id);
  assert.equal(q.suspend?.turn_id, q.turn_id);
  assert.match(relayPrompt(q), /1\. \*\*Audience:\*\* Which audience/);
  const p = b.reply({ message: "Create an audience of lapsed runners" }).turn;
  assert.match(String(p.suspend?.plan_content), /^# Plan: create the audience/);
  assert.ok(relayPrompt(p).startsWith("Review the plan below"));
  assert.equal(b.reply({ message: "help" }).turn.turn_id, null, "turn_id is null unless suspended");
});

test("a decline is never read as consent, even when it says approve", () => {
  for (const no of ["No, I don't approve this", "Do not create it", "no", "Please cancel, not now"]) {
    const b = new MockCoworkerBrain();
    const plan = b.reply({ message: "Create an audience of lapsed runners" });
    assert.match(b.reply({ message: no, episode_id: plan.turn.episode_id }).turn.response ?? "", /did not create anything/, no);
  }
  const b = new MockCoworkerBrain();
  const plan = b.reply({ message: "Create an audience of lapsed runners" });
  assert.match(b.reply({ message: "Yes, go ahead", episode_id: plan.turn.episode_id }).turn.response ?? "", /Audience created/);
});

test("the text block the model sees holds only status, response, episode_id and turn_id", () => {
  const res = askResult(new MockCoworkerBrain().reply({ message: "Please draft the campaign brief" }));
  assert.deepEqual(Object.keys(JSON.parse(res.content[0]!.text)).sort(), ["episode_id", "response", "status", "turn_id"]);
  assert.ok(res.structuredContent.suspend, "suspend stays in structuredContent");
  assert.equal(res._meta["mock/coworker"], true);
});

test("a brief request that only names 'audience' and 'channels' in general still gets Coworker's questions", () => {
  const b = new MockCoworkerBrain();
  const r = b.reply({ message: "Draft the brief: objective, target audience, key message, channels, deliverables." });
  assert.equal(r.turn.suspend?.kind, "user_question");
  const named = b.reply({ message: "Draft the brief for lapsed trail runners, email and paid social." });
  assert.equal(named.turn.status, "completed");
});
