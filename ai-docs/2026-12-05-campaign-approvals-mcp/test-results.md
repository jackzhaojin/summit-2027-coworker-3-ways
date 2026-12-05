# Test results

Date: 2026-12-05, US Eastern. macOS, Node 22.22.3, wrangler 4.171.0, `@modelcontextprotocol/server` 2.4.0, MCP Inspector 2.18.0, Claude Agent SDK 0.3.337. Server version 0.2.0, Worker version `991f5acb`.

## At a glance

| Check | Result |
|---|---|
| `npm test`: the Worker under `wrangler dev`, every client | 49 of 49 |
| `npm run test:deployed`: the same against `https://campaign-mcp.jackzhaojin.com` | 48 of 48 (stdio is local only) |
| `npm run test:agent`: a Claude agent with the plugin folder loaded | pass: both tools called, the right answer, 4 turns, 10 s, $0.083 notional |
| `claude plugin validate` for the plugin and the marketplace | pass (advice only: no icon, no privacy policy URL) |
| Coworker Chat, server added by hand | right answer; 3 tool calls in the Worker log |
| Coworker Chat, server from the plugin alone | right answer; 2 tool calls in the Worker log |
| `ask_aep_agent` from outside (the story app's probe), 1 conversation, 14.9 s | right answer; 1 tool call in the Worker log |

## What `npm test` covers

| Group | Checks |
|---|---|
| Data | `data/campaigns.json` passes the schema and consistency rules. An edit that marks TS-103 approved while Legal is pending is refused, naming TS-103. |
| HTTP | `/health`; `/` names the endpoint and tools; CORS preflight 204; `GET /mcp` 405; a 2025-era `initialize` negotiates 2025-11-25 with instructions; a non-JSON body 400; `text/plain` 415; an unknown path 404 |
| SDK 1.x client (2025-era handshake, as Coworker) | Two tools with titles, schemas and read-only annotations. Every filter returns the expected ids, computed from the data file. Detail by id and by name in any case. An ambiguous name and an unknown id are tool errors that say what to do. A value outside the schema is refused. The text content mirrors `structuredContent`. |
| SDK 2.x client, default | the same, negotiated 2025-11-25 |
| SDK 2.x client pinned to 2026-07-28 | the same, negotiated 2026-07-28 |
| MCP Inspector CLI 2.18.0 | `tools/list`, and `tools/call get_campaign_approval` (TS-105 not ready, blocker owner Chris Tan) |
| stdio | the same server over stdio: 2 tools, TS-102 approved |

## Coworker, live (trial org, Jack's user)

| Step | What happened |
|---|---|
| Add the marketplace `jackzhaojin/summit-2027-coworker-3-ways` on `main` | Ready, but 0 plugins |
| After `displayName` and a top-level `description` and `version` (commit `371c0ac`) | 1 plugin available; installed with 1 skill |
| Plugin 0.1.0 (Claude Code `.mcp.json`) and 0.1.1 (server inline in `plugin.json`) | the skill only, no integration, no request to the server |
| Server added by hand under Integrations, then Test | 2 tools listed; `initialize`, `notifications/initialized`, `tools/list` from `CXCoworker/1.0`, protocol 2025-11-25 |
| Chat 1 (hand-added server) | `list_campaign_approvals` with `search`, `list_campaign_approvals` with `readyToLaunch: true`, `get_campaign_approval` TS-103. Answer: TS-102 and TS-108 ready; TS-103 waits on Legal, blocker LGL-4417, owner Product team, since 2026-12-03. |
| Plugin 0.2.0 (both `.mcp.json` shapes; commit `83ad5c8`), hand-added server removed, Sync, Update | the plugin page lists the skill and the integration at `campaign-mcp.jackzhaojin.com` |
| Chat 2 (plugin's server alone) | `list_campaign_approvals` with `channel: email` and the Q1 2027 window, `get_campaign_approval` TS-105. Answer: the four email campaigns, only TS-108 ready; TS-105 needs the fr-CA email from Chris Tan, open since 2026-12-01. |
| `ask_aep_agent`: "Which Trail Season campaigns are approved and ready to launch right now?" | `list_campaign_approvals` with `readyToLaunch: true`. Answer: TS-102 and TS-108, with the as-of time. |

Every answer used details that exist only in the data file. No plan or change was offered or approved.

## Other traffic the Worker saw

- **An MCP crawler** probed with the 2026-07-28 protocol (`server/discover`, answered 200).
- **Scanners** asked for `/.env`, `/.git/HEAD`, `/terraform.tfstate` and similar within minutes of each hostname's certificate. They got the JSON 404.

## Not tested

- **Windows.** The test spawns processes the Windows way there (`npx.cmd`, `taskkill`), but it has not been run on Windows.
- **The Claude Code marketplace install commands** (`claude plugin marketplace add`, `claude plugin install`). They change Jack's Claude Code settings. The agent test loads the plugin folder instead.
- **An org-scope install in Coworker,** and any user but Jack.
- **Authentication** of any kind.
