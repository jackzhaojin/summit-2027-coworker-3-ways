import { test } from "node:test";
import assert from "node:assert/strict";
import { episodeKey } from "../src/server/engine/context.js";
import { makeCtx } from "./helpers.js";

test("nothing is recorded after run.finished", () => {
  const t = makeCtx();
  t.ctx.emit({ type: "log", level: "info", message: "before" });
  t.ctx.emit({ type: "run.finished", status: "stopped", ok: false, durationMs: 1 });
  t.ctx.emit({ type: "run.status", status: "running" });
  t.ctx.emit({ type: "permission.decision", tool: "x", decision: "deny", by: "timeout" });
  assert.deepEqual(
    t.bodies.map((b) => b.type),
    ["log", "run.finished"],
  );
});

test("waiting on a person brackets the wait with statuses, once for overlapping waits", async () => {
  const t = makeCtx();
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const a = t.ctx.waitOnPerson("one", () => gate);
  const b = t.ctx.waitOnPerson("two", () => gate);
  release();
  await Promise.all([a, b]);
  assert.deepEqual(
    t.of("run.status").map((s) => s.status),
    ["waiting", "running"],
  );
});

test("episode ids compare as strings; empty means none", () => {
  assert.equal(episodeKey(7534), "7534");
  assert.equal(episodeKey(" ep "), "ep");
  assert.equal(episodeKey(""), undefined);
  assert.equal(episodeKey(null), undefined);
  assert.equal(episodeKey(undefined), undefined);
});
