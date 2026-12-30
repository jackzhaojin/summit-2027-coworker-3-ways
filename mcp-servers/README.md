# mcp-servers

MCP servers we build for Coworker and other agents to call (pattern 3), and mocks of them for pre-recorded demos.

Each server gets its own folder with `package.json`, `README.md` and `.env.example`. A server's README says what data it serves, how it authenticates callers, and where it is deployed. Demo data is made up; nothing here comes from an employer or client.

## Servers

| Server | What | Where | State |
|---|---|---|---|
| [campaign-approvals](campaign-approvals/) | Campaign approval status for the made-up Trail Season brand: list and detail, read-only, from a JSON file | Cloudflare Worker at `https://campaign-mcp.jackzhaojin.com/mcp`; installed in Coworker through [plugins/campaign-approvals](../plugins/campaign-approvals/) | **working**, called by Coworker live (2026-12-05) |
| [legal-review](legal-review/) | An agent behind one tool: it reads a made-up company's marketing policies and judges copy against them, on free OpenRouter models | For `https://legal-mcp.jackzhaojin.com/mcp`; plugin in [plugins/legal-review](../plugins/legal-review/) | built, tests pass (2026-12-30); **not deployed yet** |

## Planned

- Brand data: brand rules and assets the agent can check against, at its own `<purpose>-mcp.jackzhaojin.com` hostname.

## Conventions

- Remote servers run on Cloudflare Workers, one Worker and one purpose-named hostname each (`<purpose>-mcp.jackzhaojin.com`, never a bare `mcp.`).
- The official MCP TypeScript SDK v2, stateless Streamable HTTP, so 2025-era and 2026-07-28 clients both work.
- Tests are integration tests against the running server: real clients, the MCP Inspector CLI, and an agent.
