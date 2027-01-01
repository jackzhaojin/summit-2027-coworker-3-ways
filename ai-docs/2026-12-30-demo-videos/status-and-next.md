# Status and next: the demo videos

As of 2026-12-31, about 7:22 PM, US Eastern.

**This round is closed.** Jack, 2026-12-31: "ok i think we're good for this round". Nothing is rendering or half done. He watched all four films: "i think we're good for now, we'll need a stronger narrative, but it's really good tech is working". So the tech is proved and the story is the next job. The films are still drafts. All four are on YouTube since that evening, unlisted, each with its version and date in the title, the description and the thumbnail. The links are not kept in this repo. An uploaded file is not rendered over: a change is a new draft number.

**There are four films now:** the hype film, way 1, way 2 and way 3. Way 2 holds both ChatGPT and the digital twin.

## Done and verified

| What | Evidence |
|---|---|
| **Hype film v0.3.7**, 3:36: Adobe's demo photos are shown | the film skill's gate: 37 of 37. The sound is v0.3.4's, to the byte. Ten style warnings, all from the wipe on the three cards, where the words stay on the card under it |
| **Way 1, Coworker on its own: v1.0.0 draft 6**, 6:55: no grey bars any more | silent 4 of 4, voiced 7 of 7 (the word check is skipped); 34 outlines looked at. Searched for grey boxes five times a second in the finished film, and in every frame of the four changed shots: none. Seconds with account numbers, the server's address and an email address are cut, and the end card says that waits are sped up or cut. One line is new, where the write request is read before it is allowed |
| **Way 2, your AI asks Coworker: v1.0.0 draft 1**, 6:01: ChatGPT with the calendar and Gmail (new), then the twin (2B's recording and voice, unchanged), and one ending for both | silent 4 of 4, voiced 7 of 7 (the word check is skipped), no error in the page check. The 16 new lines were transcribed. Frames looked at from start to end, and the opening and close of all 16 parts |
| **Way 3, Coworker asks your company: v1.0.0 draft 4**, 5:01 | silent 4 of 4, voiced 7 of 7 (the word check is skipped); 18 outlines, none moving |
| **Nothing is covered** | all four films were searched for cover boxes. What is left is the interface's own grey |
| Every voice clip | transcribed and compared with its line: the same words but for spellings, and six small ones a transcript hears otherwise ("a check" as "to check", "name" as "named"). A person should listen for those: the lines that start at 1:12, 1:19, 1:47, 2:10 and 2:36 in Way 1, and at 3:12 in Way 3 |
| Private data | the text of every second of the four films was read: the story app's own `<org-id>` placeholders, one tool name, and in way 2 the presenter's own Gmail address in a "From" line, which he should see before the film is published |
| The twin's page check in the story app | 158 tests and 19 browser tests before the first commit; the changed browser test again before the second |
| The Coworker setup, written down | [the public guide](../../patterns/1-out-of-the-box/coworker-setup.md) |

Films stay out of git. They are on Jack's Drive with the talk: `films/2026-12-30-demo-drafts/` (one folder for each demo) and `films/2026-12-31-v0.3.7-drafts/`. Only the newest version of each is there; the ones before are in `videos/` on his Mac. The four uploaded films stay there, also after a newer version is made. The Drive sync was off for most of 2026-12-31. Jack turned it on again at about 7 PM, and by 7:22 PM every film and recording was in the cloud.

## Recorded on 2026-12-31, in the morning

| Take | What ran | Evidence |
|---|---|---|
| **Way 3** | One chat, two questions, our two servers; and the Marketplaces page with its form, nothing added | the servers' own logs show Coworker's calls from those minutes: two to approvals, one review by the legal agent in 17 s |
| **Way 1** | The brand's rules, the email (18 of 21 checks failed), the test page (18 of 21 failed), the plan, the change, the check again (18 of 19 passed) | the takes; and a read-only question in a fresh chat: our page is the only one changed in 24 hours. AEM has no publish record for it and its public address answers 404 |
| **2A**, first take, not used any more | One temporary chat in ChatGPT, five approved pictures in 1 min 14 s | the take |
| **2A**, 5:06 PM | One request with three plugins: the brief from a calendar event, approved pictures through Coworker, a draft in Gmail. 1 min 49 s | the take, the draft itself, and the chat in Coworker's own list |

The morning's takes were read by text recognition, a frame a second, for ids, hosts, emails and employers' names. The afternoon's three were read the same way: only the presenter's own Gmail address, in the "From" line.

## Next

- **Limitation:** the trial account cannot add or edit brand rules, checks or policies, only read them and run checks. Jack is having an email written to Adobe. If the permission comes, the same rule goes in beside Adobe's rules: [the setup guide](../../patterns/1-out-of-the-box/coworker-setup.md#5-our-own-rule-tasting-notes-are-not-ingredients) has the fields, and the prompt that lets an AI put everything back in a new org.
- No film says who typed any more. The end cards say "Sample data" where they said "Made up".

1. **A stronger narrative.** This is what Jack wants from the next round. He has not said yet what is weak, or in which film, so ask him first. Start from the story and the script, not from new recordings. If the new story needs a shot of this Adobe org, it has to be recorded before the trial ends (next point).
2. The takes cannot be made again after the trial ends, around January 3. Anything else that has to show this org is recorded before that. The recordings are on Jack's Drive, `films/2026-12-30-demo-drafts/source/recordings-2026-12-31/`.
3. Give what was learned back to the skills: [skill-notes.md](skill-notes.md).
4. The hype film's way 2 still shows the older, single question in ChatGPT. The calendar and Gmail story could replace it in a next version.
5. Before a film is made public, Jack decides about his Gmail address in the "From" line of way 2, from about 1:51 to 2:10, and about the test site's name in a page path in way 1, from about 4:28 to 4:35.
6. When he no longer needs them, Jack can delete the sample event on his calendar (January 7, 2027) and the two unsent Gmail drafts, one from the rehearsal and one from the film. Way 2 can only be recorded again with an event like it.

## For the next agent

- The recording tools are in `videos/2026-12-30-coworker-demos/tools/` (not in git, copied to Drive): `coworker-driver.js` works Coworker's window, `takes.js` has the takes, `winrec.swift` records one window.
- Coworker's Customizations page has a **Remove** button on every plugin card. The takes click nothing there.
- Start the story app with `AEM_MCP=off`, or a live run stops at the start.
- The made-up campaigns are dated so that a launch is 6 days away on December 31.
- The film skill installed on this machine is older than the one in ai-builder-kit; use the repo's scripts.
- **Do not cover anything, and do not ask whether to.** Adobe's brand, library and photos are shown. Ids, hosts and email addresses stay out of the shot, or their seconds are cut with "skip" in `take.json`. The driver's own cover was made for the first takes, before that rule: do not use it for a new one. Look at every frame of the takes that name an AEM page.
- **Never approve the older plan** for the test page that waits in a chat made over MCP on 2026-12-30. The change it plans has been made.
- **2A is recorded in a temporary chat** (`https://chatgpt.com/?temporary-chat=true`): no suggestions, not kept in the history. The `@` menu lists files from the account's library, which the take keeps out of the shot. The script of the newer take, with the calendar and Gmail, is `chatgpt-take-2.js`.
