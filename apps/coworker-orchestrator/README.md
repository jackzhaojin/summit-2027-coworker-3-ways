# coworker-orchestrator: an AI agent with Adobe CX Coworker as its coworker

A goal-driven agent built on the Claude Agent SDK, with a live dashboard for the demo. A work item arrives from a ticket, a webhook or the dashboard, and Claude owns it end to end: it plans, does the work and delivers the result. Claude knows a lot in general. It does not have the company's Adobe memory:

- **semantic memory:** what is actually in their Adobe org (sandboxes, audiences, data, assets, Workfront);
- **procedural memory:** how the content supply chain work is done there, in Adobe.

Adobe CX Enterprise Coworker has both, so Claude works with it like a colleague. The dashboard shows who holds the work at each moment (Claude, Coworker or a person), what Claude is trying to do, how it is using Coworker, what Coworker returns, what Claude learned, and a full trace of every call.

This is the story app planned in [ai-docs/2026-12-04-intent-and-first-poc](../../ai-docs/2026-12-04-intent-and-first-poc/status-and-next.md). It builds on the [POC](../../references/poc/claude/cx-coworker-agent-sdk-poc/): the subscription-token isolation, the own OAuth client for Adobe's MCP servers and the legacy MCP handshake Coworker needs are copied from there. The storyline and use case are not fixed yet, so the agent is generic: any work item, any trigger.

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

`npm run dev` serves the dashboard with hot reload on port 4281 and the API on 4280.

## Three ways to run it

| Mode | Needs | What answers as Coworker |
|---|---|---|
| **Replay** | nothing | A recorded run played back event by event, with its original timing, sped up. Nothing is called. |
| **Mock** | Claude token | `src/server/coworker/mock.ts`: same server key, tool names, input fields and annotations as the live server, and replies in the same shape, about a fictional brand ("Kestrel & Fern Outfitters"). Nothing reaches Adobe. |
| **Live** | Claude token + Adobe sign-in | Adobe's CX Coworker MCP server (`https://mcp.coworker.experience.adobe.io`), as you. |

Mock, live and replay go through one code path: only the `mcpServers` entry differs. A MOCK, LIVE or REPLAY badge shows on the run and on every Coworker answer, so made-up answers never read as real ones.

## How a run works

1. A trigger becomes a `RunRequest`: a goal, details, where it came from, mock or live, and the policy for `ask_aep_agent`. Triggers are the dashboard form, the sample work items in `fixtures/requests/`, `POST /api/webhooks/:name` and the CLI.
2. The engine (`src/server/engine/run-engine.ts`) starts one Agent SDK `query()`. It runs on `CLAUDE_CODE_OAUTH_TOKEN` only, with an allowlisted child env, an isolated config dir, no settings and no built-in tools. Its MCP servers are:
   - `coworker` (mock or live);
   - optionally `aem` (live, read-only);
   - `story`: in-process tools the agent calls to report its plan (`set_plan`), what it is doing now and how it is using Coworker (`update_step`), what it learned (`note_learning`), a question for a person (`ask_human`) and the outcome (`finish`). The dashboard is driven by these, never by parsing the agent's prose.
3. Everything becomes a run event (`src/shared/events.ts`, schema v1): SDK init, tool policy, agent text, plan and steps, every tool call with input, result, structured content, `_meta` and execution time, Coworker turns, approvals, questions, token usage, outcome and totals. Events are appended to `.runs/<run-id>.jsonl` (gitignored) and streamed over SSE. The dashboard rebuilds every view from them with one reducer (`src/shared/reduce.ts`), so a refresh, a second viewer and a replay all see the same thing.

### Tool policy

Decided before the run starts, shown on the Trace and Coworker tabs:

| Tool | Policy |
|---|---|
| `core_list_*` (orgs, sub-orgs, sandboxes, data views, Workfront instances) | always allowed: read-only lookups |
| `ask_aep_agent` | per run: **off** (blocked), **ask** (a person approves each call in the dashboard) or **allow** (named for this run). Each live call starts a Coworker conversation in your Adobe account. |
| `get_suspend_resolution` | always denied: Coworker says only its own UI widget may call it |
| anything with a write verb or `destructiveHint` (AEM `write-api`, `delete-api`) | always denied |

Defaults: mock runs allow `ask_aep_agent`. Live runs started from the dashboard or the CLI have it off until you choose. Live webhook runs use **ask**, so a person approves each Coworker turn. `ask_aep_agent` always goes through `canUseTool`, even when allowed, so two rules hold for every call:

- **The relay rule.** When Coworker answers `status: "input_required"` (a question, a plan approval, a change in Adobe, a permission, a connector sign-in), its turn is waiting for the end user. Coworker's own tool description says the caller must not answer for them. The agent must call `ask_human`, and the dashboard shows Coworker's prompt word for word. The next call on that `episode_id` is refused until a person replied. Then it carries the person's reply exactly as written, and the app replaces the agent's wording if it differs. That reply is the person's consent, so it needs no second approval.
- **The org pin.** In live mode, `COWORKER_ORG_ID` is added to every `ask_aep_agent` call that lacks an `org_id`. The Coworker token has no org claim.

