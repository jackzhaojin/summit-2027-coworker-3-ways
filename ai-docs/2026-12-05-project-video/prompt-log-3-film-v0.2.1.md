# Prompt log 3: the v0.2.1 film

2026-12-21, US Eastern. The same session that made the v0.1 and v0.2 films made this one. Jack's words are quoted as he said or typed them.

## 1. The ask

> ... Look, check out the latest project video thing. I actually don't like the fact that I'm saying is it real, so remove that. Just kind of talk about what is real, what is not. Maybe don't even use the word real. Just kind of like, hey, maybe use a different term for this. But yeah, let's use my music, my corporate music. I like that, and then let's kind of remake my video using the skill. But yeah, I like the current demo. Just the voice is bad. Maybe even just reuse all the clips to revoice it with a newer voice, so it sounds closer to me and less flat. ... And then yeah, I'll be sharing this with people, so make sure it's quality.

A minute later:

> Version it to 0.3. If you actually no, version to 0.2.1. Let's make a subversion of this since I didn't actually do additional coding.

And while the shared skill was being read:

> While you're at it, let's just update the scale a bit. Is it real? Let's change it to something else. That's not is it real. I'd still like to show what's proof or what's built and what's mocked up, but let's use a different word for it. It's too cheesy.

"Scale" was read as "skill" (dictated). Jack then wrote "Continue - sorry if i stopped you".

## 2. The shared skill

The film skill (`project-story-video` in ai-builder-kit) had suggested "Fair question: is any of this real?" as the question that opens the part on proof, and "Is it real?" as its label. It now suggests "Next question: what ran, and what's mocked up?", the label "The proof", and saying what ran and what is mocked up without the word "real". Released as ai-builder-kit v3.3.9.

## 3. What was found before building

- **The newer voice** is the one Jack's films have used since 2026-12-15, on ElevenLabs' v4 model, which the skill's voice page now ranks first; v0.2 used the earlier clone on the older model, which he and a friend had called "too flat" on 2026-12-07.
- **"My corporate music"** is Gentle Forward Motion, a track Jack made in ElevenLabs on 2026-12-12 and called "maybe this will be my default corporate music" (his own notes). It is in his drive; it is 100 BPM and 150 s long.
- **The skill's newer defaults**: the music holds one level with no ducking (Jack, 2026-12-15), and files are named `yyyy-mm-dd-<topic>-vMAJOR.MINOR.PATCH`.

## 4. The build

- The v0.2 folder was copied to a new local folder and left as it was (its render hashes the same before and after).
- Five lines changed, the rest are word for word: the hook ("Both replay recorded runs"), the firm ("drawn over a recorded agent run"), the part's question ("Next question: what ran, and what's mocked up?"), its line ("Both runs went through Coworker, read only. Nothing in Adobe changed. What you saw are replays. The firm and its campaigns are mocked up.") and the tests ("tested in the browser"). On screen: the cards are RAN and MOCKED UP under "The proof", and every other "real" was reworded. The film's test gate now fails on the word.
- Voiced in seven requests, one per part, with no part asked again. At the speed-up Jack's last film used, the film came to 4:20 with the same pauses; at 1.15x, inside the skill's range for this voice, it is 4:05. The speed-up was applied to the sound already made, with no new request.
- Laid out again on the new music's 0.6 s beat. The music's one quiet bar comes back under both part titles. Each step of the twin's stage was moved so it still lands on the word it landed on in v0.2.
- No call to Coworker or to the MCP server was made. No upload was made.

## 5. Testing it, and one fix in the skill

- The first render ran 245.44 s, which is no whole number of frames; the music now ends 0.04 s earlier, at 245.4 s.
- The skill's gate then failed all three music joins as off a phrase boundary. They were on one: the gate compared `seconds % phrase == 0` in floating point, and with this music's 9.6 s phrase `28.8 % 9.6` is a hair over zero. Fixed in the skill and released as ai-builder-kit v3.3.10, with `bed.py`, which had the same slip.
- A speech model heard "What you saw are replays" as "replace" over the music; on the voice alone, three models write "replays". Accepted, and put on the list of places for Jack to listen.
- A review of take 2 before hand-over found what no transcript can: three clips lost their first sound to the timeline's trim (the provider timed those first letters late), so "So that is" began on "o" and "Adobe's docs" on "dobe". Their times were moved to where the sound starts. The same review put the take of the day back on screen, as Jack asked on 2026-12-05.
- Take 3, the film, passes all 35 checks and the deeper pass. Its masters, sources and reports are on Jack's drive beside v0.1 and v0.2.

## 6. The upload

After take 3 was sent to him, Jack:

> Yeah, that's fine. Let's update to YouTube. I like, yeah, the YouTube, these work in progress things, always date it, always, version it. So yeah, make sure that's very clear in the title of the video of, unlisted, please. Still do the SEO like you did last time, but, maybe even copy paste what you did last time.

It went up unlisted through his own upload tool in another private repo (an upload file, a dry run, then the upload), without notifying subscribers. The title carries the version, the date and "work in progress" in its first 70 characters; the description is v0.2's, with the new version, chapter times and wording. YouTube reported it unlisted with its thumbnail set. The link is kept out of this public repo because the video is unlisted.
