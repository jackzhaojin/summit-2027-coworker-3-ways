# coworker-orchestrator: an AI agent with Adobe CX Coworker as its coworker

A goal-driven agent built on the Claude Agent SDK, with a live dashboard for the demo. A work item arrives from a ticket, a webhook or the dashboard, and Claude owns it end to end: it plans, does the work and delivers the result. Claude knows a lot in general. It does not have the company's Adobe memory:

- **semantic memory:** what is actually in their Adobe org (sandboxes, audiences, data, assets, Workfront);
- **procedural memory:** how the content supply chain work is done there, in Adobe.

Adobe CX Enterprise Coworker has both, so Claude works with it like a colleague. The dashboard shows who holds the work at each moment (Claude, Coworker or a person), what Claude is trying to do, how it is using Coworker, what Coworker returns, what Claude learned, and a full trace of every call.

This is the story app planned in [ai-docs/2026-12-04-intent-and-first-poc](../../ai-docs/2026-12-04-intent-and-first-poc/status-and-next.md). It builds on the [POC](../../references/poc/claude/cx-coworker-agent-sdk-poc/): the subscription-token isolation, the own OAuth client for Adobe's MCP servers and the switch for the legacy MCP handshake (Coworker needed it on 2026-12-04, not on 2026-12-30) are copied from there. The storyline and use case are not fixed yet, so the agent is generic: any work item, any trigger.

## Quick start

You need Node 22. From this folder:

```bash
npm ci
```

```bash
npm run setup
```

```bash
npm start
```

Open http://127.0.0.1:4280.

- **No tokens at all:** open one of the recorded runs and press **Replay**. They are mock runs that ship in `fixtures/replays/`.
- **To start runs:** put your own Claude subscription token in `.env` (`setup` creates the file). Run `claude setup-token` and paste the token after `CLAUDE_CODE_OAUTH_TOKEN=` in an editor. API keys are refused on purpose.
- **Live Coworker (optional):** run `npm run adobe:login` and sign in with your own Adobe ID. If you belong to more than one Adobe org, set `COWORKER_ORG_ID` in `.env`.
- **Let the agent check AEM itself (optional):** run `npm run adobe:login -- --server aem` and set `AEM_MCP=on` in `.env`. Live runs then also get Adobe's AEM MCP server, read-only, and the agent uses it to check what Coworker changed.
- **Tokens from another checkout:** set `ORCH_TOKEN_ENV_FILE` and `ORCH_ADOBE_AUTH_DIR` in the shell to use another checkout's token file and Adobe sign-in without copying them. All overrides are listed at the top of `src/server/config.ts`.

`npm run dev` serves the dashboard with hot reload on port 4281 and the API on 4280.

## Three ways to run it

| Mode | Needs | What answers as Coworker |
|---|---|---|
| **Replay** | nothing | A recorded run played back event by event, with its original timing, sped up. Nothing is called. |
| **Mock** | Claude token | `src/server/coworker/mock.ts`: same server key, tool names, input fields and annotations as the live server, and replies in the same shape, about a fictional brand ("Kestrel & Fern Outfitters"). Nothing reaches Adobe. |
| **Live** | Claude token + Adobe sign-in | Adobe's CX Coworker MCP server (`https://mcp.coworker.experience.adobe.io`), as you. |

Mock, live and replay go through one code path: only the `mcpServers` entry differs. A MOCK, LIVE or REPLAY badge shows on the run and on every Coworker answer, so made-up answers never read as real ones.

## How a run works

