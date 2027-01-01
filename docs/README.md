# docs

Talk material for the Adobe Summit 2027 Skill Exchange session "3 Ways to Use Coworker", written for people. Everything here should read well on GitHub, with nothing to install or run.

- Format: 60 minutes, 45 of content and 15 of Q&A.
- Demos are likely pre-recorded. Recordings and video renders stay out of git; this folder holds the run of show and dated write-ups. Each demo's script is in its pattern's folder: [1](../patterns/1-out-of-the-box/demo-script.md), [2](../patterns/2-inbound/demo-script.md), [3](../patterns/3-outbound/demo-script.md).

## Dated write-ups

Name each write-up `yyyy-mm-dd-topic.md` for the day it records, and leave it as it was on that day. When the work moves on, add a new dated write-up that links back, so this list reads as a history of what was done when. Newest first.

| Date | Write-up |
|---|---|
| 2026-12-31 | [Build our Adobe setup again](2026-12-31-rebuild-our-adobe-setup.md): everything we added to the trial org, checked against the live org before it is deleted, and the steps for an AI to put it back in a new one |
| 2026-12-30 | [What works today, and what does not](2026-12-30-what-works-today.md): all three patterns checked live, with ChatGPT using Coworker through Adobe's own plugin, Coworker's brand check, and what Adobe changed |
| 2026-12-30 | [Run of show, first draft](2026-12-30-run-of-show.md): the 45 minutes, one problem solved three ways, and which way fits you |
| 2026-12-05 | [A digital twin that uses Coworker, and a board that shows Coworker using our server](2026-12-05-the-digital-twin-and-the-call-board.md): v0.2.0's stage look for patterns 2 and 3, live, with captures of Coworker's own chat |
| 2026-12-05 | [Coworker fetches campaign approval status from our MCP server](2026-12-05-coworker-calls-our-mcp-server.md): pattern 3, live. A plugin from this repo gives Coworker a skill and our MCP server, and Coworker fetches the status itself |
| 2026-12-05 | [An AI agent asks Adobe Coworker to change AEM, over MCP](2026-12-05-coworker-over-mcp.md): the live sequence as an animation, and every use case tried so far, with what worked and what did not |

## Animations

An animation that illustrates a write-up sits next to it under the same dated name:

- the `.html` page is the source, and plays in a browser with step controls for presenting;
- the `.gif` rendered from it plays inside the write-up on GitHub. Keep it under about 2 MB.

Captures for a write-up sit in a folder with the write-up's name: compressed JPEGs, about 200 KB or less each, looked at before they are committed (no org names, hosts, ids or emails may show in an image).

Render a GIF with [tools/render-gif.mjs](tools/render-gif.mjs). For a diagram that needs no animation, a Mermaid block in the Markdown is enough: GitHub draws it.
