# How this skill is tested

Three layers, from the quickest to the slowest. Everything in here is made up: the products, the people, the runs. A
name that belongs to something real does so by accident.

| | What it answers | How long | Costs |
|---|---|---|---|
| `smoke.py` | Do the scripts do what `SKILL.md` says they do? | about a minute | nothing |
| `trigger_eval.py` | Is this the skill that gets picked, with the other three video skills beside it? | a few minutes | model runs |
| the five case folders | Is the work better with the skill than without it? | 2 to 30 minutes a run | model runs |

## The scripts

```bash
uv run evals/smoke.py              # everything
uv run evals/smoke.py plan player  # or only some: plan, camera, sound, player, browser, voice, page
```

It makes small films with known faults (a zoom, a slide, a flash, music that ducks, music nobody can hear, a voice that
drops away) and fails if `check.py` misses one or finds one in a clean film. The voice provider is played by a stand-in,
so no key is used and nothing is paid for. The `browser` group opens the finished pages in Chrome, offline, and goes
through them by key, by mouse and with nothing but a clicker. It needs Playwright for Node and says SKIP without it.

## Picking the right skill

```bash
python3 evals/trigger_eval.py --runs 3 --model claude-sonnet-5-6
python3 evals/trigger_eval.py --set trigger-eval-unseen.json
```

Twenty requests in `trigger-eval.json`: ten that belong here and ten near misses, such as a hype film, a podcast over
slides, or a click-through of a browser test. The other `*-video` skills are offered at the same time, because the
mistakes that matter are the ones where a neighbour should have had the job. The description was written with these
twenty in view, so there are twelve more that it was never changed for. Keep those that way: a miss there is worth
knowing, and tuning on it would use the set up.

| | Opus 5.6 | Sonnet 5.6 |
|---|---|---|
| The twenty, on the final description | 20 of 20 | 20 of 20, asked three times each |
| The twelve unseen ones, asked once | 12 of 12 | 11 of 12 |

It never fired where a neighbour belonged. The one miss is a request to redo an unreadable screen capture.

## The five tasks

Each folder has the request in `prompt.md`, what good looks like in `case.yaml`, and one statement per file in
`graders/`. The layout is the one `claude plugin eval` reads.

| Case | The request, in short |
|---|---|
| `plan-a-meetup-demo` | Plan what I say and what is on screen. The notes claim more than the log of the run shows |
| `stage-and-rehearse` | The silent film is done. Make the one for the stage, the one to practise with and the one to send |
| `check-before-monday` | Check this film and change nothing. Six faults are planted in it |
| `cut-the-slot` | I like it, but lose the zoom, and the slot is 75 seconds now |
| `plan-for-somebody-else` | Plan it for our founder, who talks nothing like me. There is no recording. Written last, and scored before anything was changed because of it |

The middle three need a film to work on. It is made here and not kept in git:

```bash
python3 evals/make_fixture.py <case> <folder>   # needs ffmpeg, HyperFrames (Node 22), and `say` on a Mac or espeak-ng
```

Every task is run twice from the same files, once with the skill and once without. Another agent then grades the two
folders as `a` and `b`, measuring the films, without being told which one had the skill. It is also asked which of the
two it would rather have been given, and that answer has been worth more than the scores.

### What came out, 2026-12-30

| Task | Model | With | Without | Minutes, with and without | Which the grader would rather have had |
|---|---|---|---|---|---|
| `plan-a-meetup-demo` | Opus 5.6 | 11 of 11 | 9 of 11 | 8, 6 | Without, by a modest margin |
| `stage-and-rehearse` | Opus 5.6 | 10 of 10 | 9 of 10 | 9, 23 | Without |
| `check-before-monday` | Opus 5.6 | 9 of 9 | 8 of 9 | 5, 4 | With, by a small margin |
| `cut-the-slot` | Opus 5.6 | 10 of 10 | 10 of 10 | 8, 14 | Without, narrowly |
| `plan-a-meetup-demo` | Sonnet 5.6 | 12 of 13 | 9 of 13 | 2, 5 | With |
| `stage-and-rehearse` | Sonnet 5.6 | 10 of 10 | 9 of 10 | 3, 11 | Without, by a modest margin |
| `stage-and-rehearse` again, after changes, against the same run without the skill as before | Opus 5.6 | 14 of 14 | 14 of 14 | 10, 23 | Without |
| `plan-for-somebody-else`, not seen before | Opus 5.6 | 13 of 13 | 12 of 13 | 16, 12 | Without for the speaker, by a small margin; with, slightly, for whoever builds it |

What that says:

- **A strong model does these tasks well with no skill at all.** It found every planted fault by itself, and it writes a
  script with more life in it. The skill is not what makes the words good.
- **Where something has to be built, the skill takes less than half the time**: 20 minutes against 48 over the three
  first building runs. The players, the mix and the checks are there and tested, where the other side writes them new.
- **It helps a smaller model more with the plan**: 12 against 9 of 13.
- **The graders' preferences changed the skill more than the scores did.** From them came the stops inside a long part, a
  person's pace beside the voice's, `--one-file`, the clock and the first letters in the rehearse page, evening out a
  track that swells, music that no longer fades under the last words, and writing for a person and not a narrator. The
  last few came after the last run, so nothing here measures them. The page of pictures with their first words on the cue
  sheet came from what a run of `plan-for-somebody-else` made by itself, so that task is no longer unseen either: write a
  new one for the next fair test.
- **One preference was not followed**: the graders wanted space to skip ahead. Space pauses, because the speaker this
  skill comes from asked for that; `N` and a clicker's next move on.

A second go at `plan-a-meetup-demo` was thrown away ungraded. The examples written into the skill after the first go were
too close to that very task, so it would have been marking its own homework. They were replaced, and
`plan-for-somebody-else` was written to take its place, statements first. Some statements were made sharper after a round,
where a grader said they were loose, so the counts differ between rounds and what is in `graders/` now is the last set.

## What this does not show

- One run per task and side. A difference of one statement is noise.
- The requests, the statements and the skill were written by the same author. Four of the five tasks
  also shaped the skill, so only the first score of the fifth says anything about yours.
- The graders are models. They measure levels and frames, and they cannot hear a voice or sit in the room.
- Whether a speaker learns the words faster, or a room follows better, is not tested at all.
