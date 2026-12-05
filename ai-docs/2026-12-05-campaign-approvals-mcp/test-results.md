# Test results

Date: 2026-12-05, US Eastern. macOS, Node 22.22.3, wrangler 4.171.0, `@modelcontextprotocol/server` 2.4.0, MCP Inspector 2.18.0, Claude Agent SDK 0.3.337. Server version 0.2.0 throughout.

The Worker versions that day, from `wrangler deployments list`:

| Version | Deployed (ET) | What changed |
|---|---|---|
| `2468fb18` | 13:36:54 | first deploy, at `mcp.jackzhaojin.com` |
| `5259350b` | 13:48:17 | moved to `campaign-mcp.jackzhaojin.com` |
| `991f5acb` | 13:57:53 | server version 0.2.0 |
| `7ff49aeb` | 14:16:04 | campaign TS-111 added to the data (current) |

## At a glance

| Check | Worker | Result |
|---|---|---|
| `npm test`: the Worker under `wrangler dev`, every client, 11 campaigns | local | 53 of 53 (49 of 49 before the tests were reworked) |
| `npm run test:deployed`: the same against `https://campaign-mcp.jackzhaojin.com` | `7ff49aeb` | 52 of 52 (stdio is local only); 48 of 48 earlier, on `991f5acb` |
| `npm run test:agent`: a Claude agent with the plugin folder loaded | `7ff49aeb` | pass: both tools called, the right answer, 4 turns, 7 s, $0.019 notional. A run before the rework also passed (10 s, $0.083). |
| `claude plugin validate` for the plugin and the marketplace | | pass (advice only: no icon, no privacy policy URL) |
| Coworker Chat 1, server added by hand | `2468fb18` | right answer; 3 tool calls in the Worker log |
| Coworker Chat 2, server from the plugin alone | `5259350b` | right answer; 2 tool calls in the Worker log |
| `ask_aep_agent` from outside (the story app's probe), 1 conversation, 14.9 s | `5259350b` | right answer; 1 tool call in the Worker log |
| Coworker Chat 3, about the campaign deployed at 14:16 | `7ff49aeb` | right answer; 2 tool calls in the Worker log |

## What `npm test` covers

| Group | Checks |
|---|---|
| Data | `data/campaigns.json` passes the schema and consistency rules. An edit that marks the first campaign approved while one of its stages is pending is refused with a reason that names it, and so is a copied campaign that keeps its id. |
| HTTP | `/health`; `/` names the endpoint and tools; CORS preflight 204; `GET /mcp` 405; a 2025-era `initialize` negotiates 2025-11-25 with instructions; a non-JSON body 400; `text/plain` 415; an unknown path 404 |
| SDK 1.x client (2025-era handshake, as Coworker) | Two tools with titles, schemas and read-only annotations. Every filter (status, market, ready and not ready, channel with a launch window, search in any case, limit) returns the expected ids and totals. Each summary in the list and every campaign's detail match the data file, with the current stage, readiness and who it waits on worked out from the rules. Detail by exact name in any case, also when another name contains it. Words several names share, and an unknown id, are tool errors that say what to do. A value outside the schema is refused. The text content mirrors `structuredContent`. |
| SDK 2.x client, default | the same, negotiated 2025-11-25 |
| SDK 2.x client pinned to 2026-07-28 | the same, negotiated 2026-07-28 |
| MCP Inspector CLI 2.18.0 | `tools/list`, and `tools/call get_campaign_approval` for a campaign that is approved but not ready (today TS-105), against the data file |
| stdio | the same server over stdio: 2 tools, and the first campaign's status |

Every expected value is computed from the data file, and no check names a campaign. The rules (ready to launch, current stage, who a campaign waits on, what search matches) are restated in the test, apart from `src/data.ts`, so the server is not graded against its own code.

## Do the tests follow the data, and do they catch a bug?

| Change | `npm test` |
|---|---|
| A bug put in on purpose, then reverted: readiness ignores blockers and assets | 43 of 53. 10 checks failed, with every client and the Inspector, each naming TS-105. |
| A temporary data edit, then reverted: Legal approves TS-103, Final sign-off becomes pending, the blocker is cleared | 53 of 53. The expected values followed the data: TS-103 then waits on Elena Rossi. |
| A data edit, kept: TS-111 Trailhead Check-in Rewards added | 53 of 53. Then `npm run deploy` (Worker `7ff49aeb`), `npm run test:deployed` 52 of 52, `/health` 11 campaigns. |

## Coworker, live (trial org, Jack's user)

| Step | What happened |
|---|---|
| Add the marketplace `jackzhaojin/summit-2027-coworker-3-ways` on `main` | Ready, but 0 plugins |
| After `displayName` and a top-level `description` and `version` (commit `371c0ac`), then the marketplace's first Sync | 1 plugin available; installed with 1 skill. Not tested: whether the new fields or the Sync alone did it. |
| Plugin 0.1.0 (Claude Code `.mcp.json`) and 0.1.1 (server inline in `plugin.json`) | the skill only, no integration, no request to the server |
| Server added by hand under Integrations (Worker `2468fb18`, at `mcp.jackzhaojin.com`), then Test | 2 tools listed; `initialize`, `notifications/initialized`, `tools/list` from `CXCoworker/1.0`, protocol 2025-11-25 |
| Chat 1 (hand-added server, 13:46 ET) | `list_campaign_approvals` with `search`, `list_campaign_approvals` with `readyToLaunch: true`, `get_campaign_approval` TS-103. Answer: TS-102 and TS-108 ready; TS-103 waits on Legal, blocker LGL-4417, owner Product team, since 2026-12-03. |
| Plugin 0.2.0 (both `.mcp.json` shapes; commit `83ad5c8`), hand-added server removed, Sync, Update | the plugin page lists the skill and the integration at `campaign-mcp.jackzhaojin.com` |
| Chat 2 (plugin's server alone, 13:50 ET, Worker `5259350b`) | `list_campaign_approvals` with `channel: email` and the Q1 2027 window, `get_campaign_approval` TS-105. Answer: the four email campaigns, only TS-108 ready; TS-105 needs the fr-CA email from Chris Tan, open since 2026-12-01. |
| `ask_aep_agent` (13:56 ET, Worker `5259350b`): "Which Trail Season campaigns are approved and ready to launch right now?" | `list_campaign_approvals` with `readyToLaunch: true`. Answer: TS-102 and TS-108, with the as-of time. |
| Chat 3 (14:16 ET, Worker `7ff49aeb`), a minute after the deploy, with no Sync or Update: "What's the latest on the Trail Season campaign called Trailhead Check-in Rewards? Who is it waiting on, and is anything blocking it?" | `list_campaign_approvals` with `search: "Trailhead Check-in Rewards"`, then `get_campaign_approval` TS-111. Answer: in review, waiting on Priya Natarajan for Brand; blocker PRIV-2208, the privacy review of the app's location prompt, owned by Sam Whitfield since 2026-12-05; the launch email in review and the points terms in draft. |

Every answer used details that exist only in the data file. No plan or change was offered or approved.

## Other traffic the Worker saw

- **An MCP crawler** probed with the 2026-07-28 protocol (`server/discover`, answered 200).
- **Scanners** asked for `/.env`, `/.git/HEAD`, `/terraform.tfstate` and similar within minutes of each hostname's certificate. They got the JSON 404.

## Not tested

- **Windows.** The test spawns processes the Windows way there (`npx.cmd`, `taskkill`), but it has not been run on Windows.
- **The Claude Code marketplace install commands** (`claude plugin marketplace add`, `claude plugin install`). They change Jack's Claude Code settings. The agent test loads the plugin folder instead.
- **An org-scope install in Coworker,** and any user but Jack.
- **Whether Coworker needs `displayName` and the marketplace's top-level `description` and `version`.** The plugin appeared after they were added and the marketplace's first Sync.
- **Authentication** of any kind.
