# Prompt log 1: review fixes and a real data edit

2026-12-05, about 14:00 to 14:55 US Eastern, in the same session as prompt log 0. Jack's standing words for it: "repeat until it's done ... make sure it's thoroughly tested before exiting the loop".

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

## 5. To standards: the official conformance suite

- **Why.** A second review asked what "working to standards", in Jack's words, had been tested with. The MCP project publishes a conformance suite for that, `@modelcontextprotocol/conformance`.
- **The suite against the deployed server.**
  - 3 of its 30 active scenarios passed: initialize, ping, tools/list.
  - Nearly all the rest call fixtures that a server under test has to provide, such as tools named `test_simple_text`, resources and prompts.
- **One real gap.** The DNS rebinding scenario pointed at a rule from the spec: a server must check the Origin header. The SDK's docs say to put its two guards in front of the handler on a bare runtime like Workers.
  - The Worker log showed that Coworker sends no Origin header, so the guard could not lock it out.
  - The guard went in as server 0.3.0, Worker `ea9890dc`.
  - After the deploy, Coworker answered a new question with every request answered 200.
- **Now part of `npm test`.**
  - The suite runs with a list of the 27 scenarios this server cannot pass, each with its reason: 25 need fixtures, 1 needs sessions, 1 needs a localhost URL.
  - A run of the 2026-07-28 requirements, with the suite's alpha, failed 35 checks in scored scenarios. 20 need fixture tools, 14 need methods the server does not offer (prompts, resources, completion), and 1 is the DNS rebinding probe under `wrangler dev`.
