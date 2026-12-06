# Decisions: v0.2.0

US Eastern. "Jack" decided, "Claude" decided (with the advisor's review where noted), or both.

## The look

- **Dark, from Jack's site.** The tokens are the `adobe` brand of www.jackzhaojin.com: near-black grounds, warm white type, one red. Jack: "Pick one and then maybe do the dark theme, since dark themes look good on videos." Light is still there (`data-theme="light"`) for a bright room.
- **Adobe-inspired, not Adobe's.** No Adobe logo or typeface in what we build. The faces are Inter and JetBrains Mono (SIL Open Font License, the license texts ship beside the files). Adobe's own UI appears only in captures of Coworker itself. Claude decided, following the site's own note that its theme is "Adobe-inspired".
- **Red is Coworker's.** Red marks Coworker and the one call to action on a screen. It never means "failed": a failure is rose with a word or a mark, a warning gold, success mint. On a recording a red pulse must read as "Coworker is working". Claude decided, from the advisor's review.
- **A redesign, not a recolour.** After the first pass only moved the apps onto the new colours, Jack: "Still doesn't look good ... 0.2 should really be about the best look and feel that we could potentially get" and "Take a moment, do UI UX before start going down too much of the other route." The design was settled as two 1920 x 1080 mockups first; Jack approved them: "this looks beautiful ... encapsulates the vision".
- **One grammar for every stage screen.** The firm (outside Adobe) on the left, Adobe on the right, a red boundary and an MCP gate where a call crosses; a top bar with the pattern and LIVE or REPLAY; a Now line in large type with the beats beside it. The direction of travel is the pattern: inbound goes left to right, outbound right to left. Shared as `packages/theme/stage.css` so the screens cannot drift. Claude decided; the advisor asked for the shared frame before the board was rebuilt in parallel.
- **Type floor at 1920 x 1080: 16 px for any text with lower-case letters, 14 px for text in capitals** (uppercase mono labels, ids, digits). The mockups went down to 12 px. The call board's old promise was 20 px; Jack approved denser mockups, so the floor is 16 and 14, and both apps' browser tests check every visible text against it. Claude decided.
- **No unified dashboard.** Each pattern keeps its own screen. Jack: "we don't need a unified dashboard".

## Sharing the theme without workspaces

`CLAUDE.md` says to add npm workspaces and a `packages/` folder once two pieces share code. The theme is two CSS files and two font files, read by path: the story app's Vite build imports them, the board's server serves them at `/theme/`. A workspace would touch every lockfile and the Worker's deploy for no gain. So `packages/theme/` exists, with no `package.json`, and each app still installs and runs alone. Claude decided; noted here and in `packages/theme/README.md`.

## The digital twin (pattern 2)

- **Jack's vision.** The intelligence lives outside Adobe, in a system that knows how the firm operates (a digital twin, "Palantir"-like), and it uses Coworker for the Adobe part. "We're not building a real digital twin in this case, but we're kind of building an illustration of the digital twin that's using coworker as MCP."
- **The illustration is drawn over a real run.** The stage (`#/stage/<run-id>` in the story app) draws the twin's memory and lights it from the run's own events: live, or a recording. The engine and its prompt did not change. The twin's work item is a sample like the others, with the twin's playbook in its details. Claude decided.
- **What the twin knows:** the calendar (ids, names, launch dates), the people (owners, approvers, blocker owners, by role) and two playbooks. The first two come from the same made-up data file the MCP server serves; the playbooks are `fixtures/twin/playbooks.json`. **Approval status is left out**: it lives in the approvals system outside Adobe, and the stage colours a campaign only from what Coworker answers. A campaign Coworker's answer does not clearly place stays uncoloured; nothing is guessed. A browser test checks that nothing is coloured before Coworker answers. Claude decided, from the advisor's review.
- **Beats: Signal, Plan, Ask, Approve, Answer, Learn, Done.** The mockup had "Recall" and no "Done"; no event backs a recall, so it was dropped. Claude decided; to tell Jack, since he approved the mockup by sight.
- **Only what the run did.** "A person approved this call" shows only when the decision's `by` is `human`; a policy allowance says so. A mock run shows MOCK COWORKER and "mock" on Coworker. The countdown ("in 7 days") is computed from the run's start (US Eastern) and the data, not written in. The mockup's "1 skill · 2 tools" chip was dropped because no event records it. Claude decided.
- **A recording that ships.** The exporter takes mock runs only, so the mock Coworker now answers approval status from the data file, with the MCP server's own rules (ready to launch, who each campaign waits on), in plain hyphens. `fixtures/replays/replay-twin-launch-readiness.jsonl` is one such run: anyone can open the stage with no Claude token and no Adobe access. Claude decided.

## The call board (pattern 3)

- Rebuilt on the shared frame by a parallel agent, judged against the mockup by Claude from its captures. What the mockup showed but no data backs was dropped or reworded: "no Origin header" (the Worker log does not record Origin), "installed from this repo's marketplace" (the board cannot see an install; it says which marketplace lists the plugin), "in Coworker's own chat" (our server never sees the person: "not seen by our server").
