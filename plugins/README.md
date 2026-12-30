# plugins

Plugins that bundle skills with MCP server connections from [mcp-servers/](../mcp-servers/), so an agent can install one thing and call out. The same plugin folder works in Coworker (pattern 3) and in Claude Code.

This repo is a plugin marketplace: the manifest is [.claude-plugin/marketplace.json](../.claude-plugin/marketplace.json), named `coworker-3-ways`. Add it in Coworker under Customizations > Marketplaces (GitHub `jackzhaojin/summit-2027-coworker-3-ways`, branch `main`), or in Claude Code with `claude plugin marketplace add jackzhaojin/summit-2027-coworker-3-ways`.

## Plugins

| Plugin | Bundles | State |
|---|---|---|
| [campaign-approvals](campaign-approvals/) | the `campaign-approval-status` skill and the campaign approvals MCP server | **working** in Coworker and Claude Code (2026-12-05) |
| [legal-review](legal-review/) | the `marketing-legal-review` skill and the legal review MCP server | installed in Coworker from this marketplace on 2026-12-30; Coworker loads the skill and calls the server |

## Rules for a plugin that works in both hosts

- `.mcp.json` carries both shapes: `mcpServers` for Claude Code and `mcp_servers.servers[]` for Coworker. See the campaign-approvals README.
- Set `displayName` in the marketplace entry and in `plugin.json`, and a top-level `description` and `version` in `marketplace.json`, as a working community Coworker marketplace does. Coworker listed our plugin after these were added and a first Sync. Whether they are required is untested.
- Skills go in `skills/<name>/SKILL.md` inside the plugin folder.
- Bump the version for every change. In Coworker, Sync the marketplace, then Update the plugin.
- Check with `claude plugin validate plugins/<name>` and `claude plugin validate .` before pushing.
