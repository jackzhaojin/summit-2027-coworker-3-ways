import { test } from "node:test";
import assert from "node:assert/strict";
import type { Connection } from "../src/server/coworker/connect.js";
import { MOCK_TOOLS } from "../src/server/coworker/mock.js";
import { ASK_TOOL, LEGACY_ASK_TOOL } from "../src/shared/coworker.js";
import { buildToolSets, CallRegistry, createCanUseTool } from "../src/server/engine/permissions.js";
import { canUseOpts, makeCtx } from "./helpers.js";

const coworker = { key: "coworker", label: "Coworker", mode: "mock", tools: MOCK_TOOLS, config: {}, legacyHandshake: false, secrets: [] } as unknown as Connection;
const ASK = `mcp__coworker__${ASK_TOOL}`;

type Result = Awaited<ReturnType<ReturnType<typeof createCanUseTool>>>;
/** The input an allow result sends on; fails the test on a deny. */
function sentOn(r: Result): Record<string, unknown> {
  assert.ok(r && r.behavior === "allow", `expected allow, got ${JSON.stringify(r)}`);
  return (r as { updatedInput?: Record<string, unknown> }).updatedInput ?? {};
}
/** The message a deny result gives the model; fails the test on an allow. */
function denial(r: Result): string {
  assert.ok(r && r.behavior === "deny", `expected deny, got ${JSON.stringify(r)}`);
  return (r as { message: string }).message;
}
const LIST = "mcp__coworker__core_list_sandboxes";

function setup(actions: "off" | "ask" | "allow", person = {}, opts: { live?: boolean; orgId?: string } = {}) {
  const t = makeCtx(person);
  const sets = buildToolSets([coworker], actions, { pinOrg: !!(opts.live && opts.orgId) });
  const reg = new CallRegistry(t.ctx);
  const canUse = createCanUseTool(t.ctx, sets, reg, { live: opts.live ?? false, orgId: opts.orgId });
  return { ...t, sets, reg, canUse };
}

/** Put a Coworker episode into the suspended state, as the message mapper does. */
function suspend(ctx: ReturnType<typeof makeCtx>["ctx"], episode = "ep-1", kind = "user_question") {
  ctx.suspended.set(episode, { kind, prompt: "Which audience?", callId: "call-prev" });
}

test("tool sets: story and read-only tools pre-approved, ask_coworker gated, widget tool denied", () => {
  const allow = buildToolSets([coworker], "allow");
  assert.ok(allow.allowed.has("mcp__story__set_plan"));
  assert.ok(allow.allowed.has(LIST));
  assert.ok(!allow.allowed.has(ASK), "ask_coworker is never pre-approved: it always goes through canUseTool");
  assert.equal(allow.routed.get(ASK), "allow");
  assert.ok(allow.denied.has("mcp__coworker__get_suspend_resolution"));
  assert.deepEqual(allow.servers[0]!.mcpPolicies, [
    { name: "ask_coworker", permission_policy: "always_ask" },
    { name: "get_suspend_resolution", permission_policy: "always_deny" },
  ]);
  assert.equal(buildToolSets([coworker], "ask").routed.get(ASK), "ask");
  const off = buildToolSets([coworker], "off");
  assert.ok(off.denied.has(ASK));
  assert.equal(off.routed.size, 0);
});

test("the ask tool's old name is never callable, whatever its annotations say or the run allows", async () => {
  const LEGACY = `mcp__coworker__${LEGACY_ASK_TOOL}`;
  // The worst case: a server that offers both names and marks the old one read-only.
  const both = { ...coworker, tools: [...MOCK_TOOLS, { name: LEGACY_ASK_TOOL, annotations: { readOnlyHint: true } }] } as unknown as Connection;
  for (const actions of ["off", "ask", "allow"] as const) {
    const t = makeCtx({ approvals: ["allow"] });
    const sets = buildToolSets([both], actions, { pinOrg: true });
    assert.ok(sets.denied.has(LEGACY) && !sets.allowed.has(LEGACY) && !sets.routed.has(LEGACY), actions);
    const canUse = createCanUseTool(t.ctx, sets, new CallRegistry(t.ctx), { live: true, orgId: "ORG-A" });
    denial(await canUse(LEGACY, { message: "hi" }, canUseOpts("c1")));
    assert.equal(t.approvalsAsked.length, 0, "nobody is asked to approve it");
  }
});

test("a pre-approved tool is allowed and announced once", async () => {
  const s = setup("allow");
  sentOn(await s.canUse(LIST, {}, canUseOpts("c1")));
  s.reg.announce("c1", LIST, {}); // the message loop seeing the same call later
  assert.equal(s.of("tool.call").length, 1);
  assert.equal(s.of("permission.decision").length, 0);
});

