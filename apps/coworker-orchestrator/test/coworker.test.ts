import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ASK_TOOL,
  composeReply,
  isAskTool,
  LEGACY_ASK_TOOL,
  metaFrom,
  parseCoworkerTurn,
  quickReplies,
  relayPrompt,
  resolvedAxesFrom,
  splitArtifactSummaries,
  splitHostNotice,
  splitNotes,
  structuredFrom,
  suspendKind,
  suspendQuestions,
  toolResultText,
} from "../src/shared/coworker.js";

test("both names of the ask tool are read as a Coworker turn, and nothing else is", () => {
  assert.deepEqual([ASK_TOOL, LEGACY_ASK_TOOL], ["ask_coworker", "ask_aep_agent"]);
  assert.ok(isAskTool("ask_coworker") && isAskTool("ask_aep_agent"));
  for (const n of ["get_suspend_resolution", "core_list_orgs", "ask_human", "ask_coworker_2", "", undefined, null]) assert.equal(isAskTool(n), false, String(n));
});

test("artifact summaries are split off after the answer, on their own line only", () => {
  const response = "Checked it.Here is the brief.\n\n# Brief\n\nBody.\n\n**Coworker artifact summaries**\n\n- Brief: spring\n- Dashboard: 3 KPIs\n";
  assert.deepEqual(splitArtifactSummaries(response), { text: "Checked it.Here is the brief.\n\n# Brief\n\nBody.", artifactSummaries: "- Brief: spring\n- Dashboard: 3 KPIs" });
  assert.deepEqual(splitNotes(response), { notes: ["Checked it."], answer: "Here is the brief.\n\n# Brief\n\nBody.", artifactSummaries: "- Brief: spring\n- Dashboard: 3 KPIs" });
  assert.deepEqual(splitArtifactSummaries("A\r\n**Coworker artifact summaries**  \r\nB"), { text: "A", artifactSummaries: "B" });
  // No such line, or only a mention of it in a sentence: the response is all answer.
  for (const text of ["# Answer\n\nBody", "See **Coworker artifact summaries** below."]) assert.deepEqual(splitArtifactSummaries(text), { text });
  assert.deepEqual(splitArtifactSummaries("Answer\n**Coworker artifact summaries**\n"), { text: "Answer" }, "an empty section is no summary");
  assert.deepEqual(splitArtifactSummaries(null), { text: "" });
});

test("a suspended turn that carries artifact summaries is relayed whole", () => {
  const response = "Approve renaming the audience?\n\n**Coworker artifact summaries**\n\n- Change: name only";
  assert.equal(relayPrompt({ response, suspend: { kind: "entity_mutation" } }), response);
});

// Shaped like the live reply seen on 2026-12-04 (the tool was ask_aep_agent then), with made-up content.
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

// Shapes seen live on 2026-12-05, with made-up wording.
const NOTICE = "Paused, waiting for the user. The prompt below is theirs to answer: do not answer for them.";

test("splitNotes: seams without a heading, and no seam means no notes", () => {
  const glued = "Let me check what is live. I'll look at the services.Those needed loading. Running them now.Checked them. Here is the picture:\n\n- one\n- two";
  const r = splitNotes(glued);
  assert.deepEqual(r.notes, ["Let me check what is live. I'll look at the services.", "Those needed loading. Running them now."]);
  assert.ok(r.answer.startsWith("Checked them. Here is the picture:"));
  // An intro sentence before a heading is part of the answer, not a note.
  assert.deepEqual(splitNotes("Here is what I can help with:\n\n# Journeys\n- a"), { notes: [], answer: "Here is what I can help with:\n\n# Journeys\n- a" });
});

test("the line for the calling agent is split off a suspended turn's response, unchanged", () => {
  const response = `${NOTICE}\n\nI'll look first.Found one environment. Let me ask you.`;
  assert.deepEqual(splitHostNotice(response), { notice: NOTICE, rest: "I'll look first.Found one environment. Let me ask you." });
  assert.deepEqual(splitNotes(response), { notice: NOTICE, notes: ["I'll look first."], answer: "Found one environment. Let me ask you." });
  assert.deepEqual(splitHostNotice("Paused nothing here"), { rest: "Paused nothing here" }, "no blank line, no notice");
});

const QUESTION_SUSPEND = {
  kind: "user_question",
  episode_id: "7000000000000000001",
  turn_id: "7000000000000000002",
  title: "Question",
  tool_call_id: "tooluse_x",
  context: "You have one environment, which I will use.",
  questions: [
    { id: "1", question: "Which page should it be modelled on?", header: "Reference page", options: null, multi_select: false, required: true, group: null },
    { id: "2", question: "Where should it live?", header: "Destination", options: null, multi_select: false, required: false, group: null },
    { id: "3", question: "Which channels?", header: "Channels", options: ["email", { label: "SMS / push", description: "" }, { label: "web", description: "Site personalization" }], multi_select: true, required: true, group: null },
  ],
};

