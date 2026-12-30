# Test results: v0.3.0

2026-12-30, US Eastern. Everything live was read only, and nothing in Adobe changed.

## Live

Questions in Coworker and ChatGPT were typed by this Claude session through Claude in Chrome in Jack's signed-in browser. No person typed them.

| Time | What | Result |
|---|---|---|
| 3:52 PM | Coworker chat: is Trailhead Check-in Rewards ready to launch? | Right answer from our server; 2 calls reached it, and 3 attempts marked with an x in Coworker's list did not matter |
| 3:53 PM | Coworker chat: what can you reach in this org? | AEM Sites, AEM Assets and brand guidelines: yes. Workfront: no instance |
| 3:54 PM | Coworker MCP, `tools/list` after a new sign-in | 7 tools; `ask_coworker` instead of `ask_aep_agent` |
| about 4 PM | Claude CLI 2.1.337 and 2.1.353 without the legacy handshake | Connected, all 7 tools. The December 4 bug is gone |
| 4:17 PM | ChatGPT: Adobe's plugin connected by this Claude session, with Jack's Google sign-on, while he watched | First try, on a Pro plan |
| about 4:20 PM | ChatGPT: which org does Coworker use? | The trial org by default. It printed org ids and an email |
| 4:23 PM | Coworker chat: check a bad launch email against the brand | 17 failed, 3 passed, 1 not applicable; the check itself took 21 s |
| 4:23 PM | ChatGPT: is the campaign ready? | Right answer in 37 s. Our server's log shows `list_campaign_approvals` and `get_campaign_approval` from `CXCoworker/1.0` |
| about 4:29 PM | ChatGPT: find five approved images | Five images in Adobe's panel, 1 min 24 s |
| about 4:31 PM | ChatGPT: check the email against the brand | **Timed out** after 2 min 13 s; ChatGPT gave its own opinion and said so |
| about 4:34 PM | ChatGPT: one tagline against the brand | **Timed out** after 2 min 10 s |
| about 4:36 PM | Our own client: the campaign question | 22.5 s |
| about 4:36 PM | Our own client: the same tagline | Answered in **116 s**: 4 of 21 checks passed. The check works over MCP and is slow |
| 4:39 PM | Digital twin, `npm run agent -- --sample twin-launch-readiness --coworker live` | Completed in 44 s, 2 questions: the first came back empty, the second had all 11 campaigns. The stage drew it, with the link to the same chat |
| 5:05 PM | Digital twin again, on the new dates | Completed in 32.5 s; one question, answered in 17.1 s; "launches in 7 days" |
| about 5:08 to 5:12 PM | Eight free models raced on the demo 3B email | Nemotron 3 Ultra 5 of 5, 9 to 18 s; the rest busy, slow or less steady (table in the legal server's README) |
| 5:13 PM | Coworker: Sync the marketplace, install `legal-review` | Found on the first sync; both plugins installed |
| 5:14 PM | Coworker chat, 3A on the new dates | Right answer; both calls in the server's log |
| 5:15 PM | Same chat, 3B: "Can we send it? Ask our legal review." | `needs_counsel`, 5 findings (4 from the agent, 1 from the rule check), 13.4 s. **The rewrite invented "Offer ends July 31"** |
| 5:16 PM | Coworker chat: check one page of the site, report only | 25 failed, 19 passed, 2 not applicable; the check 27 s |
| 5:19 PM | `/plan` the fixes for the failed claims checks, change nothing | 3 questions, then 14 rewrites, stopped at Approve or Revise. **Not approved** |
| 5:22 and 5:23 PM | 3A and 3B again in a new chat, on the fixed agent | `needs_counsel`, 7 findings (6 agent, 1 rule), 13.9 s. An invented address came back with its numbers marked `[confirm: ...]` |
| 5:24 PM | ChatGPT: the campaign question without naming the tools | **Empty**: "returned no approval details" |
| about 5:25 PM | ChatGPT: the same, "with the campaign approvals tools" | Right answer in 37 s; both calls in the server's log |
| about 6:33 PM | Coworker over MCP: where can a test page go? (read only) | One author environment, one site. A page can stay unpublished; new pages are cloned from an existing one |
| about 6:42 PM | "Plan this first ...": one unpublished page with planted bad copy | Asked one question (the button's link), then a plan with exactly two writes, both on the new page |
| 6:49 PM | **A write in Adobe:** Claude sent "Approve." on that plan, on Jack's "Yes, create it" | Page created and filled, 112 s; not previewed, not published |
| about 6:52 PM | A fresh chat: what changed on the site in the last 24 hours? (read only) | Exactly one page, the test page, not published, with the three planted lines and nothing else |
| about 6:52 PM | The brand check on the unpublished page | 17 failed, 3 passed, 1 not applicable, in 217 s over MCP. It also read the site's banner and footer |
| about 6:57 PM | "Plan the fix for this page ... wait for my approval" | Coworker ran its own drafts through the brand checks first: 17 failures, then 6, then 2. It showed current and new text side by side, said the last two checks contradict each other, and asked how to handle them. **Left for Jack** |
| about 4:41 PM | `npm run test:live` | 6 of 6, including Coworker's questions reaching the person in full and a reply going back word for word. Every plan was declined |

## Automated

| Where | Result |
|---|---|
| Story app | 158 tests, 33 browser tests (1 more is opt-in), 70 run logs checked with 0 errors, typecheck |
| Legal review server | 31 of 31 checks under `wrangler dev`; 12 of 12 against the deployed Worker, with one real review in 6.7 s |
| Campaign approvals server, new dates | 55 of 55 local, 54 of 54 deployed |
| Call board | integration tests all pass, 9 browser tests, on the new dates |
| Plugins | `claude plugin validate` passes for the plugin and the marketplace |

## Not tested

- The legal review plugin with an agent (as `npm run test:agent` does for the approvals plugin), and the per-minute cap on Cloudflare itself.
- A person approving the fix on the test page, and the check after it.
- Claude's own Coworker connector (Jack has to click Connect).
- The call board next to today's questions. The server's log was read directly.
- Whether ChatGPT's timeout depends on the plan or the model chosen.
