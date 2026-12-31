# demo.json

One file, in the demo's folder, for everything about a demo that is not code. Copy `assets/demo.example.json`
(a made-up log search tool, "Logwren") and replace it. It is a specimen of the format and a minute long; a
real one is four to ten.

Nobody writes a time in it. A line lasts as long as its clip, or as its words take at `voice.pace` (2.7 a
second) until there is one, and everything after it moves along. `plan.py` writes the result to
`.demo/timeline.json`.

## The whole demo

| Key | What | Needed |
|---|---|---|
| `name` | Short, lowercase, with dashes. In every file name | Yes |
| `date` | The day this version was made, `yyyy-mm-dd` | Yes |
| `version` | `v1.0.0`, or `v1.0.0-draft2` | Yes |
| `slot` | Seconds the speaker has, questions not counted. The confirmed number, not the hoped-for one | Yes |
| `title` | For the top of the cue sheet and the browser's tab | |
| `product` | What it is called when it is said. `plan.py` checks that the first part does not say it | Yes, to pass |
| `fps`, `width`, `height` | 30, 1920, 1080 without them | |
| `ground` | The page's own colour, `#10151d` without it | |
| `honest` | `ran`, `made_up` (or `"nothing"`), and `line`: the id of the line that says it out loud | Yes, to pass |
| `numbers` | `[{"say": "forty services", "is": "40 rows", "from": "config/services.yaml"}]`: every number said, and where it was read | Yes, to pass |
| `measured` | Ids of lines that say "every", "never", "the first" and are true as said | |
| `voice` | See `voice.md` | For the voice |
| `music` | `file` (`audio/music.mp3`), `under`, dB below the voice (7.5), and `"even": true` to take out a track's own slow swells, which `sound.py` tells you about | |

## A part: one press of the space bar

| Key | What |
|---|---|
| `id`, `name` | The name is on the cue sheet and under the mouse in the player |
| `point` | The one thing people should take from it. If it needs an "and", it is two parts |
| `keep` | 1 always, 2 when there is room, 3 the first to go. The part that says what the thing is stays, however short |
| `question` | `ask` and `answer`: what somebody will ask here, and the true answer |
| `hold` | Optional: a short silent loop, as a file, that goes round while the picture waits at the end. Without it the last frame stands, which is nearly always right. Its first frame has to be the part's last |
| `scenes` | One or more |

## A scene: one picture

| Key | What |
|---|---|
| `id` | The composition is `compositions/<id>.html` |
| `name` | On the player's line |
| `shows` | What is on the screen from the first frame, words included |
| `moves` | What moves, and what that says. "nothing" is a good answer |
| `draw` | A starting scene: `flow`, `honest`, or `run`, which is what a scene with a `replay` gets by itself |
| `lead`, `tail` | Seconds before the first line and after the last (0.4 and 0.6) |
| `min` | Seconds the picture stays at least |
| `moves_whole` | Why this picture is allowed to move as a whole ("the deck turns its pages") |
| `replay` | For the real run, below |
| `lines` | `[{"id": "why1", "say": "One or two sentences."}]`. `"do"` is a direction for the speaker ("stop, count to two", "say nothing until the answer is there"): on the cue sheet, never in the voice. `"before": 2.0` waits that long before the line, to let the run get to what it is about. `"wait": true` makes the picture stop just before it until the next press, on the stage and in the rehearse page once its voice is off: for the callouts of a long part, where a person falls behind a picture made at the voice's pace |

## A replay: the real run

```json
"replay": {
  "from": "recordings/2026-03-10-outage.mp4",
  "cut": [[0, 150, 15], [150, 661, 25]],
  "speed_on_screen": true,
  "callouts": [
    {"title": "This one is wrong", "line": "run3", "text": "It blamed payments", "box": [80, 416, 900, 72]}
  ]
}
```

- One run can go on through several scenes or parts: give each its own stretch of the same `from`, and the clock
  and the bar carry on from one to the next.
- `cut` is `[from, to, speed]` in seconds of the recording, one after the other without a gap: it is one run,
  not the best of it. To leave a stretch out, say so on the picture or out loud and set `"jumps_said": true`.
  The scene lasts as long as the cut or as its lines, whichever is more.
- A callout comes up when its `line` starts and goes before the next one's. `box` is the thing it is about:
  left, top, width and height in the recording's own pixels, where it is **while that callout is up**. Take it
  from a frame of the recording at that moment, and look at `.demo/callouts.jpg` afterwards.

## The folder

```
<yyyy-mm-dd>-<name>/
  demo.json
  recordings/            the real run, as it was recorded
  audio/vo/<line>.mp3    one clip a line, with its character times in <line>.json
  audio/raw/             what the voice service sent, as it came
  audio/music.mp3        a bed the speaker may use
  compositions/          one scene each
  assets/footage/        the sped-up run, from replay.py
  index.html             written by root.py
  renders/               the silent film
  films/                 what is handed over: the stage and rehearse folders, the MP4, the cue sheet
  .demo/                 the scripts' own: timeline, sheets, the mix
```

Keep the folder out of git: it is large, and it has somebody's voice in it.
