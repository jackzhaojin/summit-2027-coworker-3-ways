# Prompt log 0: the v0.3.0 build

2026-12-30, afternoon, US Eastern. Read `initial-intent.md` first.

1. **Is the sandbox alive?** Yes. Jack was already signed in to Adobe in Chrome. Coworker answered a campaign question from our MCP server. Asked what it can reach, it named AEM Sites, AEM Assets and brand guidelines, and said Workfront is not in the org.
2. **Did Adobe fix the bugs?** The POC's saved sign-in had expired, so Claude signed in again with Jack's Google sign-on, as he asked. The "0 tools" bug is fixed: the same client sees all 7 tools without the workaround. The check also found that `ask_aep_agent` is now `ask_coworker`.
3. **Claude or ChatGPT?** Claude in Chrome cannot open claude.ai's connector settings, so Claude is left for Jack to click. ChatGPT has Adobe's own plugin in its directory. Claude connected it in Jack's account while he watched.
4. **The advisor** (asked before building) reordered the work: live checks first because the org ends, check which org ChatGPT uses before anything else, no find-and-replace for the rename, and keep the public legal endpoint small.
5. **ChatGPT, live.** It uses the trial org by default. It answered the campaign question through Coworker and our own server, found five approved images and opened Adobe's asset panel.
6. **Out of the box.** Claude walked Coworker's Skills, External Connectors, Plugins and Experience Context pages, and ran one brand check on a bad email. A research helper read Adobe's docs at the same time; its main finding is that Adobe Brand Intelligence and AEM's brand governance are documented as different things.
7. **The rename** went to a second helper, limited to the story app and the POC.
8. **The legal review server** was built in `mcp-servers/legal-review/` with its plugin, and tested with a scripted model.
9. **Jack, mid-build:** keep documenting, the ChatGPT plugin is what to show on stage, and pattern 2 is both ChatGPT and the digital twin.
10. **"Let's get everything deployed, tested, and go through this deploy tested cycle. Yes, 0.3.0 makes sense."** (Jack.) Both servers were deployed: the legal one for the first time, the approvals one with its campaigns moved 25 days on.
11. **The OpenRouter key.** Jack asked Claude to create it: 90 days, a 1 USD limit ("as long as it's pennies, we should be okay"). Claude filled in the form and clicked Create, and did not look at the key. Jack copied it and ran `npm run key`. That saved it locally; the Cloudflare half failed on his terminal's Node 20, so Claude uploaded the saved file as the Worker's secret and made the script check Node first.
12. **Real models.** The free router was a gamble, so Claude raced eight free models on the demo email. One finished every time. The agent now asks that one first and switches when a model is busy or slow.
13. **Coworker asks the legal agent.** Marketplace synced, plugin installed, and 3A then 3B in one chat. It worked the first time, and the rewrite had made up an end date. Claude fixed that in the prompt and in code, deployed, and ran it again. The second rewrite made up an address, which the new code flagged; the policy now gives a standard footer.
14. **Demo 1 grew.** With time left in the trial, Claude ran the page check and `/plan`. Coworker asked three questions, which Claude answered with the careful choice each time, and it stopped at Approve. Claude did not approve.
15. **ChatGPT again,** for the new dates. Without the words "with the campaign approvals tools" Coworker came back empty; with them, 37 seconds. The same wording without them had worked at 4:23 PM, so the empty answer is occasional.
16. **Videos.** Jack asked for the video session to make a hype film and three separate 5-minute demo videos, as drafts to revise. It got a brief at the start, then the captures and a fact sheet.
17. **A page of our own for demo 1's ending.** Asked whether Claude may create one test page in the trial, Jack said "Yes, create it". Chrome was closed, so Claude asked Coworker over MCP. Coworker planned two writes on one new, unpublished page and Claude approved that plan on Jack's word. A fresh chat confirmed that nothing else changed. The fix for the page is planned next, and that approval is Jack's.

All questions in Coworker and ChatGPT were typed by this Claude session through Claude in Chrome, in Jack's signed-in browser. No person typed them.
