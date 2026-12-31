# What project-demo-video was missing, from using it

Kept here until they go back to ai-builder-kit. The copy in this repo is unchanged.

What worked as written: no zoom, one real run with its clock on the picture, "hold still and wait", the plan check, and the honest line at the end. `plan.py` caught a rushed opening, a skipped stretch and too many outlines before anything was rendered.

| Gap | What we did | Where |
|---|---|---|
| It says to record a real run but has nothing to record one with | A recorder for a browser: large type, a visible cursor at a hand's speed, true times, a log of steps | `recorder.mjs` |
| A recording and the words run at different speeds, and `cut` has to be worked out by hand | Each line names the second of the recording that must be on screen (`see`); a script works out the cut and the waits | `fit.py` |
| `run.html` shows the recording at 1424 px beside a column of cards. A web page's own text is too small there | One 1664 px window, with the step and the clock under it | `screen.html` |
| One outline for each line, up from its first word | An outline can start later in a line, end early, and a line can have two | `after`, `until` |
| `check.py` calls a page that scrolls a camera move | Declared in `moves_whole`. The skill could say that a person's own scrolling is fine | |
| `callouts.jpg` is taken when the line starts, so an outline that comes later is missing from it | Looked at our own snapshots | |
| Nothing says how to make a demo that teaches | Ended on what to do yourself, in order, and named each step on the picture | `demo.json` |
| The word check needs `whisper-cli` | `hyperframes transcribe`, which is already needed | `heard.py` |

One bug in ai-builder-kit itself: two of the skill's eval files are `.log` files, which that repo's `.gitignore` leaves out, so those two evals cannot run from a fresh clone.

The scripts named here are with the films, on Jack's Drive (`films/2026-12-30-demo-drafts/source/tools/`).
