import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { GlobalFeedMessage, RunEvent, RunRequest } from "../src/shared/events.js";
import type { AppConfig } from "../src/server/config.js";
import type { Runner } from "../src/server/runs/run-manager.js";
import { asEvents, tempDir } from "./helpers.js";

const runs = tempDir();
const replays = tempDir();
process.env.ORCH_RUNS_DIR = runs;
const { RunManager } = await import("../src/server/runs/run-manager.js");

const config = (): AppConfig => ({ values: {}, coworkerMode: "mock", aem: false, port: 4280, host: "127.0.0.1", redactTerms: [], mockLatency: 1, allowedHosts: [] });
const request: RunRequest = { goal: "Test goal", trigger: { kind: "manual" }, coworker: "mock", coworkerActions: "allow" };
const until = async (cond: () => boolean, ms = 3000) => {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("timed out waiting");
    await new Promise((r) => setTimeout(r, 5));
  }
};

/** A runner that asks the person once, then asks for an approval, then finishes. */
const scripted: Runner = async ({ request: r, ctx, abort }) => {
  ctx.emit({ type: "run.started", request: r, app: { name: "t", version: "0" }, environment: {} });
  ctx.emit({ type: "run.status", status: "running" });
  const a = await ctx.people.ask({ runId: ctx.runId, requestId: "ask-1", question: "Which?" }, abort.signal);
  ctx.emit({ type: "human.response", requestId: "ask-1", answer: a.answer, by: a.by });
  if (abort.signal.aborted) {
    ctx.emit({ type: "run.finished", status: "stopped", ok: false, durationMs: 1 });
    return "stopped";
  }
  const d = await ctx.people.approve({ runId: ctx.runId, requestId: "perm-1", tool: "ask_aep_agent", input: {} }, abort.signal);
  ctx.emit({ type: "permission.decision", requestId: "perm-1", tool: "ask_aep_agent", decision: d.decision, by: d.by });
  ctx.emit({ type: "run.finished", status: "completed", ok: true, durationMs: 1 });
  return "completed";
};

test("one run at a time; a person's answer and approval reach the runner", async () => {
  const m = new RunManager({ runner: scripted, config, dirs: { runs, replays } });
  const feed: GlobalFeedMessage[] = [];
  m.subscribeFeed((x) => feed.push(x));
  const id = m.start(request);
  assert.throws(() => m.start(request), (e: Error & { status?: number }) => e.status === 409);
  await until(() => m.pendingIds(id).includes("ask-1"));
  assert.equal(m.list()[0]!.waitingOnHuman, false, "the summary reads events; the question event is the runner's job");
  assert.equal(m.answer(id, "nope", "x"), false);
  assert.equal(m.answer("run-other", "ask-1", "x"), false);
  assert.equal(m.decide(id, "ask-1", "allow"), false, "a question is not an approval");
  assert.equal(m.answer(id, "ask-1", "Lapsed runners"), true);
  await until(() => m.pendingIds(id).includes("perm-1"));
  assert.equal(m.decide(id, "perm-1", "allow"), true);
  await until(() => m.activeRunId === undefined);
  const events = m.get(id)!.events;
  assert.equal(events.find((e) => e.type === "human.response")!.type === "human.response" && (events.find((e) => e.type === "human.response") as Extract<RunEvent, { type: "human.response" }>).answer, "Lapsed runners");
  assert.equal(m.get(id)!.summary.status, "completed");
  assert.ok(feed.some((f) => f.type === "run.summary" && f.summary.status === "completed"));
  // The file on disk has every event.
  assert.equal(readFileSync(join(runs, `${id}.jsonl`), "utf8").trim().split("\n").length, events.length);
});

test("stop releases a waiting question and ends the run; a second stop is refused", async () => {
  const m = new RunManager({ runner: scripted, config, dirs: { runs, replays } });
  const id = m.start(request);
  await until(() => m.pendingIds(id).length > 0);
  assert.equal(m.stop(id), true);
  await until(() => m.activeRunId === undefined);
  const r = m.get(id)!;
  assert.equal(r.summary.status, "stopped");
  assert.ok(r.events.some((e) => e.type === "human.response" && e.by === "stopped"));
  assert.equal(m.stop(id), false);
  assert.equal(m.pendingIds().length, 0);
});

test("nobody answers: questions and approvals time out", async () => {
  const m = new RunManager({ runner: scripted, config, dirs: { runs, replays }, personTimeoutMs: 20 });
  const id = m.start(request);
  await until(() => m.activeRunId === undefined);
  const events = m.get(id)!.events;
  assert.ok(events.some((e) => e.type === "human.response" && e.by === "timeout"));
  assert.ok(events.some((e) => e.type === "permission.decision" && e.decision === "deny" && e.by === "timeout"));
});

