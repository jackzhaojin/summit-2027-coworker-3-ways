# Status and what is next

> Superseded for current status by [../2026-12-04-coworker-orchestrator/status-and-next.md](../2026-12-04-coworker-orchestrator/status-and-next.md): the story app (next piece 1 below) now exists. The rest of this file is kept as the record of 2026-12-04.

Date: 2026-12-04, 23:15 US Eastern. Update this file, or start a new dated folder, at the end of each working session.

## Done and verified

| What | Evidence |
|---|---|
| Agent SDK runs on a Claude subscription token, proven by a negative control | POC README, "Gate 1"; rerun from the repo path on 2026-12-04: PASS |
| Own OAuth sign-in to the AEM MCP server, tools listed, read-only calls | POC README, "Gate 2"; rerun from the repo path with the generic prompt: PASS (3 read-only calls) |
| Own OAuth sign-in to the CX Coworker MCP server, 7 tools, `ask_aep_agent` answered | POC README, "CX Coworker MCP server" |
| Coworker needs `MCP_PROTOCOL_NEGOTIATION=legacy` under the Agent SDK | POC README; `src/adobe/servers.ts` |
| claude.ai Coworker connector failure written up (error text not captured) | `references/poc/claude/cx-coworker-agent-sdk-poc/docs/2026-12-04-claudeai-coworker-connector.md` |
| Public monorepo with room for patterns, story app, MCP servers, skills, plugins | repo root README and CLAUDE.md |

## Done, not verified

- `npm run setup` and the cross-platform browser opening work on macOS. Windows and Linux are untested.
- `npm run reset` revocation has only been dry-run.

## Open, waiting on a person

- **Jack:** click Connect on the claude.ai Coworker plugin and record the error text, the host where it stops and the time. Add it to the connector write-up.
- **Jack:** review and send the feedback email drafted for Adobe's AEM MCP team (in his Gmail, not sent).
- ~~**Jack:** send Gary's GitHub username so he can be invited as a collaborator.~~ Done 2026-12-06: Gary sent it on Slack, and a Claude session sent the invite from Jack's browser after Jack confirmed with his passkey (write access, waiting for Gary to accept).
- **Jack or Gary:** ask Adobe whether a custom client calling Coworker over MCP is supported for the Summit demo.

## Next pieces to build (suggested order)

1. **Story app** in `apps/`: a Claude Agent SDK program that runs the campaign and narrates each step (what the agent is doing, how it is using Coworker). Start from the POC's `claude-env.ts`, `oauth.ts` and `servers.ts`; copy, do not import.
2. **First MCP server** in `mcp-servers/` for pattern 3 (campaign or brand data, made-up data), plus a mock for recordings. First find out how Coworker registers external MCP servers and what auth it accepts.
3. **First skill** in `skills/` and the **first plugin** in `plugins/`, with `.claude-plugin/marketplace.json` at the root.
4. **Pattern 1** notes and demo flow with Gary (Workfront, AEM, Brand Intelligence).
5. **Talk outline** in `docs/`.

## For the next agent

- Read the root `CLAUDE.md`, then this folder in order: `initial-intent.md`, `prompt-log-0-poc-to-monorepo.md`, `decisions.md`, this file.
- To run the POC you need your own Claude token and Adobe sign-in; see the POC README quick start. Tokens live only in gitignored files in the POC folder.
