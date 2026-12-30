import { test } from "node:test";
import assert from "node:assert/strict";
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { MAX_TEXT, MessageMapper, createDurationHook } from "../src/server/engine/message-map.js";
import { CallRegistry } from "../src/server/engine/permissions.js";
import { makeCtx } from "./helpers.js";

// Message shapes follow the SDK messages recorded by the POC on 2026-12-04 (content made up).
const sdk = (m: Record<string, unknown>) => m as unknown as SDKMessage;
const init = (servers = [{ name: "coworker", status: "connected" }, { name: "story", status: "connected" }]) =>
  sdk({ type: "system", subtype: "init", model: "claude-sonnet-5-5", claude_code_version: "2.1.337", apiKeySource: "none", permissionMode: "default", tools: ["mcp__coworker__ask_aep_agent"], mcp_servers: servers });
const assistant = (id: string, content: unknown[], usage = { input_tokens: 2, output_tokens: 30, cache_read_input_tokens: 100, cache_creation_input_tokens: 10 }) =>
  sdk({ type: "assistant", message: { id, model: "claude-sonnet-5-5", content, usage }, parent_tool_use_id: null });
const toolUse = (id: string, name: string, input: unknown) => ({ type: "tool_use", id, name, input });
const userResult = (results: Array<{ id: string; content: unknown; is_error?: boolean }>, toolUseResult?: unknown) =>
  sdk({ type: "user", message: { role: "user", content: results.map((r) => ({ type: "tool_result", tool_use_id: r.id, content: r.content, is_error: r.is_error })) }, parent_tool_use_id: null, tool_use_result: toolUseResult });

function setup(live = false) {
  const t = makeCtx();
  const reg = new CallRegistry(t.ctx);
  const mapper = new MessageMapper(t.ctx, reg, { live });
  return { ...t, reg, mapper };
}

test("init becomes sdk.init; a server that did not connect is logged", () => {
  const s = setup();
  s.mapper.handle(init([{ name: "coworker", status: "failed" }, { name: "story", status: "connected" }]));
  const i = s.of("sdk.init")[0]!;
  assert.equal(i.model, "claude-sonnet-5-5");
  assert.equal(i.claudeCodeVersion, "2.1.337");
  assert.deepEqual(i.mcpServers, [
    { name: "coworker", status: "failed" },
    { name: "story", status: "connected" },
  ]);
  assert.match(s.of("log")[0]!.message, /coworker \(failed\)/);
});

test("assistant text, thinking and tool calls; usage counted once per message id", () => {
  const s = setup();
  s.mapper.handle(assistant("msg_1", [{ type: "thinking", thinking: "  plan it  " }, { type: "text", text: " Starting. " }]));
  s.mapper.handle(assistant("msg_1", [toolUse("toolu_1", "mcp__coworker__core_list_orgs", {})]));
  s.mapper.handle(assistant("msg_2", [{ type: "text", text: "   " }]));
  assert.deepEqual(s.of("agent.thinking").map((e) => e.text), ["plan it"]);
  assert.deepEqual(s.of("agent.text").map((e) => e.text), ["Starting."]);
  assert.equal(s.of("tool.call")[0]!.category, "coworker");
  assert.equal(s.of("usage.turn").length, 2);
  assert.equal(s.of("usage.turn")[0]!.usage.cacheReadTokens, 100);
});

test("a live-shaped ask_aep_agent reply becomes a full Coworker turn", () => {
  const s = setup(true);
  s.mapper.handle(assistant("m", [toolUse("t1", "mcp__coworker__ask_aep_agent", { message: "Overview please", org_id: "ORG" })]));
  createDurationHook(s.ctx);
  s.ctx.durations.set("t1", 27_000);
  const structured = {
    status: "completed",
    response: "I'll look.Now listing.# Overview\n\n| a | b |\n|---|---|\n| 1 | 2 |",
    episode_id: "1234567890123456789",
    turn_id: null,
    coworker_url: "https://experience.adobe.com/coworker/1234567890123456789",
  };
  // Live: empty content array in tool_use_result; the model saw the structured content as a string.
  s.mapper.handle(userResult([{ id: "t1", content: JSON.stringify(structured) }], { content: [], structuredContent: structured, _meta: { "gateway/resolved_axes": { org_id: { value: "ORG", source: "argument" } } } }));
  const r = s.of("tool.result")[0]!;
  assert.equal(r.ok, true);
  assert.equal(r.durationMs, 27_000);
  assert.deepEqual(r.structured, structured);
  const t = s.of("coworker.turn")[0]!;
  assert.equal(t.message, "Overview please");
  assert.equal(t.orgId, "ORG");
  assert.equal(t.continuing, false);
  assert.deepEqual(t.notes, ["I'll look.", "Now listing."]);
  assert.ok(t.answer.startsWith("# Overview"));
  assert.equal(t.resolvedAxes?.org_id?.source, "argument");
  assert.equal(t.mock, false);
  assert.equal(s.ctx.lastCoworkerCallId, "t1");
  assert.equal(s.ctx.suspended.size, 0);
});

