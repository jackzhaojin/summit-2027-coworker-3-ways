# Initial intent

Date: 2026-12-04 (US Eastern)
Author: Jack Jin, with Claude Code
Status: the first POC works end to end (see `results.md`). The repo is scaffolded and public. Everything else is planned.

## What this is

Material for an Adobe Summit 2027 Skill Exchange session, "3 Ways to Use Coworker", co-presented by Jack Jin and Gary Howell, both AEM Champions at different firms. 60 minutes: 45 of content, 15 of Q&A.

## The idea

Three architecture patterns for Adobe CX Enterprise Coworker across the content supply chain, told as one end-to-end campaign demo:

1. **Out of the box.** Coworker with Workfront, AEM and Brand Intelligence, pure Adobe. Gary leads Workfront.
2. **Inbound.** An external enterprise AI (Copilot, or a Palantir- or Snowflake-style digital twin) orchestrates and calls Coworker as an MCP or A2A endpoint. It borrows Adobe's procedural know-how for the content supply chain while company knowledge stays outside Adobe.
3. **Outbound.** Coworker is the main agent loop and calls external MCP servers we build for just-in-time campaign and brand data.

Jack builds the external MCP servers, mocks and AI pieces. Demos will likely be pre-recorded.

## How the story gets told (Jack, 2026-12-04)

- A Claude Agent SDK app drives the campaign and tells the story as it runs: what the agent is trying to do at this point, and how it is using Coworker at this point.
- Later: a skills library, plugins with MCP connections so Coworker can make outbound calls, and a plugin marketplace, all from this one repo.
- One tiered monorepo for now. Jack: "let's just have a mono repo for now."

## Constraints Jack set

- The repo is public, under Jack's GitHub account. Gary and Jack both work on it.
- Personal accounts only: no employer data, tools or client names.
- Never commit secrets, tokens or sandbox URLs.
- The POC must be easy for other people to run, including on a locked-down work laptop. Jack: "make sure it's easy, right, for other people... to run this POC."
- Jack does every sign-in and handles every token himself. Agents never type passwords or tokens.
- Read-only against Adobe until Jack says otherwise. Jack approved `ask_aep_agent` for the first Coworker run.
- No em dashes in writing.

## Open questions

- Does Adobe support a custom client like ours against Coworker? Their docs say custom agentic harnesses outside the supported AI platforms are not supported, yet our client was not rejected. Ask Adobe before the talk relies on it.
- How does Coworker register external MCP servers for pattern 3, and what auth does it support for them?
- What exactly fails when the claude.ai Coworker connector is used? The error text is not captured yet.
- Which Workfront and Brand Intelligence features can the orgs we use show for pattern 1?
