# Decisions and the thinking behind them

Date: 2026-12-04 to 2026-12-05 (US Eastern)

Each entry says what was decided, why, and who decided. Read this before changing any of it.

## The agent

- **A generic agent, not a scripted storyline.** Jack: build "enough generic code so that it all works" while the storyline is open. Any goal runs. The sample work items (`fixtures/requests/`) and the mock's fictional brand are placeholders for the real story.
- **The display is driven by story tools, not by parsing the agent's text.** The agent reports through in-process tools: `set_plan`, `update_step` (what it is doing now and how it is using Coworker), `note_learning` (semantic or procedural), `ask_human` and `finish`. Claude decided this: prose is unreliable to parse, and the recorded run had 0 thinking tokens to show. Jack's phrase "what the agent is trying to do at this point, and how it is using Coworker at this point" became the two fields of `update_step`.
- **The system prompt states the idea.** Claude knows a lot but not this company's Adobe memory, Coworker has it, and the agent must not invent org facts. It also tells the agent to use plain punctuation, after the first deliverables came back with em dashes (Jack's writing rule).

## Observability

- **The run event schema is the product** (`src/shared/events.ts`, v1). Every view, the report, replay and the CLI read the same events. They are appended to JSONL, streamed over SSE and rebuilt by one reducer shared by the server and the dashboard. Claude decided; the advisor review agreed.
- **Exact timing comes from the SDK.** `PostToolUse` `duration_ms` gives execution time, `tool_progress` drives live timers, and the result message gives turns, API time, tokens and notional cost.
- **Coworker replies are shown with everything observed live:** the message sent, `status`, `response` as markdown, Coworker's working notes split from the answer, `episode_id` continuity, `coworker_url`, the resolved org and sandbox (`_meta`), and latency. `artifacts` and `suspend` were never observed live, so they are shown as generic JSON.

## Mock, live, replay

- **One code path.** The server key (`coworker`), tool names, input fields and annotations are the same in mock and live. Only the `mcpServers` entry differs, so the policy, the relay rule and the dashboard behave the same.
- **The mock lives inside the app**, as an in-process `createSdkMcpServer`, not as a separate server in `mcp-servers/`. That gives zero setup for anyone with a Claude token. A standalone HTTP mock can come with pattern 3 if a recorded demo needs one. Claude decided.
- **Mock answers read like real ones, with no "this is a mock" in the text.** With the disclaimer, the agent kept reporting "it's a mock" inside its deliverables, which breaks rehearsals. Honesty is kept another way: MOCK badges on the run and on every answer, `_meta["mock/coworker"]` on every reply, and the README. Claude decided.
- **Replay is client-side, from the event log**, with the original timing sped up and long waits shortened. Recorded mock runs ship as fixtures, so anyone can demo with no tokens.

## Governance

- **The read-only rule stays.** `ask_aep_agent` is off by default for live runs. Each run picks **off**, **ask** (a person approves each call in the dashboard) or **allow** (named for this run). Live webhook runs default to **ask**, because a trigger must not grant it. Mock runs default to **allow**, since nothing reaches Adobe. Claude decided, from `CLAUDE.md`. Jack's "don't worry about access for now" was read as being about Adobe product access, not this rule; to confirm with Jack.
- **Coworker's relay rule is enforced in code, not only in the prompt.** After an `input_required` turn, the next call on that episode is refused until a person answered through `ask_human`. It then carries their reply word for word: the app replaces the agent's wording if it differs, and records that in the trace. This follows Coworker's own tool description, and the advisor recommended enforcing it. After the code review (2026-12-05) the episode stays suspended until Coworker actually answers, not until the relayed call is approved, and only one reply can be on its way per episode. A relayed call that fails can only be retried with the same words. Otherwise a failed relay, or a second call in the same turn, would have let the agent answer Coworker itself.
- **A relayed reply needs no second approval.** The person's own reply is their consent to continue that conversation. The first browser test asked twice, which was friction with no safety gain. Claude decided.
- **`get_suspend_resolution` is always denied.** Coworker's description says only its widget may call it.
- **The org pin is forced, not filled in.** In live mode with `COWORKER_ORG_ID` set, every Coworker call that takes an `org_id` runs in that org, whatever the agent wrote; lookups go through `canUseTool` for this without asking anyone, and a changed `org_id` is recorded. The first version only filled a missing `org_id`, so the agent could still pick another org from `core_list_orgs`; the code review caught it. The Coworker token has no org claim, and a person can belong to several orgs. A relayed reply keeps the suspended turn's org and sandbox.

