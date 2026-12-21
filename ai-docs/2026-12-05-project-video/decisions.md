# Decisions

Each decision, why, and who made it. Dates are 2026-12-05, US Eastern.

## The voice

- **Jack's own cloned voice reads the script (text to speech), not a recording of him.** The script
  stays text that can be reworded, and the film scripts need a clip with character timings per line,
  which a recording does not have. Jack tried it by ear first and said of the fourth clip "that
  sounds like me". Jack decided.
- **The instant clone he already had, no new clone and no plan change.** The test got to "sounds
  like me" with it. A Professional clone stays the next step only if a whole film does not hold up.
  Jack decided by picking from the clips; Claude recommended not buying anything first.
- **Clip 6's way: the plain written script, `eleven_multilingual_v2`, stability 0.35, similarity
  0.9, style 0.2, speaker boost on, speed 1.12.** Jack: "I like both of them equally ... you can pick
  one. Maybe it's by credits, maybe it's by other things." Claude picked 6 over 5:
  - Jack could not tell them apart by ear, so the chatty wording buys nothing he can hear.
  - The plain script is 590 characters against 720 for the same content: about a fifth less spend,
    and 6 seconds shorter (32.6 s against 38.7 s).
  - Captions read clean, and there is one version of the words to keep.
  - It is the script style the skill already asks for, so nothing in the pipeline changes but the
    `voice` block.
- **No fillers in the script.** Jack: "I don't like the right and ums." They were written in by
  Claude because they turn up in his own talks; the model adds no words of its own. Jack decided.
- **The older model, because pace is a setting on it.** `eleven_v4` has no speed setting, and Jack
  liked the sped-up older model most and the newer one second. Claude decided.
- **Pauses come from the timeline.** Jack asked for "more pause, more think". In a film that is the
  air between lines, set by each line's start, not tags or dots written into a line. Claude decided;
  not yet heard by Jack in a film.