test("an ask_coworker reply: the answer without the artifact summaries, which are kept, and the org it ran in", () => {
  const s = setup(true);
  s.mapper.handle(assistant("m", [toolUse("t1", "mcp__coworker__ask_coworker", { message: "Draft the brief", org_id: "ORG" })]));
  // The published shape of 2026-12-30, made-up content.
  const structured = {
    status: "completed",
    response: "I'll look.Now drafting.# Brief\n\nReady for review.\n\n**Coworker artifact summaries**\n\n- Campaign brief: spring, email and web",
    episode_id: "7000000000000000001",
    turn_id: null,
    artifacts: [{ type: "brief" }],
    org_id: "ORG",
    suspend: null,
  };
  s.mapper.handle(userResult([{ id: "t1", content: JSON.stringify(structured) }], { structuredContent: structured, _meta: {} }));
  const t = s.of("coworker.turn")[0]!;
  assert.deepEqual(t.notes, ["I'll look.", "Now drafting."]);
  assert.equal(t.answer, "# Brief\n\nReady for review.");
  assert.equal(t.artifactSummaries, "- Campaign brief: spring, email and web");
  assert.equal(t.turn.response, structured.response, "the reply itself is recorded unchanged");
  assert.equal(t.turn.org_id, "ORG");
  assert.equal(t.turn.artifacts?.length, 1);
  assert.equal(s.of("log").length, 0);
});

test("input_required suspends the episode; a completed turn on it clears it", () => {
  const s = setup();
  s.mapper.handle(assistant("m1", [toolUse("t1", "mcp__coworker__ask_aep_agent", { message: "Draft a brief" })]));
  const q = { status: "input_required", response: "Which audience?", episode_id: "ep-1", turn_id: "tu-1", suspend: { kind: "plan_approval" } };
  s.mapper.handle(userResult([{ id: "t1", content: JSON.stringify(q) }], { structuredContent: q }));
  assert.deepEqual(s.ctx.suspended.get("ep-1"), { kind: "plan_approval", prompt: "Which audience?", callId: "t1", axes: {} });
  s.mapper.handle(assistant("m2", [toolUse("t2", "mcp__coworker__ask_aep_agent", { message: "approve", episode_id: "ep-1" })]));
  s.ctx.sentInputs.set("t2", { message: "approve", episode_id: "ep-1" });
  s.reg.relayCalls.set("t2", "ep-1");
  s.ctx.relayInFlight.set("ep-1", "t2");
  s.ctx.relayReplies.set("ep-1", "approve");
  const done = { status: "completed", response: "Done.", episode_id: "ep-1" };
  s.mapper.handle(userResult([{ id: "t2", content: JSON.stringify(done) }], { structuredContent: done }));
  assert.equal(s.ctx.suspended.size, 0);
  assert.equal(s.ctx.relayInFlight.size, 0);
  assert.equal(s.ctx.relayReplies.size, 0);
  const t2 = s.of("coworker.turn")[1]!;
  assert.equal(t2.continuing, true);
  assert.equal(t2.relayed, true);
});

