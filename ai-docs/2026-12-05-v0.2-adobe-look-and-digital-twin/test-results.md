# Test results: v0.2.0

2026-12-05, US Eastern, macOS, Node 22.22.3, Playwright 1.65.2 with its Chromium. Commands run from each app's folder.

## At a glance

| Check | Result |
|---|---|
| Story app `npm run typecheck` (server, dashboard and stage, browser tests) | passes |
| Story app `npm test` | 142 tests pass |
| Story app `npm run check:runs` (the run rules, every log and fixture) | 65 logs, 0 with errors; the new `replay-twin-launch-readiness` fixture: 0 errors, 0 warnings |
| Story app `npm run test:e2e` | 28 pass, 1 skipped (the live test, opt-in); the stage file alone: 17 of 17 after the last round |
| Story app live browser test (`E2E_LIVE=1`, real Coworker, 22:16 ET) | 1 of 1 (1.2 min) on the restyled console: the call approved in the UI, Coworker's questions answered in the form, every change declined; 2 `ask_aep_agent` calls in 1 conversation |
| Story app `npm run dev` (Vite, the theme read from outside the app folder) | the stage renders, both fonts load, no errors (after the proxy fix below) |
| A fresh clone of `main` | the story app installs, builds (with the fonts) and passes 142 tests; the call board passes 29 checks and 9 browser tests once `mcp-servers/campaign-approvals` is installed (its README's first step) |
| The write-up on GitHub | the Mermaid block draws, all five images load at full size |
| Call board `npm run typecheck` | passes |
| Call board `npm test` | 29 checks pass |
| Call board `npm run test:e2e` | 9 browser tests pass |

## Browser tests, story app

`e2e/stage.spec.ts` (the twin's stage), `e2e/dashboard.spec.ts` (the console) and `e2e/layout.ts` (the layout audit both use).

- **The twin's memory** carries no approval status: the calendar items have only id, name and launch date, people only name and role, and no status word appears.
- **A recorded run** (`replay-twin-launch-readiness`, mock Coworker) plays its beats in order, each held at least 1.5 s at 2x.
- **Nothing is coloured before Coworker answers** (signal, plan, ask); after the answer every campaign is coloured as the data file says, computed with the approvals server's rules, never by naming a campaign. Only people Coworker's answer names are lit.
- **Only what happened is claimed:** mock, "Allowed by this run's policy" (no "A person approved"), no Coworker link for a mock run, and the countdown from the run's start (US Eastern) and the data.
- **Pausing at a beat** is the same every time; keys (space, arrows, `r`, Esc) and the controls strip that shows only when the mouse moves.
- **Layout at every beat** at 1920 x 1080, 1280 x 720 and 1440 x 900: the canvas fits whole and centred; no visible text overlaps other text, runs off the canvas or is cut without an ellipsis or a clamp; nothing under 16 px (text with lower-case letters) or 14 px (capitals).
- **Every run the server has** opens on the stage at its answer and at its end with no page error and no layout fault.
- **Every real Coworker answer recorded on this machine** (copied from `.runs/`, which stays out of git; skips in a fresh clone) is read as the data file says. Two qualify on this machine (an answer must cover every campaign and postdate the data file's last change): the 18:40 and 21:35 ET runs.
- **Every recording stepped beat by beat** (ArrowRight from the first beat to the end of each of the four fixtures), with the layout audit at every stop; this draws and audits Coworker's question for a person and a relayed reply.
- **The reading is checked against Coworker's own count:** a made-up answer whose heading claims one more ready campaign than its rows colours nothing and shows Coworker's own heading.
- **A run that names no campaign leaves the playbook still** (no campaign on its header, the first step not moved).
- **A relayed reply** is labelled "A person's reply, passed on", not as the twin's question; the pattern line in the bar is never cut, mock badge or not.
- **Masking:** the stage waits for the mask terms; nothing raw shows for even one frame.
- **A live twin run against the mock Coworker** is followed live (LIVE), waits for a person at the approve beat with Coworker dark, then stays at its end when it finishes ("Finished"), coloured as the data says. Needs a Claude token.
- **The console** (home, story, Coworker, trace, report, for two recorded runs) at 1440 x 900 and 1920 x 1080, dark and light: no overlap, cut-off or off-page text, nothing under 11 px (lower case) or 10 px (capitals). A phone (390 px) has no sideways scrolling.

## Found by these tests and fixed

| Finding | Fix |
|---|---|
| A recording showed "Finished" and ignored `?beat=`: the stage saw events before the twin's data, so it took the run for a live one | Playback waits for the twin; a live run is recognised only by its own events |
| Changing only the query (`?beat=`) did not reload the stage | The stage is keyed by run and query |
| A stray "<" on the bridge | The dashboard's `.back::before` matched the stage's flow class; renamed |
| The second ready campaign's name found no room, then the launch pill hid a name | Calendar labels sit in lanes on stems, nudged sideways, checked against every dot and label |
| "In review (Legal) ... 1 open blocker" read as blocked | Blocked only when the row says approved |
| The approval tick at 13 px; chips at 14 px with lower-case text | 14 px tick; chips 16 px in the shared frame |
| The board's last call row cut off when the page opened after the calls had arrived (the mono font loads late) | Trim on any size change; a test opens the page late (it fails without the fix) |
| 36 kinds of console text under the floor (nested relative sizes), a share-bar word cut in a narrow segment | `max()` floors on the small classes; a narrow segment shows only its colour, with a title |
| The console's new bar overflowed a 390 px phone by 98 px | The bar wraps on a phone; the CONSOLE tag hides |
| A relayed reply ("Approve.") was labelled "The twin asked" | Labelled as a person's reply |
| With the mock badge, the bar cut the pattern line | The clock drops the word "recorded" (the badge says REPLAY) |
| The playbook moved, and showed a campaign, for runs that were not about one (seen in the brief and collection recordings) | It runs only for a work item that names its campaign |
| `npm run dev` never started the dashboard: the `/api` proxy also caught the module `/api.ts` (from v0.1, listed then as not verified) | The proxy matches `^/api/` only |

## Live, read only, in the trial org

| When (ET) | What | Result |
|---|---|---|
| 21:34 | Pattern 3: one question in Coworker's own chat, typed by this session through Claude in Chrome in Jack's signed-in browser (no person typed it; Jack, 2026-12-06: "I didn't type anything in coworker chat this evening."): "Is the Trailhead Check-in Rewards campaign ready to launch? If not, what is it waiting on, and who owns that? Please check the campaign approvals plugin. Read only, please don't change anything." | Coworker loaded the Campaign Approval Status skill and answered from our data (in review, waiting on the Brand lead, a privacy-review blocker). The call board, live on the Worker's log, showed 5 requests from `CXCoworker/1.0`: `initialize`, `notifications/initialized`, `list_campaign_approvals {"search": "Trailhead Check-in Rewards"}`, `tools/list`, `get_campaign_approval {"campaign": "TS-111"}`. Coworker's tool list also showed 2 attempts marked failed at 2 ms each; neither reached our server. |
| 21:35 | Pattern 2: the twin's launch-readiness work item, live Coworker, the call allowed by the run's policy | One `ask_aep_agent` call, one conversation, 33.2 s in Coworker; the run took 50 s. The stage followed it live. Coworker's answer was read as the data file says for all 11 campaigns (after the in-review fix). Our server saw 6 requests from Coworker: the handshake, `list_campaign_approvals` with `readyToLaunch: true` and with no arguments, `tools/list` twice. |
| 21:37 | The same conversation, opened in Coworker from the stage's link | It reads like a person's chat: the twin's question, "Loaded Campaign Approval Status skill and used 4 other tools", two tables. |

| 22:16 | The live browser test (above), on the restyled console | 2 calls in 1 conversation, finished clean, nothing changed |

Nothing in Adobe changed. Totals: `ask_aep_agent` 47 calls in 28 conversations since the work began.

## Not tested

- `npm run test:live` (the contract and agent suites against live Coworker): not rerun, because the engine and its prompt did not change in v0.2.0. The live browser test above was run.

- Windows; Safari and Firefox.
- The stage and the board on a projector.
- A suspended Coworker turn on the stage: drawn, but no test or run has exercised it.
- More than 11 campaigns on the stage's calendar.
