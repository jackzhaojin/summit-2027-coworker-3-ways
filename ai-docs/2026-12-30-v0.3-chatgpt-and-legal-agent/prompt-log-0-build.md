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

All questions in Coworker and ChatGPT were typed by this Claude session through Claude in Chrome, in Jack's signed-in browser. No person typed them.
