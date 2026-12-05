# Voice test results

Run 2026-12-05, US Eastern. One instant clone of Jack's voice, one passage of about 35 seconds about
this project, each clip made in a single request and leveled to -16 LUFS. Jack listened; an agent
cannot. The working files are local only (`videos/2026-12-05-voice-test/`, not in git).

## The six clips

| Clip | Script | Model, settings | Length | Words a second | Pauses of 0.3 s or more | Credits |
|---|---|---|---|---|---|---|
| 1 | written, 107 words | `eleven_multilingual_v2`, stability 0.5, similarity 0.75 | 35.2 s | 3.04 | 8, longest 0.47 s | 236 |
| 2 | written | `eleven_v4`, 0.5 / 0.75 | 37.3 s | 2.87 | 8, longest 0.63 s | 236 |
| 3 | spoken, 138 words, with `[pauses]` and `[exhales]` | `eleven_v4`, 0.35 / 0.9 | 50.0 s | 2.76 | 12, longest 1.03 s | 311 |
| 4 | spoken, tags removed | `eleven_multilingual_v2`, 0.35 / 0.9, style 0.2, speed 1.12 | 43.0 s | 3.21 | 2, longest 0.34 s | 303 |
| 5 | clip 4's text with "right?" (3 times) and "All right, cool." cut, 132 words | as clip 4 | 38.7 s | 3.41 | 3, longest 0.51 s | 288 |
| 6 | written | as clip 4 | 32.6 s | 3.29 | 3, longest 0.35 s | 236 |

The "spoken" script was the same content written the way Jack talks, with fillers taken from his own
talks. Clips 5 and 6 were a second round, after his answer to the first four.

## What Jack heard

- Round one: "I like 4 the most since that sounds like me, but I don't like the right and ums." Then
  "I like the second most." (read as clip 2 being his second choice).
- Round two: "I like both of them equally." He left the pick to Claude, who chose clip 6
  (`decisions.md`).

## Verified by the runs

- `/v1/text-to-speech/{voice}/with-timestamps` works with `eleven_v4` and returns character timings,
  with the characters of any tag among them.
- `eleven_v4` accepts stability 0.35 through the API.
- The response's cost header reported about 0.4 credits a character on both models: 1,610 credits
  for the six clips.
- A local speech model (whisper small.en) heard every clip word for word apart from spellings of the
  same sounds ("co worker", "Cloud" for "Claude") and, once in clip 2, "Adobe" for "Adobe's". It
  heard no "um" or "uh" in any clip, which is weak evidence: such models drop them.
- No tag was read aloud. In clip 3 `[pauses]` sits beside 1.03 s and 0.88 s of silence, and
  `[exhales]` took 0.83 s.
- Jack's own pace in his talks is roughly 3 words a second. That is an estimate from transcripts.

## Not verified

- How any clip sounds, beyond Jack's own words above.
- The chosen settings in a film, where each line is its own request. Lines may differ from one to
  the next the way takes do.
- Clip 6 against clip 1 changes four settings at once, so the test does not say which one did the
  work.
- The voice changer and a plain recording of Jack: not run.
