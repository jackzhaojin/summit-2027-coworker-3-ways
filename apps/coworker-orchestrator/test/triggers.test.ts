import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { defaultActions, listSamples, parseRunRequest, webhookToRequest } from "../src/server/triggers.js";

test("a generic ticket webhook becomes a run request", () => {
  const payload = JSON.parse(readFileSync(new URL("../fixtures/webhooks/generic-ticket.json", import.meta.url), "utf8"));
  const r = webhookToRequest("tracker", payload, { coworker: "mock" });
  assert.equal(r.goal, payload.title);
  assert.equal(r.context, payload.description);
  assert.deepEqual(r.trigger, { kind: "webhook", source: "webhook:tracker", ref: "MKT-106", url: payload.url, requester: "Campaign operations" });
  assert.equal(r.coworkerActions, "allow"); // mock: nothing reaches Adobe
});

test("a live webhook run never pre-approves ask_aep_agent: a person approves each turn", () => {
  const r = webhookToRequest("tracker", { summary: "Do a thing", reporter: { displayName: "Pat" } }, { coworker: "live" });
  assert.equal(r.coworkerActions, "ask");
  assert.equal(r.trigger.requester, "Pat");
  assert.throws(() => webhookToRequest("x", { description: "no title" }, { coworker: "live" }), /title/);
});

test("default actions: mock allows, live CLI and dashboard are off, live webhook asks", () => {
  assert.equal(defaultActions("mock", "manual"), "allow");
  assert.equal(defaultActions("live", "manual"), "off");
  assert.equal(defaultActions("live", "cli"), "off");
  assert.equal(defaultActions("live", "webhook"), "ask");
});

test("parseRunRequest validates and defaults", () => {
  const r = parseRunRequest({ goal: "  Find assets  ", coworker: "live", coworkerActions: "allow", maxTurns: 500 }, { coworker: "mock" });
  assert.equal(r.goal, "Find assets");
  assert.equal(r.coworker, "live");
  assert.equal(r.coworkerActions, "allow");
  assert.equal(r.maxTurns, undefined); // out of range is ignored
  assert.equal(parseRunRequest({ goal: "x", coworkerActions: "bogus" }, { coworker: "live" }).coworkerActions, "off");
  assert.throws(() => parseRunRequest({ context: "no goal" }, { coworker: "mock" }), /goal/);
});

test("every sample work item has a goal and a ticket ref", () => {
  const samples = listSamples();
  assert.ok(samples.length >= 5);
  for (const s of samples) {
    assert.ok(s.goal.length > 10, s.name);
    assert.ok(s.trigger.ref, s.name);
  }
});
