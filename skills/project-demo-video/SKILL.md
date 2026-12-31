---
name: project-demo-video
description: >-
  Make, change, check or rehearse the demo a person talks over live: a 4 to 10 minute film of a project in
  parts, silent for the stage and run from the space bar, the same film narrated so the speaker can learn the
  words, and one MP4 with voice for when nobody can be there. Use whenever somebody presents a project
  ("demo for my talk", "meetup", "sales demo", "something to play behind me", "a video I can talk over", "a
  backup if the live demo fails"), and for any feedback on such a demo before touching its files: "I rehearsed
  and the zoom is disorienting", "we only got 5 minutes", "help me learn my script", "check my demo before
  Monday". Covers the talk track, a real run sped up with callouts, a cue sheet with likely questions, and a
  check of the finished film. Not for a hype film, promo or teaser that sells by itself (project-story-video),
  a click-through from a Playwright spec (playwright-demo-video), audio matched to slides
  (podcast-slides-video), or a slide deck.
---

# The demo somebody talks over

A hype film has to hold a stranger by itself. A demo film has a person in front of it, and that person is
the show. The film is what they point at. So nearly every choice here is the opposite of a promo's: it is
slower, it stands still, it waits, and it never competes with the voice in the room.

One script and one silent film give three things, and each has its moment:

| What | Sound | For |
|---|---|---|
| The **rehearse** folder | The voice | Watching it, learning the words, finding the ones that are wrong. The space bar runs it |
| The **stage** folder | None | The talk. The same pictures, the same keys, a person's own voice |
| **One MP4** | Voice and music | When the speaker cannot be there, and for sending around |

Always say which one you are handing over. A speaker who opens the silent one to learn from learns nothing,
and one who opens the narrated one on stage is talked over by themselves.

Everything about one demo that is not code is in one file, `demo.json`, in the demo's own folder
(`references/demo-json.md`). The scripts hold no project's facts.

## The rules of a picture somebody talks over

These came from a speaker rehearsing and saying what threw them. The reason matters more than the rule: when
a case is not here, ask what it does to somebody who is talking and to a room that is listening.

- **Never zoom, pan or move the camera.** The room is listening to a person; when the picture lurches, it
  stops listening to find its place again. "We can't zoom in during a demo. It's really disorienting." Light
  the thing up where it is and let the rest go darker.
- **All the words of a picture are there from its first frame.** Words that arrive one by one make the
  speaker look over their shoulder to see whether what they are saying is up yet. Shapes may arrive, and a
  callout's card may come up, whole, when its line is said.
- **What moves shows cause, and is calm.** One small slow light from the question to the answer says more
  than ten things sliding in. Nothing pulses, flashes or loops brightly: behind somebody who is talking,
  that is all anybody sees.
- **Each part ends on a picture that can wait.** The speaker may talk for another minute, or take a
  question. The last frame has to be worth looking at for that long.
- **Few words, large.** It is read from the back of a room and over a video call. Under 28 px of 1080 is not
  text, it is texture. If the picture says the sentence, the speaker has nothing left to say.
- **One screen.** No ultra-wide layouts and no two windows that both matter at once.

The one exception is a thing that is meant to turn, like the pages of a deck. Say why in the scene's
`moves_whole` and the check lets it through.

## The story

Six to nine parts, each one press of the space bar. The order that works, and what each has to do:

1. **The problem**, as the people in the room have it. Not the product's name: a name is an answer, and
   nobody has the question yet.
2. **The idea**, with one example the audience knows from outside software if there is one. One example, not
   three.
3. **The people and the map**: who is in this story, and the whole thing in one picture, early. Then every
   later part is a place on it.
4. **The demo**: one real run, start to finish, sped up. The center of the talk (next section).
5. **One or two things up close**, for the people who want to know how.
6. **Something changes or breaks**, and what the thing does about it. This is where a skeptic decides.
7. **What comes out**: the finished result, long enough to look at.
8. **The end**: what ran and what is made up, said out loud, and where to get it. It stays up through the
   questions, so put the address or a QR code on it.

Leave out what this project does not have. Every part gets a `keep` (1 always, 2 when there is room, 3 the
first to go) on the day it is written, because slots shrink the week before, and deciding then is how a talk
loses its ending. `plan.py --slot 300` then says which parts to press.

## The demo itself: one real run

- **Record the thing really running, all of it, once.** Not a mock, not the best bits. People forgive a
  boring stretch at 20x; they do not forgive finding out it was staged.
- **Speed up what is dull and keep the clock on the picture.** The run's own time and the speed ("4:50",
  "20x") are there the whole way. That is what makes a sped-up run honest, and it answers "is that how fast
  it is?" before it is asked.
