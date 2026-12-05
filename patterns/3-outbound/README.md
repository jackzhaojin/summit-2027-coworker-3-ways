# Pattern 3: Outbound

Coworker is the main agent loop and calls external MCP servers we build for just-in-time campaign and brand data.

## Story beat

Coworker runs the campaign. When it needs data Adobe does not have (campaign context, brand data, business facts), it calls our MCP servers at that moment instead of having the data copied into Adobe first.

## Pieces

| Piece | Where | State |
|---|---|---|
| Campaign and brand data MCP servers, plus mocks for recorded demos | [mcp-servers/](../../mcp-servers/) | planned |
| Plugins that connect those servers so Coworker can call out | [plugins/](../../plugins/) | planned |
| Skills that teach the agent when and how to use them | [skills/](../../skills/) | planned |

## Open questions

- How Coworker registers external MCP servers today, and what auth it supports for them.
- Where the servers are hosted for the demo (public HTTPS endpoint needed).
