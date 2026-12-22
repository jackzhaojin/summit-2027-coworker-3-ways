# Status and next

As of 2026-12-21, about 13:30 US Eastern. The v0.2.1 film first, then v0.2 as it stood on 2026-12-06, then v0.1 as it stood at 21:30 on 2026-12-05.

## The v0.2.1 film

**Done and verified.** "3 Ways to Use Coworker", v0.2.1, take 3 of 2026-12-21, 245.4 s (4:05): the v0.2 film with the same demos and
footage, voiced again in Jack's newer cloned voice and laid out on his own music, Gentle Forward Motion. The part that asked "is any of
this real?" is now "The proof": "Next question: what ran, and what's mocked up?", with the cards RAN and MOCKED UP, and the word "real"
is gone from the voice and the screen. It still says that both runs went through Coworker read only, that nothing in Adobe changed,
that the film shows replays, that no person clicked, that an AI session typed the chat question and that the firm is made up. On
Jack's machine and his drive (`release/`, `README-v0.2.1.md`, `source-v0.2.1/`, `reports-v0.2.1/`), not in git. **Uploaded to Jack's
YouTube, unlisted, on 2026-12-21 at about 13:40 ET**, on his word, without notifying subscribers; YouTube reports it unlisted, with
the version, date and "work in progress" in its title, ten chapters and its thumbnail. The link is in the film's README and his
private upload record, not here.
Evidence (numbers in `film-results.md`):

- `hyperframes check`: no error and no warning in lint, runtime, layout, contrast, craft or audio.
- The skill's gate: all 35 checks pass on the delivered file, including a new one that fails on the word "real" anywhere in the
  script or the scenes.
- The deeper pass: every voice clip within 3 ms of its place, caption words within 45 ms of the voice, no single-frame flash.
- Every clip has the script's words on local speech models, with no filler, and keeps its first sound (three first letters were re-timed after take 2 lost them).
- The v0.2 film's file hashes the same as before. No call to Coworker or to the MCP server was made.
- The shared film skill no longer suggests "Is it real?" (ai-builder-kit v3.3.9), and its gate no longer fails music joins with a
  9.6 s phrase (v3.3.10, found on this film).

**Done, not verified.** How it sounds: whether the newer voice at 1.15x sounds like Jack and less flat, and whether the music's quiet
bar under the two part titles reads as a breath. The film's README lists the seconds to listen at.

**Waiting on Jack.**

- Listen, and say what to change. The speed-up (1.15x) is the likeliest thing to move; another one costs no new request.
- Nothing new on the upload: YouTube's automatic caption track, which covers the film's own captions, was deleted on 2026-12-21 at
  about 21:10 ET at his word ("Yes, delete them"), as on v0.2; afterwards YouTube listed no caption track. Whether it makes a new
  one later is not known. v0.2 stays on YouTube, unlisted, beside it.
- Still open from v0.2: Coworker's light chat against the dark screens (five brightness swings, one a second at most); his handle in the
  board's hostname and the GitHub address; a sharper capture of Coworker's chat.

## The v0.2 film

**Done and verified.** "3 Ways to Use Coworker", v0.2, take 1 of 2026-12-06, 238 s (3:58), in
Jack's cloned voice: two demos on the v0.2.0 screens. Demo 1 is the twin's stage playing back the live run of
21:35 ET, with a camera that moves in on what each line is about. Demo 2 is Coworker's own chat (captures)
and the call board replaying our server's log of 21:34 ET; it says on screen that an AI session typed that
chat question, standing in for Jack. It names no person and says it is an early draft
on its intro and end card. On Jack's machine and his drive (`release/`, `README-v0.2.md`, `reports-v0.2/`,
`source-v0.2/`, `recordings-v0.2/`), not in git. **Uploaded to Jack's YouTube, unlisted, on 2026-12-06 at
about 00:30 ET**, on his word, without notifying subscribers; YouTube reports it unlisted, with its title,
chapters, tags and thumbnail. The link is in the film's README on his drive and in his private upload
record, not here, because the video is unlisted. **YouTube's automatic caption track was deleted on
2026-12-06 at about 23:00 ET**, on Jack's word ("Yes, delete it"): it covered the film's own captions. The
upload had not turned it on; YouTube adds one to every video. Afterwards YouTube listed no caption track and
the watch page had none. Whether YouTube makes a new one later is not known. Evidence:

- `hyperframes check`: no error and no warning in lint, runtime, layout, contrast, craft or audio.
- The skill's gate: all 33 checks pass on the delivered file (frames, captions against the script and a
  transcript, every on-screen number against its source, type sizes, loudness, the voice over the music,
  the music's joins, cuts on the beat, the progress bar, the parts' opening stills).
- The deeper pass: every voice clip found in the mix within 3 ms of its place; no single-frame flash;
  every caption word lights within 42 ms of its spoken word.
- The voice: no sound the script does not have in any clip, and every clip has the script's words on two
  local speech models (one line was reworded and voiced again when one model heard "ticks" as "takes").
- No new call to Coworker or to the MCP server was made for it.
- The v0.1 film's files hash the same as before.
- December 5's take 2 (sent to Jack at 00:05) is the same film without the note on who typed the chat
  question; it is kept beside the release and is not the film.

