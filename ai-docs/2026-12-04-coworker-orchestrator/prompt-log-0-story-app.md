# Prompt log 0: from "AI's coworker" to a working agent and dashboard

Date: 2026-12-04, about 23:20 US Eastern, to 2026-12-05, about 01:05
Session: one Claude Code session, on `main`.

How the work went, in order. Jack's words are quoted where they set direction. Account details are left out.

## 1. Context

Jack: "for this session let's read all this into context! we'll need to build it out". Claude read the first ai-docs folder, the READMEs and the POC source, and summarized the state. The next piece was the story app.

## 2. Direction

Jack described the app (quotes in `initial-intent.md`):

- an AI that "knows a lot" and has a goal, and uses Coworker "as AI's coworker" for the semantic and procedural memory it lacks;
- generic code while the storyline is open;
- any trigger, wired in later;
- a UI that shows where it is in the process.

Then: "Go deep and thorough - think about a presentation and dashboard on what AI agent is doing, observability and tracability for this demo is important, what cx co worker returns, etc".

## 3. Research before building

**Coworker's live tool definitions**, from the private POC copy's debug output:

- `ask_aep_agent` publishes an output schema: `status` (`completed` or `input_required`), `episode_id`, `turn_id`, `response`, `artifacts`, `coworker_url` and `suspend`.
- `suspend.kind` is one of `user_question`, `plan_approval`, `entity_mutation`, `permission` or `needs_auth`.
- Its description says an `input_required` turn must be relayed to the end user verbatim and never answered by the caller.
- `get_suspend_resolution` is for Coworker's own widget only.

**The recorded live `ask_aep_agent` reply:**

- structured content with an empty `content` array, passed to the model as a JSON string;
- `_meta["gateway/resolved_axes"]`, which says how org, sub-org, sandbox and data view were resolved and from where;
- Coworker's working notes run together in front of the markdown answer;
- about 27 seconds for the call.

**Agent SDK 0.3.337 types:**

- `canUseTool` gets `toolUseID` and can change a call's input;
- `PostToolUse` gives `duration_ms`;
- `tool_progress` messages tick during long calls;
- user messages carry `tool_use_result` with the MCP `structuredContent` and `_meta`;
- `createSdkMcpServer` tools take annotations.

**Current library versions** were checked on npm. Hono and the SDK docs were checked with Context7.

## 4. A second opinion on the approach

The advisor review agreed with the plan and set the order: build a headless slice first, and treat the run event schema as the product. It added:

- enforce Coworker's relay rule in code;
- keep the server key and tool names identical across mock and live;
- do not run a live `ask_aep_agent` call without Jack naming it;
- pin the org;
- watch fixtures and logs for leaks;
- point the app at the POC's token files rather than copying secrets.

## 5. Headless slice

Built the engine, the mock Coworker, the story tools, the policy and the CLI. The first run passed: a 3-step plan, read-only lookups, one Coworker turn, a learning and a readiness note, in 26 seconds.

- **A scripted brief run found a mock bug.** "creative" matched the "create" rule, so a brief request turned into an audience-creation plan. The relay itself worked: Coworker's prompt went to the person verbatim, and their reply went back unchanged on the same episode. Fixed the mock with whole-word matching and rule order.
- **Three scenarios ran in parallel and all passed:**
  - question relay;
  - per-call approval with a relayed plan approval;
  - `ask_aep_agent` off, where the agent stayed read-only and said what it could not check.

## 6. Server and dashboard

Built the Hono server (API, SSE, webhook, static files) and the React dashboard: Home, Story, Coworker, Trace, Report, replay, presenter mode, masking, dark theme. Tested in the browser with a mock run that needed two approvals and a relayed plan approval, answered in the UI. That found three problems, all fixed:

- the Now card said "Coworker is working" while the call was still waiting for approval;
- a relayed reply asked the person for a second approval;
- the header showed the agent's rewording instead of the ticket's goal.

## 7. Live, read-only

With the org pinned through `COWORKER_ORG_ID` and the POC's Adobe sign-in, a live run used only the `core_list_*` lookups (`ask_aep_agent` off).

- It connected through the legacy handshake.
- The results matched the POC: empty sandbox and Workfront lists, and data views "access denied".
- It wrote an honest "not confirmed ready" note.
- The live reply shapes (`sandboxes`, `dataviews` plus `notice`, `workfrontInstances`) were then copied into the mock.

## 8. Fixtures, triggers, guards

- Two mock runs became public replay fixtures through the new exporter. The exporter refused the live run, as designed.
- The webhook, the one-active-run rule (409), the JSON and Origin guards (415, 403) and Stop while waiting on a person all behaved.
- A webhook run found a second mock bug: "what can you do", mentioning briefs, set off the brief questions. Fixed with rule order and a test.

## 9. Review and handover

An independent review of the new code ran in parallel with the docs. Its findings and their fixes are in `test-results.md`, under "Findings and fixes". Docs updated:

- the app README;
- `apps/README.md`, the pattern 2 README, the root README;
- the "Start here" line in `CLAUDE.md`;
- this folder.

## 10. Testing round

While the first round was being built, Jack added: "we should do as much testing as we can, and focus on thoroughness of coverage. And we have Cloud [Claude] Agent SDK, so we have our tokens covered. So don't worry about token cost as much."

- **The review's findings came first.** One high (the relay rule could be bypassed when a relayed call failed), four medium (a run's end closed nothing, the org pin only filled a missing org, server start wrote into a running CLI log, the API was open to the network once `HOST` was opened) and three low. All were fixed, each with a test. The guard moved into `engine/permissions.ts`, the SDK message handling into `engine/message-map.ts` and the routes into `server/app.ts`, so each can be tested without the SDK or a port.
- **Unit and integration tests went from 31 to 124,** across 18 files: the guard, SDK message mapping with recorded shapes, the story tools, the run store and manager, the HTTP API, config, the prompt, the mock, masking and the shipped fixtures.
- **A rule checker** (`src/shared/check.ts`) now checks any run from its events alone. It runs in the tests, over every log with `npm run check:runs`, and on the Trace tab. Its first pass flagged the scripted approvals, which led to labeling them "by script".
- **Browser tests** (Playwright, 8) cover home, replay, masking, keyboard controls, phone width, a live mock run with an approval and a relay answered in the UI, Stop, and a terminal run followed live. They found the dashboard too wide on a phone (23 px, and 31 px without a Claude token), and two tests that read runs left over from earlier test runs; all fixed.
- **A matrix of 18 mock cases** ran with a real token, four at a time: the readiness check under all three policies and the other samples under one or two, all five Coworker suspend kinds, a person declining, nobody answering, the turn limit, and Opus and Haiku. All logs pass the checker. One case found a third mock gap (a performance question drafted a brief instead), fixed with a test.
- **Four live read-only runs:** a readiness check, Adobe's AEM MCP server inside the app (`AEM_MCP=on`, reads only), and `ask` mode with the scripted person denying, so no Coworker conversation was created. The terminal output of one showed the start of an org id, because lines were cut before masking. Masking now always comes first, the CLI masks by default, and a second live run showed 0 full or partial ids.
- **A fresh clone** of the commit, on the same Mac, installed and passed the unit tests, typecheck, build and checker. Its browser tests run without a token, and they found the no-token phone-width bug. After the fix the clone passes.
- **The fixtures were recorded again** after the mock fix, so a scripted approval reads "by script" and the brief fixture shows Coworker asking a question that is relayed word for word.
- Details and numbers are in `test-results.md`; the decisions in `decisions.md`, under "Testing round".
