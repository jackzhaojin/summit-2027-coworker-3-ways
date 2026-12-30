# Status and next: v0.3.0

As of 2026-12-30, late afternoon, US Eastern. Read `initial-intent.md`, `prompt-log-0-build.md`, `decisions.md` and `test-results.md` first.

## Done and verified

| What | Evidence |
|---|---|
| ChatGPT uses Coworker through Adobe's plugin, down to our own server | `test-results.md`, 4:23 PM; the server's log |
| Story app on `ask_coworker`, old recordings still play, the chat link found in its new place | live twin run, `test:live` 6 of 6, 158 tests, 33 browser tests |
| Coworker's brand check on an email | `test-results.md`, 4:23 PM; capture in `docs/2026-12-30-what-works-today/` |
| What works and what does not, for people | `docs/2026-12-30-what-works-today.md` |

## Done, not verified live

- **Legal review server, plugin and skill.** 28 checks with a scripted model. Not deployed.
- **Three demo scripts and a run of show.** Each step says whether it ran.

## Waiting on a person

- **Jack: the OpenRouter key.** Create it at openrouter.ai/keys and paste it into `mcp-servers/legal-review/.dev.vars`. Then `npm run test:model`.
- **Jack: the first deploy** of `legal-mcp.jackzhaojin.com` (a new Worker, a DNS record and one secret on his Cloudflare account), logged in his private Cloudflare log.
- **Jack: an org that lasts.** Access to the trial is due to end around January 3, 2027. The talk needs one through March 25 with Coworker, AEM, and if possible Workfront and Brand Intelligence.
- **Jack: record before January 3** whatever should show this org.
- **Jack and Gary:** Brand Intelligence or "brand governance" in the talk; one brand for all three demos; live or recorded; who presents what.
- **Jack: the `v0.3.0` tag.** Not tagged yet: he asked for 0.2.0, which was taken.
- **Jack: two more captures,** ChatGPT with Adobe's home panel and with the asset panel. They show Adobe's marketing art and stock photos, one of a person, so they are kept out of git, in the local `videos/recordings-v0.3/`. The older question, whether Adobe's UI belongs in this public repo at all, is still open from v0.2.
- **Jack:** the claude.ai connector, if Claude should be shown next to ChatGPT.

## Next

1. **Do not Sync the marketplace in Coworker until the legal server is deployed:** `main` already lists the plugin, and demo 3A uses the same marketplace. Then: key, `npm run test:model` (expect to pin one `:free` model that calls tools well), deploy, Sync the marketplace in Coworker, install the plugin, and run demo 3B live. All before January 3. Skip `--all` that day: the free allowance is 50 requests.
2. Move the made-up campaigns' dates in `mcp-servers/campaign-approvals/data/campaigns.json` so a launch is a week away on recording day, then deploy that server.
3. Rehearse demo 1's page steps (plan mode, one approved change) with Jack approving. The trial is a shared environment, so use a page of our own.
4. Show the legal agent's calls on the call board. Today it follows only the approvals server.

## For the next agent

- `npm run probe -- tools` in the story app says what Coworker offers today. Run it before any live work.
- The Adobe sign-ins expire: Coworker's had lapsed after 26 days. `AEM_MCP=on` in the app's local `.env` needs its own sign-in, or live runs stop at the start; use `AEM_MCP=off` when AEM is not needed.
- Coworker's reply now carries the chat link in `_meta.coworker_url`.
- Brand checks over MCP take about 2 minutes. ChatGPT gives up first.
