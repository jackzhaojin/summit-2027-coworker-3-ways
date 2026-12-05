# Test results

Date: 2026-12-04 to 2026-12-05 (US Eastern), macOS, Node 22.22, Agent SDK 0.3.337 (Claude Code 2.1.337), model claude-sonnet-5-5 (the CLI default), on a Claude subscription token. Costs are the SDK's notional list price; a subscription token is not billed per call.

## Unit tests and typechecks

`npm test`: 31 tests pass. They cover:

- reading Coworker replies: note splitting, the output schema, structured content, resolved axes;
- id masking;
- tool policy;
- triggers and request validation;
- the mock's rules;
- the reducer and the report.

`npm run typecheck` (server and dashboard) passes. `npm run build` passes.

## Agent runs

Every run below completed unless noted. "Coworker turns" are `ask_aep_agent` calls; "lookups" are `core_list_*` calls.

| # | Work item | Coworker | `ask_aep_agent` | Time | Turns | Cost | Coworker turns (ms each) | Lookups | Person | Learned | Outcome |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Readiness check (CLI) | mock | allow | 26 s | 13 | $0.063 | 1 (4030) | 3 | none | 1 | done |
| 2 | Campaign brief, scripted answer (CLI) | mock | allow | 37 s | 12 | $0.056 | 3 (4304, 5466, 5421) | 0 | 1 relay | 1 | done |
| 3 | Create audience, approvals (CLI) | mock | ask | 21 s | 9 | $0.041 | 2 (3502, 3003) | 1 | 2 approvals, 1 relay | 1 | partial |
| 4 | Readiness check (CLI) | mock | off | 15 s | 10 | $0.051 | 0 | 3 | none | 1 | partial |
| 5 | Campaign brief (CLI) | mock | allow | 27 s | 12 | $0.054 | 2 (2634, 6004) | 0 | none | 2 | done |
| 6 | Create audience, in the dashboard | mock | ask | 61 s | 12 | $0.040 | 2 (5658, 4980) | 1 | 2 approvals, 1 relay, answered in the UI | 1 | partial |
| 7 | Readiness check (CLI) | **live** | off | 18 s | 11 | $0.057 | 0 | 3 | none | 1 | partial |
| 8 | Brief, scripted (CLI), now a fixture | mock | allow | 16 s | 9 | $0.038 | 1 (3609) | 0 | none | 2 | done |
| 9 | Create audience (CLI), now a fixture | mock | ask | 25 s | 13 | $0.047 | 2 (3238, 5652) | 1 | 1 approval, 1 relay (no second approval) | 1 | partial |
| 10 | Webhook ticket, stopped in the dashboard | mock | allow | 24 s | n/a | n/a | 1 (3135) | 0 | 1 relay, then Stop | 0 | stopped |

Notes:

- **Run 2** is where the mock bug showed: "creative" matched "create". The relay itself worked.
- **Run 3** asked for a second approval for the relayed reply. Run 9 shows the fix: the relay passed with a "relay-rule" decision.
- **Runs 4 and 7** (`ask_aep_agent` off) show the agent staying read-only and saying what it could not check.
- **Run 6** is the full flow in the browser. The approval cards showed the exact message, and the relay card showed Coworker's plan word for word with quick replies.
- **Run 10** showed Stop releasing a pending question: status `stopped`, no hang.
- In mock runs the agent usually made 1 to 3 Coworker turns and wrote a complete deliverable. The share of wall time spent waiting on people dominated runs with approvals: 34 s of 61 s in run 6.

## Live Coworker (run 7)

- Connected through the SDK with `MCP_PROTOCOL_NEGOTIATION=legacy`: MCP status `connected`, 10 tools visible to the model. That is 5 Coworker lookups plus 5 story tools; the denied tools were removed from the model's tool list.
- The org was pinned through `COWORKER_ORG_ID`. The lookups passed `org_id`.
- Replies (org id masked here):
  - `{"sandboxes":[]}` in 179 ms;
  - `{"dataviews":[],"notice":"Could not list dataviews for org '<org-id>@AdobeOrg': access denied."}` in 366 ms;
  - `{"workfrontInstances":[]}` in 186 ms.
  
  This matches the POC's `ask_aep_agent` overview of the same org on 2026-12-04.
- No token or bearer in the run log (checked with grep).

## Dashboard and server checks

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

## Not tested

- A live `ask_aep_agent` call from this app. It waits for Jack to name it for a run.
- Live `input_required`, `suspend` or `artifacts` payloads.
- `AEM_MCP=on`.
- Windows and Linux.
- Real Jira, Workfront or Notion webhooks.
- `npm run dev` (hot reload). Only `npm run serve` with a built dashboard was used.
- `npm run adobe:login` from the app: the run used the POC's sign-in.