test("a denied or unknown tool is refused and recorded", async () => {
  const s = setup("off");
  denial(await s.canUse(ASK, { message: "hi" }, canUseOpts("c1")));
  assert.ok(s.ctx.deniedCalls.has("c1"));
  assert.equal(s.of("permission.decision")[0]!.note, "denied by the run's tool policy");
  denial(await s.canUse("mcp__other__thing", {}, canUseOpts("c2")));
  assert.equal(s.of("permission.decision")[1]!.note, "not on the run's allowlist");
});

test("allow: ask_coworker runs without asking anyone, and the decision is recorded", async () => {
  const s = setup("allow");
  assert.deepEqual(sentOn(await s.canUse(ASK, { message: "hello" }, canUseOpts("c1"))), { message: "hello" });
  assert.equal(s.approvalsAsked.length, 0);
  const d = s.of("permission.decision")[0]!;
  assert.equal(d.by, "policy");
  assert.match(d.note ?? "", /named for this run/);
  assert.deepEqual(s.ctx.sentInputs.get("c1"), { message: "hello" });
});

test("ask: a person approves, the run shows it was waiting, and the call goes through", async () => {
  const s = setup("ask", { approvals: ["allow"] });
  sentOn(await s.canUse(ASK, { message: "hello" }, canUseOpts("c1")));
  assert.equal(s.of("permission.request").length, 1);
  assert.equal(s.of("permission.decision")[0]!.by, "human");
  assert.deepEqual(
    s.of("run.status").map((x) => x.status),
    ["waiting", "running"],
  );
});

test("ask: a person denies, or nobody answers in time; the call is refused", async () => {
  const s = setup("ask", { approvals: ["deny", "timeout"] });
  assert.match(denial(await s.canUse(ASK, { message: "one" }, canUseOpts("c1"))), /declined/);
  denial(await s.canUse(ASK, { message: "two" }, canUseOpts("c2")));
  assert.deepEqual(
    s.of("permission.decision").map((d) => [d.decision, d.by]),
    [
      ["deny", "human"],
      ["deny", "timeout"],
    ],
  );
  assert.ok(s.ctx.deniedCalls.has("c1") && s.ctx.deniedCalls.has("c2"));
});

test("relay rule: continuing a suspended episode without the person's reply is refused", async () => {
  const s = setup("allow");
  suspend(s.ctx);
  assert.match(denial(await s.canUse(ASK, { message: "Use the lapsed runners", episode_id: "ep-1" }, canUseOpts("c1"))), /waiting for the end user/);
  assert.equal(s.of("permission.decision")[0]!.by, "relay-rule");
  assert.ok(s.ctx.suspended.has("ep-1"), "still suspended");
});

