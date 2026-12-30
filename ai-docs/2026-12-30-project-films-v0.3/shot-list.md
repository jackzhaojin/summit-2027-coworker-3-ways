# What to capture for the v0.3.0 films

For the session driving Jack's Chrome. Save to `videos/recordings-v0.3/` (local, out of git), with the names below.

## For every capture

- **Full size.** PNG at the window's own pixels on a Retina screen (device pixel ratio 2): about 2560 px wide or more for a
  full window. The captures made so far are 620 to 1344 px wide; the film moves its camera in on them, and the v0.2 ones at
  1272 px were already soft when zoomed.
- **One capture per state**: before typing, typed, working, the answer's top, and the answer scrolled a screen at a time.
- **A short screen video** of an answer arriving is better still, if the tools allow it (any format); stills are enough.
- **Covered in every frame**: the trial's sample coffee brand name, org names, hosts, ids and emails. Coworker's sidebar
  collapsed, ChatGPT's sidebar closed, no chats list.
- **Note the times**: when each question was sent and answered (to the second), for the voice and the on-screen clocks.

## Way 1: Coworker on its own

| Name | What |
|---|---|
| `w1-01-chat-empty.png` | Coworker, a new chat, nothing typed |
| `w1-02-skills-brand.png` | Skills, searched for "brand", with the header (Installed, the source chips, Add skill) |
| `w1-03-email-typed.png` | The bad launch email typed, not yet sent |
| `w1-04-skill-loading.png` | "Evaluate Text Against Brand" loading |
| `w1-05-working.png` | Coworker working |
| `w1-06-report-top.png` | The report's counts (17, 3, 1) |
| `w1-07-failures-1.png`, `-2`, `-3` | The failures, a screen at a time |
| `w1-08-suggestions.png` | One failure's "View suggestions" opened |
| `w1-09-passes.png` | The passes and the one not applicable, opened |
| `w1-10-context-brand.png` | Experience Context: the brand, Active |
| `w1-11-governance-checks.png` | Governance Checks, the list |
| `w1-12-check-source.png` | One check and the policy document it links to |

## Way 2: your AI uses Coworker

| Name | What |
|---|---|
| `w2-01-plugins-search.png` | ChatGPT Plugins, searched for Adobe |
| `w2-02-plugin-page.png` | Adobe CX Enterprise Coworker, By Adobe Inc. |
| `w2-03-connected.png` | Connected and ready (sign-in covered) |
| `w2-04-home-panel.png` | Coworker's home panel inside ChatGPT |
| `w2-05-plugin-picked.png` | A new chat with the plugin picked |
| `w2-06-question-typed.png` | The campaign question typed |
| `w2-07-working.png` | "Opened CX Enterprise Coworker", working |
| `w2-08-answer-top.png`, `w2-09-answer-2.png` | The answer, and scrolled to the blocker and the people |
| `w2-10-asset-panel.png` | The asset panel with five images |
| `w2-11-same-chat-in-coworker.png` | The twin's chat, opened in Coworker from the stage's link |
| `w2-server-log.jsonl` | Our approvals server's log of the ChatGPT question (the Worker tail, or the board's saved run), for the call board replay |
| the twin's run id | After the re-run with fresh dates. I record the stage myself from the local app (read only, no Chrome) |

## Way 3: Coworker uses your systems

| Name | What |
|---|---|
| `w3-01-plugins.png` | Coworker's plugins, both installed |
| `w3-02-question-typed.png` | 3A: the campaign question typed |
| `w3-03-tool-list.png` | The skill loaded and the tool list (with the tries marked x) |
| `w3-04-answer.png` | The answer |
| `w3-server-log.jsonl` | Our approvals server's log of that question, for the call board |
| `w3-05-email-typed.png` | 3B: the rewards email and "Can we send it? Ask our legal review." |
| `w3-06-legal-skill.png` | The Marketing Legal Review skill loading |
| `w3-07-tool-call.png`, `-2` | The tool call opened: the request, then the decision and findings |
| `w3-08-answer.png`, `-2` | Coworker's answer with the findings and the rewrite |
| `w3-legal-log.jsonl` | The legal server's log of the review (which policies it read, the decision, model or rules only) |

The hype film uses the same captures.