## Server and safety

- **One active run at a time**, with Stop wired to the SDK's abort, which releases any pending question or approval. Claude decided; the advisor suggested it.
- **Localhost only by default, and nothing open when it is not.** The server answers only known host names (loopback plus `ALLOWED_HOSTS`), which also stops DNS rebinding. POSTs must be JSON (the media type is parsed), and a browser Origin must be one of those hosts, so another web page cannot start a run or answer a question. From any other host the API needs `DASHBOARD_TOKEN` (kept in an HttpOnly cookie after the dashboard asks once) and webhooks need `WEBHOOK_SECRET`; without them those calls are refused. The first version let any network client drive runs once `HOST` was opened; the code review caught it. Claude decided.
- **Secrets never reach an event.** The engine scrubs every event of the Claude token and the Adobe bearer and refresh token before writing it, as insurance on top of never putting them there.
- **"Mask ids" is on by default in the dashboard,** for recordings. Run logs keep real ids, locally and gitignored, so live debugging still works. Masking always runs before text is cut, because a cut can split an id so the pattern no longer matches it; a live run showed the start of an org id in the terminal that way. The terminal runner masks by default too (`--no-mask` shows raw values). Claude decided.
- **Public fixtures come only from mock runs.** The exporter refuses live runs and scans for org ids, tokens and local paths before writing.

## Repo and setup

- **Copied, not imported, from the POC:** `oauth.ts`, `mcp-http.ts`, `servers.ts`, `jwt.ts` and `readonly.ts`, plus the credential-isolation logic (`CLAUDE.md` rule). No root workspace yet.
- **Credentials for testing.** The app reads the POC's token file and Adobe sign-in through `ORCH_TOKEN_ENV_FILE` and `ORCH_ADOBE_AUTH_DIR`, instead of copying secret files around. The advisor suggested it. Live calls from the app therefore used the POC's registered OAuth client. A fresh `npm run adobe:login` in the app registers its own client under its own name.
- **Stack: Hono, React with Vite, and plain CSS.** No component library, so the look can be shaped for the stage: three actor colors (Claude terracotta, Coworker blue, You green), a presenter mode, and light and dark themes. Claude decided.
- **A local preview config** (`.claude/launch.json`) points at one person's token files, so it is gitignored.

## Testing round (2026-12-05)

Jack: "we should do as much testing as we can, and focus on thoroughness of coverage", and token cost matters less on a subscription token.

- **The rules are checked from the trace, not only in code.** `src/shared/check.ts` checks one run's events against the run rules: order and lifecycle, every call answered, no denied call ran, approvals given, Coworker's questions relayed and answered word for word, the widget tool never called, steps closed, an outcome, evidence for learnings, no secrets. The same checks run in the tests, over every log with `npm run check:runs`, and on the Trace tab, so anyone watching can see the run kept its rules. Claude decided.
- **A scripted person is labeled as one.** `--answer`, `--approve` and `--deny` are recorded as "by script", never "by you", and the checker accepts a person, a script or the relay rule as the approver. The first fixtures said "Approved by you" for a scripted approval; they were recorded again. Claude decided, from the code review.
- **A run belongs to the process that runs it.** The dashboard follows a run started in the terminal live and read-only, and shows a log whose process died as interrupted, in memory only. It never writes another process's log. The first version appended "interrupted" to a log the CLI was still writing. Claude decided, from the code review.
- **A run's end closes everything.** At `run.finished` the views close open questions, approvals and calls, open waits are released, and nothing more is recorded, so a late timer cannot rewrite how a run ended. Claude decided, from the code review.
- **Tests at three levels.** Unit and integration tests use recorded SDK message shapes and the in-process mock, with no network. Browser tests run the built app on their own port and run folder; the ones that start agent runs skip without a Claude token. Agent runs with a real token cover the policies, every suspend kind, declines, nobody answering, the turn limit, three models and live read-only calls. Claude decided; Jack's instruction set the depth.
- **Still no live `ask_aep_agent` call.** Token cost no longer limits testing, but each call creates a Coworker conversation in the account, and the read-only rule needs a person to name it. The live runs used `off` or `ask` with a scripted deny.
- **The mock asks before drafting a brief** unless the request names a particular audience and a channel. Otherwise the mock drafted briefs from requests that only listed "audiences" as a topic, and the fixtures could not show Coworker asking a question. Claude decided.

