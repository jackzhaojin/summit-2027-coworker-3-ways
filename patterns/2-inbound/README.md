# Pattern 2: Inbound

An external enterprise AI orchestrates the work and calls Coworker as an MCP or A2A endpoint. Examples: Copilot, or a Palantir- or Snowflake-style digital twin. It borrows Adobe's procedural know-how for the content supply chain while company knowledge stays outside Adobe.

## Story beat

The campaign is planned by the company's own AI, which knows the business. When it needs content supply chain work, it hands that step to Coworker and gets the result back.

## Pieces

| Piece | Where | State |
|---|---|---|
| Proof that an external agent can sign in to Coworker's MCP server and call it | [references/poc/claude/cx-coworker-agent-sdk-poc](../../references/poc/claude/cx-coworker-agent-sdk-poc/) | **working** (2026-12-04) |
| Story app: a Claude Agent SDK program that drives the campaign and narrates how it uses Coworker at each step | [apps/](../../apps/) | planned |
| A2A variant | to be decided | not started |

## What the POC already shows

- Coworker's MCP server (`https://mcp.coworker.experience.adobe.io`) accepts a self-registered OAuth client with a localhost callback, and the user signs in with their own Adobe ID.
- Through the Claude Agent SDK, the agent lists orgs and hands a question to Coworker's `ask_aep_agent`, which answers.
- The SDK needs `MCP_PROTOCOL_NEGOTIATION=legacy` to see Coworker's tools.
- Adobe's docs say Coworker cannot be connected to custom agentic harnesses outside the supported AI platforms, so this is an observation, not a supported path. Check with Adobe before the talk.
