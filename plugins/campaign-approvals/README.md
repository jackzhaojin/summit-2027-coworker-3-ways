# campaign-approvals plugin

One install gives an agent the campaign approval status of the made-up Trail Season brand:

- **a skill**, [skills/campaign-approval-status](skills/campaign-approval-status/SKILL.md), that says when to fetch the status and how to answer from it;
- **an MCP server connection** to [mcp-servers/campaign-approvals](../../mcp-servers/campaign-approvals/), deployed at `https://campaign-mcp.jackzhaojin.com/mcp`, with two read-only tools.

The data is made up. Nothing in it comes from a real company.

## Install in Coworker

In Coworker, open **Customizations**:

1. **Marketplaces > Add marketplace.** GitHub repository `jackzhaojin/summit-2027-coworker-3-ways`, branch `main`, no subdirectory, no token (the repo is public). Give it a name, for example `coworker-3-ways`.
2. Open the marketplace and **Install** `campaign-approvals`. Its page under **Plugins** then lists the skill and, under **Integrations**, the `campaign-approvals` server.
3. Start a new chat and ask, for example: "Which Trail Season campaigns are approved and ready to launch, and what is holding up the Spring Trail Re-engagement campaign?"

After a change on `main`: open the marketplace and click **Sync**, then **Update** on the plugin's page, then start a new chat.

## Install in Claude Code

```bash
claude plugin marketplace add jackzhaojin/summit-2027-coworker-3-ways
```

```bash
claude plugin install campaign-approvals@coworker-3-ways
```

Or load the folder for one session: `claude --plugin-dir plugins/campaign-approvals`. The agent test (`npm run test:agent` in the server's folder) loads the plugin that way. The two install commands above were not run, because they change your Claude Code settings.

## One `.mcp.json` for both hosts

Coworker and Claude Code read a plugin's `.mcp.json` in different shapes, so [.mcp.json](.mcp.json) carries both, pointing at the same server:

| Key | Read by | Shape |
|---|---|---|
| `mcpServers` | Claude Code | `{ "<name>": { "type": "http", "url": "..." } }` |
| `mcp_servers` | Coworker | `{ "servers": [ { "name", "source", "transport": "streamable_http", "tool_timeout_seconds" } ] }` |

Found on 2026-12-05:

- With only the Claude Code shape, Coworker installed the skill but no integration, and never called the server. The same happened with the server declared inline in `plugin.json`.
- The Coworker shape came from another public Coworker marketplace on GitHub. With it, the integration appeared at once.
- Each host ignores the other's key, and `claude plugin validate` passes.

The marketplace entry and `plugin.json` also set `displayName`, and `marketplace.json` has a top-level `description` and `version`, as a working community Coworker marketplace does. Coworker first listed 0 plugins. It listed this one after those fields were added and the marketplace was synced. Whether the fields are needed is untested: the first Sync alone may have done it.