1. A trigger becomes a `RunRequest`: a goal, details, where it came from, mock or live, and the policy for `ask_coworker`. Triggers are the dashboard form, the sample work items in `fixtures/requests/`, `POST /api/webhooks/:name` and the CLI.
2. The engine (`src/server/engine/run-engine.ts`) starts one Agent SDK `query()`. It runs on `CLAUDE_CODE_OAUTH_TOKEN` only, with an allowlisted child env, an isolated config dir, no settings and no built-in tools. Its MCP servers are:
   - `coworker` (mock or live);
   - optionally `aem` (live, read-only, with `AEM_MCP=on`): the agent looks things up with it and checks what Coworker changed;
   - `story`: in-process tools the agent calls to report its plan (`set_plan`), what it is doing now and how it is using Coworker (`update_step`), what it learned (`note_learning`), a question for a person (`ask_human`) and the outcome (`finish`). The dashboard is driven by these, never by parsing the agent's prose.
3. Everything becomes a run event (`src/shared/events.ts`, schema v1): SDK init, tool policy, agent text, plan and steps, every tool call with input, result, structured content, `_meta` and execution time, Coworker turns, approvals, questions, token usage, outcome and totals. Events are appended to `.runs/<run-id>.jsonl` (gitignored) and streamed over SSE. The dashboard rebuilds every view from them with one reducer (`src/shared/reduce.ts`), so a refresh, a second viewer and a replay all see the same thing.

### Tool policy

Decided before the run starts, shown on the Trace and Coworker tabs:

| Tool | Policy |
|---|---|
| `core_list_*` (orgs, sub-orgs, sandboxes, data views, Workfront instances) | always allowed: read-only lookups |
| `ask_coworker` | per run: **off** (blocked), **ask** (a person approves each call in the dashboard) or **allow** (named for this run). Each live call starts a Coworker conversation in your Adobe account. |
| `get_suspend_resolution` | always denied: Coworker says only its own UI widget may call it |
| `ask_aep_agent` | always denied: the old name of `ask_coworker` (see below) |
| anything with a write verb or `destructiveHint` (AEM `write-api`, `delete-api`) | always denied |

Defaults: mock runs allow `ask_coworker`. Live runs started from the dashboard or the CLI have it off until you choose. Live webhook runs use **ask**, so a person approves each Coworker turn. `ask_coworker` always goes through `canUseTool`, even when allowed, so two rules hold for every call (`src/server/engine/permissions.ts`):

- **The relay rule.** When Coworker answers `status: "input_required"` (a question, a plan approval, a change in Adobe, a permission, a connector sign-in), its turn is waiting for the end user. Coworker's own tool description says the caller must not answer for them.
  - The agent must call `ask_human`, and the dashboard shows Coworker's prompt word for word.
  - Live, the prompt is not all in `response`. That text opens with a line addressed to the calling agent ("Paused ... wait for the user's response."), and for a question it holds only Coworker's working notes: the questions themselves arrive in `suspend.questions`, with `suspend.context`, and the model never sees them (Coworker's text block carries only `status`, `response`, `episode_id` and `turn_id`). So the app builds the person's prompt from the structured reply, in Coworker's own words, shows the questions as a form, and tells the agent what was asked.
  - Until a person has replied, any call on that `episode_id` is refused.
  - The next call then carries the person's reply exactly as written: the app replaces the agent's wording if it differs, and keeps the org, sandbox, sub-org, data view and Workfront instance of the suspended turn.
  - That reply is the person's consent, so it needs no second approval.
  - Only one reply can be on its way at a time.
  - The episode stays suspended until Coworker actually answers. A relayed call that fails can only be retried with the same words, and a second call in the same turn is refused.
  - Episode ids are compared as strings, whatever type the agent writes.
- **The org pin.** In live mode with `COWORKER_ORG_ID` set, every Coworker call that takes an `org_id` runs in that org, whatever `org_id` the agent wrote. The Coworker token has no org claim. This covers `ask_coworker` and the read-only lookups: lookups go through `canUseTool` for this, without asking anyone, and a changed `org_id` is recorded in the trace.

### The ask tool was renamed

Until December 2026 the live server called this tool `ask_aep_agent`. On 2026-12-30 it listed `ask_coworker` in its place. Both names are in one place, `src/shared/coworker.ts`:

