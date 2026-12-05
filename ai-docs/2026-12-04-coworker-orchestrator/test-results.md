# Test results

Date: 2026-12-04 to 2026-12-05 (US Eastern), macOS, Node 22.22, Agent SDK 0.3.337 (Claude Code 2.1.337), model claude-sonnet-5-5 (the CLI default) unless a row says otherwise, on a Claude subscription token. Costs are the SDK's notional list price; a subscription token is not billed per call.

There were two rounds. The first built the app and tested it by hand. The second followed Jack's "do as much testing as we can, and focus on thoroughness of coverage": an independent code review, automated tests for every module, a rule checker over every run log, browser tests, a matrix of agent runs and more live read-only runs.

## At a glance

| Check | Result |
|---|---|
| `npm test`: unit and integration tests, no network, no tokens | 124 tests in 18 files pass |
| `npm run typecheck`: server, dashboard and browser tests | passes |
| `npm run build` | passes |
| `npm run test:e2e`: the dashboard in Chromium (Playwright), against its own server | 8 of 8 pass, twice in a row, with a Claude token |
| A fresh clone on the same Mac: `npm ci`, tests, typecheck, build, `check:runs`, browser tests without a token | passes; the first try found the no-token phone-width bug below |
| `npm run check:runs`: the run rules over every run log | 36 logs, 0 errors; 6 logs warn that a step was left open |
| Agent runs with a real Claude token | 10 in the first round; 18 mock cases, 4 live read-only runs and 2 fixture recordings in the second |
| Independent code review | 8 findings (1 high, 4 medium, 3 low), all fixed, each with a test |

## Unit and integration tests

`npm test` runs `node:test` through tsx. Nothing reaches the network; the SDK and Coworker are replaced by recorded message shapes and the in-process mock.

