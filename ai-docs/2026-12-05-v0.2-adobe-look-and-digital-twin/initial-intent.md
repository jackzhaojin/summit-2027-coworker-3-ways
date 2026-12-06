# v0.2.0: an Adobe look, and a digital twin that uses Coworker

Started 2026-12-05, evening, US Eastern, right after `v0.1.1` was tagged. Jack and Claude work on
this together over the weekend. Jack's words are quoted as he said or typed them (some were
dictated, so a word or two is the speech-to-text's).

## What Jack asked for

### The film is set aside

> Okay. Yeah, I think let's not worry about V1 for now, the film. We're just gonna leave it and
> know we can produce a film. And let's talk about maybe version 0.2.

### Pattern 2 is a grander idea than "a person's agent"

> So the idea of phase one is sorry. The idea of the second one, agentic systems using MCP as a
> tool. The vision I want it to be grander. Right? It could be your agent, but and also could be a
> digital twin. It could be another large agentic system that understands how the company
> operates, the firm's semantic memory, basically proceed, and then how the firm operates, right?
> How the marketing department operates is already somewhere else, and they like to use Adobe
> tools to still do their marketing, right? The idea here is that the intelligence lives inside
> the agent. It doesn't have to be a person's agent, right? It could be like something like a
> digital twin or Palantir, right? That would be able to use Coworker, and that's really the big
> vision of the second version.

Claude's reading: "basically proceed" is "procedural". The firm's semantic memory (what the
company is) and procedural memory (how it operates, how the marketing department works) live in a
system outside Adobe. Marketing is still done in Adobe's tools, so that system uses Coworker for
the Adobe part. v0.1 told it the other way round: the agent knew little and borrowed Adobe's
memory from Coworker. Both are true at once: the firm's memory is in the twin, Adobe's is in
Coworker.

### Versions, the look, and what to build

> Let's finish what you need to do for version 0.1 and maybe tag it 0. Sorry, 0.1.1, just have an
> incremental version, and let's think about 0.1.2, and then we don't need a unified dashboard.
> But so while this agentic thing, right, that uses this as MCP, I was hoping that we would build
> something more graphical that shows off the digital twin. Right, we're not building a real
> digital twin in this case, but we're kind of building an illustration of the digital twin that's
> using coworker as MCP. And this 0.2 is not just a demo video, right? It's more about, okay,
> let's change how we look. And then since this is for Adobe Summit, the whole thing needs to be
> Adobe themed. On my personal website, and I'll paste a link in here, we have an Adobe themed
> that looks pretty close to exactly what Adobe is like. So I'll paste a link here of the light
> theme and dark theme. Pick one and then maybe do the dark theme, since dark themes look good on
> videos. But yeah, let's for version 0.2, let's retheme the whole thing.
>
> https://www.jackzhaojin.com/writing/2026-11-11-sites-and-ai/

> for 3rd use case - let's grab real screenshots from cx-coworker and cx-coworker using the mcp
> server, with real cx co worker UI, and make sure that's working!

> For second use case, after showing off the digital brain or agentic capablity, let's also pull
> it up in cx co worker (the same chat should appear as if a human used it)
> sorry, incremental version - v0.1.1, new build - v0.2.0 with improvements as described!

### The look comes first, and it is a larger change

After the first pass, which only moved the two apps onto the new colours and faces, Jack saw the
captures and said:

> No, I know. Oh, sorry. The 0.2 is meant to be a larger thing. Right? It's meant to be a larger
> change. Really think about the UI UX. Still doesn't look good. Just spend a little more time
> theming it, making sure it looks good. I know 0.1 was more about making it functional, but 0.2
> should really be about the best look and feel that we could potentially get.

> Take a moment, do UI UX before start going down too much of the other route.

So v0.2.0 is a redesign, not a recolour. The design is settled as mockups first, and the real
Coworker captures wait until the look is agreed.

## What that comes to

| # | Piece | Done when |
|---|---|---|
| 1 | `v0.1.1`, an incremental tag of what exists | tagged and pushed (done, 2026-12-05) |
| 2 | One Adobe-inspired dark theme for everything we show, taken from the `adobe` brand of Jack's site | the story app and the call board both wear it, from one source; their tests pass |
| 3 | Pattern 2: a graphical illustration of a digital twin that uses Coworker over MCP. Not a real twin: a made-up firm's memory, drawn, and lit by a real agent run | a full-screen view that plays a recorded run and a live one |
| 4 | Pattern 2: the same conversation pulled up in Coworker's own UI, where it reads as if a person had typed it | a real screen capture of it |
| 5 | Pattern 3: real screens of Coworker's UI using our MCP server, checked to work today | captures of the chat, with the server's log of the same calls |
| 6 | `v0.2.0` | tagged on Jack's word (done, 2026-12-05: "Yes, tag it") |

No unified dashboard: each pattern keeps its own screen.

## Constraints

- Public repo rules as always. A screen capture is run data: no org name, tenant, ids, hosts or
  email may be visible in an image, and a text search cannot check pixels, so every image is
  looked at before it is staged.
- "Adobe themed" means the look of Jack's own site, which calls itself Adobe-inspired. No Adobe
  logo and no Adobe typeface in what we build. Coworker's real UI appears only in captures of it.
- Coworker stays read-only. Every plan or change it offers is declined.
- The firm in the twin is made up, and the screen says so. Approval status is not copied into it:
  that still reaches Coworker from our MCP server.

## Open questions

- Coworker's UI is light and ours will be dark. Is that contrast wanted on stage, or should the
  captures be framed some other way?
- Are small captures of Coworker's UI acceptable in git, next to a write-up? `docs/README.md`
  allows one small GIF today, and that exception was itself an open question.
- What signal starts the twin in the story: a launch date getting close, a blocker that has sat
  too long, or a plan for the quarter?
- Does the twin stay inside the story app, or become its own app later?
