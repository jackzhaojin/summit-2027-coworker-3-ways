# The voice

It is there to learn from, and to stand in for the speaker when they cannot come. It is not in the room with them.
So it should sound like somebody saying these words, at a pace a person can say them.

What is written here was tried on one speaker's films and demo in December 2026, with ElevenLabs. Services
change: read theirs again before relying on a fact here.

## Whose

1. **The speaker's own clone**, when they have one and say so. They hear themselves saying it, which is half of learning
   it. A cloned voice is that person's: only for them, only on their word, and never a way to make them say something
   they have not read.
2. **A stock voice** otherwise. Fine for learning, and honest: nobody takes it for the speaker.

The speaker makes the clone, on their own account; say what to click. A professional clone (half an hour of speech at
least) was liked better than an instant one. Give it them presenting, not reading: a clone learns the mood of its sample.

```json
"voice": {
  "voice_name": "for the README, not the id",
  "model": "eleven_v4",
  "settings": {"stability": 0.5, "similarity_boost": 0.75, "style": 0, "use_speaker_boost": true},
  "tempo": 1.1,
  "lead_in": "Okay, here is the next part.",
  "respell": {"live": "lyve"},
  "candidates": {"calmer": {"settings": {"stability": 0.7, "similarity_boost": 0.75}}}
}
```

- **No emotion tags.** Tried with `[excited]`, it came out "screaming". The liveliness is in the sentences.
- **`tempo`** speeds the clip up afterwards at the same pitch, since the model has no speed of its own. 1.1 for a demo
  somebody learns from. At 1.2 it is a film, and nobody can say it along.
- **`lead_in`** is said first in every request and cut away: a request tends to open on an "ah".
- **The id** goes in `ELEVENLABS_VOICE_ID`, in the environment or a `.env` that is not in git, not in `demo.json`.

## Saying it

1. The script is read out loud and agreed first. A changed line is a new request.
2. `voice.py --dry-run`, and tell the speaker how many characters it is.
3. A voice new to them: `voice.py --try <name>` for one or two candidates on the first part, and one question: which
   one could you learn from?
4. `voice.py`. A whole part goes in one request, because lines asked for one by one come back like different takes.
5. Lines it names as not cut (two sentences run together with no pause): `voice.py --alone <line>`.

## When a clip is wrong

An agent cannot hear. A transcript shows a wrong word; it does not show a held "and", a sigh or an "uh", because
speech models leave those out. So transcribe every clip and read it against its line, look twice at any clip much longer
than its words need (over 0.55 s a word), and name those to the speaker.

To have a line said once more, move its `<id>.mp3` and `<id>.json` away and run `voice.py` again; keep what you moved.
A word that is said wrong gets a `respell`. What came back is in `audio/raw/`, so nothing is paid for twice.

Never make a clip again that the speaker has approved, not even with the same words: it comes back different.

## The sound of the whole

`sound.py` brings the lines to one level, the voice to -16 LUFS and the music `under` dB below it, each with one gain
for the whole film. There is no ducking and no limiter that hears both, since either turns the music down at every
loud word. `check.py` measures it on the finished file. If the music has a passage as loud as the voice, pick another
stretch of it or another bed rather than turning it down there.
