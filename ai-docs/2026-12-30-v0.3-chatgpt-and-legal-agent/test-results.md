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
| about 4:41 PM | `npm run test:live` | 6 of 6, including Coworker's questions reaching the person in full and a reply going back word for word. Every plan was declined |

## Automated

| Where | Result |
|---|---|
| Story app | 158 tests, 33 browser tests (1 more is opt-in), 70 run logs checked with 0 errors, typecheck |
| Legal review server | 28 of 28 checks: the Worker under `wrangler dev`, a scripted model, both MCP protocol generations, the Inspector CLI, the conformance suite |
| Plugins | `claude plugin validate` passes for the plugin and the marketplace |

## Not tested

- The legal agent with a real model, deployed, or called by Coworker.
- The legal review plugin with an agent (as `npm run test:agent` does for the approvals plugin), and the per-minute cap on Cloudflare itself.
- Any write in Adobe: page changes, plan mode, approving a plan.
- Claude's own Coworker connector (Jack has to click Connect).
- The call board next to today's questions. The server's log was read directly.
- Whether ChatGPT's timeout depends on the plan or the model chosen.
