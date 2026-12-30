# Adobe Summit 2027 Skill Exchange: 3 Ways to Use Coworker

Code, demos and references for a 60-minute Adobe Summit 2027 Skill Exchange session (45 minutes of content, 15 of Q&A) by Jack Jin and Gary Howell, both AEM Champions.

The session shows three architecture patterns for Adobe CX Enterprise Coworker across the content supply chain, told as one end-to-end campaign demo.

## The three patterns

| # | Pattern | What it shows | Home |
|---|---|---|---|
| 1 | **Out of the box** | Coworker with Workfront, AEM and Brand Intelligence, pure Adobe. Gary leads the Workfront part. | [patterns/1-out-of-the-box](patterns/1-out-of-the-box/) |
| 2 | **Inbound** | An external enterprise AI (Copilot, or a Palantir- or Snowflake-style digital twin) orchestrates the work and calls Coworker as an MCP or A2A endpoint. It borrows Adobe's procedural know-how for the content supply chain while company knowledge stays outside Adobe. | [patterns/2-inbound](patterns/2-inbound/) |
| 3 | **Outbound** | Coworker is the main agent loop and calls external MCP servers we build for just-in-time campaign and brand data. | [patterns/3-outbound](patterns/3-outbound/) |

Jack builds the external MCP servers, mocks and AI pieces. Demos will likely be pre-recorded.

## How the demo is told

One campaign runs end to end. A Claude Agent SDK app drives each step and tells the story as it goes: what the agent is trying to do at that moment, and how it is using Coworker to do it. Later pieces add a skills library, plugins with MCP connections (so Coworker can call out), and a plugin marketplace, all from this repo.

## Status: v0.3.0 (2026-12-30)

**What works today, and what does not:** [docs/2026-12-30-what-works-today.md](docs/2026-12-30-what-works-today.md). **The talk's plan:** [run of show](docs/2026-12-30-run-of-show.md), with a script for demo [1](patterns/1-out-of-the-box/demo-script.md), [2](patterns/2-inbound/demo-script.md) and [3](patterns/3-outbound/demo-script.md).

**v0.1:** two of the three patterns work live in a trial org. Pattern 2 (inbound): an outside agent calls Coworker. Pattern 3 (outbound): Coworker calls an MCP server we built. Pattern 1 (out of the box) needs nothing built: it is Coworker as Adobe ships it, set up by configuration. Its setup write-up is still to come.

**v0.1.1:** adds a call board that shows Coworker's requests reaching our MCP server as they arrive, and the working notes for a first draft of a project film. The film itself is not in git and is not published.

**v0.2.0:** a stage look for the talk. One Adobe-inspired dark theme and a shared stage frame ([packages/theme](packages/theme/)). Pattern 2 becomes a **digital twin** that uses Coworker: a made-up firm's memory drawn on a full-screen stage, lit by a real run, and the same conversation pulled up in Coworker afterwards. The pattern 3 call board is rebuilt on the same frame, and the console pages follow. Both patterns ran live on it, read only. See [docs/2026-12-05-the-digital-twin-and-the-call-board.md](docs/2026-12-05-the-digital-twin-and-the-call-board.md).

**v0.3.0:** all three patterns checked live again. Pattern 2 gets a second way in: **ChatGPT** uses Coworker through Adobe's own plugin, and the question reaches our server. Pattern 3 gets a second step: a **legal review agent** that Coworker asks for a judgement, live. Pattern 1 gets its first tested steps: Coworker checks an email and a whole page against the brand, then plans the fixes and waits for approval. The apps move to Adobe's renamed tool, `ask_coworker`.

Versions are git tags.

| Piece | State |
|---|---|
| [CX Coworker / AEM MCP from the Claude Agent SDK](references/poc/claude/cx-coworker-agent-sdk-poc/) | **Working POC.** The Agent SDK runs on a Claude subscription token, signs in to Adobe's AEM and Coworker MCP servers with its own OAuth client, lists their tools, makes read-only calls, and got an answer from Coworker's main tool (then `ask_aep_agent`, now `ask_coworker`). First proof for pattern 2. |
| [Story app: coworker-orchestrator](apps/coworker-orchestrator/) | **Working.** A Claude Agent SDK agent owns a work item and uses Coworker as its coworker. Since v0.2.0, any run plays full screen on the digital twin stage. A live dashboard shows who holds the work, what the agent is doing, what Coworker returns, what it learned, and a full trace, with replay and presenter mode. Runs end to end against a mock Coworker, and live: Coworker's questions and plans reach a person, and one approved change was attempted in AEM Assets (AEM rejected the call, so nothing changed). |
| [Campaign approvals MCP server](mcp-servers/campaign-approvals/) and its [plugin](plugins/campaign-approvals/) | **Working, live with Coworker.** A remote MCP server on Cloudflare Workers (official TypeScript SDK v2) serves made-up campaign approval status. This repo is a plugin marketplace: Coworker installs the plugin from GitHub, gets its skill and its MCP server, and fetches the status itself. First proof for pattern 3. |
| [Legal review MCP server](mcp-servers/legal-review/) and its [plugin](plugins/legal-review/) | **Working, live with Coworker.** An agent behind one MCP tool: it reads a made-up company's policies, judges marketing copy and suggests a rewrite, on free models. Code checks every finding and marks made-up dates and numbers. |
| [Call board: approvals-board](apps/approvals-board/) | **Working.** A local page that shows each MCP request reaching the campaign approvals server as it arrives: who sent it, what it asked for, and the campaign data behind the answer. Live from the Worker's log, or a replay of a saved session. |
| More MCP servers, skills and plugins | Planned. Each has a home below with a README. |

