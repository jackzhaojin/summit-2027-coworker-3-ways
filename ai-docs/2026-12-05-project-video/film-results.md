# Film results

Measured on 2026-12-05, US Eastern, while making the first cut of the project film (214 s). What
was heard by a person is said to be so; everything else is a measurement.

## The live run that both patterns share

One run, started from the story app's own form at 18:40 ET, in the trial org, with every Coworker
call held for approval at the dashboard. This session's script typed the goal and clicked the
approval, standing in for Jack, after this session had read the agent's question.

| What | Result |
|---|---|
| The goal typed in | Find out which Trail Season campaigns are approved and ready to launch |
| Coworker calls made | 1 `ask_aep_agent` call, 1 conversation, 22.5 s in Coworker; the run took 50 s |
| What the agent asked | Which campaigns are ready and who the others wait on, "read only, please don't change anything" |
| Our server's log during the call | 4 requests from `CXCoworker/1.0` at 18:41:10 ET on protocol 2025-11-25: `initialize`, `notifications/initialized`, `tools/call list_campaign_approvals` with no arguments, `tools/list`; each answered 200 or 202 |
| The answer | 2 of 11 campaigns ready (TS-102, TS-108), TS-105 approved but blocked, and who each other one waits on: all of it in the data file and nowhere else |
| Changes in Adobe | None. No plan or change was offered or approved |

This is the second time the hop "an outside agent asks Coworker, Coworker reads our server" was
seen, and the first time from the story app (the first was the probe, earlier the same day). The
story app's total is now 43 live `ask_aep_agent` calls in 25 conversations.