## Live integration (2026-12-05, second session)

Jack: "let's make sure we at least call a few Ask ADP [ask_aep_agent] agents to make sure we understand this actually works. And you don't need me to do this, I don't think. Just make the API call."

- **What that named, and what it did not.** It covered `ask_aep_agent` conversations in the trial org, approved by Claude (allow mode, a scripted approval, or a click in the dashboard). It did not cover changes in Adobe: every plan, change or permission was declined, and every scripted reply ends by refusing changes. Every call was pinned to the trial org, because the user belongs to a second org the repo rules forbid. Live runs went one at a time. Claude decided the scope; the advisor agreed and added the stop rules.
- **The person's prompt comes from Coworker's structured reply.** Live, a question's text holds no questions: they are in `suspend.questions`. Relaying `response` verbatim, as the tool's description says, would have shown the person nothing to answer. The app builds the prompt from `suspend.context` and `suspend.questions` (or the plan), in Coworker's own words, adding only numbers and labels. The full `response` stays one click away. Claude decided.
- **A question form, with the exact reply shown before it is sent.** Each question gets a field, its options become buttons, and the reply is "Header: answer" lines. The person sees that text, and it is what goes to Coworker word for word. Claude decided.
- **The agent is told what Coworker asked.** The model never sees `suspend`, so the relay result includes the person's prompt. It still sends the person's reply word for word. Claude decided.
- **Coworker gets the requester's words when they fit.** Coworker's tool description asks for the user's request in their own words, because it picks its view from the wording. The prompt now says so. In the next live brief run, Coworker answered with its brief questions instead of drafting from defaults.
- **The mock follows the live contract, including what the model sees.** Same input fields, a text block with the same four keys, the same question and plan payloads, a line for the calling agent. Otherwise mock runs would take a different path from live ones. Shapes never seen live stay marked as invented. Mock episode ids stay `mock-ep-0001`: 19-digit ids would be masked in fixtures and could merge two conversations into one in a replay.
- **A direct probe applies the app's rules itself.** `npm run probe` bypasses `canUseTool`. So it refuses to start without the org pin, calls only the lookups and `ask_aep_agent` (and that only with `--allow ask_aep_agent`), never calls `get_suspend_resolution`, and masks what it prints. The advisor asked for this.
- **Live tests are opt-in and check invariants, not words.** `COWORKER_LIVE_TESTS=1` and `E2E_LIVE=1`, never in `npm test` or the default `test:e2e`. They say how many conversations they create. The model's wording varies, so agent runs are checked for the rules, the org pin, exact episode ids and schema matches. Deterministic assertions go in the direct contract test.
- **Only this server's own run blocks a new one.** The server always worked that way. The dashboard's Home also counted runs followed from a terminal, and logs left by a crash, until they went stale after 5 minutes. Claude decided, after a test run showed it.
- **Signed links are masked.** With "Mask ids" on, a link Coworker returns for a file it wrote loses its signature, so it no longer opens. That is the point when recording. Turn masking off to follow it.


## One live change in AEM Assets (2026-12-05, third session)

Jack: "Yeah, let's get it tested end to end. And yeah, let's use the agents... let's give it a try. I know we have AM [AEM] assets, so if you can try to use it to AM assets, that would be good. And this will be a agentic MCP connection."

