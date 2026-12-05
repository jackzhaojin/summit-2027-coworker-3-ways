# Status and what is next

Date: 2026-12-05, about 01:05 US Eastern. Update this file, or start a new dated folder, at the end of each working session.

## Done and verified

| What | Evidence |
|---|---|
| A goal-driven Claude Agent SDK agent that owns a work item and uses Coworker as its coworker: plan, steps, learnings, deliverable | `apps/coworker-orchestrator/`; `test-results.md`, both rounds of agent runs |
| Mock Coworker with the live server's tool names, inputs, annotations and reply shapes, and all five suspend kinds | `src/server/coworker/mock.ts`; live `core_list_*` keys matched; matrix cases M05, M08, M11, M12, M13 |
| Live Coworker through the app: legacy handshake, org pinned, read-only lookups | `test-results.md`, run 7 and L01 to L04 |
| Live AEM MCP inside the app (`AEM_MCP=on`): reads only, writes never offered to the model | `test-results.md`, L02 |
| Coworker's relay rule enforced in code: word for word, one reply in flight, the episode suspended until Coworker answers, the suspended turn's org and sandbox kept | `permissions` and `message-map` tests; every matrix suspend; the checker's relay rule over every log |
| The org pin forced on every org-scoped Coworker call in live mode | `permissions` tests |
| Per-run `ask_aep_agent` policy (off, ask, allow); approvals and declines by a person or a script, labeled as such | matrix M02, M03, M05, M10; L03, L04; browser test |
| Run event schema v1, JSONL logs, SSE, one reducer, a rule checker over the trace (tests, `npm run check:runs`, the Trace tab) | 124 unit tests; 36 logs, 0 errors |
| Dashboard: Home, Story, Coworker, Trace with rule checks, Report, Needs you, replay, presenter, mask, dark theme, phone width | 8 browser tests, passing twice in a row |
| Runs started in the terminal show up live in the dashboard, read-only | browser test; `run-manager` tests |
| Server safety: Host allowlist, JSON and Origin guards, `DASHBOARD_TOKEN` and `WEBHOOK_SECRET` for other hosts, nothing recorded after a run ends | `http`, `context` and `run-manager` tests |
| Masking: dashboard and terminal mask before they cut; the terminal masks by default | `redact` tests; live L04: 0 full or partial ids |
| Two public replay fixtures (mock data only), recorded again with correct labels, read before commit | `fixtures/replays/`; `fixtures` tests |
| An independent code review: 8 findings, all fixed with tests | `test-results.md`, "Findings and fixes" |
| A fresh clone installs and passes the tests, typecheck, build, checker and browser tests without tokens (same Mac) | `test-results.md`, "At a glance" |

## Done, not verified

- `npm run dev` (hot reload) and `npm run adobe:login` from the app.
- Remote access from a browser on another machine (covered by HTTP tests only), and the report and event-log downloads clicked in a browser.
- Windows and Linux.
- The relay rule against a real Coworker `input_required` turn. It is proven only against the mock, whose suspend payloads are invented.

## Waiting on a person

- **Jack:** name a run for a live `ask_aep_agent` test from the app, and the org. It creates a Coworker conversation in the account. This would show whether live replies carry `artifacts` or `suspend`, and record a live run (local only, never a fixture). Suggested: in the dashboard, pick the readiness check (MKT-101), choose Live, set `ask_aep_agent` to "Ask me before each Coworker turn", and approve the call on its card. A run started in a terminal (`npm run agent -- --sample org-readiness --coworker live --actions ask`) asks for the approval in that terminal instead; the dashboard only follows it. Either way, pin the org with `COWORKER_ORG_ID` and have an Adobe sign-in available.
- **Jack:** confirm the reading of "don't worry about access for now". It was taken as "don't depend on product access", and the read-only rule was kept. If it meant to drop the rule, the defaults in `triggers.ts` change.
- **Jack and Gary:** pick the storyline and use case. The sample work items and the mock's fictional brand are placeholders.
- From the first session, still open:
  - the claude.ai connector error text;
  - the Adobe feedback email;
  - Gary's GitHub username;
  - asking Adobe whether a custom client is fine for the demo.

## Next pieces (suggested order)

1. **The storyline.** Once Jack and Gary pick the campaign, rewrite `fixtures/requests/` and the mock's scenario to match. Write the demo script in `patterns/2-inbound/` and `docs/`, record a mock run as the fixture for rehearsal (`npm run fixture`), and do one live run.
2. **A live `ask_aep_agent` run** (see above). Then adjust `src/shared/coworker.ts` and the Coworker card to what the live `suspend` and `artifacts` look like, and add a recorded live-shaped reply to the `message-map` tests.
3. **Two prompt choices the matrix raised,** best made with the storyline:
   - with a vague goal ("Plan the campaign", M15) the agent picked a campaign itself instead of asking the requester;
   - Haiku left a step open at the end (M18). If smaller models matter, `finish` could refuse while steps are open.
4. **Real triggers.** A Workfront event subscription or a Jira webhook mapper in `src/server/triggers.ts`, when the story picks one.
5. **Pattern 3.** A standalone HTTP MCP server in `mcp-servers/` for campaign or brand data, which the same dashboard can show. Find out first how Coworker registers external MCP servers.
6. **Maybe:**
   - render Coworker's own widget. `ask_aep_agent` declares `_meta.ui.resourceUri`, an MCP Apps resource; the dashboard could fetch and sandbox it.
   - export the trace to OpenTelemetry, if an observability backend is wanted for the talk.
   - run the tests on Windows.

## For the next agent

- Read the root `CLAUDE.md`, then this folder in order: `initial-intent.md`, `prompt-log-0-story-app.md`, `decisions.md`, `test-results.md`, this file. The project's intent and the POC are in `../2026-12-04-intent-and-first-poc/`.
- The app's README has setup, modes, the policy, the dashboard tour, the CLI, the tests and the security notes.
- Before you commit: `npm test`, `npm run typecheck`, `npm run check:runs`, and `npm run test:e2e` if you touched the dashboard or the server.
- To test without spending Coworker conversations, use the mock. `npm run agent -- --sample <name> --answer "..." --approve` scripts the person.
- To use another checkout's tokens without copying them, set `ORCH_TOKEN_ENV_FILE` and `ORCH_ADOBE_AUTH_DIR` in the shell (see the top of `src/server/config.ts`). The live runs here used the POC's files that way.
- Never turn a live run into a fixture. The exporter refuses, and that rule should stay.