test("a live-shaped question: the person's prompt holds the questions, the agent's line is split off", () => {
  // Shaped like a live user_question (2026-12-05), made-up wording: the text the model sees has
  // four keys and no questions; the questions are only in structuredContent.suspend.
  const s = setup(true);
  s.mapper.handle(assistant("m1", [toolUse("t1", "mcp__coworker__ask_aep_agent", { message: "Draft the campaign brief", org_id: "o" })]));
  const response = "Paused, waiting for the user. Do not answer for them.\n\nI'll look first.Let me ask you a couple of things.";
  const structured = {
    status: "input_required",
    response,
    episode_id: "7000000000000000001",
    turn_id: "7000000000000000002",
    coworker_url: "https://experience.adobe.com/coworker/7000000000000000001",
    suspend: {
      kind: "user_question",
      episode_id: "7000000000000000001",
      turn_id: "7000000000000000002",
      title: "Question",
      tool_call_id: "tooluse_x",
      context: "I need two anchors.",
      questions: [
        { id: "1", question: "Which audience?", header: "Audience", options: null, multi_select: false, required: true, group: null },
        { id: "2", question: "Which channels?", header: "Channels", options: [{ label: "Email", description: "" }], multi_select: true, required: true, group: null },
      ],
    },
  };
  const text = JSON.stringify({ status: structured.status, response, episode_id: structured.episode_id, turn_id: structured.turn_id }, null, 2);
  s.mapper.handle(userResult([{ id: "t1", content: [{ type: "text", text }] }], { structuredContent: structured, _meta: {} }));
  const turn = s.of("coworker.turn")[0]!;
  assert.equal(turn.notice, "Paused, waiting for the user. Do not answer for them.");
  assert.deepEqual(turn.notes, ["I'll look first."]);
  const waiting = s.ctx.suspended.get("7000000000000000001")!;
  assert.equal(waiting.kind, "user_question");
  assert.equal(waiting.prompt, "I need two anchors.\n\n1. **Audience:** Which audience?\n2. **Channels:** Which channels?\n   Options (pick one or more): Email");
});

test("a relayed reply that fails keeps the episode suspended, with the same reply, and frees the slot", () => {
  const s = setup();
  s.ctx.suspended.set("ep-1", { kind: "user_question", prompt: "Which?", callId: "t0" });
  s.ctx.relayReplies.set("ep-1", "Lapsed runners");
  s.mapper.handle(assistant("m", [toolUse("t1", "mcp__coworker__ask_aep_agent", { message: "Lapsed runners", episode_id: "ep-1" })]));
  s.reg.relayCalls.set("t1", "ep-1");
  s.ctx.relayInFlight.set("ep-1", "t1");
  s.mapper.handle(userResult([{ id: "t1", content: "MCP error -32001: Request timed out", is_error: true }]));
  assert.ok(s.ctx.suspended.has("ep-1"), "still waiting for the end user");
  assert.equal(s.ctx.relayReplies.get("ep-1"), "Lapsed runners", "the same words can be retried");
  assert.equal(s.ctx.relayInFlight.size, 0);
  assert.equal(s.of("coworker.turn").length, 0);
});

test("a relayed reply answered with another question stores the new prompt, its context, and clears the old reply", () => {
  const s = setup();
  s.ctx.suspended.set("ep-1", { kind: "user_question", prompt: "Which audience?", callId: "t0" });
  s.ctx.relayReplies.set("ep-1", "Lapsed runners");
  s.mapper.handle(assistant("m", [toolUse("t1", "mcp__coworker__ask_aep_agent", { message: "Lapsed runners", episode_id: "ep-1" })]));
  s.ctx.sentInputs.set("t1", { message: "Lapsed runners", episode_id: "ep-1", org_id: "ORG", sandbox_name: "prod" });
  s.reg.relayCalls.set("t1", "ep-1");
  s.ctx.relayInFlight.set("ep-1", "t1");
  const q = { status: "input_required", response: "Which channel?", episode_id: "ep-1", suspend: { kind: "user_question" } };
  s.mapper.handle(userResult([{ id: "t1", content: JSON.stringify(q) }], { structuredContent: q }));
  assert.deepEqual(s.ctx.suspended.get("ep-1"), { kind: "user_question", prompt: "Which channel?", callId: "t1", axes: { org_id: "ORG", sandbox_name: "prod" } });
  assert.equal(s.ctx.relayReplies.has("ep-1"), false, "the next answer must come from the person again");
  assert.equal(s.ctx.relayInFlight.size, 0);
});

test("the turn records what was actually sent, not what the model wrote", () => {
  const s = setup();
  s.mapper.handle(assistant("m", [toolUse("t1", "mcp__coworker__ask_aep_agent", { message: "agent wording", episode_id: "ep" })]));
  s.ctx.sentInputs.set("t1", { message: "person's words", episode_id: "ep" });
  const done = { status: "completed", response: "ok", episode_id: "ep" };
  s.mapper.handle(userResult([{ id: "t1", content: JSON.stringify(done) }], { structuredContent: done }));
  assert.equal(s.of("coworker.turn")[0]!.message, "person's words");
});