Not tested: the call board running live while Coworker calls (the film shows a replay of the
captured log, and the board's badge says REPLAY).

## Three ways to voice 25 lines in a cloned voice

The chosen settings (stability 0.35, similarity 0.9, style 0.2, speed 1.12) were picked on one
35 second clip made in one request. A film is 25 lines. Three takes were made:

| Take | How | Unscripted sound | Other findings |
|---|---|---|---|
| 1 | One request per line, neighbours sent as text (the skill's `vo.py`) | 5.3 s in 7 lines | A speech model heard added words in four lines ("But ... and ... and", "Project", "um", "for us for") |
| 2 | One request per part (5 requests), audio cut between lines | 1.7 s in 4 lines | Three of 20 boundaries had no pause to cut at: one line lost its last word, two would have been cut inside sound |
| 3 | One request per line, each told the ids of the three requests before it | 5.5 s in 9 lines | Two lines had a stray sound ("a three", "sort of"); said again, both came back clean |

"Unscripted sound" is a gap between two words, by the provider's own character times, of 0.4 s
or more that is not silence. A speech model's transcript drops most of these, so the transcript
alone does not find them. Take 1's worst line had 1.6 s of it, and that was the line where the
transcript showed added words, which is why the measure is trusted.

- Pace by line ran from about 3.4 to 6.3 syllables a second in all three takes, the one-request
  take included. Most of that follows the words (numbers and names are slow), so pace alone did
  not tell the takes apart.
- The film uses, for each line, the take with the least unscripted sound and a clean cut: 12
  lines from take 2, 12 from take 3 and 1 from take 1 (the third question, which the other two
  takes said in a second and a half). 1.25 s of unscripted sound is left, in three lines: two sit
  between sentences, where a breath would be, and one is a held beat before the film's name
  ("This is ... Three Ways"), which is one of the places for Jack to listen.
- **A burst after the last word.** Two of the twelve take 3 clips had a silence of about 0.4 s
  after the line and then sound again to the end of the clip, as loud as the speech. The character
  times count it into the last word, so the mix would have played it. Jack's other film found the
  same thing the same evening and the shared skill gained a setting for it (`voice.ends`); this
  film uses it for those two lines.
- **Level.** The picked clips sat between -18.1 and -22.0 dB while speaking. Each got one gain, so
  all 25 are within 0.3 dB of each other in the mix.
- Spend: three takes of about 2,800 characters each, plus three lines said again.

Not heard by anyone yet. Whether lines from two takes sound like one reading is for Jack's ear.

## The music bed

Made once from a prompt, 120 BPM, measured before the film was cut to it: quiet to 16 s, a groove
from 16 s, fuller from 48 s, a breakdown at 80 to 96 s, a drop at 96 s, fuller again from 112 s, a
quiet close from 160 s that falls away at 178 s.

- The film is 214 s, so two stretches play twice. Both joins go from a loud bar to a quiet one
  (film 160 s and 200 s). A first layout joined a quiet bar to a loud one, and the test gate
  refused it: the largest step in the wave at the join was 2.6 times the second before.
- The story's turns sit on the bed's: the name on the lift at 16 s, the refused call just before
  the breakdown, the second question on the drop, what was real under the breakdown played again,
  the tests on the drop played again.

## The test gate and the deeper pass

On the delivered file, v0.1 of 2026-12-05, take 7 of the day (214.000 s, 1920x1080, 30 fps, H.264
and AAC, about 32 MB). Seven renders were finished: the five below, a sixth without the
presenters' names, and the seventh with the version on its intro and end card. The first was set aside for a music join the gate refused, the second for the
voice's uneven level and a stray sound after two lines. The third was sent to Jack and then
replaced, because it said "I approve" where an AI session had made the click; the fourth fixed
that and two on-screen lines with no source; the fifth trimmed a breath and one crop.

| Test | Result |
|---|---|
| `hyperframes check` | No error and no warning in lint, runtime, layout, contrast, craft or audio |
| The skill's gate (`test.py`) | All 33 checks pass |
| Captions | 77 captions are the script word for word (512 words); each is on screen 1.3 s or more |
| Transcript of the render | Reads as the script (match 0.96); each difference is a spelling of the same sounds ("twelve" heard as "12") or is absent from a transcript of the voice alone, and each is accepted by name |
| Numbers in the film's own type | Each one has a source, the version, the date and the take among them |
| Loudness | -14.6 LUFS, true peak under -1 dBTP, no clipped sample |
| Voice over music | 18 dB at the least, in every line; the 25 lines are within 0.3 dB of each other |
| Music joins | 2, each on a beat and a phrase boundary, largest step 0.45 and 0.35 times the second before |
| Each clip in the finished sound | All 25 found within 3 ms of where the captions put them |
| Every frame | No single-frame flash; the progress bar within 1.2 px of the clock; a word turns white within 44 ms of its sound |

Allowances added to the gate, and why:

- **Nine pauses of 3.0 to 4.0 s between lines are named as meant**, each with its reason (a ring to
  read, a card landing, the music's turn). Jack asked for "more pause, more think"; nine is a lot,
  and whether the film drags there is for his eye.
- **Fifteen transcript differences are accepted by name**: numbers heard as digits, a possessive
  heard as a plural, and five that a transcript of the voice alone does not have (a speech model
  hearing the voice over music).
- **The caption width was raised from 48 to 60 characters and the least caption time lowered from
  1.5 to 1.3 s**: at this voice's pace two captions of one line are said in 1.3 s each.

What the tests cannot say: how it sounds, and how it moves. Nobody has heard or watched it.

## The v0.2 film (238 s), measured 2026-12-05, late evening

| What | Result |
|---|---|
| Voice | Jack's instant clone, stability 0.5, similarity 0.75, style 0, speed 1.12, lead-in "All right." (the shared skill's v3.3.2 setting), voiced by part: 7 requests, 3 parts again, 1 line alone; about 4,900 characters |
| Where the lead-in ran into the first line | 3 of 8 parts on the first request (no pause 25 dB under the speech); 1 part twice more, then that line was voiced alone |
| Sound the script does not have (`unscripted.py`) | none in 30 clips, between words or after the last |
| Words (whisper.cpp medium.en on each clip, and medium.en and large-v3 with a prompt full of fillers) | the script's words in every clip but two: "colour" written "color" (captions changed to match) and "next", whose first take two models heard as "a Coworker" (second take used). No filler in both models anywhere |
| Pace | 591 words in 162 s of speech, 3.6 words a second; the plan's estimate was 2.9, so the film was laid out again on the real clip lengths |
| Clip levels before leveling | within 6 dB; leveled to the middle line |
| Mix | -14.6 LUFS, true peak -2.0 dBFS; the voice 18 dB over the ducked music |
| Music | the v0.1 bed as [0,144], [80,152], [160,182]; both joins loud to quiet |
| Render | 2 min 20 s for 238 s, twelve 3072 px videos (screenshot capture, the Mac's GPU) |
| Take 1 (240 s), failed the gate | the music ended 3 s before the film; the still demo 2 opens on was stale; "ticks" heard as "takes" on the voice alone by one model |
| The gate on take 2 | 33 of 33. Transcript differences accepted only after the voice alone, cut around each word, read as the script on two models: numbers as digits, "twin's", "run's", "lookup", "an" (three models write "an open protocol" on the whole clip) |

Recording notes: Chromium's screencast of the stage at 3840 x 2160 came at about 13 frames a second, which
is enough for a screen whose states change in single frames (32.77, 49.43, 66.17, 93.13, 119.53 and
136.60 s into the recording). A render started detached from a shell command was cancelled when the command
returned (`render_cancelled_parent_exited`); started as a tracked background task it ran to the end.

## The v0.2.1 film (245.4 s), measured 2026-12-21

| What | Result |
|---|---|
| Voice | Jack's newer cloned voice on ElevenLabs' v4 model, stability 0.5, similarity 0.75, style 0, no tags, lead-in "Okay, here is the next part.", voiced by part: 7 requests, about 3,600 characters, no part asked again |
| Where the lead-in ran into the first line | none: every cut 34 dB or more under the speech |
| Pace | at a 1.1x speed-up 2.91 words a second (Jack's films of 2026-12-05 and 2026-12-15: 2.96 by the same measure) and a 4:20 film; at 1.15x about 3.04 words a second and 4:05, re-timed from the provider's sound with no new request |
| Sound the script does not have (`unscripted.py`) | one place, in "matters" (0.38 s between "outside" and "intelligence", and before "Nobody"). It is the words: both speech models put "intelligence" about 0.45 s earlier than the provider's character times do, and neither filler model writes a word in the gap |
| First letters | in three clips the provider timed the first letter late (by 70 to 228 ms), and the timeline keeps a clip only from 50 ms before that time: take 2 lost the "S" of "So" and the first vowel of "Adobe's" while every transcript still heard the whole word. The three times were moved to where the sound starts; the voice track now has both |
| Words (whisper.cpp medium.en on each clip, and medium.en and large-v3 with a filler prompt) | the script's words in every clip; in "next" only the plain model writes "a coworker", the two others write it as said. No filler in both models anywhere |
| Clip levels before leveling | within 4.2 dB; leveled to the middle line |
| Mix | -14.3 LUFS, true peak -1.5 dBTP; the voice 10.5 to 16.0 dB over the music, which holds one level (its gain moves 0.0 dB) |
| Music | Gentle Forward Motion, 100 BPM, as [0,76.8], [28.8,144], [67.2,105.6], [134.4,149.4]; its quiet bar under both part titles; three joins under words |
| Pauses | median 1.6 s between lines (v0.2: 2.3 s); seven over 2.6 s, each named for what the screen shows, the longest Coworker's counted wait (4.55 s) |
| The first gate run (render 1, 245.44 s) | 32 of 35: a length of no whole number of frames, the timeline log not where the gate reads it, and words the transcript ran together. The second render (245.4 s) failed the music joins on a floating point slip in the skill with a 9.6 s phrase, fixed in ai-builder-kit v3.3.10 |
| Takes of the day | take 1 (245.44 s), take 2 (first letters clipped), take 3 the film |
| The gate on the delivered render (take 3) | 35 of 35. "What you saw are replays" is heard as "replace" over the music; on the voice alone three models write "replays". Words run together ("launch readiness" as one word) are accepted as the same sounds |
| Deeper pass | every clip 3 ms from its place in the mix; caption words light within 45 ms of the voice; no single-frame flash; five brightness swings, one a second at most, where Coworker's light chat meets the dark screens, as in v0.2 |
| Render | about 2 min for 245 s (screenshot capture, the Mac's GPU) |