- **In a part over half a minute, let the picture wait inside it.** The film runs at the voice's pace and a
  person is slower, or nervous and faster, and nothing is worse than a highlight that comes up in the middle
  of another sentence. `"wait": true` on a line stops the picture just before it until the next press.
  Put one where the run goes wrong, which is the moment nobody should talk over, and one or two more if the
  part is long; `plan.py` points at the parts that need one. It can be added after the film is made: cut the
  stage folder again, and nothing is rendered. Say so, since some would rather press less.
- **Three to five callouts, about one every half minute.** One place for all their cards, which covers
  nothing that matters. Each says one thing. Quotes in them are word for word from the run.
- **Keep something that went wrong**, and what caught it. It is the most convincing minute of a demo.

`replay.py` speeds the recording up, `assets/scenes/run.html` draws the clock, the speed, the marks and the
callouts from `demo.json` with no editing. `references/pictures.md` has how to capture a run that is
readable, and what to do when it has no screen of its own.

## Honest, out loud

`demo.json` has a block for it: what `ran`, what is `made_up`, and the `line` that says so. The speaker says
it, on stage, before somebody asks. The same goes for the numbers: each one said has its source in
`numbers`, and a run that missed two and says which is a better sentence than "it just works". Write the
answer to each part's likely question the same way: the true one, even when it is "we haven't tested that".

## Making one

1. **Ask what is not in front of you**: how long the slot is and whether that is confirmed, who is in the
   room, what the speaker wants them to do afterwards, and whether there is a recording of a real run. Take
   what you can from the repo and their notes first. One short message of questions, not an interview.
2. **Write the plan**: copy `assets/demo.example.json` to `demo.json`, and write parts, points, lines and
   what each picture shows. Lines are how this person talks, not how a page reads, with room for what only a
   person can do: a question to the room, a silence, a reaction. Read `references/talk-track.md` before
   writing one. Then `scripts/plan.py` until nothing is WRONG and each TO DO is done or said. The film fills
   nine tenths of the slot at most. `plan.py` also counts how long a person needs to say it, which is a good
   deal longer than the voice takes, and that has to fit too.
3. **Stop, and let the speaker read it out loud.** `scripts/cues.py` makes the sheet to read from, with no
   film and no voice yet. This is the cheapest place to find a wrong sentence, and the next step is the only
   one that costs money.
4. **The voice**, on their word: `scripts/voice.py --dry-run` says how many characters it is, then
   `scripts/voice.py`. `references/voice.md` has which voice, and what to do about a line that came back
   wrong. Then `plan.py` again: the times are now the voice's.
5. **The pictures.** `scripts/replay.py`, then `scripts/root.py`, which writes the page HyperFrames renders
   and starts every scene. Draw the scenes in `compositions/`; each reads its own times from `window.DEMO`,
   so nothing is retimed by hand when a line changes. Check, look at snapshots, and render the **silent**
   film: `hyperframes check --json`, then `hyperframes render -o renders/<name>-silent.mp4 -q delivery`.
   HyperFrames says the film has no sound and stands still for long; here both are the point. Another way of
   making the silent film is fine, as long as its length is the plan's.
6. **Check it**: `scripts/check.py renders/<name>-silent.mp4 --silent`, and look at every sheet it writes.
   It measures; it cannot tell that a callout is lighting up the wrong line. You can, from the sheet.
7. **Cut the three things**: `scripts/player.py <silent film>` writes the stage and rehearse folders, or
   with `--one-file` two pages that carry their clips inside them. Use that when the computer on the stage
   is not this one: a page copied without the clips beside it is a black screen, found out in front of the
   room. Next, `scripts/sound.py <silent film>` makes the MP4 with voice and music. Then `scripts/check.py`
   on that MP4, and `scripts/cues.py <silent film> --slot <a shorter one>`.
8. **Hand over** (below), and then help them learn it.

Run every script from the demo's folder, or with `--demo DIR`; `uv run <script>` brings numpy along, and
`--help` has the rest.

