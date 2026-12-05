# An AI agent asks Adobe Coworker to change AEM, over MCP

**Date:** 2026-12-05 (US Eastern). This write-up is a dated record. Later work gets its own dated file in `docs/`, and this one stays as it was on this day.

![The sequence, animated: the Claude agent calls Adobe Coworker's MCP tool, Coworker sends back a plan, a person approves it in the dashboard, Coworker makes one create call in AEM Assets, AEM rejects it, and a read-only check through AEM's MCP server finds nothing changed.](2026-12-05-coworker-over-mcp.gif)

The animation's source is [2026-12-05-coworker-over-mcp.html](2026-12-05-coworker-over-mcp.html). To present it step by step, open that file in a browser:

- Space plays or pauses.
- The arrow keys move between steps.
- S stops at the end of each step.

The messages in it are simplified, and every id is a placeholder.

## In short

- **The pattern.** Pattern 2 of the talk, Inbound, has an outside AI agent hand Adobe work to Coworker.
- **What ran.** We ran it live in a trial org. Our Claude agent, built on the Claude Agent SDK, asked Adobe CX Enterprise Coworker over MCP to create one empty collection in AEM Assets.
- **The path worked end to end.**
  - Coworker sent back its plan.
  - A person approved it in our dashboard.
  - The approval went back to Coworker word for word.
  - Coworker made the create call.
- **The change did not land.** AEM rejected the call because it needs a type field that Coworker's create schema does not have. Nothing in Adobe changed.