- **The voice changer was not tried.** Jack was keen ("We should totally try the voice changer if it
  works") and then narrowed the test to typed clips. It needs a recording of him and an alignment
  step the scripts do not have. Left open.

## Where things live

- **The voice id is in the gitignored `.env`** as `ELEVENLABS_VOICE_ID`, never in a tracked file.
  Jack: "local .env".
- **The key is read from another of Jack's projects**, passed in the environment for each run and
  not copied here. Jack: "Use other .env".
- **Nothing was committed until Jack said so.** Jack: "let's not commit or push anything yet but
  think through how we'er going to use it together". He lifted it with "this is updated".
- **The general pattern went into the shared `project-story-video` skill** (its `references/voice.md`,
  and a voice id from the environment in `vo.py`), so the next film anywhere starts from it. Jack
  asked for this; Claude wrote it.
- **`CLAUDE.md`'s "Start here" line was left alone.** It points at the product work, another session
  was working in this checkout, and this session's brief was to touch only its own files. Claude
  decided.

## The film

- **Three and a half minutes, four parts with a progress bar.** Jack: "this film should still follow
  project of why it's a thing, what's important, etc. since this is like 3 projects in one feel free
  to go up to 5 minutes, but yeah film editing is still much wanted". 214 s was where the story and
  the music's phrases met; five minutes would have meant padding. Claude decided.
- **"The other one" is pattern 3, and its new UI is a call board.** Pattern 2 already had a
  dashboard; pattern 3 had only log lines. Claude's reading of Jack's words ("for the other one,
  build a nice dashboard, a UI that's showing off ... the agentic process"). Not confirmed by Jack.
- **Way one gets one clause and no demo.** Nothing was built for it, and the film says "nothing to
  build". Claude decided.
- **The first demo is a replay, and the film says so** in the voice ("This is a replay of that real
  run") and on screen ("REPLAY of a live run, 4x"). The run was the morning's approval run, the one
  where Coworker's plan was approved at the dashboard and AEM refused the call. Claude decided.
- **The refused call is in the film on purpose.** It is the most honest thing the project has: a
  person said yes, AEM said no, nothing was created, the agent stopped. Claude decided.
- **One live Coworker conversation for the second demo, read only.** Jack asked for recordings that
  "demonstrate the capabilities of what we built last night and today". The call was held for
  approval at the dashboard, this session read its text and its script made the click, standing in
  for Jack, and no plan or change would have been approved. Jack did not name this run; Claude
  decided to make one and no more, and says so here.
- **The film says who approved.** In both demos the person's seat at the dashboard was taken by an
  AI session standing in for Jack: in the morning run with his yes for that one change, in the
  evening run on this session's own decision for a read-only question. The first render had Jack's
  voice say "I approve"; a review caught it, and the film now says "my stand-in approved: an AI
  session, with my yes" and "my stand-in approves the call", with the same on screen. A retake
  with Jack clicking is his to ask for. Claude decided.
- **Coworker's own screen is not in the film.** It needs Jack signed in to a browser that can be
  recorded. Asked in the open; no answer yet, so the film shows Coworker through the story app and
  through our server's log.
- **The film names nobody.** After watching the first cut Jack said: "let's remove Gary and my name
  ... let's just leave our names out. So we don't run into conflicts now." Both presenters will
  send it to their own colleagues. The closing line and the end card lost the two names, and two
  on-screen notes that said "standing in for Jack" now say "standing in for me". He said it is
  about this film, not a rule for the film skill. Jack decided.
- **The close says the title and "Adobe Summit 2027".** Jack, in the same message: stay with the
  title and "Adobe Summit 2027" (dictated; read as that). Jack decided.
- **Every draft says it is one.** Jack: "make sure to version today's video. Like this is like the
  daily V0.1, and today's date should be added. Super earliest draft possible, work in progress of
  our initial work, so that we can improve on it. This by no means is anything final." And for the
  intro: "Whatever the fifth take of the day, or whatever the take of the day is, the version, the
  date" (he corrected a dictated "0.11" to "v0.1"). The intro now reads "Hey! This is v0.1, take 7
  of the day, December 5, 2026. An early draft, work in progress.", the end card carries the same,
  and the files are named `coworker-3-ways-v0.1-2026-12-05`. The take is the count of finished
  renders that day, which was seven. Jack decided; the wording on screen is Claude's.
- **A YouTube copy will be unlisted, and is not uploaded yet.** Jack: "The YouTube video will be
  unlisted, so yeah, make sure to version it correctly on the YouTube as well." That names who can
  see it, not that this file should go up now, so the title, description, chapters and tags were
  written with the version in them and kept in the film's README, and he was asked.
- **The stand-in wording stays for now.** Asked whether to retake the second demo with him
  clicking, Jack answered about the names and called the film "really good"; no retake was asked
  for.
- **Numbers on screen are the ones in the status files**, each with its source in the film's
  config, and "more than forty" instead of a count that the next run would make stale.
- **The conformance claim is narrowed on screen**: the 3 scenarios that apply pass, and the other 27
  of the suite's 30 are named as not claimed. Claude decided.

## The voice, in a whole film

- **Each line uses the take with the least sound the script did not ask for.** Three takes were
  made; see `film-results.md`. Jack chose the settings; mixing takes line by line is Claude's
  decision and has not been heard by him.
- **The settings Jack chose were not changed.** The skill's own suggestion for uneven lines was to
  raise stability. That would have changed the sound he picked by ear, so the takes were made
  another way instead. Claude decided.

## Where the film's files live

- **The film folder is local and out of git** (recordings, clips, renders). The masters go to
  Jack's own drive.
- **The film's text files (its config, the script, the tools that made the recordings and the
  scenes) are not in git yet.** The shared skill suggests a small project skill for them; this
  session was not permitted to create one under `.claude/`, and where they should live is Jack's
  call.
- **The call board is a real app in `apps/approvals-board/`**, tested and committed, because the
  talk can use it on stage, not only the film.

## The v0.2 film (late evening)

- **Two demos, on the v0.2.0 screens, about four minutes.** Jack: "it's really 2 demos ... The first demo
  is really about using Coworker as the MCP server. The second one is about using Coworker's main loop to
  do more stuff", and "a little longer". He gave no length; the voice and the music bed made it 238 s.
  The first way (out of the box) is named and set aside on screen. Jack set the shape; Claude the length.
- **The real screens carry the demos.** Jack: "really focused on the UI ... Showing off the UI, telling
  the story". The twin's stage and the call board are recorded at twice their size, so the film's camera
  can move in on what each line is about without going soft; Coworker's own chat is shown as the v0.2.0
  session's captures. Claude decided how, from Jack's words.
- **Replays only, and no new call to Coworker.** Both runs were already recorded, read only, at 21:34 and
  21:35 ET. Nothing new was asked of Coworker or the server. Claude decided.
- **The film says how the call in demo 1 was allowed.** That run's policy allowed it, the stage says so,
  and the film adds the run log's own decision ("allow, by policy") and "No person clicked". The v0.1
  film's lesson. Claude decided.
- **The shortened gap is said, not hidden.** The board replays the two sessions with its own 3 s limit
  on gaps; the voice says the real one, "a minute and a half later". Claude decided.
- **Jack's newer voice setting.** Jack, mid-build: "We have a different setting now. We just pushed 2
  minutes ago ... in ai builder kit": style 0, stability 0.5, similarity 0.75, with a lead-in that takes
  the sound a request opens on. The film uses it as pushed. Jack decided.
- **"Colour" is spelled "color" in the captions.** The sound is the same, and two speech models wrote
  it that way, so the captions match what the gate's transcript check will hear. Claude decided.
- **The film says an AI session typed the chat question.** Jack, 2026-12-06: "I didn't type anything in
  coworker chat this evening." So the 21:34 question in Coworker's chat was typed by an AI session, and the
  film says "Typed by an AI session, standing in for me" where the question appears and on the card of
  what was real, as v0.1 says for its stand-in. Jack's fact; Claude's wording.

## The v0.2.1 film (2026-12-21)

- **A patch version, v0.2.1, not v0.3.** Jack: "version to 0.2.1. Let's make a subversion of this since I didn't actually do additional coding." Files follow the skill's newer names (`2026-12-21-coworker-3-ways-v0.2.1`), and dates are ISO. The intro and end card still say the take of the day, as Jack asked on 2026-12-05 ("Hey! This is v0.2.1, take 3 of 2026-12-21"); a first render that left the take out was corrected before delivery. Jack decided the number; Claude the wording.
- **Same demos, same footage, new voice and music.** Jack: "I like the current demo. Just the voice is bad." Every line was voiced again in his newer cloned voice (the one his films use since 2026-12-15, the skill's first choice) and laid out on his own track, Gentle Forward Motion ("my corporate music"). Jack decided; Claude found which voice and which track he meant from his own notes.
- **No "Is it real?", and no "real".** Jack: "Maybe don't even use the word real", and "I'd still like to show what's proof or what's built and what's mocked up, but let's use a different word for it. It's too cheesy." The part is "The proof", asks "what ran, and what's mocked up?", and its cards are RAN and MOCKED UP. The gate now fails on the word anywhere in the script or the scenes. Jack decided; the wording is Claude's. What the part says is unchanged: both runs went through Coworker, read only, nothing in Adobe changed, the film shows replays, an AI session typed the chat question, no person clicked, and the firm is made up.
- **The shared skill says the same.** Jack asked for it in the same breath ("let's just update the scale a bit", read as "skill"). ai-builder-kit v3.3.9.
- **A 1.15x speed-up, not 1.1.** His last film used 1.1, matched to the pace of his approved film. Here 1.1 gave a 4:20 film; 1.15 (the skill's range for this voice is 1.15 to 1.2) gives 4:05, about 3 % quicker than his last two films by words a second. Claude decided; for Jack's ear.
- **The music's quiet bar under both part titles.** The track has no drops; its one bar of near silence (bed 76.8 s) comes back under "Second demo" and "Next question", and the music otherwise holds one level. Claude decided.
- **Uploaded unlisted, with the version and date up front.** Jack, after hearing it was ready: "Let's update to YouTube ... always date it, always, version it. So yeah, make sure that's very clear in the title of the video of, unlisted, please. Still do the SEO like you did last time, but, maybe even copy paste what you did last time." The title starts "3 Ways to Use Adobe CX Coworker v0.2.1 (2026-12-21, work in progress)", and the description is v0.2's with the new version, chapter times and wording (no "real"). v0.2 stays beside it. Jack decided; the wording is Claude's.
