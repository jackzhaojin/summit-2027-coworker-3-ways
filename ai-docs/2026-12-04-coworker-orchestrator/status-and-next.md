# Status and what is next

Date: 2026-12-05, about 00:30 US Eastern. Update this file, or start a new dated folder, at the end of each working session.

## Done and verified

| What | Evidence |
|---|---|
| A goal-driven Claude Agent SDK agent that owns a work item and uses Coworker as its coworker: plan, steps, learnings, deliverable | `apps/coworker-orchestrator/`; `test-results.md`, runs 1 to 9 |
| Mock Coworker with the live server's tool names, inputs, annotations and reply shapes | `src/server/coworker/mock.ts`; live `core_list_*` keys matched on 2026-12-05 |
| Live Coworker through the app: SDK connected with the legacy handshake, org pinned, read-only lookups | `test-results.md`, run 7 |
| Coworker relay rule enforced in code; relayed replies need no second approval | `test-results.md`, runs 2, 3 and 9; the browser run |
| Per-run `ask_aep_agent` policy (off, ask, allow) and approvals in the dashboard | runs 3, 4, 6 and 9 |
| Run event schema v1, JSONL logs, SSE, one reducer for server and dashboard | `src/shared/`; 31 unit tests |
| Dashboard: Home, Story, Coworker, Trace, Report, Needs you, replay, presenter, mask, dark theme | browser checks in `test-results.md` |
| Generic webhook trigger, one active run, Stop, request guards | `test-results.md` |
| Two public replay fixtures (mock data only), scanned before commit | `apps/coworker-orchestrator/fixtures/replays/` |

## Done, not verified

- `npm run dev` (hot reload), `npm run adobe:login` from the app, the report and event downloads, `AEM_MCP=on`.
- Windows and Linux paths.
- The relay rule against a real Coworker `input_required` turn. It is tested only against the mock, whose suspend payloads are invented.

## Waiting on a person

- **Jack:** name a run for a live `ask_aep_agent` test from the app, and the org. It creates a Coworker conversation in the account. This would show whether live replies carry `artifacts` or `suspend`, and record a live run (local only, never a fixture).
- **Jack:** confirm the reading of "don't worry about access for now". It was taken as "don't depend on product access", and the read-only rule was kept. If it meant to drop the rule, the defaults in `triggers.ts` change.
- **Jack and Gary:** pick the storyline and use case. The sample work items and the mock's fictional brand are placeholders.
- From the first session, still open:
  - the claude.ai connector error text;
  - the Adobe feedback email;
  - Gary's GitHub username;
  - asking Adobe whether a custom client is fine for the demo.

## Next pieces (suggested order)

1. **The storyline.** Once Jack and Gary pick the campaign, rewrite `fixtures/requests/` and the mock's scenario to match. Write the demo script in `patterns/2-inbound/` and `docs/`, record a mock run as the fixture for rehearsal, and do one live run.
2. **A live `ask_aep_agent` run** (see above). Then adjust `src/shared/coworker.ts` and the Coworker card to what the live `suspend` and `artifacts` look like.
3. **Real triggers.** A Workfront event subscription or a Jira webhook mapper in `src/server/triggers.ts`, when the story picks one.
4. **Pattern 3.** A standalone HTTP MCP server in `mcp-servers/` for campaign or brand data, which the same dashboard can show. Find out first how Coworker registers external MCP servers.
5. **Maybe:**
   - render Coworker's own widget. `ask_aep_agent` declares `_meta.ui.resourceUri`, an MCP Apps resource; the dashboard could fetch and sandbox it.
   - export the trace to OpenTelemetry. Claude Code supports OTel telemetry, if an observability backend is wanted for the talk.

## For the next agent

- Read the root `CLAUDE.md`, then this folder in order: `initial-intent.md`, `prompt-log-0-story-app.md`, `decisions.md`, `test-results.md`, this file. The project's intent and the POC are in `../2026-12-04-intent-and-first-poc/`.
- The app's README has setup, modes, the policy, the dashboard tour and the CLI.
- To test without spending Coworker conversations, use the mock. `npm run agent -- --sample <name> --answer "..." --approve` scripts the person.
- Never turn a live run into a fixture. The exporter refuses, and that rule should stay.