test("a user_question's questions come from suspend.questions, not from the response", () => {
  const qs = suspendQuestions(QUESTION_SUSPEND);
  assert.deepEqual(qs.map((q) => [q.header, q.required, q.multiSelect, q.options]), [
    ["Reference page", true, false, undefined],
    ["Destination", false, false, undefined],
    ["Channels", true, true, [{ label: "email" }, { label: "SMS / push" }, { label: "web", description: "Site personalization" }]],
  ]);
  const prompt = relayPrompt({ response: `${NOTICE}\n\nI'll scan first.Let me ask a couple of things.`, suspend: QUESTION_SUSPEND });
  assert.equal(
    prompt,
    "You have one environment, which I will use.\n\n1. **Reference page:** Which page should it be modelled on?\n2. **Destination:** Where should it live? (optional)\n3. **Channels:** Which channels?\n   Options (pick one or more): email; SMS / push; web (Site personalization)",
  );
  assert.ok(!prompt.includes("Paused") && !prompt.includes("scan first"), "no host line, no working notes");
  assert.deepEqual(suspendQuestions(null), []);
  assert.deepEqual(suspendQuestions({ questions: [{ question: "  " }, "x"] }), []);
});

test("questions on a kind other than user_question keep Coworker's own text too", () => {
  const prompt = relayPrompt({ response: `${NOTICE}\n\nApprove renaming the audience?`, suspend: { ...QUESTION_SUSPEND, kind: "entity_mutation" } });
  assert.ok(prompt.startsWith("Approve renaming the audience?\n\n"), "what is being approved comes first");
  assert.ok(prompt.includes("1. **Reference page:**"));
});

test("a plan approval shows the plan once; other kinds show the response after the host line", () => {
  const plan = "# Plan\n\n1. Clone the reference page.";
  const withPlan = relayPrompt({ response: `${NOTICE}\n\nReview the plan below and approve it, or describe the changes you want.\n\n${plan}`, suspend: { kind: "plan_approval", plan_content: plan } });
  assert.equal(withPlan, `Review the plan below and approve it, or describe the changes you want.\n\n${plan}`);
  const planOnlyInSuspend = relayPrompt({ response: `${NOTICE}\n\nApprove this plan?`, suspend: { kind: "plan_approval", plan_content: plan } });
  assert.equal(planOnlyInSuspend, `Approve this plan?\n\n${plan}`);
  assert.equal(relayPrompt({ response: "Sign in here: https://example.com/x", suspend: { kind: "needs_auth" } }), "Sign in here: https://example.com/x");
  assert.equal(relayPrompt({ response: null, suspend: null }), "");
});

test("a form reply is the text sent to Coworker: one answer as is, several as labeled lines", () => {
  const qs = suspendQuestions(QUESTION_SUSPEND);
  assert.equal(composeReply(qs, ["The home page", "", "email, web"]), "Reference page: The home page\nChannels: email, web");
  assert.equal(composeReply(qs.slice(0, 1), ["  The home page "]), "The home page");
  assert.equal(composeReply([{ question: "Why?", multiSelect: false, required: true }, { question: "When?", multiSelect: false, required: true }], ["a", "b"]), "Question 1: a\nQuestion 2: b");
  assert.equal(composeReply(qs, []), "");
});

test("parseCoworkerTurn reads the published output schema", () => {
  const turn = parseCoworkerTurn({ status: "completed", response: "hi", episode_id: 7534, turn_id: null, coworker_url: "https://example.com/x" });
  assert.equal(turn?.status, "completed");
  assert.equal(turn?.episode_id, "7534"); // ids become strings
  assert.equal(turn?.turn_id, null);
  assert.equal(turn?.org_id, undefined, "replies before 2026-12-30 do not say");
  assert.equal(parseCoworkerTurn({ status: "completed", org_id: "ORG" })?.org_id, "ORG");
  // The link to the conversation moved from the structured reply to _meta in December 2026.
  const inMeta = parseCoworkerTurn({ status: "completed", org_id: "ORG" }, { coworker_url: "https://example.com/meta" });
  assert.equal(inMeta?.coworker_url, "https://example.com/meta");
  assert.equal(parseCoworkerTurn({ status: "completed" }, { "gateway/resolved_axes": {} })?.coworker_url, null);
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

test("quick replies: a relay offers only the app's replies, never options the agent wrote", () => {
  assert.deepEqual(quickReplies({ kind: "coworker_relay", coworkerKind: "plan_approval", options: ["Approve and also publish it"] }), ["Approve.", "No, do not run it."]);
  for (const k of ["entity_mutation", "permission", "needs_auth", "user_question", undefined]) {
    assert.deepEqual(quickReplies({ kind: "coworker_relay", coworkerKind: k, options: ["Yes, approve"] }), [], String(k));
  }
  assert.deepEqual(quickReplies({ kind: "question", options: ["A", "B"] }), ["A", "B"], "the agent's own question keeps its options");
  assert.deepEqual(quickReplies({ kind: "question" }), []);
});