- **New runs use only `ask_coworker`:** the policy, the prompt, the mock, the terminal runner and the probe. `--allow ask_aep_agent` still works as an alias in the runner and the probe; the call that goes out is `ask_coworker`.
- **Older recordings still play as they were.** Everything that reads a run accepts both names and shows the one that run used, so the recordings in `fixtures/replays/` still say `ask_aep_agent`.
- **If the live server does not offer `ask_coworker`,** a live run fails before it starts and says what the server offers instead.

### Changes in Adobe

Coworker makes them, and a person approves Coworker's own plan. This rule lives in the agent's prompt (`src/server/engine/prompt.ts`), not in code: whether a message asks Coworker for a plan is a matter of wording. One live change in AEM Assets on 2026-12-05 showed why it is needed:

- Coworker showed a plan when the message asked for one. In one run whose message did not ask, it made the write at once, with no approval step of its own.
- In that run it also sent a different body than the one it was asked for.
- A plain "Approve." ran a plan. A reply that added anything ("Approve. Run only that one call...") read as changes, and Coworker sent a revised plan.

So the agent asks Coworker for its plan in the same message as the change. It never asks the person to approve a change itself, and never tells Coworker that a change is approved. Use **ask** for work that changes Adobe: with **allow** nobody reads the agent's message before Coworker acts on it, and the dashboard says so.

## The dashboard

- **Home:**
  - the inbox of sample work items, and a form to write your own;
  - start options: mock or live, the `ask_coworker` policy, the model;
  - setup status;
  - all runs, live and recorded;
  - a `curl` example for the webhook.
- **Story** (the presenter view):
  - three actor cards (Claude, Coworker, You), with the one holding the work highlighted;
  - a **Now** card: what the agent is doing and how it is using Coworker, with a live timer while Coworker works;
  - the plan with an owner and status per step;
  - an activity feed in which every Coworker exchange is a card;
  - the memory panel: semantic facts and procedures learned, each linked to the Coworker call it came from;
  - the outcome with the deliverable.
- **Coworker:** every exchange, grouped by conversation (episode). For each one:
  - what Claude asked, and whether it was your relayed reply;
  - how Coworker's gateway resolved org, sub-org, sandbox and data view (`_meta["gateway/resolved_axes"]`, with the source of each);
  - Coworker's working notes, split from the front of its answer;
  - the answer as rendered markdown;
  - Coworker's short summaries of its artifacts, when its reply has them (it puts them after the answer, under a `**Coworker artifact summaries**` line);
  - any suspension;
  - what Claude learned from it;
  - the raw input, `structuredContent` and `_meta`.
  
  Below that: the read-only lookups with their counts and Coworker's notices (for example "access denied"), and the tool policy.
- **Trace:**
  - run metrics: wall time, model time, turns, tokens, notional cost, calls, time in Coworker, time waiting on people, denials;
  - where the time went;
  - a timeline of every model turn, tool call, approval wait and person wait (click a bar for its input and output);
  - the tool policy and session facts (model, Claude Code version, credential source, MCP server status, tools visible);
  - the full event log with filters.
- **Report:** the run as markdown, ready to post back to the ticket, plus downloads of the report and the event log.
- **Needs you:** questions and approvals appear on top of every tab, and the browser tab title changes. Coworker's prompts are shown word for word. A plan approval gets the app's own replies, "Approve." and "No, do not run it.", and a note that any other words read as changes to the plan. Options the agent wrote are never shown on a relay card. When Coworker asks structured questions, each one gets a field (its header, an "optional" mark, and its options as buttons), and the card shows the exact text that will go to Coworker before you send it.
- **Display controls:**
  - **Presenter** (`p`): bigger type, the story only;
  - **Mask ids** (`m`, on by default): masks org, user and episode ids (org ids also inside URLs), AEM hosts, Workfront hosts, emails and the signatures of signed links, plus any `REDACT_TERMS` (org names, for example), for recordings and screenshots;
  - **Dark / Light** (`t`);
  - **Replay** on any finished run: 1x to 16x, scrub, Space to play and pause; long waits are shortened.

