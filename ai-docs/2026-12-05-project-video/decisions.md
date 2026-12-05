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
