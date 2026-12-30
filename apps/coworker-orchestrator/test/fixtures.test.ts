import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { RunEvent } from "../src/shared/events.js";
import { checkRun } from "../src/shared/check.js";
import { askToolOf, coworkerTurns, reduceRun, summarize } from "../src/shared/reduce.js";
import { runReport } from "../src/shared/report.js";
import { stageModel } from "../src/shared/stage.js";

const dir = fileURLToPath(new URL("../fixtures/replays/", import.meta.url));
const files = readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
const load = (f: string) => readFileSync(join(dir, f), "utf8").trim().split("\n").map((l) => JSON.parse(l) as RunEvent);

test("there are recorded runs to replay", () => {
  assert.ok(files.length >= 2);
});

for (const f of files) {
  test(`${f}: a public mock run that keeps every rule`, () => {
    const events = load(f);
    const text = readFileSync(join(dir, f), "utf8");
    const runId = f.replace(/\.jsonl$/, "");
    assert.ok(events.every((e) => e.runId === runId), "run id matches the file name");
    const started = events[0]!;
    assert.equal(started.type, "run.started");
    assert.equal(started.type === "run.started" && started.request.coworker, "mock", "fixtures are mock runs only");
    const r = checkRun(events);
    assert.equal(r.errors, 0, JSON.stringify(r.rules.flatMap((x) => x.findings)));
    // No real-looking instance data or local details.
    assert.doesNotMatch(text, /[0-9A-F]{24}@AdobeOrg/);
    assert.doesNotMatch(text, /\/Users\/|\/home\/|[A-Z]:\\\\/);
    assert.doesNotMatch(text, /sk-ant-|Bearer [A-Za-z0-9]/);
    assert.doesNotMatch(text, /[\u2013\u2014]/, "no en or em dashes");
    const v = reduceRun(runId, events);
    assert.equal(summarize(v).status, "completed");
    assert.ok(v.outcome, "has an outcome");
    assert.ok(coworkerTurns(v).length >= 1, "talks to Coworker");
    assert.ok(coworkerTurns(v).every((c) => c.coworker?.mock === true));
    assert.match(runReport(v), /## Coworker/);
    // It is drawn under the name of the ask tool that is in the recording, old or new.
    const used = coworkerTurns(v)[0]!.tool;
    assert.equal(askToolOf(v), used);
    assert.ok(runReport(v).includes(`### ${used}: `));
    assert.equal(stageModel(v, undefined).calls.length, coworkerTurns(v).length, "the stage draws every Coworker call");
  });
}

test("the recordings include one from before the rename, so the old name keeps being drawn", () => {
  assert.ok(files.some((f) => askToolOf(reduceRun(f, load(f))) === "ask_aep_agent"));
});

test("the audience fixture shows an approval and a relayed plan approval", () => {
  const v = reduceRun("replay-create-audience", load("replay-create-audience.jsonl"));
  const turns = coworkerTurns(v);
  assert.equal(turns[0]!.coworker?.turn.status, "input_required");
  assert.equal(turns[0]!.coworker?.turn.suspend?.kind, "plan_approval");
  assert.equal(turns[1]!.coworker?.relayed, true);
  // Recorded from the terminal with --approve and --answer, so both are labeled as scripted.
  const decisions = Object.values(v.permissions).map((p) => p.decision);
  assert.ok(decisions.some((d) => d?.decision === "allow" && d.by === "script"));
  assert.ok(!decisions.some((d) => d?.by === "human"), "a scripted approval is never labeled as a person's");
  assert.ok(Object.values(v.humans).some((h) => h.request.kind === "coworker_relay" && h.response?.answer === "approve" && h.response.by === "script"));
});

test("the brief fixture shows Coworker's question relayed word for word", () => {
  const events = load("replay-campaign-brief.jsonl");
  const v = reduceRun("replay-campaign-brief", events);
  const turns = coworkerTurns(v);
  const asked = turns.find((t) => t.coworker?.turn.status === "input_required");
  assert.equal(asked?.coworker?.turn.suspend?.kind, "user_question");
  const relayed = turns.find((t) => t.coworker?.relayed);
  const relay = Object.values(v.humans).find((h) => h.request.kind === "coworker_relay");
  assert.ok(relayed && relay?.response);
  assert.equal(relayed.coworker?.message, relay.response.answer, "the reply went to Coworker unchanged");
  assert.equal(v.outcome?.status, "done");
});

test("the collection fixture: Coworker's plan is the only approval, and a plain Approve runs it", () => {
  const v = reduceRun("replay-assets-collection", load("replay-assets-collection.jsonl"));
  const turns = coworkerTurns(v);
  assert.equal(turns[0]!.coworker?.turn.suspend?.kind, "plan_approval");
  assert.match(String(turns[0]!.coworker?.turn.suspend?.plan_content), /Trail Season spring review \(Coworker demo\)/);
  // The agent asked the person nothing of its own: the only ask is the relay of Coworker's plan.
  const asks = Object.values(v.humans);
  assert.deepEqual(asks.map((h) => h.request.kind), ["coworker_relay"]);
  assert.equal(asks[0]!.response?.answer, "Approve.");
  assert.equal(asks[0]!.response?.by, "script");
  assert.equal(turns[1]!.coworker?.relayed, true);
  assert.equal(turns[1]!.coworker?.message, "Approve.");
  assert.match(turns[1]!.coworker?.turn.response ?? "", /Collection created/);
  assert.equal(v.outcome?.status, "done");
});