## The stage: a digital twin that uses Coworker (pattern 2)

Since v0.2.0. Open any run full screen at `#/stage/<run-id>`, or press **Open on the stage** on its run page (**Stage** on a run in the list). It is drawn at 1920 x 1080 and scaled to the window, for a room or a recording.

It draws the agent as a made-up firm's **digital twin**: the firm's memory on the left, outside Adobe (the campaign calendar, its people, its playbooks, its past runs), Adobe on the right, and the call crossing an MCP gate between them. The twin is an illustration; the run is real (live, or a recording of one), and every lit thing on screen comes from the run's own events:

- **What the twin knows** comes from `GET /api/twin`: the calendar (ids, names, launch dates) and people (by role) from the made-up campaign data the [campaign approvals MCP server](../../mcp-servers/campaign-approvals/) serves, and the playbooks from `fixtures/twin/playbooks.json`. **No approval status**: that lives in the approvals system outside Adobe. A campaign is coloured only from what Coworker answers; one its answer does not clearly place stays uncoloured.
- **The beats:** Signal, Plan, Ask, Approve, Answer, Learn, Done. A finished run plays back with every beat held about 3 s; a run in progress is followed live and stays at its end when it finishes. The **Now** line says what just happened in one sentence.
- **It says only what happened:** "A person approved this call" only when a person did; a policy allowance says so; a mock run shows MOCK COWORKER; the launch countdown is computed from the run's start (US Eastern) and the data. "Open the same chat in Coworker" links the conversation the twin started, where it reads like any chat a person typed.
- **The work item:** the sample **TS-102 · digital twin** ("Check launch readiness"), whose details hold the twin's playbook. Against the mock Coworker it is answered from the same data file; `fixtures/replays/replay-twin-launch-readiness.jsonl` is such a run, so the stage works with no Claude token and no Adobe access.
- **A second work item for the twin,** "Check the launch page", drives step 3 of the playbook, Pages published. The twin asks Coworker whether the page is on the site and published, Coworker looks in AEM with its own skills, and none of this repo's MCP servers are involved. The answer is read only when it opens with a clear yes or no; a no marks the step and the one campaign it is about. This is the one to show for pattern 2; the approvals question also uses pattern 3.
- **Controls** appear only when the mouse moves: Play or Pause (Space), Back and Next beat (left and right arrows), Restart (`r`), 1x or 2x, and Run page (Esc). `?beat=answer` stops at a beat; `?speed=2`; `?controls=0` never shows the strip.
- **Masking** works as on every page: the stage waits for the mask terms before it shows run data.

## Triggers

Anything that can POST JSON can start a run. The generic webhook maps the usual ticket fields (title or summary, description or body, id or key, url, requester or reporter):

```bash
curl -X POST http://127.0.0.1:4280/api/webhooks/tracker -H 'content-type: application/json' -d @fixtures/webhooks/generic-ticket.json
```

Mappers for Jira, Workfront or Notion payloads are not built yet. Add one in `src/server/triggers.ts` when a source is wired in. Set `WEBHOOK_SECRET` (sent as `x-webhook-secret`) before the server is reachable from anywhere but this machine.

## The terminal runner

The same engine and run log, without the dashboard:

```bash
npm run agent -- --list
```

```bash
npm run agent -- --sample campaign-brief
```

```bash
npm run agent -- --sample org-readiness --coworker live
```

```bash
npm run agent -- --sample create-audience --actions ask --approve --answer approve
```

- `--coworker mock|live` and `--actions off|ask|allow` (or `--allow ask_coworker`) choose the mode and the policy.
- `--answer "..."` (repeatable) and `--approve` or `--deny` script the person, for tests and recordings. Scripted answers are recorded as answered "by script", never "by you".
- Questions and approvals are asked in the terminal when it is interactive.
- A run started here shows up in a running dashboard within a couple of seconds and is followed live, read-only (no Stop, no answer forms: answer in the terminal). A run log whose process died without finishing is shown as interrupted after five quiet minutes, in memory only; only the process that runs a run writes its file.

