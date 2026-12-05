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