**Answered by Jack.** Who typed the 21:34 question in Coworker's chat: "I didn't type anything in coworker
chat this evening." The lead session's transcript confirms it: that session typed the question through
Claude in Chrome, in Jack's signed-in Chrome, at 21:34:17 ET. The film says so, and the lead corrected its
v0.2.0 write-up and notes on main (9bf6f15); the v0.2.0 tag keeps the old wording.

**Done, not verified.** How it sounds (the new voice setting over a whole film for the first time); the
film on a phone, with the sound off, on a projector. The film's README lists the seconds to listen at.

**Waiting on Jack.**

- Listen, and say what to change.
- Whether to add his usual employer line to the video's description (left out because the film names no
  presenter). The video stays unlisted: Jack, 2026-12-06, "Keep it unlisted".
- Coworker's light chat against the dark screens: the film cuts between them five times (one brightness
  swing a second at most). Still the open question from v0.2.0.
- A sharper capture of Coworker's chat would read better when zoomed (the ones used are 1272 px wide). It
  needs him signed in.
- His handle is in the board's hostname and the GitHub address, as in v0.1.
- Pauses: the median gap between lines is 2.3 s, about twice the other film voiced this way, because
  the picture holds on the screens. The likeliest thing he will want changed.

## v0.1, as of 2026-12-05 21:30

## Done and verified

- **The film exists: "3 Ways to Use Coworker", v0.1 of 2026-12-05 (take 7 of the day), 214 s
  (3:34), in Jack's cloned voice.** It names no person, and its intro and end card say it is an
  early draft of work in progress. It is on Jack's machine and his own drive, not in git and not
  published. Evidence: the skill's test gate
  passes all its checks on the delivered file (frames, captions against the script and a
  transcript, every on-screen number against its source, type sizes, loudness, the voice over the
  music, the music's joins, cuts on the beat, the progress bar against the clock), and
  `hyperframes check` has no error or warning. Numbers in `film-results.md`.
- **A call board for pattern 3**, `apps/approvals-board/`: a local page that shows each MCP request
  reaching our server as it arrives, live from the Worker's log or as a replay. Evidence: its
  typecheck and 27 integration checks pass, two live requests appeared within a second, and it
  replays a real Coworker call. Committed.
- **Both patterns in one live run.** At 18:40 ET the story app asked Coworker one read-only
  question, and Coworker fetched the answer from our MCP server. Evidence: the run's log, and four
  requests from `CXCoworker/1.0` in our server's log at 18:41:10 ET. Nothing in Adobe changed. The
  approving click was this session's script, standing in for Jack; one Coworker conversation was
  created in his trial account.
- **The voice is chosen**, the shared skill has the pattern, and the research is written (see the
  earlier notes in this folder).
- **The shared skill learned from this film**: its voice page now says what a part voiced in one
  request gives, and how the sound a clone adds between words was measured.

## Done, not verified

- **How the film sounds.** Nobody has heard it. The lines come from three takes, picked by
  measurement; whether they sound like one reading is for Jack's ear. The film's README lists the
  seconds to listen at.
- **The film on a phone, and with the sound off.**
- **The call board with a Coworker call arriving while it runs live.** The film shows a replay of
  the captured log, and the board's badge says so.

## Waiting on a person

- **Jack: who approves on camera.** In both demos an AI session made the approving click, standing
  in for him, and the film now says so in his voice ("my stand-in approved: an AI session, with my
  yes") and on screen. The recording also shows Coworker's own notice to the calling agent not to
  approve on the user's behalf, so an audience may ask about it. A retake with Jack clicking would
  let the film say "I approved"; it needs him at the dashboard and one new read-only run. He has
  not asked for one.
- **Jack: the handle in two places.** He asked for both names to come out, and they are out of the
  voice, the end card and the on-screen notes. The GitHub address on the end card and the server's
  hostname in the call board footage still contain his handle. Should those go too?
- **Jack: listen to the film.** He watched the first cut and called it "really good"; the places
  to listen are still named in its README.
- **Jack: does he want Coworker's own screen in the film?** It needs him signed in to a browser
  that can be recorded. Today the film shows Coworker through the two dashboards.
- **Jack: where should the film's text files live in git?** Its config, script and tools are only
  in the local film folder. The shared skill suggests a small project skill; this session was not
  permitted to create one under `.claude/`.
- **Jack: the upload.** Not made. He said the YouTube video will be unlisted; the title,
  description, chapters and tags are written with the version in them. It needs his word that
  this file should go up, and a way to upload as him.
- **The repo's index pages** were left alone, as this session's brief asked: `apps/README.md` has no
  row for the call board yet, and `CLAUDE.md`'s "Start here" does not point at this folder.

## Next

1. Jack listens; any line he wants said another way is one new clip and one more render.
2. If he signs in, a take of Coworker's own screen answering from our data, for the second demo.
3. A shorter cut (90 s) for social posts, from the same clips and scenes.
4. Put voicing by part, the stitched take and the between-words measure into the shared skill's
   scripts, so the next film does not need tools of its own.