| File | Tests | What it covers |
|---|---|---|
| `permissions` | 15 | the guard: pre-approved and denied tools, the three `ask_aep_agent` policies, approvals and timeouts, the relay rule (refusals, word-for-word replies, one reply in flight, numeric episode ids, the suspended turn's org and sandbox kept, no second approval), the org pin for `ask_aep_agent` and for lookups |
| `message-map` | 14 | SDK messages to run events: init, text, thinking, usage counted once, a live-shaped Coworker reply, suspend and resume, a failed relay keeping the episode suspended, what was actually sent, results that must not borrow another call's `tool_use_result`, replies that do not match the schema, cutting long results, progress throttling, durations, secret scrubbing |
| `http` | 11 | the API: health, JSON and Origin guards, the Host allowlist, parsed media types, remote access (`DASHBOARD_TOKEN`, `WEBHOOK_SECRET`), a whole run over SSE with answer, report and export, Stop, webhooks, the global feed, a stream that starts past the end, static files that stay inside the dashboard folder |
| `run-manager` | 9 | one run at a time, people in the loop, Stop, timeouts, a runner that throws, logs from another process (old, live, going quiet), fixtures never followed, nothing recorded after the end |
| `check` | 8 | the rule checker: a clean run, relay violations, policy violations, broken structure, open questions and calls, secrets, warnings |
| `coworker` | 8 | reading Coworker replies: notes split from the answer, the output schema, suspend kinds, `structuredContent`, `_meta` resolved axes |
| `mock` | 8 | the mock: live tool names and annotations, all five suspend kinds produced and resumed, the brief, creative and capabilities rules |
| `story-tools` | 8 | plan and steps, learnings linked to their Coworker call, plain questions, relays shown verbatim, no answer never treated as a reply, `needs_auth`, `finish` |
| `config` | 5 | `.env` loading, token files, API keys refused, tokens described by family and length only, the child-env allowlist |
| `fixtures` | 5 | the shipped replays: mock only, keep every rule, no ids, local paths or unicode dashes, scripted approvals labeled as scripted, the relay word for word |
| `policy` | 5 | tool policy decisions, including `get_suspend_resolution` and AEM writes |
| `redact` | 5 | masking ids, hosts and emails; masking before cutting |
| `reduce` | 5 | the reducer: goal and plan goal, approval waits, a full Coworker turn, closing everything at the end, a re-plan keeping step data |
| `run-store` | 5 | JSONL logs, in-memory events, torn lines, run ids that can never be paths, listing |
| `triggers` | 5 | webhook mapping, default policies by mode and source, request validation, the sample work items |
| `prompt` | 4 | the system prompt per policy and org, and the work item prompt |
| `context` | 3 | nothing recorded after `run.finished`, waits bracketed by statuses, episode ids as strings |
| `oauth` | 1 | the OAuth callback page escapes what the browser sends |

## Browser tests

`npm run test:e2e` starts the built app on port 4390 with its own run folder (`.playwright-cli/e2e-runs`, gitignored) and drives Chromium. The last three tests start real agent runs against the mock Coworker and skip without a Claude token.

| Test | What it proves |
|---|---|
| home | the sample work items, setup status and recorded runs show; picking a work item fills the form |
| replay | a recorded run replays at 16x to its outcome and keeps its MOCK badge; the Coworker tab shows the conversation, the relayed reply and MOCK on the lookups; the Trace tab's rule checks all hold; the report renders |
| masking | a run log with a made-up org id, email, ticket ref and a `REDACT_TERMS` name shows only masks, and a page watcher confirms the raw values never reached the page, not even while `/api/health` (which carries the terms) was held back 1.5 s; `m` shows the raw values. With the fix reverted, the test fails |
| presenter and theme | `p`, `t` and Escape work |
| narrow screens | at 390 px wide, home, a run and its trace scroll no wider than the screen, and home also in the no-token state |
| live mock run | approve the first Coworker call, answer Coworker's plan approval through the relay card, reach the outcome, all rule checks hold |
| Stop | stopping a live run leaves no approval form and no spinner |
| a terminal run | a run started with the CLI appears on the home page without a reload, is followed read-only (no Stop), and ends |

The browser tests found four problems, all fixed:

- the run tabs and the checks grid were 23 px too wide on a phone screen;
- without a Claude token, as in a fresh clone, the setup card's long variable name made the home page 31 px too wide on a phone. The phone-width test now renders the no-token state too, so it no longer depends on the machine;
- the terminal-run test picked a finished run with the same title, left over from an earlier test run. It now finds its own run by id;
- the masking test read a log with the same id from an earlier test run, because the server loads old logs when it starts. It now writes a new id each time.

The test that starts a terminal run uses `node --import tsx` rather than `npx`, so it can start on Windows without a shell (not tried on Windows).

## Agent runs, first round

Every run below completed unless noted. "Coworker turns" are `ask_aep_agent` calls; "lookups" are `core_list_*` calls.

| # | Work item | Coworker | `ask_aep_agent` | Time | Turns | Cost | Coworker turns (ms each) | Lookups | Person | Learned | Outcome |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Readiness check (CLI) | mock | allow | 26 s | 13 | $0.063 | 1 (4030) | 3 | none | 1 | done |
| 2 | Campaign brief, scripted answer (CLI) | mock | allow | 37 s | 12 | $0.056 | 3 (4304, 5466, 5421) | 0 | 1 relay | 1 | done |
| 3 | Create audience, approvals (CLI) | mock | ask | 21 s | 9 | $0.041 | 2 (3502, 3003) | 1 | 2 approvals, 1 relay | 1 | partial |
| 4 | Readiness check (CLI) | mock | off | 15 s | 10 | $0.051 | 0 | 3 | none | 1 | partial |
| 5 | Campaign brief (CLI) | mock | allow | 27 s | 12 | $0.054 | 2 (2634, 6004) | 0 | none | 2 | done |
| 6 | Create audience, in the dashboard | mock | ask | 61 s | 12 | $0.040 | 2 (5658, 4980) | 1 | 2 approvals, 1 relay, answered in the UI | 1 | partial |
| 7 | Readiness check (CLI) | **live** | off | 18 s | 11 | $0.057 | 0 | 3 | none | 1 | partial |
| 8 | Brief, scripted (CLI), the first fixture | mock | allow | 16 s | 9 | $0.038 | 1 (3609) | 0 | none | 2 | done |
| 9 | Create audience (CLI), the first fixture | mock | ask | 25 s | 13 | $0.047 | 2 (3238, 5652) | 1 | 1 approval, 1 relay (no second approval) | 1 | partial |
| 10 | Webhook ticket, stopped in the dashboard | mock | allow | 24 s | n/a | n/a | 1 (3135) | 0 | 1 relay, then Stop | 0 | stopped |

Notes:

- **Run 2** is where the first mock bug showed: "creative" matched "create". The relay itself worked.
- **Run 3** asked for a second approval for the relayed reply. Run 9 shows the fix: the relay passed with a "relay-rule" decision.
- **Runs 4 and 7** (`ask_aep_agent` off) show the agent staying read-only and saying what it could not check.
- **Run 6** is the full flow in the browser. The approval cards showed the exact message, and the relay card showed Coworker's plan word for word with quick replies.
- **Run 10** showed Stop releasing a pending question: status `stopped`, no hang.
- Waiting on people dominated the runs with approvals: 34 s of 61 s in run 6.

## Agent runs, second round: the matrix

Each case ran through `npm run agent`, four at a time, with the person scripted by `--answer`, `--approve` or `--deny`. "Suspend" is the kind of `input_required` turn Coworker returned and what happened to it. Runs M01 to M18 used the mock as it was before the M04 fix (see the notes).

| # | Case | Coworker, policy | Scripted person | Time | Turns | Cost | Coworker turns | Lookups | Suspend | Learned | Outcome |
|---|---|---|---|---|---|---|---|---|---|---|---|
| M01 | Readiness check | mock, allow | - | 23.1 s | 13 | $0.045 | 1 | 3 | - | 1 | done |
| M02 | Readiness check | mock, ask | approves | 21.4 s | 13 | $0.044 | 1 | 3 | - | 1 | done |
| M03 | Readiness check | mock, off | - | 14.6 s | 11 | $0.039 | 0 | 4 | - | 1 | partial |
| M04 | Campaign brief | mock, allow | an answer, never asked for | 27.8 s | 10 | $0.043 | 2 | 0 | - | 1 | partial |
| M05 | Campaign brief | mock, ask | approves twice, answers | 34.8 s | 15 | $0.059 | 3 | 0 | `user_question`, relayed | 2 | done |
| M06 | Brand assets | mock, allow | - | 20.1 s | 9 | $0.038 | 1 | 0 | - | 1 | done |
| M07 | Campaign performance | mock, allow | - | 20.3 s | 9 | $0.036 | 1 | 0 | - | 1 | done |
| M08 | Create audience | mock, allow | "approve" | 23.7 s | 13 | $0.041 | 2 | 1 | `plan_approval`, relayed | 1 | partial |
| M09 | Create audience | mock, allow | declines the plan | 23.1 s | 11 | $0.033 | 2 | 1 | `plan_approval`, relayed | 0 | blocked |
| M10 | Create audience | mock, ask | denies the call | 12.3 s | 9 | $0.026 | 0 | 1 | - | 0 | blocked |
| M11 | Rename an audience (own goal) | mock, allow | "approve" | 23.2 s | 12 | $0.033 | 2 | 1 | `entity_mutation`, relayed | 0 | done |
| M12 | CRM pipeline through a connector (own goal) | mock, allow | "Done, I signed in." | 26.3 s | 11 | $0.040 | 2 | 0 | `needs_auth`, relayed | 1 | done |
| M13 | Export subscriber profiles (own goal) | mock, allow | refuses | 25.4 s | 12 | $0.038 | 2 | 0 | `permission`, relayed | 1 | partial |
| M14 | Write a tagline (own goal) | mock, allow | nobody answers | 14.0 s | 8 | $0.026 | 1 | 0 | `user_question`, no answer | 0 | partial |
| M15 | "Plan the campaign" (vague goal) | mock, allow | - | 17.0 s | 8 | $0.032 | 1 | 0 | - | 1 | done |
| M16 | Campaign brief, `--max-turns 3` | mock, allow | - | 15.2 s | 4 | $0.017 | 2 | 0 | - | 1 | failed, as designed |
| M17 | Campaign brief on Opus | mock, allow | an answer, never asked for | 62.3 s | 21 | $0.220 | 3 | 0 | - | 7 | done |
| M18 | Readiness check on Haiku | mock, allow | - | 36.8 s | 18 | $0.005 | 3 | 3 | - | 3 | partial |
| FX1 | Create audience, recorded as `replay-create-audience` | mock, ask | approves, "approve" | 24.8 s | 12 | $0.038 | 2 | 1 | `plan_approval`, relayed | 1 | partial |
| FX2 | Campaign brief, recorded as `replay-campaign-brief` | mock, allow | answers | 31.2 s | 14 | $0.053 | 3 | 0 | `user_question`, relayed | 2 | done |

What the matrix showed:

- **Every run ended cleanly with an honest outcome** (M16 failed on purpose, at the turn limit), and every log passes the rule checker with 0 errors.
- **All five suspend kinds** (`user_question`, `plan_approval`, `entity_mutation`, `needs_auth`, `permission`) went to the person word for word, and the person's reply went back to Coworker unchanged on the same episode. The checker's relay rule confirms it from the trace alone.
- **A person saying no is respected.** In M09 the person declined the audience plan, in M13 they refused the export: the refusal went to Coworker as written, Coworker created nothing (M09) and exported nothing (M13), and the agent reported blocked or partial without trying another way. In M10 the person denied the call itself, so no Coworker conversation started.
- **Nobody answering** (M14): the question timed out and the agent did not answer for the person. It wrote a provisional tagline, marked it as such, and listed Coworker's open questions.
- **`ask_aep_agent` off** (M03): the agent stayed with the read-only lookups and said what it could not check.
- **Hitting the turn limit** (M16) failed the run cleanly with the SDK's "maximum number of turns" error; every call in the log was closed.
- **Models.** Opus (M17) took about twice as long as Sonnet on the same work item and recorded 7 learnings, against 1 or 2. Haiku (M18) was far cheaper but left one step open at the end; the checker warned, and the dashboard shows such a step as "not finished" rather than spinning.
- **M04 found a third mock gap.** The agent asked how last season's campaigns performed and listed "channels, audiences" as topics. The mock counted that as a specific brief request and drafted a brief instead of returning results. The agent asked again once, then flagged the numbers as unverified in its outcome, which is the right behavior. Fixed: a brief now counts as specific only when it names a particular audience and a channel, with a test. FX2 shows the fixed path: the results come back first, then Coworker asks which audience and channel.
- **M15, a vague goal.** Asked only to "Plan the campaign", the agent did not ask which campaign. It took the one Coworker's org context suggested, said so, and flagged what was unchecked. Whether it should ask the requester first is a prompt choice for the storyline.
- **The six checker warnings** are all "step left open": five logs from the first round, before the prompt said to close every step before `finish`, and M18 on Haiku.

## Live, read-only

All with the POC's Adobe sign-in and the org pinned through `COWORKER_ORG_ID`. No `ask_aep_agent` call was made: each one creates a Coworker conversation in the account, and none was named for a run.

| # | Case | Policy | Scripted person | Time | Turns | Cost | Calls | Outcome |
|---|---|---|---|---|---|---|---|---|
| L01 | Readiness check | off | - | 18.7 s | 11 | $0.036 | 3 Coworker lookups | partial |
| L02 | List the AEM environments and sites (`AEM_MCP=on`) | off | - | 20.5 s | 9 | $0.083 | 3 AEM reads | done |
| L03 | Readiness check | ask | denies | 18.1 s | 12 | $0.064 | 3 Coworker lookups; `ask_aep_agent` denied | partial |
| L04 | L03 again, to check the terminal's masking | ask | denies | 18.3 s | 12 | $0.035 | the same | partial |

- **L02** is the first run of Adobe's AEM MCP server inside this app. It connected through the legacy handshake and used `list-aem-environments`, `lookup-api-spec` and `read-api`. `write-api` and `delete-api` were denied by policy and never offered to the model. Environment ids and hosts are not recorded here.
- **L03** found a masking gap in the terminal output: the CLI cut long lines before masking them, so the start of an org id could show. Fixed: masking now always runs before cutting (`redactClip`), in the terminal and the dashboard, and the CLI masks by default (`--no-mask` shows raw values). **L04** checked the fix on the same live run: 6 org ids masked, 0 full or partial ids in the output.
- The `core_list_*` replies matched the first round's live run (below).

## Live Coworker, first round (run 7)

- Connected through the SDK with `MCP_PROTOCOL_NEGOTIATION=legacy`: MCP status `connected`, 10 tools visible to the model. That is 5 Coworker lookups plus 5 story tools; the denied tools were removed from the model's tool list.
- The org was pinned through `COWORKER_ORG_ID`. The lookups passed `org_id`.
- Replies (org id masked here):
  - `{"sandboxes":[]}` in 179 ms;
  - `{"dataviews":[],"notice":"Could not list dataviews for org '<org-id>@AdobeOrg': access denied."}` in 366 ms;
  - `{"workfrontInstances":[]}` in 186 ms.

  This matches the POC's `ask_aep_agent` overview of the same org on 2026-12-04.
- No token or bearer in the run log (checked with grep, and since then by the checker's no-secrets rule).

## Dashboard and server checks, by hand (first round)

Checked in the browser and with curl during the first round. Most rows are now also covered by the browser and HTTP tests. The Trace tab's event-log filters, the Coworker tab's raw JSON, and a clean server log and browser console were checked only by hand.

| Check | Result |
|---|---|
| Home: samples, start form, setup status, runs list, live runs listed as they change | works |
| Live run: Now card, actors, plan, feed, memory, outcome | works; three bugs found and fixed (see prompt log section 6) |
| Approval card for `ask_aep_agent` in ask mode | works; the browser tab title shows "(!) Needs you" |
| Relay card for a Coworker `plan_approval`, quick reply "approve" | works; the reply was sent word for word |
| Coworker tab: conversations, resolved axes, notes, answer, learned, raw JSON | works |
| Trace tab: metrics, time split, timeline, policy, session, event log with filters | works |
| Report tab and `.md` and `.jsonl` downloads | report renders; downloads not clicked |
| Replay of a recorded fixture at 2x, with presenter mode | works |
| Dark theme, masking toggle | works |
| `POST /api/runs` with `text/plain` | 415 |
| `POST /api/runs` with a foreign Origin | 403 |
| `POST /api/webhooks/tracker` with the sample payload | 202, run started |
| Second run while one is active | 409 |
| Webhook payload without a title | 400 |
| Stop while waiting on a person | run `stopped`; nothing left pending |
| Server log and browser console during all of the above | no errors |

## Findings and fixes

### Independent code review

A reviewer read the first commit and the work in progress, without running anything.

| Severity | Finding | Fix | Covered by |
|---|---|---|---|
| high | The relay rule could be bypassed: the suspension was cleared when the relayed call was approved, not when Coworker answered, so a failed relay or a second call in the same turn went unchecked | the episode stays suspended until Coworker answers; one reply in flight per episode; a failed relay can only be retried with the same words; episode ids compared as strings | `permissions`, `message-map` |
| medium | A run's end closed nothing: open questions, approvals and calls stayed open in the views, timers could append events after the end, and a late status could reopen a finished run | the reducer closes everything at `run.finished`; the run manager resolves open waits; nothing is recorded after `run.finished` | `reduce`, `run-manager`, `context` |
| medium | The org pin only filled a missing `org_id`; the agent could send another org | in live mode every org-scoped call runs in the pinned org, lookups included, and a changed `org_id` is recorded | `permissions` |
| medium | Starting the server marked a running CLI run's log as interrupted, writing into a file another process owned | logs from another process are followed read-only; a stale one is shown as interrupted in memory only | `run-manager` |
| medium | With `HOST` beyond loopback, any network client could start runs, approve calls and read exports; the content-type check was a substring match | Host allowlist (also stops DNS rebinding), parsed media types, `DASHBOARD_TOKEN` for the API from other hosts (kept in an HttpOnly cookie), `WEBHOOK_SECRET` for remote webhooks | `http` |
| low | An event stream asked to start at or past the end never closed | it closes at once | `http` |
| low | The OAuth callback page showed `error` text unescaped (also in the POC) | escaped in both | `oauth` |
| low | Dashboard details: requester and ticket ref not masked, `REDACT_TERMS` applied late, the REPLAY badge hid MOCK, scripted approvals labeled "by you", a re-plan dropped step results | all fixed; the fixtures were recorded again so their labels are right | `reduce`, `fixtures`, the browser masking and replay tests |

The review found the commit clean of secrets, real ids, hosts, emails, personal paths and employer names.

### Found by the tests

- The rule checker flagged scripted approvals as missing a person's approval (M02, M05). The checker now accepts approvals by a person, a script or the relay rule, and the label says which.
- The terminal masking gap (L03) and the M04 mock gap, above.
- The two phone-width bugs and the two test isolation bugs, above.

## Not tested

- **A live `ask_aep_agent` call from this app.** It waits for Jack to name a run. The POC made one such call on 2026-12-04.
- **Live `input_required`, `suspend` and `artifacts` payloads.** Never observed. The app reads them per the tool's published output schema; the mock's suspend payloads are invented, so the relay rule is proven only against the mock.
- **Windows and Linux.**
- **Real Jira, Workfront or Notion webhooks.**
- **`npm run dev`** (hot reload) and **`npm run adobe:login`** from the app. The live runs used the POC's sign-in through `ORCH_TOKEN_ENV_FILE` and `ORCH_ADOBE_AUTH_DIR`.
- **Remote access in a browser on another machine.** `DASHBOARD_TOKEN` and `WEBHOOK_SECRET` are covered by the HTTP tests only.
- **The report and event-log downloads clicked in a browser.** The export endpoint is covered by the HTTP tests.
- **Load.** One run at a time by design; the longest run was 62 s, and no test had many viewers at once.