## Tests and checks

```bash
npm test
```

```bash
npm run check:runs
```

```bash
npx playwright install chromium
```

```bash
npm run test:e2e
```

- **`npm test`:** unit and integration tests (`node:test`, no network, no tokens). They cover:
  - the permission guard: policy, approvals, the relay rule, the org pin;
  - mapping SDK messages to events, with recorded message shapes;
  - the story tools;
  - the run store and run manager: people in the loop, timeouts, Stop, following another process's log;
  - the HTTP API: guards, remote access, SSE, webhooks, static files;
  - the start of a live run against a stand-in server on this machine: it stops when `ask_coworker` is not offered;
  - the rule checker, the shipped fixtures, config and the child-env allowlist, the prompt, the mock and id masking.
- **`npm run check:runs`:** checks every run log in `.runs/` and `fixtures/replays/` against the run rules in `src/shared/check.ts`. The rules: events in order; every call answered; no call that the policy denies; approvals given; Coworker's questions relayed and answered word for word; no widget-only tool; steps closed; an outcome; evidence for learnings; no secrets. The same checks are shown on the Trace tab of every run.
- **`npm run test:e2e`:** the dashboard and the stage in a real browser (Playwright, Chromium; install it once with `npx playwright install chromium`), against its own server on port 4390 and its own run folder. Recorded runs need nothing. Six tests start real agent runs against the mock Coworker and skip without a Claude token: approvals and a plan relay answered in the UI, a brief answered in the question form, a new AEM Assets collection approved through Coworker's plan, Stop, a terminal run followed live, and a twin run followed live on the stage. Output goes to `.playwright-cli/`.
  - **The stage** (`e2e/stage.spec.ts`): the twin's memory carries no approval status; a recorded run plays its beats in order, each held; nothing is coloured before Coworker answers and every campaign is coloured as the data file says after; only what the run did is claimed (mock, policy, the countdown); pausing at a beat is repeatable; keys and the hidden controls; masking; and every real Coworker answer recorded on the machine read against the data file (skips in a fresh clone). Expected values are computed from the data file with the approvals server's rules, never by naming a campaign.
  - **Layout** (`e2e/layout.ts`): every beat of the stage at 1920 x 1080, 1440 x 900 and 1280 x 720, and every console page (home, story, Coworker, trace, report) at 1440 x 900 and 1920 x 1080 in both themes: no visible text overlaps other text, runs off the frame or is cut off without an ellipsis or a clamp, and none is under the type floor (stage: 16 px for text with lower-case letters, 14 px for capitals; console: 11 px and 10 px). Every run the server has also opens on the stage without a fault.

### Live integration tests

These call Adobe's real Coworker server. Each `ask_coworker` call starts or continues a Coworker conversation in your Adobe account, so they are opt-in. They need a Claude token, an Adobe sign-in and `COWORKER_ORG_ID`, and every call is pinned to that org. Every scripted reply refuses to change anything in Adobe.

```bash
COWORKER_LIVE_TESTS=1 npm run test:live
```

```bash
E2E_LIVE=1 npx playwright test e2e/live.spec.ts
```

- **`npm run test:live`:** the contract, called directly (tools, annotations and input fields against the mock; lookups; one turn and a follow-up in the same conversation; what the model sees), then the whole loop through the terminal runner (a readiness check, a brief whose questions are relayed, and ask mode with the call denied). Agent runs are checked for invariants, not wording: the rule checker is clean, every turn ran in the pinned org, episode ids stayed exact, and every reply matched Coworker's schema. About 3 Coworker conversations.
- **`e2e/live.spec.ts`:** the dashboard against live Coworker: start a live brief, approve the call on its card, answer Coworker's questions in the form, check the rule checks and that no raw id is on screen. 1 conversation.
- **`npm run probe -- tools | lookup <tool> | ask "..." --allow ask_coworker [--continue <capture>]`:** talk to Coworker directly, without Claude, pinned to `COWORKER_ORG_ID`. It compares the live tools with the mock, and saves raw replies to `.debug/coworker-probe/` (gitignored); the terminal shows them masked.

