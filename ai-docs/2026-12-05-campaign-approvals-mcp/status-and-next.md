# Status and what is next

Date: 2026-12-05, about 14:50 US Eastern. Update this file, or start a new dated folder, at the end of each working session. The story app's status is in `../2026-12-04-coworker-orchestrator/status-and-next.md`.

## Done and verified

| What | Evidence |
|---|---|
| A remote MCP server for campaign approval status: official TypeScript SDK v2, two read-only tools, made-up Trail Season data in a schema-checked JSON file | `mcp-servers/campaign-approvals/`; `npm test` 55 of 55 |
| Deployed on Cloudflare Workers at `https://campaign-mcp.jackzhaojin.com/mcp`, no containers | `npm run test:deployed` 54 of 54; Worker version `ea9890dc` |
| Serves both protocol generations: 2025-era clients (Coworker, 2025-11-25) and 2026-07-28 clients | the 1.x, 2.x and pinned 2.x clients in `npm test`; Coworker's calls in the Worker log |
| Passes the official MCP Inspector CLI and, deployed, every scenario of the official MCP conformance suite that applies to it | `npm test` and `npm run test:deployed`; `test-results.md`, "Conformance" |
| `/mcp` refuses a browser page from another origin (DNS rebinding protection, server 0.3.0), and Coworker is not affected | the `http:` origin check; Coworker Chat 4 in `test-results.md` |
| This repo is a plugin marketplace, and its plugin brings a skill and the MCP server into Coworker | Coworker's plugin page lists both; `claude plugin validate` passes |
| Coworker fetches campaign approval status by itself, from chat and through `ask_aep_agent` | `test-results.md`, "Coworker, live"; tool calls from `CXCoworker/1.0` in the Worker log |
| A Claude agent uses the same plugin | `npm run test:agent` |
| The tests follow the data: no check names a campaign. A server bug put in on purpose fails them, and a realistic data edit passes them. | `test-results.md`, "Do the tests follow the data" |
| A data edit reaches Coworker with `npm run deploy` alone: TS-111 was added, deployed, and asked about in a new chat, with no Sync or plugin update | `test-results.md`, Chat 3; the Worker log |
| Dated write-up for people | `docs/2026-12-05-coworker-calls-our-mcp-server.md` |

## Live state (what exists outside the repo)

- **Cloudflare:**
  - Worker `campaign-approvals-mcp` on the custom domain `campaign-mcp.jackzhaojin.com`, with workers.dev and preview URLs off. Current version `ea9890dc` (server 0.3.0), serving 11 campaigns.
  - `mcp.jackzhaojin.com` existed from 13:36 to 13:48 ET and is deleted.
  - The changes are logged in Jack's private configs repo.
- **Coworker, trial org, Jack's user:**
  - the personal marketplace `coworker-3-ways` (this repo, `main`);
  - the plugin `campaign-approvals` 0.2.0, installed;
  - the hand-added integration, removed.
- **Coworker conversations:** five new ones (four chats and one `ask_aep_agent`), all read-only. Later on 2026-12-05 (v0.2.0): one more chat (21:34 ET) with the call board live on the Worker's log, and two story app runs (18:40 and 21:35 ET) whose `ask_aep_agent` calls also reached our server. See `../2026-12-05-v0.2-adobe-look-and-digital-twin/test-results.md`.

## Done, not verified

- Windows.
- The Claude Code marketplace install commands, not run, because they change Jack's settings.
- Whether Coworker needs `displayName` and the marketplace's top-level `description` and `version`. The plugin appeared after those were added and the marketplace's first Sync.

## Waiting on a person

- **Jack:** decide whether the marketplace should also be added at org scope, which needs admin rights in Coworker. Today it is installed for his user only.
- **Jack and Gary:** the storyline. The made-up campaigns can change to match it: edit `data/campaigns.json`, then `npm test` and `npm run deploy`.

## Next pieces

1. **Authentication** for a server with real data. Coworker's integration settings offer auth types and headers, and plugins can reference Coworker Secrets, as a public Coworker marketplace does. Start with a shared token in a header from Coworker Secrets; OAuth would follow if Coworker supports it.
2. **A brand data server** under the same pattern at its own hostname. Then a plugin per server, or one plugin with both.
3. **A demo script** for pattern 3 in `patterns/3-outbound/`, with `npm run tail` on screen so the audience sees Coworker call the server.
4. **Maybe:** an animated GIF of this sequence for the write-up, like the pattern 2 one.

## For the next agent

- **Reading order.** The root `CLAUDE.md`, then this folder: `initial-intent.md`, `prompt-log-0-build.md`, `prompt-log-1-review-and-data-edit.md`, `decisions.md`, `test-results.md`, this file.
- **Before you push a server change.** Run `npm test`, then `npm run deploy` (which runs the tests again), then `npm run test:deployed`.
- **Writing a test.** Compute what to expect from `data/campaigns.json`. Never name a campaign in a check, or a data edit will block the deploy.
- **Before you push a plugin change.** Bump its version and run `claude plugin validate`. In Coworker, Sync the marketplace and Update the plugin.
- **Watching Coworker.** `npm run tail` shows Coworker's calls live.
