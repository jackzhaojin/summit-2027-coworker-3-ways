/**
 * The live Coworker contract, called directly (no Claude): what the mock and
 * src/shared/coworker.ts assume, checked against Adobe's server. Creates 1 Coworker conversation
 * (two turns). Opt-in: COWORKER_LIVE_TESTS=1.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MOCK_INPUTS, MOCK_TOOLS } from "../src/server/coworker/mock.js";
import { isRecord, parseCoworkerTurn, resolvedAxesFrom, splitNotes, toolResultText } from "../src/shared/coworker.js";
import { liveSession, skip } from "./live.js";

if (!skip) console.log("Live contract tests: 1 Coworker conversation (2 turns) will be created in your Adobe account.");

test("tools/list: the mock has the live tools, annotations and input fields", { skip }, async () => {
  const { session } = await liveSession();
  const live = (await session.listTools()) as unknown as Array<Record<string, unknown>>;
  assert.deepEqual(live.map((t) => t.name).sort(), MOCK_TOOLS.map((t) => t.name).sort());
  for (const t of live) {
    const mock = MOCK_TOOLS.find((m) => m.name === t.name)!;
    assert.deepEqual(t.annotations, mock.annotations, `${String(t.name)} annotations`);
    const props = isRecord(t.inputSchema) && isRecord(t.inputSchema.properties) ? Object.keys(t.inputSchema.properties).sort() : [];
    assert.deepEqual(props, Object.keys((MOCK_INPUTS as Record<string, object>)[String(t.name)]!).sort(), `${String(t.name)} input fields`);
  }
  const ask = live.find((t) => t.name === "ask_aep_agent")!;
  const out = isRecord(ask.outputSchema) && isRecord(ask.outputSchema.properties) ? Object.keys(ask.outputSchema.properties) : [];
  for (const k of ["status", "episode_id", "turn_id", "response", "artifacts", "coworker_url", "suspend"]) assert.ok(out.includes(k), `outputSchema has ${k}`);
});

test("lookups: the pinned org is one of the user's orgs, and the replies keep their keys", { skip }, async () => {
  const { session, orgId } = await liveSession();
  const orgs = JSON.parse(toolResultText((await session.callTool("core_list_orgs", {}))?.content)) as { orgs: Array<{ orgId: string }> };
  assert.ok(orgs.orgs.some((o) => o.orgId === orgId), "COWORKER_ORG_ID is in core_list_orgs");
  for (const [tool, key] of [
    ["core_list_sandboxes", "sandboxes"],
    ["core_list_workfront_instances", "workfrontInstances"],
    ["core_list_dataviews", "dataviews"],
  ] as const) {
    const r = JSON.parse(toolResultText((await session.callTool(tool, { org_id: orgId }))?.content)) as Record<string, unknown>;
    assert.ok(Array.isArray(r[key]), `${tool} returns a ${key} list`);
  }
});

test("ask_aep_agent: one read-only turn, then a follow-up in the same conversation", { skip, timeout: 6 * 60_000 }, async () => {
  const { session, orgId } = await liveSession();
  const first = await session.callTool("ask_aep_agent", { message: "In two or three sentences: what can you help a campaign team with in this organization?", org_id: orgId });
  assert.notEqual(first?.isError, true, toolResultText(first?.content).slice(0, 500));
  // What the model sees: one text block with these four keys only, never `suspend`.
  assert.equal(first.content.length, 1);
  assert.deepEqual(Object.keys(JSON.parse(first.content[0].text)).sort(), ["episode_id", "response", "status", "turn_id"]);
  const turn = parseCoworkerTurn(first.structuredContent);
  assert.ok(turn, "structuredContent parses as a Coworker turn");
  assert.equal(turn.status, "completed");
  assert.match(String(first.structuredContent.episode_id), /^\d{10,}$/, "episode_id is a string of digits");
  assert.equal(typeof first.structuredContent.episode_id, "string", "episode_id arrives as a string");
  assert.equal(turn.turn_id, null, "turn_id is null unless the turn is suspended");
  assert.match(String(turn.coworker_url), /^https:\/\/experience\.adobe\.com\/coworker\/\d+$/);
  assert.ok((turn.response ?? "").length > 20);
  const axes = resolvedAxesFrom(first._meta);
  assert.equal(axes?.org_id?.value, orgId);
  assert.equal(axes?.org_id?.source, "argument");
  assert.doesNotThrow(() => splitNotes(turn.response));

  const second = await session.callTool("ask_aep_agent", { message: "Thanks. Which one of those would you start with, in one sentence?", org_id: orgId, episode_id: turn.episode_id });
  assert.notEqual(second?.isError, true);
  const next = parseCoworkerTurn(second.structuredContent);
  assert.equal(next?.episode_id, turn.episode_id, "same conversation, same id, digit for digit");
  assert.ok(["completed", "input_required"].includes(String(next?.status)));
});
