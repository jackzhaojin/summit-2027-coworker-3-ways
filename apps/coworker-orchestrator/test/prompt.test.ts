import { test } from "node:test";
import assert from "node:assert/strict";
import { systemPrompt, workItemPrompt } from "../src/server/engine/prompt.js";

test("the system prompt follows the run's Coworker policy", () => {
  assert.match(systemPrompt({ coworkerMode: "mock", actions: "allow", aem: false }), /ask_coworker is allowed for this run/);
  assert.match(systemPrompt({ coworkerMode: "live", actions: "ask", aem: false }), /needs a person's approval/);
  assert.match(systemPrompt({ coworkerMode: "live", actions: "off", aem: false }), /ask_coworker is NOT allowed/);
});

test("the prompt names only the ask tool the run can call", () => {
  for (const actions of ["off", "ask", "allow"] as const) {
    const p = systemPrompt({ coworkerMode: "live", actions, aem: false });
    assert.match(p, /as the message to ask_coworker with the same episode_id/);
    assert.doesNotMatch(p, /ask_aep_agent|ASK_TOOL/);
  }
});

test("the org: pinned, single mock org, or ask", () => {
  assert.match(systemPrompt({ coworkerMode: "live", actions: "allow", orgId: "ORG-1", aem: false }), /pass org_id "ORG-1" on every Coworker call/);
  assert.match(systemPrompt({ coworkerMode: "mock", actions: "allow", aem: false }), /one org/);
  assert.match(systemPrompt({ coworkerMode: "live", actions: "allow", aem: false }), /No org is pinned/);
});

test("the prompt states the idea, the story tools, the relay rule and the writing rule", () => {
  const p = systemPrompt({ coworkerMode: "mock", actions: "allow", aem: true });
  for (const re of [/semantic memory/, /procedural memory/, /mcp__story__set_plan/, /mcp__story__update_step/, /mcp__story__note_learning/, /mcp__story__finish/, /input_required/, /Never call get_suspend_resolution/, /no em dashes/, /mcp__aem__/]) {
    assert.match(p, re);
  }
  assert.doesNotMatch(systemPrompt({ coworkerMode: "mock", actions: "allow", aem: false }), /mcp__aem__/);
  assert.doesNotMatch(p, /[\u2013\u2014]/);
});

test("changes in Adobe: Coworker's own plan is the approval, never the agent's question", () => {
  const p = systemPrompt({ coworkerMode: "live", actions: "ask", aem: true });
  assert.match(p, /show its plan first and wait for approval/);
  assert.match(p, /Never ask the person to approve a change yourself/);
  assert.match(p, /Never tell Coworker that a change is already approved/);
  assert.match(p, /check it yourself with these tools/);
});

test("the work item prompt carries the goal, details and source", () => {
  const p = workItemPrompt({ goal: "Do X", context: "  Because Y  ", trigger: { kind: "webhook", source: "webhook:jira", ref: "MKT-1", url: "https://t/1", requester: "Pat" }, coworker: "mock", coworkerActions: "allow" });
  assert.match(p, /Goal: Do X/);
  assert.match(p, /Details:\nBecause Y/);
  assert.match(p, /Source: webhook:jira MKT-1 https:\/\/t\/1, requested by Pat/);
  assert.doesNotMatch(workItemPrompt({ goal: "Z", trigger: { kind: "manual" }, coworker: "mock", coworkerActions: "off" }), /Details/);
});