`npm run fixture -- <run-id> <name>` turns a finished **mock** run into a public replay fixture. It masks ids, applies `REDACT_TERMS`, refuses live runs, and refuses to write if it finds anything that looks like an org id, a token or a local path. Read the file before committing it.

## What was tested

Tested on macOS on 2026-12-04 and 2026-12-05 (US Eastern), Agent SDK 0.3.337 (Claude Code 2.1.337), claude-sonnet-5-5 unless noted. Details and numbers are in [ai-docs/2026-12-04-coworker-orchestrator/test-results.md](../../ai-docs/2026-12-04-coworker-orchestrator/test-results.md).

- `npm test`: 141 tests pass. `npm run typecheck` (server, dashboard, browser and live tests) and `npm run build` pass.
- `npm run test:e2e`: 13 of 13 pass with a Claude token; the live test skips unless opted in.
- A fresh clone of commit 8d36c82 (same Mac, no tokens): `npm ci`, 140 tests, typecheck, build and `check:runs` pass; browser tests 7 pass and 5 skip.
- `npm run check:runs`: 61 run logs, 0 errors.
- Agent runs with a real Claude token, against the mock:
  - the readiness check under all three `ask_aep_agent` policies, the brief and the audience creation under allow and ask, the other samples under allow;
  - all five Coworker suspend kinds relayed to a person word for word, including a person declining a plan and refusing an export;
  - nobody answering, a denied approval, the turn limit;
  - Opus and Haiku as well as Sonnet.
- In the dashboard: a run with approvals and a relayed plan approval answered in the UI, webhook start, Stop, replay, presenter mode, dark theme, masking, phone width.
- Live against Adobe's Coworker, in the trial org, all calls pinned, nothing changed (42 `ask_aep_agent` calls in 24 conversations, on 2026-12-05):
  - the contract called directly: tools and inputs match the mock, episode continuity, the `user_question` and `plan_approval` payloads, a plan declined;
  - 12 agent runs: every sample work item, ask mode approved and denied, Coworker's questions relayed word for word, runs in the dashboard with the question form, and a failed Coworker call that the agent retried;
  - `npm run test:live` 6 of 6 and the live browser test 1 of 1, both run again after the change round, with `AEM_MCP=on`;
  - one change Jack approved, in AEM Assets: a new, empty collection, asked for through the agent run in the dashboard. Coworker's plan was approved and Coworker made the create call, but AEM rejected it: the call needs a type field that Coworker's schema does not show. A follow-up stopped before any write. A last attempt named the field's values from Adobe's experimental Assets API, but Coworker left them out of its call, and AEM rejected it the same way. AEM was read after each run: nothing changed.
  - later the same day (with the v0.2.0 live browser test, 2 calls in 1 conversation, that makes 47 in 28), three more read-only calls, one conversation each: the probe (`npm run probe`), one run from the dashboard, and the digital twin's run on the stage (v0.2.0). In all three, Coworker fetched its answer from [our MCP server](../../mcp-servers/campaign-approvals/), so pattern 2 and pattern 3 chain together.
- Live, read-only, through the SDK with the legacy handshake: the `core_list_*` lookups, and Adobe's AEM MCP server (`AEM_MCP=on`; reads only, the write tools never offered to the model).

On 2026-12-30, after the ask tool was renamed (same Mac, Agent SDK 0.3.337):

- `npm test`: 158 tests pass. `npm run typecheck` passes. `npm run check:runs`: 70 run logs, from before and after the rename, 0 errors.
- `npm run test:e2e`: 33 pass, 1 skips (the opt-in live test). With a Claude token, the agent runs against the mock called `ask_coworker`, with approvals, questions and plans relayed as before.
- Live, read only: the digital twin's run completed in 44 s with 2 Coworker questions (the first came back empty, the second had all 11 campaigns), and `npm run test:live` passes 6 of 6 without the legacy handshake. The link to the conversation now arrives in the result's `_meta`, and the app reads it there.

