# Pattern 2: Inbound

An external enterprise AI orchestrates the work and calls Coworker as an MCP or A2A endpoint. Examples: Copilot, or a Palantir- or Snowflake-style digital twin. It borrows Adobe's procedural know-how for the content supply chain while company knowledge stays outside Adobe.

## Two ways in

- **2A, a person's AI.** Someone asks in **ChatGPT**, which uses Coworker through Adobe's own plugin. No code. **Works live** (2026-12-30): it finds approved images in the AEM library. Adobe only, nothing of ours takes part.
- **2B, the company's AI.** The **digital twin** below. An event starts it, nobody asks, and Coworker is its coworker.

Pattern 2 stops at Coworker: it answers from what is in Adobe. Coworker reaching out to systems outside Adobe is [pattern 3](../3-outbound/README.md), and the demos keep the two apart.

The [demo script](demo-script.md) shows both in about 5 minutes. What was tested: [what works today](../../docs/2026-12-30-what-works-today.md).

## The vision (v0.2.0)

Jack, 2026-12-05: the intelligence does not have to be a person's agent. It can be "a digital twin or Palantir", a large agentic system that understands how the firm operates (its semantic and procedural memory), while marketing still works in Adobe's tools. That system uses Coworker for the Adobe part. The firm's memory lives in the twin; Adobe's lives in Coworker.

The story app draws this as a **stage**: a made-up firm's digital twin on the left, Coworker on the right, the call crossing an MCP gate between them, lit by a real run (live or recorded). Afterwards the same conversation is pulled up in Coworker, where it reads like any chat a person typed. See the [story app README](../../apps/coworker-orchestrator/README.md), "The stage".

## Story beat

The campaign is planned by the company's own AI, which knows the business. When it needs content supply chain work, it hands that step to Coworker and gets the result back.

## Pieces

| Piece | Where | State |
|---|---|---|
| ChatGPT with Adobe's **Adobe CX Enterprise Coworker** plugin (2A): set-up steps and the flow | [demo-script.md](demo-script.md) | **working** live (2026-12-30) |
| Proof that an external agent can sign in to Coworker's MCP server and call it | [references/poc/claude/cx-coworker-agent-sdk-poc](../../references/poc/claude/cx-coworker-agent-sdk-poc/) | **working** (2026-12-04) |
| Story app: a Claude Agent SDK agent that owns a work item, uses Coworker as its coworker, and narrates each step on a live dashboard (plan, what it is doing, how it uses Coworker, what Coworker returns, what it learned, full trace) | [apps/coworker-orchestrator](../../apps/coworker-orchestrator/) | **working** with mock and live Coworker (2026-12-05): live questions and plans relayed to a person, and one approved change attempted in AEM Assets (AEM rejected it); storyline not fixed yet |
| The digital twin stage: the run full screen, the twin's memory (calendar, people, playbooks) outside Adobe, Coworker inside, every lit thing from the run's own events | [apps/coworker-orchestrator](../../apps/coworker-orchestrator/), `#/stage/<run-id>` | **working** live and recorded (2026-12-05) |
| A2A variant | to be decided | not started |

## What the POC already shows

- Coworker's MCP server (`https://mcp.coworker.experience.adobe.io`) accepts a self-registered OAuth client with a localhost callback, and the user signs in with their own Adobe ID.
- Through the Claude Agent SDK, the agent lists orgs and hands a question to Coworker's main tool, which answers. The tool was `ask_aep_agent` then and is `ask_coworker` since late December.
- On 2026-12-04 the SDK needed `MCP_PROTOCOL_NEGOTIATION=legacy` to see Coworker's tools. On 2026-12-30 it does not.
- Adobe's docs say Coworker cannot be connected to custom agentic harnesses outside the supported AI platforms, so this is an observation, not a supported path. Check with Adobe before the talk.

## What the story app adds

- The pattern as a running agent: an enterprise AI (Claude) owns the goal and its general knowledge; Coworker supplies the Adobe semantic memory (what is in the org) and procedural memory (how the work is done there).
- Coworker's `input_required` turns go to a person, word for word, enforced in code; the agent never answers for the user.
- Every Coworker exchange is visible: the message, the resolved org and sandbox, Coworker's working notes, the answer, and the time it took.

## Write-ups

- 2026-12-05: [An AI agent asks Adobe Coworker to change AEM, over MCP](../../docs/2026-12-05-coworker-over-mcp.md). The live sequence as an animation, and every use case tried so far, with what worked and what did not.
- 2026-12-05 (evening): [A digital twin that uses Coworker, and a board that shows Coworker using our server](../../docs/2026-12-05-the-digital-twin-and-the-call-board.md). The twin's stage live, and the same chat in Coworker.
