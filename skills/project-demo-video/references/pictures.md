# The pictures

A scene is one HyperFrames composition, `compositions/<scene id>.html`. `root.py` starts every one and hands it its
times. This page is what makes a picture work behind somebody who is talking; read HyperFrames' own docs for the
format.

## Contents

- [Plan it in two sentences](#plan-it-in-two-sentences)
- [Light it up, do not go to it](#light-it-up-do-not-go-to-it)
- [Hang moves on words](#hang-moves-on-words)
- [The starting scenes](#the-starting-scenes)
- [Capturing a real run](#capturing-a-real-run)
- [When it has no screen](#when-it-has-no-screen)
- [Readable from the back](#readable-from-the-back)
- [Looking before showing](#looking-before-showing)

## Plan it in two sentences

`shows` and `moves` in `demo.json`, before anything is drawn:

- **shows**: everything that is on the screen in the first frame, its words included. If you want to write
  "then ... appears", ask whether it can be there already and be lit up when it is talked about.
- **moves**: what moves, and what that tells somebody who did not catch the sentence. "Nothing" is a good
  answer; a picture that changes for no reason takes the room's eyes off the speaker for no reason.

One picture for each thing said, not for each sentence. A picture that stays for 40 seconds is fine when it is
worth looking at.

## Light it up, do not go to it

What a zoom is for (look here, it is too small to see) has three better answers:

| Instead of | Do |
|---|---|
| Zooming in to a detail | An outline on it where it is, and the rest 60% darker. Fade both in over half a second |
| Zooming because it is too small | Make it bigger for the whole scene: crop the recording, or hide what nobody needs when capturing it |
| Panning along a process | The whole process in one picture, and one small light that goes along it |
| A new window sliding in | A cut to the next picture, or a card in the place cards always come up |

Fades of half a second. No bounce, no overshoot, no blur. If two things are lit at once, one of them is wrong.

## Hang moves on words

Every scene gets its own times, in seconds from its start:

```js
const T = window.DEMO["night"];
T.seconds                       // how long the scene lasts
T.lines.why2.at, T.lines.why2.dur
T.lines.why2.words              // [["So", 8.1, 8.2], ...], once the line has its voice
```

Start a move from these and never from a number typed in: when a line is said again or changed, `root.py` writes
new times and the picture follows. In the room the speaker will not say it at the voice's pace, so nothing may
depend on a move landing on one exact word. It should read just as well a sentence early or late.

## The starting scenes

`"draw"` in a scene names one, and `root.py` puts it in `compositions/` under the scene's own name, to be changed:

| Name | What it is |
|---|---|
| `run` | The real run: the recording in a window that stays put, the run's clock and speed, numbered marks, callout cards in one column. Works from `demo.json` alone. A scene with a `replay` gets it by itself |
| `flow` | A still picture with one small light that goes from a question to its answer |
| `honest` | The last picture: what ran, what did not, the name, the address, a place for a QR code |

`data-hold` on a scene's root tells HyperFrames that its stillness is meant.

## Capturing a real run

- **All of it, in one recording**, with the clock running, at 1920 by 1080 or more. A long run at 5 or 10 frames a
  second is enough: it will be sped up.
- **Make it readable while recording, not afterwards.** Large type (a terminal at 22 pt or more), the window as big as
  the frame, a theme with contrast, notifications off. Hide panels nobody will talk about.
- **Nothing private**: no key, token, account name, inbox, home folder or client. Look at the whole recording at
  4x before using it; a tab title counts.
- **A thing that scrolls** reads as a camera at 20x. Fix the panes in place, or clear and redraw instead of scrolling.
- **From a log instead of a recording**: when the run left its events with their times, replay them through the
  product's own screen and record that. Say so. Take every quote from the log word for word.
- **Pick the run before you fall in love with it.** One that went wrong once and recovered beats a perfect one.
  If you ran it five times, say so, and which this is.

Choose the speeds from the plan: the seconds the lines take is what the run has to fit in. Slow (5x to 10x) where a
callout needs something on the screen to be read, fast (20x and up) where it only has to be seen working. Two or
three speeds in a run, not ten.

## When it has no screen

A library, a command line tool, a set of prompts: record the terminal, large. Where the interesting part is
invisible (one program asking another, a check that refuses), draw a plain screen of the run's own events: who, to
whom, the message, the time. It is a view of what happened, so it is drawn from the log and it never adds anything.

## Readable from the back

- 28 px of 1080 is the floor for anything that is there to be read, 40 and up for what the speaker points at.
- About a dozen words in a picture that is not the run.
- Dark ground, light things: a projector washes out pale grays on white, and thin lines go first.
- One meaning for a colour through the whole demo. If a person is amber in the first part, amber is that person.
- Nothing that matters in the bottom 6% of the picture: the player's line is there when the mouse moves.

## Looking before showing

`hyperframes snapshot --at t1,t2,...` while drawing. After the render, `check.py`'s sheets, and look for:

- **scenes-*.jpg**: a word in the last column that is not in the first; an empty half; a last frame not worth a minute.
- **callouts.jpg**: an outline around the wrong thing, around nothing yet, or cutting through a word.

Then play the parts with the sound off and ask whether somebody could talk over each. If you find yourself wanting
to explain the picture, it is doing too much.
