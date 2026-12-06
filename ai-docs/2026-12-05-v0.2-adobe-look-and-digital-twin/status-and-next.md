# Status and next: v0.2.0

As of 2026-12-05, late evening, US Eastern. Read `initial-intent.md`, `prompt-log-0-build.md`, `decisions.md` and `test-results.md` first.

## Done and verified

| What | Evidence |
|---|---|
| `v0.1.1` tagged and pushed | `git tag -n1 v0.1.1` |
| One Adobe-inspired dark theme and a shared stage frame, `packages/theme/` (no npm workspace; see `decisions.md`) | both apps load it; their browser tests pass |
| The digital twin stage for pattern 2 (`#/stage/<run-id>` in the story app): the twin's memory without approval status, Coworker's answer read per campaign, beats held in playback, live following, hidden controls, masking | `test-results.md`, "Browser tests, story app" |
| A public recording of a twin run (`fixtures/replays/replay-twin-launch-readiness.jsonl`, mock Coworker answering from the data file) | `npm run check:runs`: 0 errors; the stage tests play it |
| The call board for pattern 3 rebuilt on the stage frame, with browser tests | 29 checks and 9 browser tests pass |
| The console (home and run pages) restyled to match, with a layout audit in both themes and on a phone | `test-results.md` |
| Pattern 3 live: a person's question in Coworker's chat reached our server, seen on the board as it happened | `test-results.md`, "Live"; captures in `docs/2026-12-05-the-digital-twin-and-the-call-board/` |
| Pattern 2 live: the twin's run against Coworker, followed on the stage, then the same chat opened in Coworker | same |
| A write-up for people with five captures | `docs/2026-12-05-the-digital-twin-and-the-call-board.md` |

## Waiting on Jack

- **The `v0.2.0` tag.** Everything above is pushed to `main`; the tag waits for Jack's word, since a pushed tag cannot be corrected.
- **Captures of Coworker's own UI in the public repo.** Two (the twin's chat, and a chat with its tool list) are in `docs/`, with the sidebar collapsed so no org name shows and only made-up data in the chat. If Jack would rather keep Adobe's UI out of git, they can be removed, but git history keeps them; say so before more are added.
- **The beats and dropped details.** The mockup Jack approved had "Recall" and "1 skill · 2 tools"; neither is backed by any event, so they were dropped ("Done" was added as the last beat).
- **The type floor.** 16 px for text with lower-case letters and 14 px for capitals at 1920 x 1080. The call board's old promise was 20 px.
- **Coworker's dark mode.** Coworker's UI is light and our screens are dark. Whether that contrast is wanted on stage, or Experience Cloud has a dark preference to try, is open (it would be Jack's account setting).
- **Who clicks approve on camera.** Tonight's live twin run used the run's policy, so the stage says "Allowed by this run's policy". For a take where a person approves, Jack clicks.

## Next

1. Jack's review of the stage, the board and the console on his own screen, at full screen, and a decision on the tag.
2. A suspended Coworker turn on the stage (a question for a person) in a test: drawn, never exercised.
3. Pattern 1's setup write-up, still to come (Jack: "Not now" earlier the same day).
4. Optional: Safari and Firefox, Windows, a projector check.