These are observations from our own client, not a supported Adobe path (see [Caveats](#caveats)).

## The pieces, and what MCP does between them

| Piece | What it is | Its part here |
|---|---|---|
| Claude agent | Our story app, [apps/coworker-orchestrator](../apps/coworker-orchestrator/), built on the Claude Agent SDK | Owns the work item, plans the steps, decides when to ask Coworker, reports the outcome |
| MCP | Model Context Protocol: an open protocol that lets an AI app list and call the tools a server offers. Each call is JSON-RPC over HTTP. | The wire between the agents. Claude sees Coworker as one tool, `ask_aep_agent`. |
| Adobe Coworker | Adobe CX Enterprise Coworker, Adobe's agent for the content supply chain, offered to outside AI through Adobe's Coworker MCP server | Does the Adobe work: finds the environment, plans the change, makes it after approval |
| AEM MCP server | Adobe's MCP server for AEM, with tools to look up the API, read and write | Our read-only check of AEM after every run |
| AEM Assets | Assets in AEM as a Cloud Service, in the trial org | Where the change should land |
| The person | The approver, in our dashboard | Approves or declines Coworker's plan. In these runs Claude Code stood in for Jack, with his yes for one change. |

Three connections are in play, numbered as in the animation. Two of them are MCP calls from our side.

1. **Claude agent to Coworker, over MCP** (`ask_aep_agent`): signed in as the user, with every call pinned to the trial org.
2. **Coworker to AEM, inside Adobe.** The route is Coworker's own, and the calling agent sees only what Coworker reports.
   - In a read-only probe, Coworker said its direct route to AEM's APIs was refused, and it read AEM through AEM's MCP server.
   - It did not say which route its create call took.
3. **Our side to AEM's MCP server, over MCP and read-only,** to check what changed.

## The sequence

GitHub draws this diagram from the text below.

```mermaid
sequenceDiagram
    autonumber
    actor P as Person (approver)
    participant C as Claude agent
    participant W as Adobe Coworker
    participant A as AEM Assets
    participant M as AEM MCP server
    Note over C: Work item MKT-106: one new, empty collection, plan first
    C->>W: MCP tools/call ask_aep_agent: the change, and "show me your plan first"
    Note over W,A: Inside Adobe: Coworker finds the environment and maps the change to one call
    W-->>C: status input_required, kind plan_approval: the plan
    C->>P: The plan, word for word, in the dashboard
    P->>C: "Approve."
    C->>W: ask_aep_agent, same conversation: "Approve."
    W->>A: One create call
    A-->>W: Rejected: a required type field is missing
    W-->>C: status completed: the call failed, and Coworker stopped as asked
    C->>M: MCP tools/call read-api, read-only: list collections
    M->>A: Read
    A-->>M: 0 collections
    M-->>C: 0 collections: nothing changed
```

The diagram follows run LC1, the one where the plan was approved, with two simplifications:

- **The approval.** LC1's first approval added words ("Approve. Run only that one create call..."). Coworker read them as changes and sent a revised plan, which dropped its own read-back step. A plain "Approve." then ran it. The plan card in the animation shows that revised plan, simplified.
- **The read-back.** After LC1 we did it ourselves, through Jack's read-only sign-in. Since then the agent's instructions have it check Coworker's change itself, and in LC3 it did.

## Use cases tried

Each table gives the date the use case was first tried. "Live" means Adobe's real servers, in the trial org.

### Connecting (2026-12-04, the proof of concept)

| Use case | What happened | Result |
|---|---|---|
| Run the Claude Agent SDK on a Claude subscription token from `claude setup-token` | It ran, and a negative control showed which credential was used | Worked |
| Sign in to AEM's MCP server with our own OAuth client (PKCE, localhost callback), list its tools, read | 3 read-only calls answered | Worked |
| Sign in to Coworker's MCP server the same way and ask `ask_aep_agent` a question | 7 tools listed, and Coworker answered | Worked |
| See Coworker's tools under the Agent SDK's default MCP handshake | 0 tools. With `MCP_PROTOCOL_NEGOTIATION=legacy`, all 7 | Worked, with that setting |
| Connect Coworker as a claude.ai connector | It would not connect, by Jack's report. The error was not captured, so the cause is unknown ([write-up](../references/poc/claude/cx-coworker-agent-sdk-poc/docs/2026-12-04-claudeai-coworker-connector.md)) | Did not work |

### Asking Coworker, live and read-only (2026-12-05)

| Use case | What happened | Result |
|---|---|---|
| Coworker's lookups: sandboxes, data views, Workfront instances | Answered: the trial org has none, and data views are denied | Worked; the org is thin |
| A capabilities question, then a follow-up in the same conversation | Answered, and the conversation id came back unchanged | Worked |
| Draft a campaign brief | Drafted with placeholders, or asked 3 to 5 questions first when given the requester's own words | Worked |
| Readiness check of the org | Lookups came back empty, data views were denied, and Experience Platform reads failed because the user's profile has no region set | Partly |
| Find brand assets | Coworker could not search AEM Assets: its client is not on the AEM environment's allowlist | Did not work (org access) |
| Campaign performance | Coworker asked one question, which reached the person. It then could not read results: the account has no region set | Did not work (org access) |
| Create an audience, with each call approved | Experience Platform calls failed on the missing region, so nothing was created | Did not work (org access) |
| List AEM environments and sites through AEM's MCP server, inside the app | 3 reads. The write tools were never offered to the model | Worked |

### Coworker asks us: questions and plans relayed to a person (2026-12-05)

| Use case | What happened | Result |
|---|---|---|
| A landing page plan "before you change anything" | Coworker asked 3 questions, then sent a plan. The plan was declined, and Coworker confirmed nothing was created or changed | Worked |
| Coworker's questions, live | They arrive only in the structured reply (`suspend.questions`), not in the text the model sees. The dashboard now shows them as a form and sends the answer back word for word | Worked, after a fix |
| The dashboard against live Coworker, in a browser test | Approve the call on its card, answer Coworker's questions in the form, decline anything else | Worked (1 of 1) |
| All five kinds of pause: question, plan, change, permission, sign-in | All five are relayed word for word in the mock. Live, only questions and plans have come up | Worked in the mock; 2 of 5 seen live |

### One change in AEM Assets (2026-12-05)

| Run | Use case | What happened | Result |
|---|---|---|---|
| A1 | What Coworker can reach in AEM Assets, read-only | Coworker's direct route to AEM's APIs was refused, and it read through AEM's MCP server. AEM's folder API returned server errors, so a new folder was ruled out | Partly |
| LC0 | Create one empty collection | The agent planned to approve the change itself before asking Coworker. Stopped before any call | Stopped |
| LC1 | The same, plan first | Coworker's plan was relayed and approved, and Coworker made one create call. AEM rejected it: a required type field was missing | The path worked; the change did not |
| LC2 | Look up the missing field first | Coworker said its create schema has no such field. No write | Did not work |
| LC3 | Name the field's values in the request | Coworker wrote at once, without a plan, and left the values out. AEM rejected it | Did not work |
| LR1 | MKT-106 again, after the fixes | The agent asked Coworker for its plan first and asked the person nothing of its own. The plan was declined on purpose. Nothing was created | Worked |

After every run, AEM was read back through a read-only sign-in: 0 collections and the same asset count every time.

### Testing it all

| Check | Result |
|---|---|
| Unit and integration tests (`npm test`) | 141 pass |
| Browser tests against the mock Coworker (`npm run test:e2e`) | 13 of 13 |
| Live integration suite (`npm run test:live`) | 6 of 6 |
| Live browser test | 1 of 1 |
| Rule checker over every run log | 61 logs, 0 errors |
| Live total | 42 `ask_aep_agent` calls in 24 Coworker conversations. Coworker made 2 create calls, and AEM rejected both. 0 changes in Adobe |

## What worked

- **The whole inbound path, live.**
  - An outside agent called Coworker over MCP.
  - Coworker paused with a plan, and a person approved it.
  - The approval went back word for word, and Coworker acted in AEM.
  - The result came back to the agent.
- **Questions and plans reach the person in full.** The agent cannot answer for the person: the app enforces that in code.
- **Every call stayed in the trial org.** Each one was pinned to it, and nothing changed in Adobe.
- **The read-only check through AEM's MCP server** gives an independent view of what really changed.

## What did not work, yet

- **The change itself.**
  - AEM's create call for a collection needs a type field that Coworker's create schema does not have.
  - Adobe's published create schema does not show the field either.
  - AEM rejected both of Coworker's create calls.
- **Most of Coworker's data work in this trial org.**
  - Experience Platform reads need a region on the user's profile.
  - Analytics data views are denied.
  - Coworker's direct route to AEM's APIs is not open to it.
- **Coworker as a claude.ai connector.**

## What we learned, and what the app does about it

| Learned | What the app does now |
|---|---|
| Coworker showed a plan when asked for one. Asked once to "please create" something, it wrote straight away. | The agent asks for the plan in the same message as the change. Under Allow, the dashboard warns that Coworker can act without a plan. |
| A plain "Approve." runs a plan. Any other words read as changes, and Coworker sends a revised plan. | The plan card offers only "Approve." and "No, do not run it.", and says so. |
| What Coworker sends can differ from what it was asked to send. | The person approves Coworker's own plan, which shows what Coworker will do, not the agent's description of it. |
| The agent once asked the person to approve the change itself, and that approval then went to a request Coworker did not follow. | The agent never asks the person to approve a change itself, and never tells Coworker a change is approved. |
| A live question's text is only in the structured reply. | The dashboard builds the question form from the structured reply. |

## Caveats

- **Not a supported path.** Adobe's Coworker docs say Coworker cannot be connected to custom agentic harnesses outside the supported AI platforms. Everything here is an observation from our own client.
- **A thin trial org.** Its access is limited, so results in a better-provisioned org will differ.
- **A stand-in approver.** In these runs Claude Code stood in for Jack as the approver, with his yes for one change.
- **Simplified messages.** The animation and the sequence simplify the messages. No ids, hosts or quotes of Coworker's answers are recorded here.

## What is next

Jack put further live change attempts on hold on 2026-12-05: "Actually, we don't need to do more, at least for now." The ways to a change that succeeds are listed in [status-and-next.md](../ai-docs/2026-12-04-coworker-orchestrator/status-and-next.md).

## How this page was made

- **The animation** is [2026-12-05-coworker-over-mcp.html](2026-12-05-coworker-over-mcp.html), one self-contained page.
- **The GIF** is rendered from that page with [tools/render-gif.mjs](tools/render-gif.mjs).
  - Size: 1120 x 630, 10 frames a second, 96 colors, about 1.7 MB.
  - It needs `npm ci` in `apps/coworker-orchestrator` and ffmpeg.
  - To render it again:

```bash
node docs/tools/render-gif.mjs docs/2026-12-05-coworker-over-mcp.html
```

- **The full record** is in [ai-docs/2026-12-04-coworker-orchestrator/](../ai-docs/2026-12-04-coworker-orchestrator/): the prompt logs, `test-results.md` and `decisions.md`.
