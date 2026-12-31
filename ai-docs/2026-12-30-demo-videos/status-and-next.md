# Status and next: the demo videos

As of 2026-12-31, about 1:20 AM, US Eastern.

## Done and verified

| What | Evidence |
|---|---|
| **Way 2B, the digital twin: v1.0.0 draft 2**, 3:38, one live run, Adobe only | the skill's checks: silent 4 of 4, voiced 7 of 7 (the word check was skipped, it needs a tool we do not have). Every outline checked against page movement; the one still flagged (0:58) is text scrolling inside the outlined box, looked at frame by frame. Our two servers' logs show no call from Coworker during the take |
| **Hype film v0.3.1**, 3:36: way 2 on its own, new chapter map, no camera moves | the film skill's gate: 37 of 37, after these were allowed in `film.json`: one 2.8 s pause between lines, two spellings the transcript hears ("webpage 25", "chat gpt"), and 44 words on the map (22, drawn dimmed and lit). Run with ai-builder-kit's own scripts, newer than the installed ones. Every chapter change looked at frame by frame. The empty-screen scan still names two moments of half a second or less (2:51 and 3:10); the picture is there in both, but small or dimmed |
| The twin's page check in the story app | 158 tests and 19 browser tests before the first commit; the changed browser test again before the second |
| Way 3's questions, rehearsed live in Coworker's own window, read only | both answered; not recorded |
| The Coworker setup, written down | [the public guide](../../patterns/1-out-of-the-box/coworker-setup.md) |

Films stay out of git. They are on Jack's Drive with the talk: `films/2026-12-30-demo-drafts/` and `films/2026-12-31-v0.3.1-drafts/`.

## Not done

- **Way 1, Way 3 and 2A are not recorded.** The Mac was locked, and Coworker's window only draws while it can be seen. The talks and the takes are ready. Way 3's plugin page is recorded.
- **Way 1's change on the test page** has not been made. Jack said yes to the one Approve click.
- Nobody has watched or listened to the two new films. The checks measure; they do not hear.

## Next, in order

1. **Ask Jack for the Mac first**: unlocked, Chrome's desktop in front, hands off for about 30 minutes. Do not start a take because the Mac was unlocked; Jack may be working on it. Then record Way 3, Way 1 and 2A, in that order, before the trial ends around January 3. Run `npm run test:model` in `mcp-servers/legal-review` first: at 12:58 AM one of three was too slow.
2. Fit each talk to its take, voice it, build it. 5 to 7 minutes per way (Jack); without the waits the talks are 3:36 (way 3), 3:19 (way 1) and 1:46 (2A).
3. Give what was learned back to the skills: [skill-notes.md](skill-notes.md).

## For the next agent

- The recording tools are in `videos/2026-12-30-coworker-demos/tools/` (not in git, copied to Drive): `coworker-driver.js` works Coworker's window, `takes.js` has the takes, `winrec.swift` records one window.
- Coworker's Customizations page has a **Remove** button on every plugin card. The takes click nothing there.
- Start the story app with `AEM_MCP=off`, or a live run stops at the start.
- The made-up campaigns are dated so that a launch is 6 days away on December 31.
- The film skill installed on this machine is older than the one in ai-builder-kit; use the repo's scripts.
- **Before the first take**, type and erase a word in the small Coworker window. Typing is proven in a normal tab only.
- **What the cover hides**: the sample brand, account names, emails, environment names, hosts and ids, in every inner page, and pictures labelled with the brand. The policy's thumbnail in Enterprise Knowledge is a picture of the document's cover. Look at every frame of the takes that name an AEM page.
- **An older plan for the test page** still waits in a chat made over MCP on 2026-12-30. It is stale. Only the plan made in the new take may be approved.
- **2A is recorded in a temporary chat** (`https://chatgpt.com/?temporary-chat=true`): no suggestions, not kept in the history. The `@` menu lists files from the account's library, which the take hides. Sending and Adobe's panel are not tested from the small window. Watch both of our servers' logs, as for 2B.
