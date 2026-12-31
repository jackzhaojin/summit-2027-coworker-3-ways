# Status and next: the demo videos

As of 2026-12-31, about 3:58 PM, US Eastern.

**The newest films are the ones in the Adobe look**, the first two rows here. The sound is that of the drafts before them, to the byte, and so are the recordings; the rows after that describe those. The still cards have some new words.

## Done and verified

| What | Evidence |
|---|---|
| **The four demos in the Adobe look, no gold**: way 1 draft 5 (6:54), way 2A draft 4 (2:11), way 2B draft 5 (3:38), way 3 draft 4 (5:01) | the skill's checks on each: silent 4 of 4, voiced 7 of 7 (the word check is skipped), and no error in the page check, contrast included. Frames looked at from start to end, and the opening and close of every part. `leftover.py` looked twice a second outside the recordings for the old gold, mint and rose: none in 1, 2A and 3; in 2B only the app's own mint, on its stage |
| **Hype film v0.3.6 in the Adobe look**, 3:36, with headings on the proof scene | the film skill's gate: 37 of 37. The sound is the same as v0.3.4's, to the byte. The frames round every scene change were looked at: a fade that emptied the three cards for a moment is now a wipe. Ten style warnings remain, all from that wipe: the check counts the card being wiped away, while the same words stay on the card under it. The old gold and mint show only inside a recording of the twin's stage |
| **Way 1, Coworker on its own: v1.0.0 draft 4**, 6:54: Adobe's sample brand in the open, then one rule of our own, added as a skill on screen and applied | the skill's checks: silent 4 of 4, voiced 7 of 7 (the word check is skipped). All 34 outlines looked at. The 18 new lines transcribed: the words are right, but the transcript hears the brand's name as two words, so a person should listen at 0:09 |
| **Way 2A, ChatGPT asks Coworker: v1.0.0 draft 3**, 2:11: a new closing line, and the file name with the sample brand uncovered | silent 4 of 4, voiced 7 of 7 (the word check is skipped); compared with draft 2 twice a second, only the ending differs; one outline has a "Loading..." line going away under it, harmless |
| **Way 2B, the digital twin: v1.0.0 draft 4**, 3:38: a new closing line, nothing else changed | silent 4 of 4, voiced 7 of 7 (the word check is skipped); the picture matches draft 3 but for two words on the end card |
| **Way 3, Coworker asks your company: v1.0.0 draft 3**, 5:01: a new closing line, nothing else changed | silent 4 of 4, voiced 7 of 7 (the word check is skipped); 18 outlines, none moving; the picture matches draft 2 but for two words on the end card |
| **Hype film v0.3.4**, 3:36: the brand uncovered, and an ending that says what ran live and what is sample data | the film skill's gate: 37 of 37, after one more transcript spelling was allowed ("what's sample" heard as "what sample") |
| Every voice clip | transcribed and compared with its line: the same words but for spellings, and six small ones a transcript hears otherwise ("a check" as "to check", "name" as "named"). A person should listen for those: the lines that start at 1:12, 1:19, 1:47, 2:10 and 2:36 in Way 1, and at 3:12 in Way 3 |
| Private data | the text of every second of the five finished films was read, and again after the new look: nothing but placeholders and one tool name |
| The twin's page check in the story app | 158 tests and 19 browser tests before the first commit; the changed browser test again before the second |
| The Coworker setup, written down | [the public guide](../../patterns/1-out-of-the-box/coworker-setup.md) |

Films stay out of git. They are on Jack's Drive with the talk: `films/2026-12-30-demo-drafts/` (one folder for each demo) and `films/2026-12-31-v0.3.6-drafts/`. Only the newest version of each is there; the ones before are in `videos/` on his Mac. The Drive sync is off since 2026-12-31, on Jack's word: the newest folders are on his Mac and may not be in the cloud yet. Nothing is uploaded until he says so.

## Recorded on 2026-12-31, in the morning

| Take | What ran | Evidence |
|---|---|---|
| **Way 3** | One chat, two questions, our two servers; and the Marketplaces page with its form, nothing added | the servers' own logs show Coworker's calls from those minutes: two to approvals, one review by the legal agent in 17 s |
| **Way 1** | The brand's rules, the email (18 of 21 checks failed), the test page (18 of 21 failed), the plan, the change, the check again (18 of 19 passed) | the takes; and a read-only question in a fresh chat: our page is the only one changed in 24 hours. AEM has no publish record for it and its public address answers 404 |
| **2A** | One temporary chat in ChatGPT, five approved pictures in 1 min 14 s | the take. The stock photos are covered |

Every take was read by text recognition, a frame a second, for the brand, ids, hosts, emails and employers' names: nothing left uncovered.

## Next

- **Limitation:** the trial account cannot add or edit brand rules, checks or policies, only read them and run checks. Jack is having an email written to Adobe. If the permission comes, the same rule goes in beside Adobe's rules: [the setup guide](../../patterns/1-out-of-the-box/coworker-setup.md#5-our-own-rule-tasting-notes-are-not-ingredients) has the fields, and the prompt that lets an AI put everything back in a new org.
- No film says who typed any more. The end cards say "Sample data" where they said "Made up".
- Way 2A still covers the five stock photos (Jack's choice on 2026-12-30).

1. Jack watches the films: nobody has watched or listened to any of the five. The checks measure; they do not hear. He has not seen the wording, the credit line, or the two parts of Way 3 about what goes wrong and who may call a server.
2. The takes cannot be made again after the trial ends, around January 3. Anything else that has to show this org is recorded before that. The recordings are on Jack's Drive, `films/2026-12-30-demo-drafts/source/recordings-2026-12-31/`.
3. Give what was learned back to the skills: [skill-notes.md](skill-notes.md).

## For the next agent

- The recording tools are in `videos/2026-12-30-coworker-demos/tools/` (not in git, copied to Drive): `coworker-driver.js` works Coworker's window, `takes.js` has the takes, `winrec.swift` records one window.
- Coworker's Customizations page has a **Remove** button on every plugin card. The takes click nothing there.
- Start the story app with `AEM_MCP=off`, or a live run stops at the start.
- The made-up campaigns are dated so that a launch is 6 days away on December 31.
- The film skill installed on this machine is older than the one in ai-builder-kit; use the repo's scripts.
- **What the cover hides**: the sample brand, emails, environment names, hosts and ids, in every inner page, and pictures labelled with the brand. The policy's thumbnail in Enterprise Knowledge is a picture of the document's cover. Look at every frame of the takes that name an AEM page.
- **Never approve the older plan** for the test page that waits in a chat made over MCP on 2026-12-30. The change it plans has been made.
- **2A is recorded in a temporary chat** (`https://chatgpt.com/?temporary-chat=true`): no suggestions, not kept in the history. The `@` menu lists files from the account's library, which the take hides. Adobe's panel is another site's frame: its photos and file names are covered afterwards, on the video.
