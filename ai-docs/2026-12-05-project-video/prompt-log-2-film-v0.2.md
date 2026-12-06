# Prompt log 2: the v0.2 film

2026-12-05, about 22:40, to 2026-12-06, about 00:35, US Eastern. The same session that made the v0.1 film made this one. Jack's words are quoted as he said or typed them; the first ones were relayed by the session that leads the repo.

## 1. The ask

Relayed from Jack, about 22:40 ET, after `v0.2.0` was tagged:

> Ask it to look through all the changes and let's make another video.

> I'm used to make videos really focused on the UI, right? Showing off the UI, telling the story.

> Let's make this one a little longer. I know that the thing says 3.5 minutes, but it's really 2 demos, right? The first demo is really about using Coworker as the MCP server. The second one is about using Coworker's main loop to do more stuff. So let's really focus on that.

He also said the shared film skill had been improved by sessions on another project, so it was pulled and read first (`ai-builder-kit`, then v3.3.1).

Demo 1 became the twin's stage (pattern 2) and demo 2 Coworker's own chat with the call board (pattern 3). The first way, out of the box, is named and set aside in the film ("not in this film").

## 2. Recording, read only

No new call to Coworker or to the MCP server was made. Everything is a replay of what the v0.2.0 session recorded at 21:34 and 21:35 ET:

- The twin's stage, playing back the live run of 21:35, recorded at 3840 x 2160 and stepped beat by beat with the arrow key, so the film's camera can move in on any part without going soft.
- The call board, replaying the Worker's saved log of the 21:34 chat question, from a second board server on its own port with a saved session folder outside the repo. Its waiting frame is held 6 s at the head of the shot. Holding the replay's event stream instead made the board say "The board server is not reachable", which was not true, so that take was dropped.
- Coworker's own chat: the v0.2.0 session's captures, with the sidebar collapsed.

## 3. A new voice setting, mid-build

The script had been written and a plan check passed when Jack came back:

> Right, sorry, let's restart this thing. We just pushed at least like the film scripts, or at least the way we're using AI to use the models. We have a different setting now. We just pushed 2 minutes ago.

> in ai builder kit

The push was `project-story-video` v3.3.2: style 0 and stability 0.5 (the setting he chose by ear that evening for the other project's film, because higher style added fillers), and a lead-in ("All right.") said first in every request and cut off, which takes the "ah" a request tends to open on. The film's `voice` block was changed to that and the script was voiced by part: seven requests, then three parts again (two where the lead-in ran into the first line, one for a cleaner take of one line).

## 4. Laying it out, and the model switch

The new voice read about a quarter faster than the plan's estimate, so the film was laid out again at 240 s against the music bed: Coworker's 33.2 s wait under the bed's breakdown and its answer on the drop, Coworker's own chat under the second breakdown and the call board's requests on the second drop.

Halfway through the build Jack switched the session's model: "running low on fable 5.2 usage - please continue on opus 5.5!"

## 5. Who typed the chat question

The film went to Jack at 00:05 ET (December 5's take 2) with one question: who typed the 21:34 question in
Coworker's chat? The v0.2.0 notes said "a person asked" and not who. Jack:

> I didn't type anything in coworker chat this evening.

So an AI session typed it for him. The film now says so on screen ("Typed by an AI session, standing in for
me", and "The chat question: typed by an AI session" on the card of what was real), rendered as take 1 of
December 6. The lead session was told, because its write-up says a person asked.

## 6. The upload

After the corrected take, Jack:

> Right, this is YouTube worthy. ... We have a YouTube capability that lets us use a local YouTube token to do this upload. Give that a try. ... With some SEO stuff, of course, dating is important since we're still in beta. 0.2 is a big one. So yeah, let's get this done.

He named no visibility; for these drafts he had said "The YouTube video will be unlisted", so it went up unlisted, through his own upload tool in another private repo (an upload file, a dry run, then the upload), without notifying subscribers. The title carries the version and the date ("v0.2 beta 2026-12-06"); the description has ten chapters, says what was real and what was not, who clicked and who typed, and names no presenter. YouTube reported it unlisted with its thumbnail set. The link is kept out of this public repo because the video is unlisted.

## 7. Not done in this session

- Nobody has heard the film. The places to listen are in the film's README.
- Nobody has made the video public; that is Jack's call in YouTube Studio.
- No new capture of Coworker's chat: the ones used are 1272 px wide, so text zoomed in on is a little soft. A sharper capture needs Jack signed in.
