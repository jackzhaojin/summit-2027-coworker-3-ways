# Prompt log 1: review fixes and a real data edit

2026-12-05, about 14:00 to 14:50 US Eastern, in the same session as prompt log 0. Jack's standing words for it: "repeat until it's done ... make sure it's thoroughly tested before exiting the loop".

## 1. A review before calling it done

The advisor (a second model that reads the whole session) reviewed the finished work. It found:

- **The tests pinned five campaigns.** They checked a legal ticket, an owner and an ambiguous name. `npm run deploy` runs the tests first, so the likeliest demo edit, a stage being approved, would have failed `npm test` and blocked the deploy.
- **The empty-marketplace fix had two possible causes.** The docs named only one of them.
- **`test-results.md` gave one Worker version for runs made on three.**
- **The write-up's times were in UTC.** The repo's rule is US Eastern.

## 2. Tests that follow the data

- **Expected values come from the data.**
  - Every expected value is now computed from `data/campaigns.json`, and no check names a campaign.
  - The rules (ready to launch, current stage, who a campaign waits on, what search matches) are restated in the test, apart from `src/data.ts`, so the server is not graded against its own code.
- **New checks came with it.** They cover:
  - every campaign's detail against the file, and every summary in the list;
  - the market filter and `readyToLaunch: false`;
  - search in any case;
  - a copied campaign that keeps its id.

  That took the suite from 49 checks to 53.
- **The checks were checked.**
  - A readiness bug went into the server on purpose, and 10 checks failed.
  - A temporary edit had Legal approve TS-103, and all 53 passed. The expected answer to who it waits on moved from Sam Whitfield to Elena Rossi with the data.
  - Both were reverted.
- **The agent test** picks its question, and the facts the answer must hold, from the data in the same way.

## 3. A real data edit, end to end

- **The edit.** A new made-up campaign, TS-111 Trailhead Check-in Rewards. It is in review at Brand, held up by a privacy review of the app's location prompt (`PRIV-2208`).
- **Tested and deployed.**

  | Step | Result |
  |---|---|
  | `npm test` | 53 of 53 |
  | `npm run deploy` | Worker `7ff49aeb` |
  | `npm run test:deployed` | 52 of 52 |
- **Coworker.** A new chat ran while the Worker log streamed.
  - Coworker searched for the campaign by name, fetched TS-111, and answered with the blocker, its owner and the state of each asset.
  - There was no Sync and no plugin update: the data change needed only the deploy.

## 4. The docs

- `test-results.md` gives the Worker version for each run, from `wrangler deployments list`.
- The write-up's evidence table is in US Eastern and includes the TS-111 calls.
- Every place that claimed a cause for the empty-marketplace fix now says it is untested.
