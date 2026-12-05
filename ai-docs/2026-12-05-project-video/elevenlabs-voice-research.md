# ElevenLabs voice research

What ElevenLabs offers for "a voice that sounds like me, pacing included", as read on 2026-12-05 (US
Eastern). The product changes often: every fact below is from the page named, on that date. Quotes
are the provider's words. No account details are recorded here.

## The short answer

- A clone misses a person's pacing and accent mostly because an **instant clone** is a short sample
  steering a general model at the moment of speaking. It carries the sample's sound and some of its
  pace, and drifts toward the model's average speaker. More sample audio does not fix it.
- The levers, cheapest first: the settings (lower stability, higher similarity, speed on the older
  model), the model, the script's punctuation, a better sample, then a **professional clone**
  (trained on the speaker, a higher plan, with a setting for how much accent comes through).
- A **voice changer** keeps all of the speaker's own rhythm and accent because the rhythm is their
  recording, but it returns no timings and needs a new take for every script change.
- An instant clone comes with any paid plan (Starter and up). A professional clone needs the Creator
  plan or higher.
- What Jack chose after listening is in `decisions.md`; the numbers are in `voice-test-results.md`.

## How the film scripts make a voiceover today

- `vo.py` in the `project-story-video` skill makes one text to speech call per line of
  `audio/lines.json` on `/v1/text-to-speech/{voice}/with-timestamps`, each line sent with its
  neighbours as `previous_text` and `next_text`, and writes the clip and its character timings.
- `timeline.py` reads those timings for captions, word cues and ducking the music.
- Jack's earlier films used a stock voice on `eleven_multilingual_v2` at speed 1.08.
- The gap for a real recording or a voice changer: neither has timings. They would need a forced
  alignment step that writes the same timing file, and an import script. Not built.

## ElevenLabs, as read on 2026-12-05

Sources (all read 2026-12-05 in a browser; the fetch tool is blocked for this host):

- Pricing: https://elevenlabs.io/pricing
- IVC: https://elevenlabs.io/docs/eleven-creative/voices/voice-cloning/instant-voice-cloning
- PVC: https://elevenlabs.io/docs/eleven-creative/voices/voice-cloning/professional-voice-cloning
- Cloning concepts: https://elevenlabs.io/docs/eleven-api/concepts/voice-cloning (via Context7)
- Models: https://elevenlabs.io/docs/overview/models
- Eleven v4: https://elevenlabs.io/docs/overview/capabilities/text-to-speech/eleven-v4
- Best practices: https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices
- Voice changer: https://elevenlabs.io/docs/eleven-creative/playground/voice-changer
- Speech to speech API: https://elevenlabs.io/docs/api-reference/speech-to-speech/convert (via Context7)
- Forced alignment: https://elevenlabs.io/docs/overview/capabilities/forced-alignment
- Voice isolator: https://elevenlabs.io/docs/overview/capabilities/voice-isolator
- TTS with timestamps: https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps (via Context7)
- Troubleshooting: https://elevenlabs.io/docs/eleven-creative/troubleshooting (via Context7)

### Models

- `eleven_v4` is the current flagship ("first in a new generation"), `eleven_v4_turbo` its low
  latency twin. `eleven_v3` is called "previous generation". `eleven_multilingual_v2` is "a previous
  generation" model, "most stable on long-form". Flash v2.5 is the cheap fast one.
- v4: "Cloned voices capture the source voice's characteristics - timbre, cadence, and delivery -
  more faithfully than any previous model." Instant clones "received a significant upgrade". It also
  copies flaws of the sample (noise, EQ, plosives, loudness).
- v4 settings: only Stability and Similarity, plus Clone Strength for a PVC (0% recommended, 50% for
  distinctive accents or traits). "Style and Speed sliders are not available in Eleven v4, and SSML
  is not supported." Pauses and pace come from punctuation, ellipses, capitals and audio tags.
