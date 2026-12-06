# A digital twin that uses Coworker, and a board that shows Coworker using our server

2026-12-05, evening, US Eastern. Version 0.2.0 of this repo gave the two working patterns a stage look for the talk. This write-up shows both, live, with captures of Coworker's own screens. It follows the morning's write-ups: [an AI agent asks Coworker to change AEM](2026-12-05-coworker-over-mcp.md) (pattern 2) and [Coworker fetches campaign approval status from our MCP server](2026-12-05-coworker-calls-our-mcp-server.md) (pattern 3).

Everything here is read only, in a trial org, and the firm and its campaigns are made up.

## One grammar for both patterns

Every stage screen is drawn the same way at 1920 x 1080. The firm, outside Adobe, sits on the left and Adobe on the right, with a red boundary between them. A call crosses that boundary through an MCP gate. A line in large type at the bottom says what just happened, with the beats beside it.

The pattern is the direction of travel:

```mermaid
flowchart LR
  subgraph firm["The firm, outside Adobe"]
    twin["Digital twin<br/>(the firm's memory)"]
    server["Our MCP server<br/>(campaign data)"]
  end
  subgraph adobe["Adobe"]
    cw["Coworker"]
  end
  twin -- "pattern 2: the twin asks, over MCP" --> cw
  cw -- "pattern 3: Coworker asks, over MCP" --> server
```

## Pattern 2: a digital twin that uses Coworker

The idea, in Jack's words: the intelligence can live outside Adobe, in a system that "understands how the company operates", such as a digital twin, and that system uses Coworker for the Adobe part. Here the twin is an illustration drawn over a real agent run (Claude Agent SDK). The twin knows the firm's campaign calendar, its people and its playbooks. It does not know approval status: that lives in another system, and Coworker reads it through our plugin.

At 9:35 PM the twin's launch-readiness work item ran against live Coworker. TS-102 launches in 7 days, so the twin starts its playbook. Nothing on the calendar is coloured yet, because the twin does not know approval status:

![The stage at the first beat: the twin's calendar, people and playbooks, nothing coloured yet](2026-12-05-the-digital-twin-and-the-call-board/twin-stage-1-signal.jpg)

The twin asks one question over MCP. This run's policy allowed the call, and the screen says so. Coworker answers in 33 s, and only then is the calendar coloured: 2 of 11 campaigns are ready. The twin's reading of Coworker's answer matched the data file for all 11 campaigns. The first playbook step is done; the next one waits.

![The stage after Coworker's answer: the calendar coloured, the people Coworker named lit, the first playbook step done](2026-12-05-the-digital-twin-and-the-call-board/twin-stage-2-answer.jpg)

**Open the same chat in Coworker** pulls up the conversation the twin started. In Coworker it reads like any chat a person typed: the question, the skill it loaded, and its answer.

![The twin's question in Coworker's own chat: Coworker loaded the Campaign Approval Status skill and answered with two tables](2026-12-05-the-digital-twin-and-the-call-board/twin-chat-in-coworker.jpg)

## Pattern 3: Coworker calls our server, as it happens

At 9:34 PM a Claude session typed a question into Coworker's own chat, through Claude in Chrome in Jack's signed-in browser: was Trailhead Check-in Rewards ready to launch? No person typed it; the session stood in for one, as a marketer would ask. Coworker loaded our plugin's skill and called our server. Its answer (in review, waiting on the Brand lead, held up by a privacy review) exists only in our made-up data file. Coworker's tool list shows 2 calls to our server; 2 more attempts, marked with an x at 2 ms each, never reached the server.

![Coworker's chat with its tool list open: the skill, list and get calls to the campaign approvals server, and the answer](2026-12-05-the-digital-twin-and-the-call-board/coworker-chat-calls-our-server.jpg)

The call board followed the Worker's log while this happened. It showed Coworker's 5 requests at 9:34 PM: the handshake, a search, the tools list and a lookup of TS-111. The board highlights the campaign each tool call matched.

![The call board, live: Coworker's requests, the matched campaign, and what the plugin gave Coworker](2026-12-05-the-digital-twin-and-the-call-board/call-board-live.jpg)

## How it was tested

| What | Result |
|---|---|
| The twin's stage, in a real browser (`npm run test:e2e`) | Beats in order, each held; nothing coloured before Coworker answers; every campaign coloured as the data file says after; only what happened is claimed; masking; every beat at three screen sizes with no overlapping, cut-off or too-small text |
| Real Coworker answers recorded on this machine | Read as the data file says, for all 11 campaigns |
| The call board, in a real browser | Replays, live from a stand-in log, a refused call, masking, hidden controls, and only whole rows in the call list, at two screen sizes |
| The console pages, in a real browser | Home, story, Coworker, trace and report in both themes and at two sizes: no overlapping, cut-off or too-small text |
| Live, tonight | Pattern 2: one twin run against Coworker (one conversation). Pattern 3: one question in Coworker's chat, typed by a Claude session. Both read only, and nothing in Adobe changed |

Not tested: Windows, Safari and Firefox; the stage on a projector.
