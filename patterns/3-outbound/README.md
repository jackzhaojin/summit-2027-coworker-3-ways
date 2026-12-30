# Pattern 3: Outbound

Coworker is the main agent loop and calls external MCP servers we build for just-in-time campaign and brand data.

## Story beat

Coworker runs the campaign. When it needs data Adobe does not have (campaign context, brand data, business facts), it calls our MCP servers at that moment instead of having the data copied into Adobe first. "Your campaign status: you don't have to paste it in. The AI fetches it."

## Two steps

- **3A, a fact:** Coworker reads a campaign's approval status from our server.
- **3B, a judgement:** Coworker sends copy to the company's own **legal review agent** and gets back a decision, with reasons. One agent asks another.

The [demo script](demo-script.md) shows both in about 5 minutes.

## Pieces

| Piece | Where | State |
|---|---|---|
| Campaign approvals MCP server: list and detail of campaign approval status, read-only, made-up data | [mcp-servers/campaign-approvals](../../mcp-servers/campaign-approvals/), at `https://campaign-mcp.jackzhaojin.com/mcp` | **working**: Coworker called it live (2026-12-05) |
| Plugin that bundles that server with a skill, installed in Coworker from this repo's marketplace | [plugins/campaign-approvals](../../plugins/campaign-approvals/) | **working** in Coworker and Claude Code (2026-12-05) |
| Call board: each MCP request reaching our server as it arrives, live from the Worker's log or replayed, drawn on the same stage frame as pattern 2 | [apps/approvals-board](../../apps/approvals-board/) | **working**, live with Coworker (2026-12-05, 9:34 PM ET) |
| Legal review server (3B): an agent behind an MCP tool, with made-up company policies and free models | [mcp-servers/legal-review](../../mcp-servers/legal-review/) and [plugins/legal-review](../../plugins/legal-review/) | built, 28 checks pass with a scripted model (2026-12-30); not deployed, not run with Coworker |
| Brand data server | [mcp-servers/](../../mcp-servers/) | planned |

## Answers to the first open questions (2026-12-05)

- **How Coworker registers external MCP servers.**
  - **Through plugins.** A plugin installed from a marketplace on GitHub (Customizations > Marketplaces, `org/repo` and a branch) brings its skills and its MCP servers. The servers must be in the plugin's `.mcp.json` in Coworker's own shape (`mcp_servers.servers[]`), which differs from Claude Code's.
  - **Directly.** A server can also be added by hand under Customizations > Integrations: a name, a URL, SSE or HTTP, a tool timeout, authentication, headers.
  - **Who calls it.** Coworker's backend calls the server itself (user agent `CXCoworker/1.0`, protocol 2025-11-25), so the server needs a public HTTPS address.
- **Hosting.** A Cloudflare Worker on a purpose-named hostname. No containers.
- **Auth.** None for this demo: the data is made up and read-only. Coworker offers authentication options and custom headers, and plugins can reference values kept in Coworker's Secrets. That route is untested here.

## Write-ups

- 2026-12-05: [Coworker fetches campaign approval status from our MCP server](../../docs/2026-12-05-coworker-calls-our-mcp-server.md)
- 2026-12-05 (evening): [A digital twin that uses Coworker, and a board that shows Coworker using our server](../../docs/2026-12-05-the-digital-twin-and-the-call-board.md). Coworker's own chat and tool list, and the call board live.
