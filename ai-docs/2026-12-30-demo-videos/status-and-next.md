# Status and next: the demo videos

As of 2026-12-31, about 11:20 AM, US Eastern.

## Done and verified

| What | Evidence |
|---|---|
| **Way 1, Coworker on its own: v1.0.0 draft 3**, 5:14 | the skill's checks: silent 4 of 4, voiced 7 of 7 (the word check is skipped, it needs a tool we do not have). All 23 outlines looked at close up, none with the page moving under it |
| **Way 2A, ChatGPT asks Coworker: v1.0.0 draft 2**, 2:11 | the same checks passed; 6 outlines, one with a "Loading..." line that goes away under it, harmless |
| **Way 2B, the digital twin: v1.0.0 draft 3**, 3:38 | draft 2 with the credit on its end card, nothing else changed; the same checks passed |
| **Way 3, Coworker asks your company: v1.0.0 draft 2**, 5:01 | the same checks passed; 18 outlines, none moving |
| **Hype film v0.3.3**, 3:36: way 1 now ends on the approved change and the same check again; the credit; pictures replace each other in one step, no dissolves | the film skill's gate: 37 of 37, after four more transcript spellings were allowed ("18", "21", "chatgbt", "treated") and the end card and proof got room for a few more words. Compared with v0.3.2: only the changed scenes and the picture changes differ. Two short moments are still named by the empty-screen scan (2:51, and 0.1 s at 3:10); something is on the screen in both |
| Every voice clip | transcribed and compared with its line: the same words but for spellings, and six small ones a transcript hears otherwise ("a check" as "to check", "name" as "named"). A person should listen for those: the lines that start at 1:11, 1:19, 1:47, 2:10 and 2:42 in Way 1, and at 3:12 in Way 3 |
| Private data | the text of every second of the five finished films was read: nothing |
| The twin's page check in the story app | 158 tests and 19 browser tests before the first commit; the changed browser test again before the second |
| The Coworker setup, written down | [the public guide](../../patterns/1-out-of-the-box/coworker-setup.md) |

Films stay out of git. They are on Jack's Drive with the talk: `films/2026-12-30-demo-drafts/` (one folder for each demo) and `films/2026-12-31-v0.3.3-drafts/`. The Drive sync is off since 2026-12-31, on Jack's word: the newest folders are on his Mac and may not be in the cloud yet. Nothing is uploaded until he says so.

## Recorded on 2026-12-31, in the morning

| Take | What ran | Evidence |
|---|---|---|
| **Way 3** | One chat, two questions, our two servers; and the Marketplaces page with its form, nothing added | the servers' own logs show Coworker's calls from those minutes: two to approvals, one review by the legal agent in 17 s |
| **Way 1** | The brand's rules, the email (18 of 21 checks failed), the test page (18 of 21 failed), the plan, the change, the check again (18 of 19 passed) | the takes; and a read-only question in a fresh chat: our page is the only one changed in 24 hours. AEM has no publish record for it and its public address answers 404 |
| **2A** | One temporary chat in ChatGPT, five approved pictures in 1 min 14 s | the take. The stock photos are covered |

Every take was read by text recognition, a frame a second, for the brand, ids, hosts, emails and employers' names: nothing left uncovered.

## Next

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