- **What the yes covered.** One change in AEM Assets, in the trial org, made by Coworker through the agent run, with Claude approving Coworker's plan as Jack's stand-in. Everything else stayed as before: the org pin, one live run at a time, and any other plan, change or permission declined. Claude decided the reading; the advisor agreed.
- **The change: one new, empty, uniquely named collection.** It adds one object and edits nothing that exists, and a count before and after shows whether it happened. A folder was ruled out because AEM's folder API returned a server error even for Jack's own read-only sign-in. Edits to existing assets were ruled out until Jack names one. Claude and the advisor decided.
- **Claude never writes to AEM itself.** The app's AEM connection stays read-only, and the AEM MCP server's write tool was not used from a script either. The test was whether the agents can do it. Claude decided.
- **At most three attempts, then stop.** After the first rejection, the missing field's values had to come from an Adobe source that can be cited, not from a guess. The third attempt asked Coworker to send the values that Adobe's published experimental Assets API names. Coworker left them out of its call, so they never reached AEM, and AEM rejected the call as before. That used up the third attempt, so the attempts stopped. Still open: whether Coworker will send a field its own schema does not list. One more attempt needs Jack's yes. The advisor set the cap and the rule on sources, and later pointed out that the values were never sent.
- **Approvals are a plain "Approve."** Live, an approval with conditions added read as a change request, and Coworker revised its plan. The conditions belong in the work item, so the reply stays plain. The plan card says so and offers only the app's replies. Claude decided after LC1; the advisor corrected its own earlier advice to bound the reply.
- **Coworker's plan is the approval, never the agent's question.** In LC3 the agent asked the person to approve the exact request itself, and then asked Coworker to make it without a plan. Coworker made the write at once and sent a different body than the one approved. The person can only see what Coworker will actually do in Coworker's own plan, so the prompt now has the agent ask for that plan in the same message as the change. It never asks the person to approve a change itself and never tells Coworker that a change is approved. Claude decided.
- **Relay cards show only the app's replies.** A suggestion written by the agent, sent with one click, would be Claude's words going to Coworker as the person's reply. The advisor spotted it; Claude fixed it.
- **The live suites keep declining.** `npm run test:live` and `e2e/live.spec.ts` decline every plan. An approved change is a one-off that Jack names, not something a test repeats. The advisor asked for this.
- **The agent checks Coworker's changes itself when it can.** With `AEM_MCP=on`, the prompt tells it to confirm a change in AEM through the read-only AEM tools before calling the work done. Claude decided.

## Live changes on hold, and the first talk write-up (2026-12-05)

Jack, after a yes to one more attempt: "Actually, we don't need to do more, at least for now. Let's create the documentation." And: "make sure that maybe the thing shows up nicely in GitHub so that I can show it to people without running it locally ... I like to date it so that later on ... can be like, hey, in this date I did this, we did this."

- **Live changes are on hold.** The extra plan-first attempt was called off before it ran. Every plan or change is declined until Jack asks again. Jack decided.
- **Talk write-ups go in the root `docs/`, dated, and read on GitHub with nothing to run.**
  - Each is named `yyyy-mm-dd-topic.md` for the day it records and is listed in `docs/README.md`, newest first.
  - It stays as it was on that day; later work gets a new dated file.
  - `CLAUDE.md` now says so.
  - Jack set the goal. Claude chose the formats: a GIF and a Mermaid diagram, both of which GitHub shows.
- **A small GIF is committed next to its write-up.**
  - The repo keeps recordings and renders out of git, but nothing else animates inside a GitHub page.
  - So one GIF under about 2 MB sits next to its write-up, rendered from a committed HTML source with `docs/tools/render-gif.mjs`. The first is 1.65 MB.
  - Claude decided, with the advisor. Jack can overrule.
- **Nothing from live run logs goes into talk material.**
  - The animation and the write-up use placeholders and the sample work item's fictional data.
  - The messages are marked as simplified.
  - AEM's rejection is described in our own words.
  - The route Coworker used for its create call was never reported, so it is drawn as Coworker's own route rather than guessed.
  - Claude decided, with the advisor.
- **The two Coworker observations stay public.**
  - Coworker once made a write without its own approval step, when the request did not ask for a plan.
  - It read AEM through AEM's MCP server after its direct route was refused.
  - Claude did not read either as a security weakness, and both were already in the ai-docs. Asked whether they could stay public in the talk write-up under the private-report rule, Jack said: "Keep them public." Jack decided.