## The dashboard

- **Home:**
  - the inbox of sample work items, and a form to write your own;
  - start options: mock or live, the `ask_aep_agent` policy, the model;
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
- **Needs you:** questions and approvals appear on top of every tab, and the browser tab title changes. Coworker's prompts are shown word for word, with quick replies for plan approvals.
- **Display controls:**
  - **Presenter** (`p`): bigger type, the story only;
  - **Mask ids** (`m`, on by default): masks org, user and episode ids, AEM hosts, Workfront hosts and emails, plus any `REDACT_TERMS`, for recordings and screenshots;
  - **Dark / Light** (`t`);
  - **Replay** on any finished run: 1x to 16x, scrub, Space to play and pause; long waits are shortened.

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

- `--coworker mock|live` and `--actions off|ask|allow` (or `--allow ask_aep_agent`) choose the mode and the policy.
- `--answer "..."` (repeatable) and `--approve` script the person, for tests and recordings.
- Questions and approvals are asked in the terminal when it is interactive.

`npm run fixture -- <run-id> <name>` turns a finished **mock** run into a public replay fixture. It masks ids, applies `REDACT_TERMS`, refuses live runs, and refuses to write if it finds anything that looks like an org id, a token or a local path. Read the file before committing it.

## What was tested

Tested on macOS on 2026-12-04 and 2026-12-05 (US Eastern), Agent SDK 0.3.337 (Claude Code 2.1.337), claude-sonnet-5-5. Details and numbers are in [ai-docs/2026-12-04-coworker-orchestrator/test-results.md](../../ai-docs/2026-12-04-coworker-orchestrator/test-results.md).

- 31 unit tests (`npm test`) and both typechecks (`npm run typecheck`) pass.
- Mock runs from the CLI, with a real Claude token:
  - readiness note;
  - brief with a Coworker question relayed to a scripted person;
  - audience creation with per-call approval and a relayed plan approval;
  - `ask_aep_agent` off.
- Dashboard in a browser:
  - a mock run with two approvals and a relayed plan approval answered in the UI;
  - webhook start, Stop while waiting on a person;
  - replay, presenter mode, dark theme, mask;
  - request guards (415 for non-JSON, 403 for a foreign Origin, 409 for a second run).
- Live, read-only, against Adobe's Coworker server: `core_list_sandboxes`, `core_list_dataviews` and `core_list_workfront_instances` in the pinned org, through the SDK with the legacy handshake.

Not tested:

- **A live `ask_aep_agent` call from this app.** Each one creates a Coworker conversation in the account, so it waits for someone to approve a run. The POC made one such call on 2026-12-04.
- **`artifacts` and `suspend` payloads, and `status: "input_required"`, from the live server.** They were never observed. The app reads them per the tool's published output schema and shows them generically; the mock's suspend payloads are invented.
- **The AEM server inside this app** (`AEM_MCP=on`).
- **Windows and Linux.**
- **Real Jira, Workfront or Notion webhooks.**

Adobe's Coworker docs say Coworker cannot be connected to custom agentic harnesses outside the supported AI platforms. Results from this app are observations, not a supported path.

## Layout

```
src/shared/     events.ts (the run event schema), reduce.ts (state from events), coworker.ts
                (reading Coworker replies), redact.ts, report.ts
src/server/
  main.ts       Hono server: API, SSE, webhook, the built dashboard
  cli.ts        terminal runner
  engine/       run-engine.ts (the query), story-tools.ts, policy.ts, prompt.ts, context.ts, readonly.ts
  coworker/     connect.ts (mock or live), mock.ts, oauth.ts, mcp-http.ts, servers.ts (copied from the POC)
  runs/         run-store.ts (JSONL logs), run-manager.ts (one active run, people in the loop)
  triggers.ts   samples, form and webhook into a RunRequest
src/web/        React dashboard (Vite)
fixtures/       requests/ (sample work items), webhooks/, replays/ (recorded mock runs)
test/           node:test unit tests
```

Gitignored local state: `.env`, `.adobe-auth/`, `.claude-config/`, `.runs/`, `.browser-profile/`, `dist/`.

## Security notes

- The server listens on 127.0.0.1 unless `HOST` says otherwise.
- POSTs must be JSON and, when a browser sends an Origin, come from the dashboard's own origin, so other web pages cannot start runs or answer questions.
- Neither the Claude token nor the Adobe bearer is ever put in an event. Every event is scrubbed of known secret values before it is written.
- Run logs keep real Adobe ids and stay local. The dashboard masks them by default.
- Fixtures are mock runs only.
