import assert from "node:assert/strict";
import test from "node:test";
import { launchWhen } from "../src/shared/stage.js";

test("a launch reads right before, on and after its day", () => {
  assert.deepEqual([7, 1, 0, -1, -18].map(launchWhen), ["in 7 days", "in 1 day", "today", "1 day ago", "18 days ago"]);
});