| Script | What it does | Costs |
|---|---|---|
| `plan.py` | Checks the plan, writes the timeline, says what to press for a shorter slot | Nothing |
| `voice.py` | One clip a line, a part of the demo in one request | ElevenLabs characters |
| `replay.py` | Speeds a recording up by the `cut` in the plan | Nothing |
| `root.py` | The page HyperFrames renders, and a start for every scene | Nothing |
| `sound.py` | The MP4 with voice and music, each at one level | Nothing |
| `player.py` | The stage and rehearse folders | Nothing |
| `cues.py` | The cue sheet, as a page and a PDF | Nothing |
| `check.py` | Measures a finished film and writes sheets to look at | Nothing |

They need ffmpeg and Python 3.9+; the pictures need the HyperFrames CLI (Node 22+); the voice needs
`ELEVENLABS_API_KEY`. If something is missing, say what and do the rest. Without a voice there is still a
plan, a cue sheet and a stage folder.

## The sound

- **Neither sound turns the other down.** The voice and the music each have one level from the first second
  to the last. Music that dips under every sentence and swells back is heard as something going wrong: "VERY
  distracting", one speaker said. If a line is hard to hear, lower the music for the whole film
  (`music.under`). A track that swells by itself is heard the same way: `sound.py` says when it does, and
  `"even": true` takes the swell out.
- **The music is there to be heard**, about 7 dB under the voice. At 18 under, the same speaker asked where
  it was.
- **No music in the rehearse folder.** They are there for the words.

## Learning it, and changing it

The film is done when the speaker stops needing it. Help with one part at a time, and let them steer: the
one point, what is on the screen, their words, when to press, the question that will come and the honest
answer. Ask them to say it their way, write **that** into the script, and go on. A speaker's own clumsy
sentence beats your smooth one, because it is the one they will remember. Do not hand them a document about
all eight parts.

Feedback on a demo comes one thing at a time. Change that one thing.

- **Keep what they liked.** Start from the version they last approved, and leave its order, script and keys
  alone unless they asked. An edit that "also improves" three other things is how an approved demo gets
  lost.
- **A line said another way gets a new id**, and the old clip stays. `voice.py` never makes a clip again
  that is there: the speaker has heard it and said yes.
- **A new version is a new file.** `version` goes up (`v1.0.0` a first cut, a patch for a fix, a minor for a
  new part, a major for another story; `-draft2` while they are still deciding), the date is the day it was
  made, and nothing is written over. The one before stays the fallback until they say otherwise.
- **Cutting to a shorter slot needs no new film.** `player.py <film> --slot 300` makes both folders with
  only the parts that fit, picked by `keep`. The parts that stay are exactly the ones they rehearsed: same
  words, same length, same moments. Do not also trim, speed up or tighten a part that stays, not even its
  silence: the speaker has its rhythm in their body by now, and the day before is no time to change it. If
  it still does not fit, say by how much and let them choose. `sound.py <film> --slot 300` makes the backup
  MP4 to match. Say how long a person needs for what is left, and when that is close, which line goes if
  they run over. Name the new joins, where one part now runs into another: those are what they have to
  practise. Look at what goes, too: `plan.py` says when the part that explains what the thing is would be
  the one to go.

## Handing over

- **Lead with what to open, for what**: "open this one to learn it, this one on the day". One command or
  link for each, full paths, and which is silent.
- **Then what you decided for them** (a word you put in their mouth, a number you left out), then what the
  check found, short. Say that you cannot hear, and name the seconds worth their ear.
- **Tell them how to move on early**: `N`, or a clicker's next, goes to the next stop at once, in this part or
  the next. Space only stops and goes on.
- **Tell them to open the stage folder on the machine and the screen they will use**, before the day, with
  the network off. It needs none.
- **Films, voices and clips stay out of git.** A cloned voice is that person's: use it for them, on their
  word.
- **Never upload, send or publish without their own words**, and who may see it. When they say so, put the
  version and the date in the title, since the next version will sit beside it.

## When it goes wrong

| It says, or you see | Do |
|---|---|
| `player.py`: the film and `demo.json` take different lengths | The plan changed after the render (a new clip is enough). Render again, or put back the plan it was made from. Never stretch the film |
| `check.py` finds a camera move you did not plan | Usually an element wider than the picture easing in, or a recording that scrolls. Hold it still, or say why in `moves_whole` if it is meant |
| A line lasts longer than its picture has something to show | Cut the line, not the pause. Two pictures in one line is a scene that wants splitting |
| `voice.py` names lines with no pause between them | `voice.py --alone <line>` for each |
| There is no recording and the thing cannot run today | Plan it, mark the demo part's picture as not drawn, and say what to record. Do not draw a fake run |
| The speaker wants no voice at all | Skip `voice.py`. The times are estimates at 2.7 words a second; set a scene's `min` where they want longer |
