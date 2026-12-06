# Status and what is next

Date: 2026-12-05, about 13:30 US Eastern (after the first talk write-up; live changes on hold). Update this file, or start a new dated folder, at the end of each working session.

## Done and verified

| What | Evidence |
|---|---|
| A goal-driven Claude Agent SDK agent that owns a work item and uses Coworker as its coworker: plan, steps, learnings, deliverable | `apps/coworker-orchestrator/`; `test-results.md`, both rounds of agent runs |
| Mock Coworker with the live server's tool names, inputs, annotations and reply shapes, and all five suspend kinds | `src/server/coworker/mock.ts`; live `core_list_*` keys matched; matrix cases M05, M08, M11, M12, M13 |
| Live `ask_aep_agent`, called directly, by the agent and from the dashboard: 47 calls in 28 conversations in the trial org, all pinned, nothing changed. 42 in 24 were this work's own. Later on 2026-12-05: three read-only runs, one call and one conversation each (the probe at 13:56 ET, a run from the dashboard at 18:40 ET, the digital twin's run at 21:35 ET), and the live browser test on the v0.2.0 console at 22:16 ET (2 calls, 1 conversation). In both, Coworker fetched its answer from our MCP server, so pattern 2 and pattern 3 chain together | `test-results.md`, both live sections; `../2026-12-05-campaign-approvals-mcp/test-results.md`; `../2026-12-05-project-video/film-results.md`; `../2026-12-05-v0.2-adobe-look-and-digital-twin/test-results.md` |
| The approval path, live: Coworker's plan reached the person, the approval went back word for word, Coworker carried out the plan against AEM Assets, and the result came back into the outcome. AEM rejected the create call, so nothing changed. | `test-results.md`, "One live change", LC1; AEM read after every run |
| Coworker's plan is the only approval: the agent asks for it with the change, never asks the person to approve a change itself, and never tells Coworker a change is approved | live LR1; the MKT-106 browser test, 4 of 4; `replay-assets-collection`; `prompt` tests |
| Relay cards offer only the app's replies, a plan approval says that a plain "Approve." runs it, and a read-only card offers none | `quickReplies` unit test; the MKT-106 and read-only browser tests; live LR1 |
| Coworker's live questions reach the person in full (a form in the dashboard), the agent is told what was asked, and the reply goes back word for word | live runs LA2, LA4, LT2, LE1, LE3; the checker's relay rule |
| An opt-in live integration suite (`npm run test:live`) and a live browser test (`e2e/live.spec.ts`) | 6 of 6 and 1 of 1, both rerun after this session's prompt change, with AEM attached |
| The mock follows the live contract: tools, inputs, the text the model sees, question and plan payloads | `npm run probe -- tools`; the live contract test; `mock` tests |
| Live Coworker lookups: legacy handshake, org pinned | `test-results.md`, run 7 and L01 to L04 |
| Live AEM MCP inside the app (`AEM_MCP=on`): reads only, writes never offered to the model; the agent uses it to check what Coworker changed | `test-results.md`, L02 and LC3 |
| Coworker's relay rule enforced in code: word for word, one reply in flight, the episode suspended until Coworker answers, the suspended turn's org and sandbox kept | `permissions` and `message-map` tests; every matrix suspend; live `user_question` turns; the checker's relay rule over every log |
| The org pin forced on every org-scoped Coworker call in live mode | `permissions` tests |
| Per-run `ask_aep_agent` policy (off, ask, allow); approvals and declines by a person or a script, labeled as such | matrix M02, M03, M05, M10; L03, L04; browser test |
| Run event schema v1, JSONL logs, SSE, one reducer, a rule checker over the trace (tests, `npm run check:runs`, the Trace tab) | 141 unit tests; 61 logs, 0 errors |
| Dashboard: Home, Story, Coworker, Trace with rule checks, Report, Needs you (with the question form), replay, presenter, mask, dark theme, phone width | 13 browser tests, plus the opt-in live one |
| Runs started in the terminal show up live in the dashboard, read-only | browser test; `run-manager` tests |
| Server safety: Host allowlist, JSON and Origin guards, `DASHBOARD_TOKEN` and `WEBHOOK_SECRET` for other hosts, nothing recorded after a run ends | `http`, `context` and `run-manager` tests |
| Masking: dashboard and terminal mask before they cut, org ids inside URLs and signed-link signatures included; the terminal masks by default | `redact` tests; live L04: 0 full or partial ids; LA2's log; the live browser test |
| Three public replay fixtures (mock data only), with correct labels, read before commit; the third shows a plan approved through Coworker | `fixtures/replays/`; `fixtures` tests |
| An independent code review: 8 findings, all fixed with tests | `test-results.md`, "Findings and fixes" |
| A dated write-up for people that reads on GitHub with nothing to run: the live sequence as an animated GIF and a Mermaid diagram, and every use case tried so far | `docs/2026-12-05-coworker-over-mcp.md`; the GIF (1.65 MB) rendered from its HTML source with `docs/tools/render-gif.mjs`; stills and contact sheets checked by eye; `prompt-log-3-talk-docs.md` |
| A fresh clone installs and passes the tests, typecheck, build, checker and browser tests without tokens (same Mac; last checked on commit 8d36c82) | `test-results.md`, "One live change" |

## Done, not verified

- `npm run dev` (hot reload) and `npm run adobe:login` from the app.
- Remote access from a browser on another machine (covered by HTTP tests only), and the report and event-log downloads clicked in a browser.
- Windows and Linux.
- The live suspend kinds `entity_mutation`, `permission` and `needs_auth`: never observed live, relayed generically.
- A live change that succeeds: the approved plan ran, but AEM rejected Coworker's create call.

