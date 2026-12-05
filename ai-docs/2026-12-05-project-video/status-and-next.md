# Status and next

As of 2026-12-05 18:30 US Eastern.

## Done and verified

- **The voice is chosen.** Jack's instant clone, the plain script, `eleven_multilingual_v2` with
  stability 0.35, similarity 0.9, style 0.2, speaker boost and speed 1.12. Evidence: six clips, his
  words on each round, and the measurements in `voice-test-results.md`.
- **The shared skill has the pattern.** `project-story-video` in Jack's public skills repo gained
  `references/voice.md` and a voice id from `ELEVENLABS_VOICE_ID`. Evidence: its checks passed, the
  dry runs on its example film print the same lines as before, and three live calls proved the
  environment id, a settings candidate and that an id in `film.json` wins.
- **The research is written** with sources: `elevenlabs-voice-research.md`.

## Done, not verified

- How the chosen settings sound over a whole film, line by line. Only Jack's ear can say.
- The laptop's installed copy of the skill is older than the repo's until skills are updated; the
  film is built with the scripts from the skills repo checkout.

## Waiting on a person

- Jack: nothing blocks. A recording of Coworker's own screen would need his sign-in.

## Next

1. Plan the film with the skill: script in the order why, what, demo, how, checked with `plan.py`.
2. A dashboard view that shows the agentic process, recorded with Playwright from real runs.
3. Voice in Jack's clone, a music bed, scenes, render, the test gate and the deeper pass.
4. Hand over with the seconds Jack should listen at. No upload without his words.