test("relay rule: the person's reply replaces the agent's wording, word for word", async () => {
  const s = setup("allow");
  suspend(s.ctx);
  s.ctx.relayReplies.set("ep-1", "Lapsed trail runners. Email only.");
  const sent = sentOn(await s.canUse(ASK, { message: "The user picked lapsed runners via email", episode_id: "ep-1" }, canUseOpts("c1")));
  assert.equal(sent.message, "Lapsed trail runners. Email only.");
  const d = s.of("permission.decision")[0]!;
  assert.equal(d.by, "relay-rule");
  assert.match(d.note ?? "", /replaced with the person's verbatim reply/);
  assert.equal(s.reg.relayCalls.get("c1"), "ep-1");
  assert.equal(s.ctx.relayInFlight.get("ep-1"), "c1");
  // Still suspended until Coworker answers: a failed call cannot open the episode.
  assert.ok(s.ctx.suspended.has("ep-1"));
  assert.equal(s.ctx.relayReplies.get("ep-1"), "Lapsed trail runners. Email only.");
});

test("relay rule: while a reply is on its way, any other call on that episode is refused", async () => {
  const s = setup("allow");
  suspend(s.ctx);
  s.ctx.relayReplies.set("ep-1", "Lapsed runners");
  sentOn(await s.canUse(ASK, { message: "Lapsed runners", episode_id: "ep-1" }, canUseOpts("c1")));
  // Same turn, second call on the episode (parallel tool calls), or a retry before the answer.
  assert.match(denial(await s.canUse(ASK, { message: "my own answer", episode_id: "ep-1" }, canUseOpts("c2"))), /already on its way/);
  assert.equal(s.of("permission.decision")[1]!.by, "relay-rule");
});

test("relay rule: numeric episode ids are guarded like strings and sent as strings", async () => {
  const s = setup("allow");
  suspend(s.ctx, "7534820531");
  denial(await s.canUse(ASK, { message: "answering myself", episode_id: 7534820531 }, canUseOpts("c1")));
  s.ctx.relayReplies.set("7534820531", "the person's words");
  const sent = sentOn(await s.canUse(ASK, { message: "x", episode_id: 7534820531 }, canUseOpts("c2")));
  assert.equal(sent.episode_id, "7534820531");
  assert.equal(sent.message, "the person's words");
});

test("relay rule: the reply keeps the suspended turn's org, sandbox and Workfront instance", async () => {
  const s = setup("allow");
  s.ctx.suspended.set("ep-1", { kind: "plan_approval", prompt: "Approve?", callId: "c0", axes: { org_id: "ORG-A", sandbox_name: "prod", workfront_instance_url: "https://a.example" } });
  s.ctx.relayReplies.set("ep-1", "approve");
  const sent = sentOn(await s.canUse(ASK, { message: "approve", episode_id: "ep-1", org_id: "ORG-B", sandbox_name: "dev", dataview_id: "dv", workfront_instance_url: "https://b.example" }, canUseOpts("c1")));
  assert.equal(sent.org_id, "ORG-A");
  assert.equal(sent.sandbox_name, "prod");
  assert.equal(sent.workfront_instance_url, "https://a.example");
  assert.equal("dataview_id" in sent, false);
  assert.match(s.of("permission.decision")[0]!.note ?? "", /kept as on the suspended turn/);
});

test("relay rule: in ask mode the relayed reply needs no second approval", async () => {
  const s = setup("ask", { approvals: [] });
  suspend(s.ctx, "ep-9", "plan_approval");
  s.ctx.relayReplies.set("ep-9", "approve");
  sentOn(await s.canUse(ASK, { message: "approve", episode_id: "ep-9" }, canUseOpts("c1")));
  assert.equal(s.approvalsAsked.length, 0);
  assert.equal(s.of("permission.request").length, 0);
  assert.doesNotMatch(s.of("permission.decision")[0]!.note ?? "", /replaced/);
});

test("a new conversation or a non-suspended episode is not a relay", async () => {
  const s = setup("ask", { approvals: ["allow", "allow"] });
  await s.canUse(ASK, { message: "new" }, canUseOpts("c1"));
  await s.canUse(ASK, { message: "follow-up", episode_id: "ep-done" }, canUseOpts("c2"));
  assert.equal(s.approvalsAsked.length, 2);
  assert.equal(s.reg.relayCalls.size, 0);
});

test("org pin: live calls run in the configured org whatever the agent wrote; mock calls are not pinned", async () => {
  const live = setup("allow", {}, { live: true, orgId: "ORG-A" });
  assert.equal(sentOn(await live.canUse(ASK, { message: "x" }, canUseOpts("c1"))).org_id, "ORG-A");
  assert.match(live.of("permission.decision")[0]!.note ?? "", /org_id set to the pinned org/);
  assert.equal(sentOn(await live.canUse(ASK, { message: "x", org_id: "ORG-B" }, canUseOpts("c2"))).org_id, "ORG-A", "a different org is replaced");
  assert.match(live.of("permission.decision")[1]!.note ?? "", /replaced with the pinned org/);
  const mock = setup("allow", {}, { live: false, orgId: "ORG-A" });
  assert.equal(sentOn(await mock.canUse(ASK, { message: "x" }, canUseOpts("c3"))).org_id, undefined);
});

test("org pin: org-scoped reads are routed through the guard and pinned, without asking anyone", async () => {
  const props = (withOrg: boolean) => ({ type: "object", properties: withOrg ? { org_id: { type: "string" }, force: { type: "boolean" } } : { force: { type: "boolean" } } });
  const live = {
    ...coworker,
    mode: "live",
    tools: MOCK_TOOLS.map((t) => ({ ...t, inputSchema: props(t.name !== "core_list_orgs") })),
  } as unknown as Connection;
  const t = makeCtx({ approvals: [] });
  const sets = buildToolSets([live], "ask", { pinOrg: true });
  assert.ok(sets.allowed.has("mcp__coworker__core_list_orgs"), "no org_id in its schema: stays pre-approved");
  assert.equal(sets.routed.get(LIST), "allow");
  assert.ok(sets.orgPinned.has(LIST) && sets.orgPinned.has(ASK));
  const reg = new CallRegistry(t.ctx);
  const canUse = createCanUseTool(t.ctx, sets, reg, { live: true, orgId: "ORG-A" });
  assert.equal(sentOn(await canUse(LIST, { org_id: "ORG-OTHER" }, canUseOpts("r1"))).org_id, "ORG-A");
  assert.equal(sentOn(await canUse(LIST, { org_id: "ORG-A" }, canUseOpts("r2"))).org_id, "ORG-A");
  assert.equal(t.approvalsAsked.length, 0, "reads never ask a person");
  assert.equal(t.of("permission.decision").length, 1, "only the changed call is recorded");
  const noPin = buildToolSets([live], "ask", { pinOrg: false });
  assert.ok(noPin.allowed.has(LIST) && !noPin.routed.has(LIST));
});
