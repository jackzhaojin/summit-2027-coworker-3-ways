import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "./helpers.js";

const runs = tempDir();
const replays = tempDir();
process.env.ORCH_RUNS_DIR = runs;
const { RunLog, SAFE_ID, listStoredRuns, newRunId, readEvents } = await import("../src/server/runs/run-store.js");

test("append writes one numbered event per line and tells listeners", () => {
  const log = new RunLog("run-store-a");
  const seen: number[] = [];
  const off = log.subscribe((e) => seen.push(e.seq));
  log.append({ type: "log", level: "info", message: "one" });
  off();
  log.append({ type: "log", level: "info", message: "two" });
  const lines = readFileSync(log.file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((e) => [e.seq, e.v, e.runId, e.message]), [
    [0, 1, "run-store-a", "one"],
    [1, 1, "run-store-a", "two"],
  ]);
  assert.ok(!Number.isNaN(Date.parse(lines[0].ts)));
  assert.deepEqual(seen, [0]);
  if (process.platform !== "win32") assert.equal(statSync(log.file).mode & 0o777, 0o600);
});

test("volatile and ingested events stay in memory; ingest only takes the next seq", () => {
  const log = new RunLog("run-store-b");
  log.append({ type: "log", level: "info", message: "on disk" });
  log.appendVolatile({ type: "log", level: "warn", message: "memory only" });
  assert.equal(log.events.length, 2);
  assert.equal(readFileSync(log.file, "utf8").trim().split("\n").length, 1);
  const other = new RunLog("run-store-c", { dir: tempDir() });
  other.ingest({ ...log.events[1]!, seq: 5, runId: "run-store-c" });
  assert.equal(other.events.length, 0, "out of order is ignored");
  other.ingest({ ...log.events[0]!, seq: 0, runId: "run-store-c" });
  assert.equal(other.events.length, 1);
});

test("a torn last line is skipped", () => {
  const log = new RunLog("run-store-d");
  log.append({ type: "log", level: "info", message: "ok" });
  appendFileSync(log.file, '{"type":"log","lev');
  assert.equal(readEvents(log.file).length, 1);
});

test("run ids can never be paths", () => {
  for (const bad of ["../x", "a/b", "a\\b", "", "..", "x".repeat(90), "-starts-with-dash"]) assert.equal(SAFE_ID.test(bad), false, bad);
  assert.throws(() => new RunLog("../../etc/passwd"), /Bad run id/);
  assert.ok(SAFE_ID.test(newRunId()));
  assert.match(newRunId(new Date(2026, 11, 5, 9, 8, 7)), /^run-20261205-090807-[0-9a-f]{4}$/);
});

test("stored runs: logs and fixtures are listed, other files ignored", () => {
  writeFileSync(join(replays, "replay-x.jsonl"), "");
  writeFileSync(join(replays, "notes.txt"), "");
  writeFileSync(join(replays, "bad name.jsonl"), "");
  const list = listStoredRuns({ runs, replays });
  const ids = list.map((s) => `${s.runId}:${s.fixture}`).sort();
  assert.ok(ids.includes("replay-x:true"));
  assert.ok(ids.includes("run-store-a:false"));
  assert.ok(!ids.some((i) => i.startsWith("bad")));
  assert.ok(list.every((s) => existsSync(s.file) && s.mtimeMs > 0));
});
