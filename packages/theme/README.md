# theme

The look of everything this repo puts on a screen: one Adobe-inspired theme, dark by default, for a talk at Adobe Summit. Since v0.2.0.

It is the `adobe` brand of [www.jackzhaojin.com](https://www.jackzhaojin.com/writing/2026-11-11-sites-and-ai/) (that site's `styles/themes/adobe.css`), carried over as tokens: near-black grounds, warm white type, thin lines in place of shadows, and one red.

It is not Adobe's design system. It uses no Adobe typeface and no Adobe logo. Adobe's own UI appears in this repo only in captures of Coworker itself.

## What is here

| File | What |
|---|---|
| `theme.css` | Font faces and tokens only. It styles no element. Dark is the default; `data-theme="light"` on `<html>` switches. |
| `fonts/inter-latin.woff2`, `fonts/jetbrains-mono-latin.woff2` | Inter and JetBrains Mono, latin subset, variable weight. Both are under the SIL Open Font License 1.1: `fonts/OFL-Inter.txt`, `fonts/OFL-JetBrainsMono.txt`. |

## Using it

Load `theme.css` first, then map your own variables onto its semantic tokens. Do not copy a colour value into an app: if a colour is missing, add a token here.

| App | How it loads the theme |
|---|---|
| [apps/coworker-orchestrator](../../apps/coworker-orchestrator/) | `src/web/main.tsx` imports it; Vite bundles the stylesheet and the font files. |
| [apps/approvals-board](../../apps/approvals-board/) | Its server serves this folder's stylesheet and two font files at `/theme/`, and the page links it first. |

There is no `package.json` here and no npm workspace. These are plain files read by path, so nothing has to be installed for them, and each app still installs and runs by itself.

## The tokens

- **Grounds:** `--color-bg`, `--color-bg-alt`, `--color-surface`, `--color-surface-raised`, `--color-surface-high`.
- **Type:** `--color-text`, `--color-text-muted`, `--color-text-faint`; `--font-body`, `--font-mono`; `--tracking-display` for headings, `--tracking-label` for small mono labels.
- **Lines:** `--color-line`, `--color-line-mid`, `--color-line-strong`.
- **The red:** `--color-accent` for text and marks (it changes with the appearance), `--color-fill` with `--color-on-fill` for the one solid call to action (the same red in both appearances, with white type).
- **Status:** `--color-success` (mint), `--color-warning` (gold), `--color-danger` (rose), each with a `-soft` ground.
- **Shape and motion:** `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-pill`; `--duration-fast`, `--duration-base`, `--ease-standard`.

## Rules for the red

Red is the brand colour here, so it belongs to Coworker and to the one call to action on a screen. It never means "failed". A failure is rose with a word or a mark beside it, a warning is gold, success is mint. On a recording, a red pulse must read as "Coworker is working", never as an error.
