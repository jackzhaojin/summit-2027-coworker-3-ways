# Status and next: the demo videos

As of 2026-12-30, about 11:45 PM, US Eastern.

## Done and verified

| What | Evidence |
|---|---|
| The Coworker setup is written down: [the public guide](../../patterns/1-out-of-the-box/coworker-setup.md), and the full words on Jack's Drive | read page by page; counts checked against the screens (15 + 11 + 2 rules, 24 + 3 + 1 checks) |
| `project-demo-video` is in this repo with credit | [SOURCE.md](../../skills/project-demo-video/SOURCE.md) |
| **Way 2B, the digital twin: v1.0.0 draft 1**, 2:41, one live run | the skill's checks: silent 4 of 4, voiced 7 of 7 (the word check was skipped, it needs a tool we do not have). Every clip was transcribed and read against its line. The stage and rehearse pages were run from the keyboard with the network off |
| The stage reads "no open blockers" as not blocked | 158 tests, and the browser test that reads every real answer on this machine |

Films stay out of git. They are on Jack's Drive with the talk, in `films/2026-12-30-demo-drafts/`.

## Drafted, waiting on Jack

- **Way 1's talk track** (8 parts, 3:18 at the voice's pace before the waits). To be read out loud first.
- **Recording Way 1, 2A and 3.** Jack asked the lead session to record Way 1 and Way 3 ("You record them"), in a separate signed-in Chrome profile (`.browser-profile/`, never in git). Way 2A, ChatGPT, is not recorded with an automated browser: Jack was asked to screen-record it.
- **The Approve click in Way 1**, on our own unpublished test page. It is Jack's.

## Known flaw in Way 2B draft 1

- At about 0:35 the outline on the work item stays up while the page scrolls, so it cuts across the Details text. The lead session found it. The recording plays at 1.7x there, and the outline's end was timed for real speed. Fix in the next draft: end the outline before the scroll.

## Next, in order

1. Before January 3: record Way 1, 2A and 3, each in one take.
2. Build those three demos.
3. The hype film: Jack finds the change between parts rough ("the clipping looks weird"). Not started.
4. Give what was learned back to the skill: [skill-notes.md](skill-notes.md).

## For the next agent

- Start the story app with `AEM_MCP=off`, or a live run stops at the start.
- Coworker's layout for the same answer changes from run to run (a table, then a list). Look at the frames before setting outlines.
- The made-up campaigns are dated for December 30: "in 7 days" is right on that day only. Move the dates before recording again.
- The organization's sample brand must be covered in any recording of Way 1, or the recording kept to our own test page.
