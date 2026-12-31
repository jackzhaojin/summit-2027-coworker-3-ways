# Status and next: the v0.3.0 films

As of 2026-12-30, 7 PM, US Eastern.

## Done and verified

Four first drafts are rendered, take 1 of 2026-12-30. They are on Jack's Drive with the talk, in `Professional/Talks/2027/2027-03-adobe-summit-skill-exchange/films/2026-12-30-v0.3.0-drafts/`. That folder holds `release/` (films, captions, thumbnails), `reports/` and `source/`, and a README.

**2026-12-31:** all the v0.3.0 films, the three takes of the hype film and the three way films, were removed from that Drive folder on Jack's word, because newer films replace them. They are still in the working folders on his Mac. The notes, captions and thumbnails are still on Drive.

| Film | Length | Gate | Frame scan |
|---|---|---|---|
| Way 1: Coworker on its own | 3:55.8 | 37 of 37 | 118 frames, nothing found |
| Way 3: Coworker uses your systems | 3:46.2 | 37 of 37 | 113 frames, nothing found |
| Way 2: your AI uses Coworker | 4:05.4 | 37 of 37 | 123 frames, nothing found |
| The hype film | 3:36.6 | 37 of 37 | 108 frames, nothing found |

**Take 2 of the hype film**, from Jack's first notes, is beside take 1 in `release/` as `2026-12-30-coworker-3-ways-hype-v0.3.0-take2.mp4` (3:36.6):

- the strip of parts shows each part's picture;
- highlights are a spotlight that clears the words.

Its gate passes 38 of 38. The frame scan has one hit at 2:00, which is noise: the end card's repo address, shrunk into the strip's "Next" box, came back from text recognition with an "@" in it. I looked at the frame at full size to confirm. The spotlight and strip changes are in the shared builders, but the three way films are still take 1; they pick the changes up when rebuilt.

**Take 3 of the hype film** is beside the others in `release/` as `...-hype-v0.3.0-take3.mp4` (3:36.6). It is the one for Jack to watch.

- **The lead session's three spots are fixed**: the report line at 0:49, the twin card's "PM" at 1:51, and the tool-list heading at 2:08.
- **Every outline is fitted to the gaps between words.** Then `check_rings.py` checks every outline while it is lit: no edge or corner touches a word, and none leaves the picture. It finds nothing in take 3; on take 2 it found 16 problems, the lead's three among them.
- **Every highlight was looked at at full size** with `look_rings.py`.
- **Gate**: 38 of 38.
- **Frame scan**: two hits, at 2:00 and 2:56. Both are the end card's tiny repo address in the strip, read as noise.
- **The way films**: still take 1, held until Jack says whether he wants the new look there.

How they were made and checked:

- **The film skill's gate** (project-story-video) passes on each render. It checks sound, captions, scene seams, words on screen, the music against the voice, and a speech model's transcript against the script.
- **A frame scan reads every other second of each render** with text recognition. It looks for the sample brand, its site's product names, emails, AEM hosts, org ids and the presenters' names, and finds none.
- **Every capture used was looked at by eye**, and was read by text recognition at three sizes after covering.
- **Six lines were transcribed on their own by three speech models.** Three of them were said again:
  - Way 2's tip line, which came out as "named";
  - Way 3's "A Claude session typed it", heard as "cloth";
  - Way 1's "The Claude session picked the answers", heard as "cloud" by one model.

  The other differences are the speech model's, not the voice's. Each film's `film.json` has the evidence under `heard_as_note`.
- **The facts come from `videos/recordings-v0.3/README.md`**, and the lead session's two corrections are in:
  - naming the tools is safer wording, not a fix;
  - the site's product name and promo code are covered.
- **Way 1 ends at Approve and Revise**, with the plan not approved. Way 2's asset panel is a drawing, with no stock photos.

## Done but not verified

- **Nobody has watched the drafts through with sound.** All the checks are automatic, plus stills looked at by eye.
- **The skill's deeper pass** (sync, audio and frames) has not run.
- **The loudness window was widened to -16.5 to -13.5 LUFS** for the drafts. The films measure about -15 to -16, because the voice is already pushed as far as its limiter allows. YouTube will play them a little quiet.
- **The music's quiet bar does not yet fall under a part turn.** The bed is laid as in v0.2.1, without being placed by hand.

## Waiting on a person

These are the lead session's working defaults. Jack has not answered any of them.

- **Scope.** Each way's film is the whole way (why, what, demo, how), not the demo only.
- **Stage cut.** A version with no voice and no captions: not made. It comes after Jack revises.
- **Brand.** Way 1 uses the trial's sample coffee brand, covered. Ways 2 and 3 use the made-up outdoor firm.
- **Stock photos.** Way 2's asset panel is drawn, not shown. If Jack wants the photos in, swap them back.
- **Uploads.** None are made. Each file needs Jack's yes.

## Next

1. Jack watches and revises, starting with Way 1. Only Way 1 might still need footage from the trial org, and access is due to end around January 3.
2. Then a deeper pass on each film, the quiet bar under a part turn, and a stage cut once the drafts settle.