- v2 models: speed 0.7 to 1.2, `<break time>` up to 3 s (many break tags cause instability), style,
  speaker boost.
- Limits per request: v4 100,000 chars, v3 5,000, multilingual v2 10,000.
- `/with-timestamps` on `eleven_v4`: verified later the same day (`voice-test-results.md`).
  `previous_text` / `next_text` on `eleven_v4`: not verified.

### Instant vs Professional clone

| | Instant (IVC) | Professional (PVC) |
|---|---|---|
| How | The sample conditions the model at generation time, no training | A model fine-tuned on the recordings |
| Audio | 1 to 2 minutes; over 3 minutes "can even be detrimental" | Minimum 30 minutes, best 2 to 3 hours; one page says at least an hour |
| Ready | Straight away | Usually 3 to 6 hours, up to 24 |
| Extra step | Consent tick | Voice verification (read a prompt, same mic and tone) |
| Plan | Starter and up | Creator and up (1 PVC on Creator and Pro) |
| Captures | "the speed of the person talking, the inflections, the accent, tonality, breathing pattern" of that short sample; "may struggle with uncommon accents or unique voices" | "stylistic tendencies that IVC cannot reliably reproduce"; on v4 "timbre, cadence, accent, delivery, and loudness" |

- Both: one speaking style per clone. "The speaking style in the samples you provide will be
  replicated in the output". Loudness -23 to -18 dB RMS, true peak under -3 dB. No reverb, noise,
  second speaker, long silences. MP3 192 kbps recommended; WAV does not help.
- "The pacing of the audio is highly influenced by the audio used to create the voice ... we
  recommend using longer, continuous samples to avoid pacing issues like unnaturally fast speech."
- "You cannot change the accent or tone of a clone after it is created. To improve the result,
  change the audio samples you use."

### Voice changer (speech to speech)

- Converts a recording into a target voice "while preserving the tone and delivery of the original".
  "Accurately follows the input speaking cadence", keeps accent, breaths, sighs.
- Models: `eleven_multilingual_sts_v2`, `eleven_english_sts_v2` (no v4 voice changer listed).
- Up to 5 minutes and 50 MB per file. 1,000 credits per minute. Optional background noise removal.
- No timestamps in the response: timings need forced alignment.

### Forced alignment and isolator

- Forced alignment: audio + plain text in, word and character timings out. Priced like speech to
  text. Up to 10 hours. This is what lets a real recording drive captions and cues.
- Voice isolator: removes background noise from a recording. Cost not read today.

### Plans (pricing page, monthly billing)

| Plan | Price | Credits a month | Custom voice slots | Clones | Audio |
|---|---|---|---|---|---|
| Free | $0 | 10k | 3 | none listed | 128 kbps |
| Starter | $6 ($1 first month, promo "Ends December 15") | 30k | 10 | Instant | 128 kbps |
| Creator | $22 ($11 first month) | 121k | 30 | Instant + 1 Professional | 128 and 192 kbps |
| Pro | $99 | 600k | 160 | Instant + 1 Professional | 192 kbps, 44.1 kHz PCM by API |

- About 1,000 credits per minute of speech (plan table: 30k credits is "~30" minutes).
- The Pro card lists "192kbps quality audio" while the compare table shows 192 kbps from Creator:
  the page disagrees with itself.
- Whether the promo applies to an upgrade of an existing subscription: not verified.

## What a 3 minute film costs in credits (estimate)

- Script about 400 words, about 2,400 characters. The plan table implies about 1 credit a character;
  the listening test was charged about 0.4 (see `voice-test-results.md`), so a full pass is roughly
  1,000 to 2,400 credits, and three passes 3,000 to 7,000.
- Voice changer over 3 minutes of his own recording: about 3,000 credits per pass (1,000 a minute, from the docs).
- Any paid plan covers the film. The plan matters only for the Professional clone (Creator).
