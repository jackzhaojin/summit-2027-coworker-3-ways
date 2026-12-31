# Status and next: v0.3.0

As of 2026-12-30, about 5:45 PM, US Eastern. Read `initial-intent.md`, `prompt-log-0-build.md`, `decisions.md` and `test-results.md` first.

**Update, 2026-12-31:** the demo films have their own folder, [2026-12-30-demo-videos](../2026-12-30-demo-videos/status-and-next.md), and it is newer than this page. Done since this page was written: there are four drafts (the hype film, and one for each way), and demo 1's last two steps ran on our own test page: Jack approved the plan, and the check afterwards passed 18 of 19. Two findings from that day: the trial account cannot add brand rules, only read them and run checks; and way 2's ChatGPT demo now reads a brief from a calendar event and leaves a draft in Gmail ([demo script](../../patterns/2-inbound/demo-script.md)).

## Done and verified

| What | Evidence |
|---|---|
| ChatGPT uses Coworker through Adobe's plugin, down to our own server | `test-results.md`, 4:23 PM; the server's log |
| Story app on `ask_coworker`, old recordings still play, the chat link found in its new place | live twin run, `test:live` 6 of 6, 158 tests, 33 browser tests |
| The legal review agent, deployed, on a free model, asked by Coworker | `test-results.md`, 5:15 and 5:23 PM; the Worker's log |
| Coworker checks a page, plans the fixes, asks, and waits for approval | `test-results.md`, 5:16 and 5:19 PM |
| Coworker's brand check on an email | `test-results.md`, 4:23 PM; capture in `docs/2026-12-30-what-works-today/` |
| What works and what does not, for people | `docs/2026-12-30-what-works-today.md` |

## Done, not verified live

- **Three demo scripts and a run of show.** Each step says whether it ran. Demo 1's last two steps, a person approving and the check after, did not.
- **Four video drafts** are being made by the video session: a hype film and one 5-minute video for each way. Captures and a fact sheet are in the local `videos/recordings-v0.3/`.

## Waiting on a person

- **Jack: an org that lasts.** Access to the trial is due to end around January 3, 2027. The talk needs one through March 25 with Coworker, AEM, and if possible Workfront and Brand Intelligence.
- **Jack: record before January 3** whatever should show this org.
- **Jack and Gary:** Brand Intelligence or "brand governance" in the talk; one brand for all three demos; live or recorded; who presents what.
- **Jack: two more captures,** ChatGPT with Adobe's home panel and with the asset panel. They show Adobe's marketing art and stock photos, one of a person, so they are kept out of git, in the local `videos/recordings-v0.3/`. The older question, whether Adobe's UI belongs in this public repo at all, is still open from v0.2.
- **Jack:** the claude.ai connector, if Claude should be shown next to ChatGPT.

## Next

1. Jack revises the four video drafts.
2. Before January 3: finish demo 1's last two steps on our own test page (`en/coworker-demo-test-2026-12-30`, unpublished, made by Coworker on Jack's yes). Coworker has a rewrite ready that passes 17 checks and waits for Jack's answer and approval; then run the check again and capture both. Record anything else that must show this org.
3. Show the legal agent's calls on the call board. Today it follows only the approvals server.
4. In a new org: one brand for all three demos, then run every step again.

## For the next agent

- `npm run probe -- tools` in the story app says what Coworker offers today. Run it before any live work.
- The Adobe sign-ins expire: Coworker's had lapsed after 26 days. `AEM_MCP=on` in the app's local `.env` needs its own sign-in, or live runs stop at the start; use `AEM_MCP=off` when AEM is not needed.
- Coworker's reply now carries the chat link in `_meta.coworker_url`.
- Brand checks over MCP take about 2 minutes. ChatGPT gives up first.
- `npm run probe -- ask ... --name <n>` then `--continue <n>` (the name, not the path) carries one Coworker conversation from the terminal when Chrome is closed. Its plan is in `suspend.plan_content` of the capture.
- An unpublished page can be checked against the brand; over MCP it took 217 s.
- Name the tools in a question to Coworker ("with the campaign approvals tools"). Without it, it came back empty 2 of 4 times over MCP on December 30; with it, 0 of 4. A small sample, and the cause is unknown.
- The bundled twin recording (`replay-twin-launch-readiness`) draws its calendar from today's data file, while its recorded answer still says December 12. Record a new one before showing it.
- A plan for the shared sample homepage is waiting at Approve in Jack's Coworker. Leave it.
- Free models change. Run `npm run test:model` in the legal server before relying on it; the OpenRouter key expires on March 30, 2027.
- The made-up campaigns are dated for December 30. Move them before the next recording: paperwork and the next launch, not the seasonal launches.
