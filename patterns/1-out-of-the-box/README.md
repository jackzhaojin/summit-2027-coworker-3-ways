# Pattern 1: Out of the box

Coworker with Workfront, AEM and Brand Intelligence, pure Adobe. Gary leads the Workfront part.

There is nothing to build for this pattern. It is Coworker as Adobe ships it, set up by configuration only. This folder will hold the write-up of how to set it up, and the demo flow.

## Story beat

The campaign starts inside Adobe: the request, brief and tasks live in Workfront, Coworker plans and runs the content work across AEM, and Brand Intelligence checks the output against the brand. Nothing outside Adobe is involved, which sets the baseline for patterns 2 and 3.

## Pieces

| Piece | Where | State |
|---|---|---|
| What the trial org can show, tested: brand checks, asset search, the brand's rules | [docs/2026-12-30-what-works-today.md](../../docs/2026-12-30-what-works-today.md) | **checked live** (2026-12-30) |
| Demo script | [demo-script.md](demo-script.md) | first draft; steps 1 and 2 ran live |
| Setup: what was configured in Coworker, why, and how to build it again by hand or by AI | [coworker-setup.md](coworker-setup.md) | **read from the trial org** (2026-12-30); building it again is not tried |
| Workfront setup and demo flow | here | planned (Gary) |

## Open questions

- Which org can show Workfront and Adobe Brand Intelligence. The trial has neither: no Workfront instance, and its brand checks are AEM brand governance with Experience Context, which Adobe documents separately from Brand Intelligence.
