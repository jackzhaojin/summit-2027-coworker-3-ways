# Prompt log 3: the first talk write-up, and live changes on hold

Date: 2026-12-05, about 12:00 to 13:30 US Eastern
Session: the same Claude Code session as prompt logs 0 to 2, on `main`.

How the first write-up for people came about, in order. Jack's words are quoted where they set direction.

## 1. Direction

Prompt log 2 ended with a question: run one more plan-first attempt at the change in AEM Assets? Jack answered "Yes, one more", and in the same message asked for a write-up first:

> Before we go further, create a folder called Docs, and let's start drafting what you're doing, at least for the first part. Make kind of like an animated GIF or animation that elegantly describes what you did in terms of, like a beautiful sequence thing, kind of, like AI is doing MCP, what is MCP doing, right? And Adobe's MCP is using [Coworker] to do a thing, right, in AEM, and just kind of do some documentation on the use cases you tried and what worked and what didn't, and just at least, create that in today's [date] documentation with ISO 8601.

While the facts were being gathered, he called off the extra attempt: "Actually, we don't need to do more, at least for now. Let's create the documentation." It never ran.

Then he added two goals:

> make sure that maybe the thing shows up nicely in GitHub so that I can show it to people without running it locally ... And then I like to date it so that later on, right, when we make improvements, can be like, hey, in this date I did this, we did this.

## 2. What was made

- **The write-up**, `docs/2026-12-05-coworker-over-mcp.md`. It covers:
  - the animation, at the top;
  - the pieces and the three connections between them;
  - the sequence as a Mermaid diagram, which GitHub draws;
  - every use case tried since 2026-12-04, with what happened;
  - what worked, what did not, what was learned, and the caveats.
- **The animation's source**, `docs/2026-12-05-coworker-over-mcp.html`: one self-contained page with step controls for presenting.
- **The GIF**, `docs/2026-12-05-coworker-over-mcp.gif`, rendered from that page so it plays on GitHub. It is 1120 x 630, 10 frames a second, 96 colors, 1.65 MB.
- **The renderer**, `docs/tools/render-gif.mjs`. It steps such a page frame by frame with the story app's Playwright, then encodes the frames with ffmpeg.
- **The links.**
  - `docs/README.md` now lists dated write-ups, newest first.
  - The root `README.md`, pattern 2's README and `CLAUDE.md` point to the write-up.

`docs/` already existed, with a README for talk material. On macOS "Docs" and "docs" are the same folder, so the write-up went there.

## 3. Choices

- **The animation follows LC1,** the run where Coworker's plan was approved, in 10 steps:
  1. the cast;
  2. the work item;
  3. Claude's MCP call;
  4. Coworker working;
  5. Coworker's plan coming back;
  6. the relay to the person;
  7. the approval going back;
  8. the create call and AEM's rejection;
  9. the report back to Claude;
  10. the read-only check.

  A closing card sums up the live round. LC1's revised-plan detour is told in a caption, not drawn.
- **Only placeholders and fictional data.** The run logs hold ids, the author host and AEM's error text, so nothing was copied from them.
  - The messages were rebuilt from the sample work item and the app's own message shapes, and marked as simplified.
  - Every id is a placeholder such as `<org-id>`.
  - AEM's rejection is described in our own words.
- **One hop is drawn as unknown.** Coworker's replies do not say which route its create call took. The read-only probe showed only how it reads: its direct route to AEM's APIs was refused, and it read through AEM's MCP server. So the animation draws Coworker to AEM as a dashed line, "Coworker's own route".
- **Formats for GitHub.**
  - The GIF plays inside the page.
  - The Mermaid diagram is drawn by GitHub from text.
  - The HTML stays the editable source.
  - The repo keeps renders out of git. One small GIF next to its write-up was judged worth the exception, because nothing else animates inside a GitHub page. `docs/README.md` now says so, with a 2 MB limit.
- **Size.**
  - The first render was 2.58 MB. Most of that came from three full-screen crossfades: title to diagram, diagram to summary, summary back to title.
  - Shorter crossfades, 96 colors and 10 frames a second brought it to 1.65 MB, with no visible loss in a side-by-side crop.

## 4. Checks

- **Visual checks.** Claude read stills at every step, and contact sheets of the final GIF at one frame a second. They found and fixed:
  - the browser controls showing in the capture;
  - a work card and a plan card covering labels;
  - message labels covering wire labels;
  - a status badge over a node title;
  - the cursor missing the button.
- **A scan for leaks.** A grep over the new and changed files looked for ids, hosts, emails, UUIDs, the terms the repo rules forbid, and unicode dashes. The only `@AdobeOrg` strings are `<org-id>` placeholders.
- **One run log said an audience was created.** It is from the hour of the live round, but it is a mock run: a fixture recording. "Nothing in Adobe changed" stands.
- **A last review before the push** found two overclaims. Both were fixed before anything was pushed, and the GIF was rendered again:
  - "Three MCP connections". Only two are verified MCP calls: Coworker's route to AEM was never reported.
  - The plan card showed LC1's first plan, with a read-back step. The plan actually approved was the revised one, which had dropped it.
- **A correction.** The closing message of the previous step said AEM rejected Coworker's create call "all three times". It was two create calls, in LC1 and LC3; LC2 made no write. The committed docs already had it right.

## 5. After the push

The write-up went to `main` and was checked on GitHub itself:

- the GIF plays in the page;
- the Mermaid diagram draws;
- all 8 relative links return 200.

Claude then asked whether the two Coworker observations in the write-up could stay public under the private-report rule. Jack: "Keep them public." The other open question, the small-GIF exception to keeping renders out of git, is still in `status-and-next.md`.
