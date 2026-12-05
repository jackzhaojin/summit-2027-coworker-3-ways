# Prompt log 0: building the campaign approvals MCP server and getting Coworker to use it

Date: 2026-12-05, about 13:00 to 14:30 US Eastern. Jack's words are quoted where they set direction; the asks themselves are in `initial-intent.md`.

## 1. Looking before building

- **The SDK.** The official TypeScript SDK's own README calls v1 (`@modelcontextprotocol/sdk` 1.32.2) the maintenance line. It calls v2 (`@modelcontextprotocol/server` and `client`, 2.4.0) the current stable line for the 2026-07-28 spec. v2 has a web-standard handler for Workers, `createMcpHandler`, that also serves 2025-era clients statelessly.
- **Coworker's documentation.** Adobe's Experience League pages describe plugins (skills plus MCP servers), marketplaces and integrations, but not the file formats.
- **A community example.** A community Coworker marketplace on GitHub uses the Claude Code plugin layout.
- **Coworker itself, in Jack's Chrome, read-only.**
  - Customizations has Skills, Integrations, Marketplaces, Plugins and Memory tabs.
  - A marketplace is added from a GitHub `org/repo`, with an optional branch and subdirectory.
  - Installed plugins bring their MCP servers in as HTTP integrations.
  - A server can also be added by hand with a URL, SSE or HTTP, a timeout, authentication and headers.

The advisor reviewed the plan and moved the riskiest step first: whether Coworker would install from this repo and call the server. That meant a thin slice end to end before any tests, proof by the Worker's own log, and a stop rule of about three variants.

## 2. A thin slice, deployed

- **The server.** Two tools over ten made-up campaigns, with a schema check on the data. `wrangler dev` answered a 2025-06-18 `initialize`, `tools/list` and a call.
- **Deployed.** Deployed to Cloudflare on `mcp.jackzhaojin.com` (Jack: "map an mcp domain to it"). HTTPS answered at once.
- **Pushed.** The plugin (a skill plus the server connection) and `.claude-plugin/marketplace.json` went to `main`. `claude plugin validate` passed.

## 3. Coworker, in four tries

1. **The marketplace.** Added under Personal as `coworker-3-ways`. It was "Ready" but listed **0 plugins**. After adding `displayName` to the plugin entry and to `plugin.json`, and a top-level `description` and `version` to `marketplace.json`, a Sync listed the plugin. It was the marketplace's first Sync, so whether the new fields were needed was not tested.
2. **Installed: skill only.** The plugin page showed the skill but no integration. Adobe Target's plugin page, for comparison, lists its server under Integrations. The Worker log had no `/mcp` request at all. Declaring the server inline in `plugin.json` (0.1.1) changed nothing.
3. **The fault, split.**
   - The same server, added by hand under Integrations: Test listed both tools. The Worker log showed `initialize`, `notifications/initialized` and `tools/list` from `CXCoworker/1.0` on protocol 2025-11-25.
   - A Coworker Chat question then got a correct answer from the data: Coworker "loaded Campaign Approval Status skill" and called `list_campaign_approvals` twice and `get_campaign_approval` once.
   - So the server worked, and the plugin format was the problem.
4. **Coworker's shape.**
   - Another public Coworker marketplace on GitHub showed Coworker's own `.mcp.json`: `mcp_servers.servers[]` with `name`, `source`, `transport: streamable_http`, `tool_timeout_seconds`.
   - Version 0.2.0 carries both shapes in one `.mcp.json`. Claude Code reads `mcpServers`, Coworker reads `mcp_servers`, and `claude plugin validate` still passes.
   - After removing the hand-added integration, Sync, then Update: the plugin page listed the skill **and** the integration.
   - A second chat question was answered right through the plugin's server alone.

## 4. The hostname

Jack, mid-run: "Just don't name it generic MCP for the domain name." The Worker moved to `campaign-mcp.jackzhaojin.com`. Wrangler detached `mcp.jackzhaojin.com`, and Cloudflare's own nameserver answered NXDOMAIN for it within minutes.

## 5. Tests

Jack: "I think unit testing is a waste of time, but integration testing ... is well worth maintaining." So every check drives the running server:

- **`npm test`.** Starts the Worker under `wrangler dev` and runs the checks: raw HTTP, the SDK's 1.x client (Coworker's protocol), its 2.x client, its 2.x client pinned to 2026-07-28, the MCP Inspector CLI, stdio, and the data edit guard. The 2.x client stays on the 2025 handshake unless pinned. The pinned client found nothing wrong with the 2026-07-28 path.
- **`npm run test:deployed`.** The same against the Worker.
- **`npm run test:agent`.** A Claude Agent SDK agent loads the plugin folder. Claude Code's own login in this shell had expired, so the test runs on the `setup-token` token, from an env file, with an allowlisted child env.
- **`ask_aep_agent`.** One read-only question through Coworker's MCP tool. Coworker used the plugin's server there too, so pattern 2 (an outside agent calls Coworker) and pattern 3 (Coworker calls our server) chain together.

Numbers are in `test-results.md`.
