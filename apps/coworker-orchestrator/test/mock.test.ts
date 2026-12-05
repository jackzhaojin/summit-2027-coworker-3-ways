import { test } from "node:test";
import assert from "node:assert/strict";
import { MockCoworkerBrain, MOCK_TOOLS } from "../src/server/coworker/mock.js";

test("the mock exposes the live server's tool names and annotations", () => {
  assert.deepEqual(
    MOCK_TOOLS.map((t) => t.name).sort(),
    ["ask_aep_agent", "core_list_dataviews", "core_list_orgs", "core_list_sandboxes", "core_list_sub_orgs", "core_list_workfront_instances", "get_suspend_resolution"],
  );
  const ask = MOCK_TOOLS.find((t) => t.name === "ask_aep_agent")!;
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

test("resolved axes say where the org came from", () => {
  const b = new MockCoworkerBrain();
  assert.equal(b.reply({ message: "help" }).axes.org_id?.source, "default");
  assert.equal(b.reply({ message: "help", org_id: "X" }).axes.org_id?.source, "argument");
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

test("a brief request that only names 'audience' and 'channels' in general still gets Coworker's questions", () => {
  const b = new MockCoworkerBrain();
  const r = b.reply({ message: "Draft the brief: objective, target audience, key message, channels, deliverables." });
  assert.equal(r.turn.suspend?.kind, "user_question");
  const named = b.reply({ message: "Draft the brief for lapsed trail runners, email and paid social." });
  assert.equal(named.turn.status, "completed");
});
