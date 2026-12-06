# Prompt log 0: the v0.2.0 build

2026-12-05, evening into night, US Eastern. Jack's words are quoted where they set direction (some were dictated). Read `initial-intent.md` first.

## 1. v0.1.1, then the vision

The video session handed over three loose ends (the apps list, the "Start here" line, the live call count). They were closed and `v0.1.1` was tagged. Jack set the film aside ("We're just gonna leave it and know we can produce a film") and described v0.2: pattern 2 as "a digital twin or Palantir" that understands how the firm operates and uses Coworker for the Adobe part; "this 0.2 is not just a demo video ... let's change how we look"; "the whole thing needs to be Adobe themed", from his site's Adobe theme, "maybe do the dark theme, since dark themes look good on videos"; real Coworker screenshots for pattern 3; and for pattern 2, "pull it up in cx co worker (the same chat should appear as if a human used it)".

## 2. A recolour, rejected

The first pass moved both apps onto the site's dark tokens (`packages/theme/`) and sent captures. Jack: "Still doesn't look good ... 0.2 should really be about the best look and feel that we could potentially get", then "Take a moment, do UI UX before start going down too much of the other route." The Coworker capture that had begun was stopped before anything was sent.

## 3. Mockups first

Two static 1920 x 1080 mockups were drawn: the twin's stage (pattern 2) and the call board (pattern 3), in one grammar (the firm on the left, Adobe on the right, an MCP gate on the boundary, a Now line and beats). Jack: "Yeah, let's build it. It looks good. I like the new clean look and design ... this looks beautiful. I think yeah, encapsulates the vision", and "obviously do very thorough testing, end-to-end testing". Mid-build he added: "make sure you visually test everything thoroughly ... go for a high quality playwright or somethign else thoroughly tested thing!"

He also asked for Fable 5.2 as the advisor, so the advisor was used at each turn of the build. (Which model backs the advisor is set by the app, not by Claude.)

## 4. The build

- **Shared frame first** (the advisor's point): `packages/theme/stage.css`, then the board was rebuilt by a parallel agent in `apps/approvals-board` only, and its captures were judged against the mockup.
- **The twin's stage** in the story app (`#/stage/<run-id>`), drawn over the real 6:40 PM run first, sent to Jack, then finished: the twin's memory from `/api/twin` with no approval status, Coworker's answer read per campaign, beats held in playback, live following, controls hidden until the mouse moves.
- **Mockup details no data backs were dropped:** "Recall" (no event), "1 skill · 2 tools" (no event), and on the board "no Origin header", "installed from this repo's marketplace", "in Coworker's own chat". "7 days to launch" is computed per run.
- **The mock Coworker** now answers approval status from the data file, so a twin run could be recorded and shipped as a public replay.
- **The console** (home and run pages) took the same grammar: the mark, a CONSOLE tag, the pattern in the bar, small uppercase section heads, a red "Open on the stage", a red rule instead of a red wash on Coworker's answers.

## 5. Testing, and what it found

Every screen got a layout audit in the browser (`e2e/layout.ts`): no text overlapping text, cut off, off the frame, or under the type floor. Found and fixed along the way:

- a playback bug: a recording was treated as a live run because the twin's data loaded after the events, so it showed "Finished" and ignored `?beat=`; and changing only the query did not reload the stage;
- the dashboard's `.back::before { content: "< " }` drew a stray "<" on the stage's bridge, through a shared class name;
- calendar labels colliding (now placed in lanes on stems);
- the reader of Coworker's answer took "In review (Legal) ... 1 open blocker" as blocked; it now reads approved-but-blocked only when the row says approved;
- the board's call list could cut its last row when a page opened after the calls arrived (the mono font loads late); it now trims on any size change, and a test opens the page late to catch it (it fails without the fix);
- 36 kinds of console text under the floor, from nested relative sizes, and a share-bar label cut in a narrow segment;
- on a phone, the console's new bar overflowed by 98 px.

## 6. The advisor's review, and a last round

Before reporting, the advisor asked for: the live tail stopped and the Chrome tab tidied; the Coworker captures, the `CLAUDE.md` rewording and the dropped mockup details told to Jack up front; the live browser test on the restyled console; every recording stepped beat by beat; `npm run dev` exercised; the write-up checked on GitHub; the playbook moving only for runs about a campaign; and a check of the reading against Coworker's own count. All were done; `npm run dev` turned out never to have started the dashboard (a v0.1 proxy rule), now fixed.

## 7. Live, read only

- **9:34 PM, pattern 3:** one question in Coworker's own chat ("Is the Trailhead Check-in Rewards campaign ready to launch? ... Read only"), typed by this session through Claude in Chrome in Jack's signed-in browser. No person typed it. The first notes said "a person asked"; the film session caught it, and Jack confirmed (2026-12-06, 00:08 ET): "I didn't type anything in coworker chat this evening." Coworker loaded the plugin's skill and called our server; the call board, live on the Worker's log, showed its 5 requests. Coworker's tool list also showed 2 attempts marked failed at 2 ms that never reached our server.
- **9:35 PM, pattern 2:** the twin's launch-readiness item against live Coworker, the call allowed by the run's policy (so no click stood in for a person). The stage followed it live; Coworker answered in 33.2 s; the reading matched the data file. The same conversation was then opened in Coworker, where it reads like a person's chat.

Captures of Coworker's screens were taken with its sidebar collapsed, so no org name shows; the chats list was not captured because it names sandboxes.
