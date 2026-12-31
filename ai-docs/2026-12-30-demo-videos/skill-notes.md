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

## From 2026-12-31

- **Check that the page stands still under every outline**, on the rendered film. Two drafts in a row had an outline riding over a scroll, and every other check passed. `still.py` compares ten frames a second while an outline is up.
- **Check for empty screens.** Five scenes of the hype film opened on almost nothing, and the gate passed. The owner saw it at once. `blank.py` measures how much of each frame has anything on it. Better: draw everything from the first frame, dimmed, and light it when it is named.
- **Crop once, at an empty line.** A camera move into a screenshot cuts sentences at the window's edge. `clean.py` moves each edge of a crop to the nearest empty row or column.
- **A part opener that shows the whole map** beats a strip of thumbnails: full frame, complete from the first frame, one thing moves.
- **When an owner says a transition is bad and cannot say why, look at it frame by frame** before changing anything. The faults were plain at 0.2 s steps and invisible in settled snapshots.

## From the recording day

- **Read the text off the takes.** `ocr.swift` and `private.py` read every frame of a take or a film with the Mac's own text recognition and name what is private. `index.py` keeps that text, and says when a phrase is on the screen and where: that is what outlines and marks are placed with. Before, this was done by eye.
- **A line may need several marks.** One moment at the start of a line is not enough when a click has to land on a word. `marks` in `take.json` ties any second of a line to any second of the recording, and `when.py` says when each clause is spoken.
- **Two recorders cannot run at once.** The second one ends the first.
- **Give the watcher time to read.** The voice is faster than reading a dense screen. A plan has one number for the air between lines and one for how long a part stays.
- **Cover text from where it was read** (`cover-text.py`), and pictures from the first frame that shows them (`cover-photos.py`).
- **Look at every outline before rendering.** `outlines-before.py` draws each one on the cut footage at its start, middle and end; three of eighteen were on the wrong lines. `outlines.py` does the same on the finished film, and `seams.py` shows how each part opens and ends: one opened on a loading spinner.
- **On a white page the dimming itself is a big change.** `still.py` called twelve good outlines moving until it stopped looking before the fade.
- **A new look is drawn on the frames where it can go wrong first**: an outline on a "FAIL", beside a red button, on a stage that already glows in the new colour. A colour that carried a meaning (gold for "sample data") needs something else to carry it, such as a heading.
- **Look for the old look in the finished film.** `leftover.py` counts pixels of the old colours outside the recordings, twice a second. Run on the last draft it finds them, so a clean result means something.
- **A fade from a dark card to a white one passes through grey, and its words go.** The film's own checks do not see it. A wipe keeps them readable on every frame.
- **Do not cut footage again when only the frame round it changes.** `fit.py` now remembers what each cut was made from.
- **Do not ask whether to cover something. Show it, or keep it out of the shot.** A cover box is the first thing a viewer sees. What must not be shown is left out while recording (close the panel, use a small window of its own) or cut out afterwards. `fit.py` has "skip" for that, and the end card says that something was cut.
- **Look at a still of the exact window before recording somebody's own apps.** Side panels and menus hold private things that have nothing to do with the task.
- **An AI demo is worth more when it starts and ends in the person's own tools.** "Find five pictures" became "the brief is on my calendar, the draft is in my inbox", with the same plugin in the middle.
