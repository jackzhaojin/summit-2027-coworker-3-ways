# Decisions

Each decision, why, and who made it. Dates are 2026-12-05, US Eastern.

## The server

- **Official MCP TypeScript SDK v2** (`@modelcontextprotocol/server` 2.4.0). Jack asked for "the latest" and "the most popular" library. The SDK's README calls v2 the current stable line and v1 the maintenance line. v2 has a web-standard handler for Workers that also serves 2025-era clients. Claude decided, after checking with the advisor.
- **Stateless Streamable HTTP on one endpoint, `/mcp`.** Each request gets a fresh server instance, so there is no session state to keep on a Worker. `GET` and `DELETE` answer 405. Claude decided.
- **Two read-only tools, list and detail.** They are annotated read-only, idempotent, not destructive and closed-world, with output schemas and `structuredContent`. Jack picked list and detail; Claude decided the filters and fields.
- **The data is one JSON file, checked against a schema and consistency rules when it loads.** "Easily changeable by AI or human" also means a bad edit has to fail loudly instead of serving odd data. Claude decided.
- **No auth.** Jack: "No auth (Recommended)". The data is made up and read-only.
- **Trail Season data, with the story app's spring re-engagement campaign at its center.** The two patterns tell one story. Jack picked the brand; Claude wrote the campaigns.

## Hosting

- **A Cloudflare Worker, no containers.** Jack: "cloudflare workers for sure ... i would prefer not to use containers unless we need to." A stateless server needs none.
- **A purpose-named hostname, `campaign-mcp.jackzhaojin.com`.** Jack asked for a domain, then for it not to be the generic `mcp.`. Later servers follow `<purpose>-mcp.jackzhaojin.com`. Jack decided the rule; Claude picked the name.
- **Host and Origin checks on `/mcp` (server 0.3.0).**
  - The MCP spec asks a Streamable HTTP server to check Origin, and the SDK's web-standard handler leaves that to the app.
  - The Worker allows its own hostname (from `wrangler.jsonc`) and localhost. Any other origin gets 403.
  - Coworker's requests carry no Origin header, according to the Worker log, so it is not affected. A chat after the deploy confirmed this.
  - Claude decided, after the conformance suite pointed at it.
- **One JSON log line per MCP request.** It records the method, tool, arguments, protocol, user agent and network name, and no IP address. It is how Coworker's calls were proven. Claude decided.

## The plugin and marketplace

- **This repo is the marketplace** (`.claude-plugin/marketplace.json`, name `coworker-3-ways`), and Coworker reads it from `main`. Jack: "my github needs to be able to have skills and mcp as part of the plugin."
- **One `.mcp.json` with both hosts' shapes.** Coworker reads `mcp_servers.servers[]`; Claude Code reads `mcpServers`. Two shapes of Claude Code's format failed in Coworker before this one worked. Claude decided, from a public Coworker marketplace and from what Coworker did.
- **The skill tells the agent when and how, and holds no data.** So a correct answer proves a fetch. The advisor asked for this.
- **Installed for Jack's user (Personal), in the trial org only.** Jack asked for the marketplace to be added through his Chrome. A personal install changes nothing for anyone else. Claude decided the scope.
- **The hand-added integration was removed** once the plugin brought the server itself, so the test shows the plugin route alone. Claude decided.

## Testing

- **Integration tests only.** Jack: "unit testing is a waste of time, but integration testing ... is well worth maintaining."
- **Two protocol generations.** Each check runs with a 2025-era client, which is what Coworker speaks, and with a 2026-07-28 client. Claude decided after seeing the 2.x client default to the old handshake.
- **The agent test uses the Agent SDK on the `setup-token` token, not `claude -p`.** Claude Code's stored login had expired in this shell, and agents never type credentials. Claude decided.
- **One `ask_aep_agent` question, read-only, pinned to the trial org.** It covers the same ground as Jack's earlier go-ahead for live Coworker calls in tests. Claude decided.
- **Expected values come from the data file, and no check names a campaign.**
  - The first tests pinned facts about five campaigns. A data edit as likely as a stage being approved would have failed `npm test` and blocked `npm run deploy`.
  - The tests now work out what to expect from the data, restating the tools' rules apart from the server's code.
  - Claude decided, after the advisor's review.
- **The official MCP conformance suite runs in `npm test`.**
  - It is the standard harness for a server, so "working to standards" is measured with it.
  - The scenarios this server cannot pass are listed in the test with a reason each. A new failure, or a listed scenario that starts to pass, fails the run.
  - The test pins the latest stable version, 0.1.16. The 2026-07-28 requirements were checked once with 0.2.0-alpha.12.
  - Claude decided, after the advisor asked what "to standards" had been tested with.
- **A real data edit, kept: TS-111.** One more made-up campaign proves the loop a person or an agent would use: edit the file, `npm test`, `npm run deploy`, ask Coworker. Claude decided.