## Waiting on a person

- **Jack:** the trial org hides most of Coworker's data skills. The Adobe profile used has no region set, so Experience Platform reads fail, and analytics data views are denied. Coworker's direct route to AEM's APIs is refused (its client is not on the environment's allowlist), but it reads AEM through AEM's MCP server. AEM's folder API returns a server error on this environment. For a richer demo, set the region on the Adobe account (or in the Admin Console), or use a better-provisioned sandbox org.
- **Jack: live changes are on hold** (2026-12-05: "Actually, we don't need to do more, at least for now."). He had said yes to one more plan-first run, then called it off before it ran. When he picks it up again, the ways to a change that succeeds are below. AEM's collection create call needs a type field that Coworker's schema does not show, and the values Adobe's experimental API names never reached AEM, because Coworker left them out of its call.
  - One more plan-first run, approved only if Coworker's own plan shows both fields.
  - Make one collection by hand in AEM Assets, so a read-only call can show the field as AEM stores it.
  - Name a different small change, such as an edit on the supported asset metadata path.
  - Ask Adobe for the request schema.

  Until then every plan or change is declined, as before.
- **Jack:** is a small GIF (under 2 MB) next to a write-up an acceptable exception to keeping renders out of git? `docs/README.md` allows it for now.
- **Jack:** confirm the reading of "don't worry about access for now". It was taken as "don't depend on product access", and the read-only rule was kept. If it meant to drop the rule, the defaults in `triggers.ts` change.
- **Jack and Gary:** pick the storyline and use case. The sample work items and the mock's fictional brand are placeholders.
- From the first session, still open:
  - the claude.ai connector error text;
  - the Adobe feedback email. Add to it:
    - the tool says the prompt to relay is always in `response`, but a live question's questions are only in `suspend.questions`;
    - Coworker made a write without a plan when the request did not ask for one, and it sent a different body than the one asked for;
    - the collection create call needs a type field that neither Coworker's schema nor the published create schema shows;
  - ~~Gary's GitHub username~~ (done 2026-12-06: Gary invited as a collaborator, waiting for him to accept);
  - asking Adobe whether a custom client is fine for the demo.

## Next pieces (suggested order)

1. **The storyline.** Once Jack and Gary pick the campaign, rewrite `fixtures/requests/` and the mock's scenario to match. Write the demo script in `patterns/2-inbound/` and `docs/`, record a mock run as the fixture for rehearsal (`npm run fixture`), and do one live run.
2. **A better-provisioned org** (see above), then rerun `npm run test:live` and the live browser test, and record what Coworker returns when it can read data.
3. **Two prompt choices the matrix raised,** best made with the storyline:
   - with a vague goal ("Plan the campaign", M15) the agent picked a campaign itself instead of asking the requester;
   - Haiku left a step open at the end (M18). If smaller models matter, `finish` could refuse while steps are open.
4. **Real triggers.** A Workfront event subscription or a Jira webhook mapper in `src/server/triggers.ts`, when the story picks one.
5. **Pattern 3.** Done on 2026-12-05 for campaign data: see `../2026-12-05-campaign-approvals-mcp/`. Coworker registers the server through a plugin from this repo's marketplace. A brand data server is still open.
6. **Maybe:**
   - render Coworker's own widget. `ask_aep_agent` declares `_meta.ui.resourceUri`, an MCP Apps resource; the dashboard could fetch and sandbox it.
   - export the trace to OpenTelemetry, if an observability backend is wanted for the talk.
   - run the tests on Windows.

## For the next agent

- Read the root `CLAUDE.md`, then this folder in order: `initial-intent.md`, `prompt-log-0-story-app.md`, `prompt-log-1-live-integration.md`, `prompt-log-2-live-change.md`, `prompt-log-3-talk-docs.md`, `decisions.md`, `test-results.md`, this file. The project's intent and the POC are in `../2026-12-04-intent-and-first-poc/`.
- The app's README has setup, modes, the policy, the dashboard tour, the CLI, the tests and the security notes.
- Before you commit: `npm test`, `npm run typecheck`, `npm run check:runs`, and `npm run test:e2e` if you touched the dashboard or the server. If you touched how Coworker is called or read, also run `COWORKER_LIVE_TESTS=1 npm run test:live` (about 3 Coworker conversations) and say so.
- Live work needs `COWORKER_ORG_ID` (the app's gitignored `.env` holds it locally) and an Adobe sign-in (`ORCH_ADOBE_AUTH_DIR` points at the POC's). `npm run probe` talks to Coworker without Claude and keeps raw replies in the gitignored `.debug/`.
- To test without spending Coworker conversations, use the mock. `npm run agent -- --sample <name> --answer "..." --approve` scripts the person.
- To use another checkout's tokens without copying them, set `ORCH_TOKEN_ENV_FILE` and `ORCH_ADOBE_AUTH_DIR` in the shell (see the top of `src/server/config.ts`). The live runs here used the POC's files that way.
- Never turn a live run into a fixture. The exporter refuses, and that rule should stay.
- A live change needs Jack to name it for that run, and live changes are on hold until he asks again. Approve only Coworker's own plan, with a plain "Approve.", and read AEM before and after through a read-only sign-in.
- Write-ups for people go in `docs/`, dated, and must read on GitHub with nothing to run. When the story moves on, add a new dated write-up rather than rewriting the old one. `docs/README.md` has the rules for animations.