See it without running anything:

- [docs/2026-12-05-coworker-over-mcp.md](docs/2026-12-05-coworker-over-mcp.md): an AI agent asks Coworker to change AEM over MCP (pattern 2), as an animation, with every use case tried so far.
- [docs/2026-12-05-coworker-calls-our-mcp-server.md](docs/2026-12-05-coworker-calls-our-mcp-server.md): Coworker fetches campaign approval status from our MCP server (pattern 3).
- [docs/2026-12-05-the-digital-twin-and-the-call-board.md](docs/2026-12-05-the-digital-twin-and-the-call-board.md): v0.2.0, both patterns on the stage, live, with captures of Coworker's own chat.

Where things stand and what is next: [v0.3.0](ai-docs/2026-12-30-v0.3-chatgpt-and-legal-agent/status-and-next.md), [v0.2.0](ai-docs/2026-12-05-v0.2-adobe-look-and-digital-twin/status-and-next.md), [pattern 3](ai-docs/2026-12-05-campaign-approvals-mcp/status-and-next.md) and [pattern 2](ai-docs/2026-12-04-coworker-orchestrator/status-and-next.md).

## Layout

The repo is one monorepo in tiers. Proofs answer "does this hop work?", building blocks are the reusable pieces, and patterns tie the pieces into the story.

```
patterns/       one folder per pattern: story beats, demo script, which pieces it uses
apps/           runnable programs, starting with the Claude Agent SDK story app
mcp-servers/    MCP servers we build for Coworker to call (pattern 3) and mocks for recorded demos
skills/         agent skills for working with Coworker and the content supply chain
plugins/        Claude Code plugins that bundle skills and MCP connections
references/     proofs of concept and evidence; not product code
ai-docs/        dated working notes for agents and people: intent, prompt logs, decisions, status
docs/           talk material: outline, abstract, demo scripts
```

The plugin marketplace manifest (`.claude-plugin/marketplace.json`) is added at the root together with the first plugin. Each app, server and POC has its own `package.json`, `README.md` and `.env.example`. Root npm workspaces come once two of them share code.

## Run the story app

Node 22. Recorded runs replay with no tokens; your own Claude token from `claude setup-token` starts new runs against a mock Coworker; `npm run adobe:login` adds live Coworker.

```bash
cd apps/coworker-orchestrator
```

```bash
npm ci
```

```bash
npm start
```

Then open http://127.0.0.1:4280. The [app README](apps/coworker-orchestrator/README.md) has the details.

## Run the POC

You need Node 22, a Claude subscription that can run `claude setup-token`, and your own Adobe ID with AEM as a Cloud Service and/or CX Coworker access. It runs on macOS; Windows and Linux are written for but not tested yet.

```bash
cd references/poc/claude/cx-coworker-agent-sdk-poc
```

```bash
npm ci
```

```bash
npm run setup
```

`setup` creates a gitignored `.env` and lists what is missing. Put your token from `claude setup-token` in `.env` yourself, then run `npm run hello`, `npm run adobe:login` and `npm run agent`. The [POC README](references/poc/claude/cx-coworker-agent-sdk-poc/README.md) has every step, the options and the results.

## Ground rules

The full working agreement is in [CLAUDE.md](CLAUDE.md) (also `AGENTS.md`). The short version:

- This repo is public. Use personal accounts and trial or sandbox orgs only. No employer or client data, tools or names.
- Never commit secrets or run data: tokens, keys, `.env` files, OAuth caches, org or user ids, sandbox or author URLs.
- Calls into Adobe are read-only by default. A tool that writes, or starts work in Adobe (like `ask_coworker`), runs only when named for that run.
- Everyone signs in and handles their own tokens. Agents never type passwords or tokens.

## License

[Apache 2.0](LICENSE)
