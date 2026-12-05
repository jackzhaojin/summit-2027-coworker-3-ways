import { test } from "node:test";
import assert from "node:assert/strict";
import { metaFrom, parseCoworkerTurn, resolvedAxesFrom, splitNotes, structuredFrom, suspendKind, toolResultText } from "../src/shared/coworker.js";

// Shaped like the live ask_aep_agent reply seen on 2026-12-04, with made-up content.
const LIVE_LIKE_RESPONSE =
  "I'll gather the org inventory using read-only listing tools.I'll pull the org inventory now.Now calling them with schemas loaded.# Read-only overview\n\nThis is the **Demo** org.\n\n## Sandboxes\n| Name | Type |\n|---|---|\n| prod | production |";

test("splitNotes separates Coworker's run-together working notes from its answer", () => {
  const { notes, answer } = splitNotes(LIVE_LIKE_RESPONSE);
  assert.deepEqual(notes, [
    "I'll gather the org inventory using read-only listing tools.",
    "I'll pull the org inventory now.",
    "Now calling them with schemas loaded.",
  ]);
  assert.ok(answer.startsWith("# Read-only overview"));
  assert.ok(answer.includes("| prod | production |"));
});

test("splitNotes leaves an answer without a heading alone", () => {
  assert.deepEqual(splitNotes("Plain answer. Two sentences."), { notes: [], answer: "Plain answer. Two sentences." });
  assert.deepEqual(splitNotes("# Heading first\n\nBody"), { notes: [], answer: "# Heading first\n\nBody" });
  assert.deepEqual(splitNotes(null), { notes: [], answer: "" });
});

test("splitNotes does not treat a long multi-paragraph preamble as notes", () => {
  const text = "First paragraph.\n\nSecond paragraph.\n# Heading";
  assert.deepEqual(splitNotes(text).notes, []);
});

test("parseCoworkerTurn reads the published output schema", () => {
  const turn = parseCoworkerTurn({ status: "completed", response: "hi", episode_id: 7534, turn_id: null, coworker_url: "https://example.com/x" });
  assert.equal(turn?.status, "completed");
  assert.equal(turn?.episode_id, "7534"); // ids become strings
  assert.equal(turn?.turn_id, null);
  assert.equal(parseCoworkerTurn({ response: "no status" }), undefined);
  assert.equal(parseCoworkerTurn("text"), undefined);
});

test("suspendKind reads suspend.kind and falls back for input_required", () => {
  assert.equal(suspendKind({ status: "input_required", suspend: { kind: "plan_approval" } }), "plan_approval");
  assert.equal(suspendKind({ status: "input_required" }), "unknown");
  assert.equal(suspendKind({ status: "completed" }), undefined);
});

test("structuredFrom prefers structuredContent, else parses JSON text", () => {
  assert.deepEqual(structuredFrom({ structuredContent: { a: 1 }, content: [] }, "ignored"), { a: 1 });
  assert.deepEqual(structuredFrom(undefined, '{"sandboxes":[]}'), { sandboxes: [] });
  assert.equal(structuredFrom(undefined, "not json"), undefined);
});

test("toolResultText handles strings and content blocks", () => {
  assert.equal(toolResultText("x"), "x");
  assert.equal(toolResultText([{ type: "text", text: "a" }, { type: "text", text: "b" }]), "a\nb");
  assert.equal(toolResultText([{ type: "image" }]), "[image]");
  assert.equal(toolResultText(undefined), "");
});

test("resolvedAxesFrom reads the gateway's resolved axes from _meta", () => {
  const meta = metaFrom({ _meta: { "gateway/resolved_axes": { org_id: { value: "x", source: "argument" }, dataview_id: { source: "unresolved" } } } });
  assert.deepEqual(resolvedAxesFrom(meta), { org_id: { value: "x", source: "argument" }, dataview_id: { source: "unresolved" } });
  assert.equal(resolvedAxesFrom(undefined), undefined);
});