Not tested:

- **Artifact summaries in a live reply.** They are read from the tool's description; no reply to this app has carried them yet.
- **The suspend kinds `entity_mutation`, `permission` and `needs_auth` from the live server.** Never observed; they are relayed generically, and the mock's payloads for them are invented.
- **A live change that succeeds.** See the AEM Assets attempt above. Next: one more plan-first run, approved only if Coworker's own plan shows the two fields, and only with Jack's yes.
- **`artifacts` from the live server.** Coworker sends them only to widget-capable hosts.
- **Windows and Linux.**
- **Real Jira, Workfront or Notion webhooks.**
- **`npm run dev` and `npm run adobe:login` from this app.** The live runs used the POC's sign-in through `ORCH_TOKEN_ENV_FILE` and `ORCH_ADOBE_AUTH_DIR`.

Adobe's Coworker docs say Coworker cannot be connected to custom agentic harnesses outside the supported AI platforms. Results from this app are observations, not a supported path.

## Layout

```
src/shared/     events.ts (the run event schema), reduce.ts (state from events), check.ts (run rules),
                coworker.ts (reading Coworker replies), redact.ts, report.ts
src/server/
  main.ts       starts the server: run manager, routes, listening
  cli.ts        terminal runner
  app.ts        the routes (createApp): API, SSE, webhooks, the built dashboard; used by main.ts and the HTTP tests
  check-runs.ts run logs against the run rules
  coworker-probe.ts  live Coworker called directly, without Claude (npm run probe)
  engine/       run-engine.ts (the query), permissions.ts (policy, relay rule, org pin), message-map.ts
                (SDK messages to events), story-tools.ts, policy.ts, prompt.ts, context.ts, readonly.ts
  coworker/     connect.ts (mock or live), mock.ts, oauth.ts, mcp-http.ts, servers.ts (copied from the POC)
  runs/         run-store.ts (JSONL logs), run-manager.ts (one active run, people in the loop)
  triggers.ts   samples, form and webhook into a RunRequest
src/web/        React dashboard (Vite)
fixtures/       requests/ (sample work items), webhooks/, replays/ (recorded mock runs)
test/           node:test unit and integration tests (no network)
test-live/      live integration tests against Adobe's Coworker (opt-in)
e2e/            Playwright browser tests (live.spec.ts is opt-in)
```

Gitignored local state: `.env`, `.adobe-auth/`, `.claude-config/`, `.runs/`, `.debug/`, `.browser-profile/`, `dist/`.

## Security notes

- The server listens on 127.0.0.1 unless `HOST` says otherwise.
- The API answers only loopback host names (on the API and dev ports) plus `ALLOWED_HOSTS`. That stops DNS rebinding: a web page whose own domain points at 127.0.0.1 can neither read runs nor drive them.
- POSTs must be `application/json` (the media type is parsed, not substring-matched). A browser Origin must be one of the allowed hosts, so other web pages cannot start runs or answer questions.
- From any host but loopback:
  - the dashboard API needs `DASHBOARD_TOKEN`; the dashboard asks for it once and keeps it in an HttpOnly, SameSite=Strict cookie;
  - webhooks need `WEBHOOK_SECRET`;
  - without them those calls are refused, so nothing is open by default.
  
  Secrets are compared in constant time.
- Neither the Claude token nor the Adobe bearer is ever put in an event. Every event is scrubbed of known secret values before it is written.
- Nothing is recorded after a run's `run.finished`, so a late timer or a cancelled call cannot rewrite how a run ended.
- Run logs keep real Adobe ids and stay local. The dashboard masks them by default. Masking covers what is shown on screen: links such as "Open in Coworker" keep their real address so they still open, and the browser shows that address on hover.
- Fixtures are mock runs only.
- The OAuth callback page escapes what the browser sends it.
