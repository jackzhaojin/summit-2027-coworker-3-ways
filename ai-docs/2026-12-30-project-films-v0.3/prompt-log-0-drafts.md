# Prompt log 0: the four v0.3.0 drafts

2026-12-30, US Eastern. A Claude session (the film session) made the films; the lead session drove Jack's Chrome and captured the runs.

## The ask

The lead session relayed Jack's ask: an updated hype film and one film per way, each shaped why, what, demo, how. Way 1 is Coworker on its own; Way 2 is ChatGPT (2A) and the digital twin (2B); Way 3 is a fact (3A) and the legal agent's judgement (3B). Start on the scripts, storyboards and animated scenes, and wait for the footage before recording anything.

Asked about length, Jack: "Keep 4 minutes".

## Footage ready

The lead session sent "Footage ready" with `videos/recordings-v0.3/` and its README. Four things had changed:

- Way 1 went further. Coworker checked a whole web page as well as the email (25 failed, 19 passed, 2 not applicable). Asked with its plan command, it asked three questions, gave a 14-row table of rewrites and stopped at Approve or Revise. Nobody approved it and nothing changed. The lead called this "a full 5-minute story". Jack's four minutes stood, so Way 1 was cut to fit.
- ChatGPT ran again on today's dates.
- The twin ran again: "launches in 7 days", one question, 17.1 s. The film session recorded the stage itself, from that run.
- 3B ran live with Coworker. It has two beats worth showing:
  - the fixed rule check caught a finding the agent missed;
  - the model made up an address, and our code flagged it.

The lead's rules for the drafts:

- Captures are stills; no screen video could be recorded in Jack's browser.
- `UNMASKED` in a file name means the sample brand shows. Cover it, and look at every frame anyway.
- Don't open ChatGPT's home page on camera.
- Get all four drafts to watchable before polishing any one.
- Upload nothing without Jack's yes per file.

## How it went

1. The film session read every capture. It found the sample brand by Apple's Vision text recognition and covered each hit, reading at 1x, 2x and 3x because small text slips at 1x. It then read the covered copies again until nothing showed. Scenes may use pictures only from `recordings-v0.3/masked/`, `recordings-v0.3/stage/` and the repo's docs captures.
2. A reviewer pass found one miss: the small plan-command capture still showed the brand at 1x. The read at 2x and 3x was added after that.
3. Three captures stay out of the films:
   - the full plan window, which shows half of the site's address on its top edge;
   - ChatGPT's full windows, which show the account's initials;
   - the asset panel, which has a photo of a person (that question is still open with Jack).
4. The twin's stage was stepped beat by beat at 3840 x 2160 from the new run. The stills hold no ids.
5. The scripts were rewritten from the README's numbers only, and voiced with Jack's professional clone at 1.15x. That took about 12,300 characters, well inside the month's quota.
6. Each scene was built on the voice's own word times. Rings are placed by finding the words they name in the capture, not by eye. On Coworker's white screens the rings use darker shades of the same colours.

The results are in [status-and-next.md](status-and-next.md).

## Two corrections from the lead session

While the first renders ran, the lead session corrected two footage facts. The footage README was updated to match.

- **Naming the tools is safer wording, not a requirement.** Over MCP, 2 of 4 questions that did not name our tools came back empty, against 0 of 4 that did. "Do not have the voice say it is needed or that it fixes anything." Way 2's line was rewritten ("It's safer wording: today, two of four questions without it came back empty") and voiced again.
- **Cover more in Way 1.** The plan's first question and the plan table show the sample site's subscription product name, and one table row holds the brand name in a promo code. The covering pass now reads for the product names too, and every capture was covered and read again.

The lead also set working defaults for the questions Jack has not answered: whole ways, no stage cut yet, Way 1 on the covered coffee brand, and no stock photos. For the last of these, "Say or draw 'five approved images', and mark it as a drawing". Way 2 got that beat as a drawing. The order to finish in is Way 1, Way 3, Way 2, then the hype film, since only Way 1 may still need footage from the trial org before access ends around January 3.

## Jack's first notes, on the hype film

Jack watched the hype film and wrote: "I like the progress, like table of content was shifting. Way 1, way 2, way 3, like all the boxes are empty. And then when you try to highlight things ... you're drawing squares, they're not the right size. Often they're cutting over things and stuff like that. Like take another pass at the hype video."

Take 2 of the hype film changes two things:

- **The strip of parts shows each part.** Each frame holds a small picture of its part:
  - for the ways, a capture;
  - for the idea, the proof and the end, a still of the film's own animation.

  The last frame of the scene before shrinks into its place in the strip.
- **Highlights are a spotlight instead of boxes drawn over the text.** The screen dims around what the voice names. A thin outline sits clear of the letters: a word space to each side and half a line's gap above and below. The spotlight moves to the next thing as it is named, instead of boxes piling up. Two outlines that still cut across text were made to fit their whole line or card.

## Take 3 of the hype film

The lead session watched take 2 at full size. It found three highlights that still cut text or hung off the picture:

- Way 1's report line cut the "a" of "as written";
- the twin's question card cut the "PM" of its time;
- Way 3's tool list heading hung half off the top when the camera moved down.

The lead asked for those three fixed, and for a check that would have caught them.

What was added:

- **A word reader (`bin/words`).** It gives the box of every word Apple Vision reads in a capture.
- **Outline fitting.** Each outline is moved into the gaps between words, and takes in a word it mostly holds. Where two lines or two words are too close for an outline to pass between them, it takes in the neighbour, often the whole line.
- **The check (`check_rings.py`).** For every outline while it is lit:
  - no edge, and no rounded corner, may run through or touch a word;
  - it must stay at least 4 px inside the picture the camera shows, tested every tenth of a second.

Run against take 2 as it was built, the check found 16 problems, the lead's three among them. Before fitting, the three spots got their own fixes:

- the report line's outline runs to "as written.";
- the card's outline takes in its time;
- the tool list's camera keeps the heading in view;
- the twin's answer card, whose outlines also hung off the picture, now has the camera pull back to the whole stage.

A last look at every highlight, cropped at full size by `look_rings.py`, found two more problems the check could not see:

- the large rounded corners ran onto letters, so the corner radius dropped to 8 px and the check now counts the corner;
- two pairs of outlines had grown to cover the same box, so each pair became one.