test("lookups parse JSON text; denied calls and errors make no Coworker turn", () => {
  const s = setup();
  s.mapper.handle(assistant("m", [toolUse("t1", "mcp__coworker__core_list_sandboxes", {}), toolUse("t2", "mcp__coworker__ask_aep_agent", { message: "x" }), toolUse("t3", "mcp__coworker__ask_aep_agent", { message: "y" })]));
  s.mapper.handle(userResult([{ id: "t1", content: [{ type: "text", text: '{"sandboxes":[]}' }] }]));
  assert.deepEqual(s.of("tool.result")[0]!.structured, { sandboxes: [] });
  assert.equal(s.ctx.lastCoworkerCallId, "t1");
  s.ctx.deniedCalls.add("t2");
  s.mapper.handle(userResult([{ id: "t2", content: "Permission denied", is_error: true }]));
  s.mapper.handle(userResult([{ id: "t3", content: "upstream error", is_error: true }]));
  assert.equal(s.of("tool.result")[1]!.denied, true);
  assert.equal(s.of("tool.result")[2]!.ok, false);
  assert.equal(s.of("coworker.turn").length, 0);
});

test("several results in one message do not borrow one tool_use_result", () => {
  const s = setup();
  s.mapper.handle(assistant("m", [toolUse("a", "mcp__coworker__core_list_orgs", {}), toolUse("b", "mcp__coworker__core_list_sandboxes", {})]));
  s.mapper.handle(userResult([{ id: "a", content: '{"orgs":[]}' }, { id: "b", content: '{"sandboxes":[1]}' }], { structuredContent: { wrong: true } }));
  assert.deepEqual(s.of("tool.result").map((r) => r.structured), [{ orgs: [] }, { sandboxes: [1] }]);
});

test("a reply that does not match Coworker's schema is logged, not shown as a turn", () => {
  const s = setup();
  s.mapper.handle(assistant("m", [toolUse("t1", "mcp__coworker__ask_aep_agent", { message: "x" })]));
  s.mapper.handle(userResult([{ id: "t1", content: "plain text reply" }]));
  assert.equal(s.of("coworker.turn").length, 0);
  assert.match(s.of("log")[0]!.message, /did not match the published output schema/);
});

test("long results are cut for the log but keep their full length", () => {
  const s = setup();
  s.mapper.handle(assistant("m", [toolUse("t1", "mcp__aem__read-api", {})]));
  const big = "x".repeat(MAX_TEXT + 500);
  s.mapper.handle(userResult([{ id: "t1", content: big }]));
  const r = s.of("tool.result")[0]!;
  assert.equal(r.textChars, MAX_TEXT + 500);
  assert.ok(r.text.length < MAX_TEXT + 100);
  assert.match(r.text, /500 more characters/);
});

test("progress ticks are throttled to every 2 seconds; the result message is kept", () => {
  const s = setup();
  for (const sec of [1, 2.5, 3, 4, 5]) s.mapper.handle(sdk({ type: "tool_progress", tool_use_id: "t1", tool_name: "x", parent_tool_use_id: null, elapsed_time_seconds: sec }));
  assert.deepEqual(s.of("tool.progress").map((p) => p.elapsedSec), [3, 5]);
  s.mapper.handle(sdk({ type: "result", subtype: "success", is_error: false, result: "done", num_turns: 3, total_cost_usd: 0.01, duration_api_ms: 900, usage: {}, permission_denials: [] }));
  assert.equal(s.mapper.result?.subtype, "success");
});

test("the duration hook records execution time by tool_use_id", async () => {
  const s = setup();
  const hook = createDurationHook(s.ctx);
  await hook({ hook_event_name: "PostToolUse", tool_use_id: "t9", duration_ms: 1234, tool_name: "x", tool_input: {}, tool_response: {}, session_id: "", transcript_path: "", cwd: "" } as never, "t9", { signal: new AbortController().signal });
  assert.equal(s.ctx.durations.get("t9"), 1234);
});

test("every event is scrubbed of known secrets before it is recorded", () => {
  const s = setup();
  s.ctx.addSecrets(["SECRET-VALUE-1234567890"]);
  s.mapper.handle(assistant("m", [{ type: "text", text: "the token is SECRET-VALUE-1234567890 ok" }]));
  assert.equal(s.of("agent.text")[0]!.text, "the token is <secret-redacted> ok");
});