test("a runner that throws still ends the run, as failed", async () => {
  const m = new RunManager({
    runner: async () => {
      throw new Error("boom");
    },
    config,
    dirs: { runs, replays },
  });
  const id = m.start(request);
  await until(() => m.activeRunId === undefined);
  const f = m.get(id)!.events.find((e) => e.type === "run.finished");
  assert.ok(f && f.type === "run.finished" && f.status === "failed" && f.error === "boom");
});

test("logs from another process: old unfinished ones show as interrupted, without touching the file", () => {
  const dir = tempDir();
  const file = join(dir, "run-old-0001.jsonl");
  const started = asEvents([{ type: "run.started", request, app: { name: "t", version: "0" }, environment: {} }], "run-old-0001");
  writeFileSync(file, started.map((e) => JSON.stringify(e)).join("\n") + "\n");
  const old = (Date.now() - 60 * 60_000) / 1000;
  utimesSync(file, old, old);
  const before = readFileSync(file, "utf8");
  const m = new RunManager({ runner: scripted, config, dirs: { runs: dir, replays: tempDir() }, staleMs: 60_000 });
  m.scan();
  const r = m.get("run-old-0001")!;
  assert.equal(r.summary.status, "interrupted");
  assert.equal(r.external, false);
  assert.equal(readFileSync(file, "utf8"), before, "the file is not modified");
});

test("logs from another process: a live one is followed as it grows, then released when it finishes", () => {
  const dir = tempDir();
  const file = join(dir, "run-cli-0001.jsonl");
  const ev = asEvents(
    [
      { type: "run.started", request, app: { name: "t", version: "0" }, environment: {} },
      { type: "run.status", status: "running" },
      { type: "run.finished", status: "completed", ok: true, durationMs: 5 },
    ],
    "run-cli-0001",
  );
  writeFileSync(file, JSON.stringify(ev[0]) + "\n");
  const m = new RunManager({ runner: scripted, config, dirs: { runs: dir, replays: tempDir() }, staleMs: 60_000 });
  m.scan();
  assert.equal(m.get("run-cli-0001")!.external, true);
  assert.equal(m.list()[0]!.external, true);
  assert.equal(m.stop("run-cli-0001"), false, "a run owned by another process cannot be stopped here");
  const seen: string[] = [];
  m.subscribe("run-cli-0001", (e) => seen.push(e.type));
  appendFileSync(file, JSON.stringify(ev[1]) + "\n" + JSON.stringify(ev[2]) + "\n");
  m.poll();
  assert.deepEqual(seen, ["run.status", "run.finished"]);
  assert.equal(m.get("run-cli-0001")!.summary.status, "completed");
  assert.equal(m.get("run-cli-0001")!.external, false);
});

test("logs from another process: a followed log that goes quiet becomes interrupted", () => {
  const dir = tempDir();
  const file = join(dir, "run-cli-0002.jsonl");
  writeFileSync(file, JSON.stringify(asEvents([{ type: "run.started", request, app: { name: "t", version: "0" }, environment: {} }], "run-cli-0002")[0]) + "\n");
  const m = new RunManager({ runner: scripted, config, dirs: { runs: dir, replays: tempDir() }, staleMs: 1000 });
  m.scan();
  assert.equal(m.get("run-cli-0002")!.external, true);
  m.poll(Date.now() + 5000);
  assert.equal(m.get("run-cli-0002")!.summary.status, "interrupted");
});

test("fixtures are listed as recorded runs and never followed or interrupted", () => {
  const rep = tempDir();
  const ev = asEvents([{ type: "run.started", request, app: { name: "t", version: "0" }, environment: {} }], "replay-half");
  writeFileSync(join(rep, "replay-half.jsonl"), JSON.stringify(ev[0]) + "\n");
  const m = new RunManager({ runner: scripted, config, dirs: { runs: tempDir(), replays: rep }, staleMs: 0 });
  m.scan(Date.now() + 10_000);
  const r = m.get("replay-half")!;
  assert.equal(r.fixture, true);
  assert.equal(r.external, false);
  assert.notEqual(r.summary.status, "interrupted");
});

test("a run that ends while a question is open releases it; no late events land after the end", async () => {
  const m = new RunManager({
    runner: async ({ request: r, ctx, abort }) => {
      ctx.emit({ type: "run.started", request: r, app: { name: "t", version: "0" }, environment: {} });
      // Ask without waiting (as a crashed SDK would leave it), then end.
      void ctx.people.ask({ runId: ctx.runId, requestId: "ask-x", question: "?" }, abort.signal).then((a) => ctx.emit({ type: "human.response", requestId: "ask-x", answer: a.answer, by: a.by }));
      ctx.emit({ type: "run.finished", status: "failed", ok: false, durationMs: 1, error: "SDK exited" });
      return "failed";
    },
    config,
    dirs: { runs, replays },
    personTimeoutMs: 30,
  });
  const id = m.start(request);
  await until(() => m.activeRunId === undefined);
  await new Promise((r) => setTimeout(r, 80)); // past the person timeout
  assert.equal(m.pendingIds().length, 0);
  const events = m.get(id)!.events;
  assert.equal(events[events.length - 1]!.type, "run.finished");
});
