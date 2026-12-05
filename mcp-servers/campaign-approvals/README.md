# campaign-approvals MCP server

A remote MCP server that answers "where does each campaign stand in approval?" for the made-up Trail Season brand. It is pattern 3 of the talk (outbound): Coworker fetches the campaign approval status itself, instead of someone pasting it in. Its plugin, [plugins/campaign-approvals](../../plugins/campaign-approvals/), bundles a skill with this server, and Coworker installs both from this repo's plugin marketplace.

- **Endpoint:** `https://campaign-mcp.jackzhaojin.com/mcp` (Streamable HTTP, stateless). `/` describes the server; `/health` answers for checks.
- **Hosting:** a Cloudflare Worker, `campaign-approvals-mcp`, on Jack's account. No containers and no storage: the data is bundled with the code.
- **Auth:** none. The data is made up and both tools only read. A real approvals system would need sign-in; see [What is next](#what-is-next).
- **SDK:** the official MCP TypeScript SDK v2 (`@modelcontextprotocol/server` 2.4.0), the current stable line for the 2026-07-28 spec. The 1.x package is the maintenance line. One server serves both 2025-era clients (Coworker spoke 2025-11-25) and 2026-07-28 clients.

## Tools

| Tool | What it returns |
|---|---|
| `list_campaign_approvals` | One summary per campaign, most recently updated first: status, current review stage, who it waits on, whether it is ready to launch, launch date, channels, markets, owner, open blockers. Filters: `status`, `readyToLaunch`, `channel`, `market`, `launchFrom`, `launchTo`, `search`, `limit`. |
| `get_campaign_approval` | One campaign's full record, by id (`TS-103`) or name: every approval stage with approver, decision, date and comment, the assets and their review status, open blockers, and history. An unknown or ambiguous name is a tool error that says what to do next. |

Both tools declare `outputSchema` and return `structuredContent` plus the same JSON as text. Both are annotated read-only, idempotent, not destructive and closed-world.

## Run it

Node 22 (`.nvmrc`), then:

```bash
npm ci
```

```bash
npm run dev
```

`npm run dev` serves the Worker locally with `wrangler dev` (Cloudflare's own runtime) at `http://localhost:8788/mcp`. For a local client that starts servers as a command, use stdio instead: `npx tsx src/stdio.ts`.

To try it by hand, the official MCP Inspector works against either address:

```bash
npx @modelcontextprotocol/inspector --cli https://campaign-mcp.jackzhaojin.com/mcp --transport http --method tools/list
```

## Change the data

The data is [data/campaigns.json](data/campaigns.json): one object per campaign. A person or an agent can add or edit campaigns there.

1. Edit the file. Keep a campaign's `status` consistent with its approval stages; the schema in [src/data.ts](src/data.ts) explains the rules and refuses an edit that breaks them (for example `approved` while a stage is still `pending`).
2. Run `npm test`. It checks the file and runs every client against it. The tests work out what to expect from the file, so they need no change.
3. Run `npm run deploy` to publish.

A push to `main` updates the plugin and skill that Coworker reads, but **not** the server's data: the Worker serves the copy bundled at its last deploy. So data changes need step 3.

## Tests

The tests are integration tests: the real server, driven by real MCP clients over real transports. There are no unit tests.

| Command | What it does |
|---|---|
| `npm test` | Starts the Worker under `wrangler dev`, then runs 55 checks: the data file and its edit guards; the HTTP surface (CORS preflight, `GET /mcp` 405, a 2025-era `initialize`, an Origin from another site refused with 403, bad JSON, wrong content type, 404); the full tool checks with the SDK's 1.x client, its 2.x client, and its 2.x client pinned to the 2026-07-28 protocol, among them every campaign's detail against the data file; the MCP Inspector CLI; the official MCP conformance suite, with the scenarios this server cannot pass listed as expected failures; and stdio. Every expected value is computed from the data file and no check names a campaign, so editing the data does not break the tests. |
| `npm run test:deployed` | The same checks against the deployed Worker (54: stdio is local only). Set `CAMPAIGN_MCP_BASE` to test another deployment. |
| `npm run test:agent` | A real Claude agent (Claude Agent SDK) loads the plugin folder, its skill and its MCP server, asks which campaigns are ready, and about one campaign that is approved but not ready (or, if none is, one in review), both picked from the data file. It must call both tools and answer with facts that exist only in the data. Needs `CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token` in this folder's `.env` (or `TOKEN_ENV_FILE` pointing at another `.env`); see [.env.example](.env.example). |
| `npm run deploy` | Typecheck, `npm test`, then `wrangler deploy`. |
| `npm run tail` | Streams the live Worker's log: one line per MCP request with the method, the tool and its arguments, the protocol version and the client's user agent (no IP addresses). Run it while Coworker answers to see it call the server. |

Results so far are in [ai-docs/2026-12-05-campaign-approvals-mcp/test-results.md](../../ai-docs/2026-12-05-campaign-approvals-mcp/test-results.md).

## What it proved (2026-12-05)

- Coworker Chat, with the plugin installed from this repo, called `list_campaign_approvals` and `get_campaign_approval` on its own and answered with facts that exist only in the data file (a legal ticket number, a localization owner). The Worker log shows the calls from `CXCoworker/1.0` on protocol 2025-11-25.
- The same happened through Coworker's MCP tool, `ask_aep_agent`, called from outside: a Coworker conversation started over MCP also uses the plugin's server.
- A Claude agent used the same plugin through Claude Code's plugin loader.
- Against the deployed server, every scenario of the official MCP conformance suite (0.1.16) that applies passes. The others need test fixtures the server does not have, sessions, or a localhost URL. One local run of the suite's alpha against the 2026-07-28 requirements failed only on fixtures, on methods the server does not offer, and on the localhost DNS rebinding probe. See [test-results.md](../../ai-docs/2026-12-05-campaign-approvals-mcp/test-results.md#conformance).
- A data edit reached Coworker with `npm run deploy` alone: a campaign added to the data file was in Coworker's next answer, with no Sync and no plugin update.
- Coworker reads a plugin's MCP servers from `.mcp.json` in its own shape, not Claude Code's. The plugin's README explains the file that serves both.

## Notes

- `/mcp` checks Host and Origin with the SDK's `hostHeaderValidationResponse` and `originValidationResponse`. Its own hostname (`MCP_HOSTNAME` in `wrangler.jsonc`) and localhost pass, and a browser page from any other origin gets 403. Requests with no Origin header, like Coworker's, are not affected. Under `wrangler dev`, the Worker is handed the route's hostname in Host.
- The Worker logs one JSON line per MCP request and nothing else. Within minutes of the hostname going live, scanners started asking for `/.env`, `/.git/HEAD` and the like; they get the JSON 404. There is nothing secret on this Worker.
- Code must run on macOS and Windows: the tests start `wrangler` and the Inspector without a shell on macOS and Linux, and through `npx.cmd` and `taskkill` on Windows (not tried on Windows).
- The Cloudflare change history is in Jack's private configs repo, not here.

## What is next

- Sign-in for a server with real data: Coworker's integration settings offer authentication and custom headers, and plugins can reference values from Coworker's Secrets (seen in another public Coworker marketplace, not tried here).
- A brand data server under the same pattern, at its own `<purpose>-mcp.jackzhaojin.com` hostname.
