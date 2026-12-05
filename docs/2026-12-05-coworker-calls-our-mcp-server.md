# Coworker fetches campaign approval status from our MCP server

**Date:** 2026-12-05 (US Eastern). This write-up is a dated record. Later work gets its own dated file in `docs/`, and this one stays as it was on this day.

## In short

- **The pattern.** Pattern 3 of the talk, Outbound: Coworker runs the work, and when it needs data Adobe does not hold, it calls an MCP server we built. The data here is campaign approval status. In a real company it lives in an approvals or project system, and people paste it into chats.
- **What we built.**
  - A small remote MCP server with two read-only tools, on Cloudflare at `https://campaign-mcp.jackzhaojin.com/mcp`.
  - A plugin that bundles a skill with that server.
  - This GitHub repo, set up as a plugin marketplace.
- **What happened, live.**
  - Coworker installed the plugin from GitHub and called the server on its own.
  - It answered with facts that exist only in our data file.
  - Nobody pasted anything in.

All the data is made up: the Trail Season brand, its people and its campaigns. These are observations from Jack's trial org, not a supported Adobe path.

## The pieces

| Piece | What it is | Where |
|---|---|---|
| Campaign approvals MCP server | Official MCP TypeScript SDK v2 on a Cloudflare Worker, stateless Streamable HTTP. Two tools: `list_campaign_approvals` and `get_campaign_approval`. Data from one JSON file. | [mcp-servers/campaign-approvals](../mcp-servers/campaign-approvals/) |
| Skill | `campaign-approval-status`: when to fetch the status (instead of asking for it) and how to answer from it. It holds no data. | [plugins/campaign-approvals/skills](../plugins/campaign-approvals/skills/campaign-approval-status/SKILL.md) |
| Plugin | The skill plus the server connection, installed as one unit | [plugins/campaign-approvals](../plugins/campaign-approvals/) |
| Marketplace | This repo: `.claude-plugin/marketplace.json` on `main` | [.claude-plugin/marketplace.json](../.claude-plugin/marketplace.json) |
| Coworker | Adobe CX Enterprise Coworker, in the web app's chat, and through its MCP tool `ask_aep_agent` | the trial org |

## The sequence

GitHub draws this diagram from the text below.

```mermaid
sequenceDiagram
    autonumber
    actor P as Person
    participant W as Coworker
    participant G as GitHub, this repo on main
    participant S as Campaign approvals MCP server
    Note over W,G: Once: add the marketplace, install the plugin
    W->>G: Sync the marketplace
    G-->>W: plugin campaign-approvals: a skill and an MCP server
    W->>S: initialize and tools/list, as CXCoworker/1.0 on protocol 2025-11-25
    S-->>W: two read-only tools
    Note over P,S: Every question
    P->>W: Which campaigns are ready? What holds up TS-103?
    W->>W: loads the campaign-approval-status skill
    W->>S: list_campaign_approvals, readyToLaunch true
    S-->>W: TS-102 and TS-108
    W->>S: get_campaign_approval, campaign TS-103
    S-->>W: Legal pending with Sam Whitfield, blocker LGL-4417
    W-->>P: the answer, with the data's as-of time
```

## The evidence

The Worker writes one log line per MCP request: the method, the tool and its arguments, the protocol version and the client's user agent. These are Coworker's tool calls (times US Eastern):

| Time | Asked through | Tool call |
|---|---|---|
| 13:46:16 | Coworker Chat, server added by hand | `list_campaign_approvals` `{"search": "Spring Trail Re-engagement"}` |
| 13:46:16 | Coworker Chat, server added by hand | `list_campaign_approvals` `{"readyToLaunch": true}` |
| 13:46:19 | Coworker Chat, server added by hand | `get_campaign_approval` `{"campaign": "TS-103"}` |
| 13:50:46 | Coworker Chat, server from the plugin alone | `list_campaign_approvals` `{"channel": "email", "launchFrom": "2027-01-01", "launchTo": "2027-03-31"}` |
| 13:50:50 | Coworker Chat, server from the plugin alone | `get_campaign_approval` `{"campaign": "TS-105"}` |
| 13:56:48 | `ask_aep_agent`, called from outside over MCP | `list_campaign_approvals` `{"readyToLaunch": true}` |
| 14:16:50 | Coworker Chat, after a new campaign was deployed | `list_campaign_approvals` `{"search": "Trailhead Check-in Rewards"}` |
| 14:16:53 | Coworker Chat, after a new campaign was deployed | `get_campaign_approval` `{"campaign": "TS-111"}` |
| 14:36:12 | Coworker Chat, after the Host and Origin checks were deployed | `list_campaign_approvals` `{"status": "in_review"}` |
| 14:36:16 | Coworker Chat, after the Host and Origin checks were deployed | `get_campaign_approval` `{"campaign": "TS-103"}` and `{"campaign": "TS-107"}` |

Every request came from `CXCoworker/1.0` on MCP protocol 2025-11-25. The first three reached the server at its first hostname, `mcp.jackzhaojin.com`. The rest reached `campaign-mcp.jackzhaojin.com`.

The answers were right, and each one rests on details that exist only in the data file:

- the legal ticket `LGL-4417` and the "waterproof for life" claim holding up TS-103;
- Chris Tan, the localization lead who owes the missing French Canadian email for TS-105;
- the final sign-off note "Approved, pending the French Canadian email";
- for TS-111, a campaign added to the data file that afternoon: the privacy review `PRIV-2208` of the app's location prompt, owned by Sam Whitfield, holding up the Brand review.

Coworker also noticed, unprompted, that the Canadian version of the spring campaign was sent back by Legal.

## How it went, and what did not work at first

1. **A thin version first.** The server, a minimal plugin and the marketplace went to `main` before any tests, because whether Coworker would take them was the riskiest unknown.
2. **The marketplace listed 0 plugins.** It listed ours after three things: the plugin got a `displayName`, `marketplace.json` got a top-level `description` and `version` (as a working community Coworker marketplace has), and we clicked Sync. Which of them mattered was not tested. The marketplace had never been synced before, so a Sync alone may have been enough.
3. **The plugin installed its skill but not its server.**
   - The server was declared in `.mcp.json` in Claude Code's shape. Declaring it inline in `plugin.json` did not help either.
   - The Worker log showed Coworker had never called the server.
4. **Split the fault.**
   - Adding the same server by hand under Customizations > Integrations worked: Test found both tools, and the first chat answered correctly.
   - So the server was fine and the plugin format was the problem.
5. **Coworker's own shape.**
   - Another public Coworker marketplace on GitHub showed that Coworker reads `.mcp.json` as `mcp_servers.servers[]`, with `name`, `source`, `transport: streamable_http` and `tool_timeout_seconds`.
   - The plugin's `.mcp.json` now carries both shapes, one for each host.
   - The hand-added integration was removed, and the plugin alone brought the server in.
6. **A purpose-named hostname.** Jack asked not to use a generic `mcp.` hostname. The server moved from `mcp.jackzhaojin.com` to `campaign-mcp.jackzhaojin.com` and the old name was deleted.
7. **A data edit, end to end.**
   - A new campaign, TS-111, went into the data file.
   - `npm test` passed, `npm run deploy` published it, and a new Coworker chat answered about it at once.
   - There was no Sync and no plugin update: a data change needs only a deploy.
8. **To standards.**
   - Against the deployed server, the official MCP conformance suite passes every scenario that applies. The others need test fixtures the server does not have, sessions, or a localhost URL.
   - The suite pointed at one real gap: the spec asks a server to check the Origin header. `/mcp` now refuses a browser page from another site.
   - Coworker sends no Origin header, so its next chat worked as before.

The Experience League pages on Coworker plugins did not document the file formats. Everything above is what Coworker did with each version.

## Tests

| Check | Result |
|---|---|
| `npm test`: 55 integration checks against the Worker under `wrangler dev`, with the SDK's 1.x client, 2.x client and 2.x client on the 2026-07-28 protocol, the MCP Inspector CLI, the official MCP conformance suite, stdio, the HTTP rules and the data edit guards | 55 of 55 |
| `npm run test:deployed`: the same against `campaign-mcp.jackzhaojin.com` | 54 of 54 (stdio is local only) |
| Official MCP conformance suite 0.1.16, inside the two runs above | initialize, ping and tools/list pass. The other 27 scenarios need test fixtures, sessions or a localhost URL, and are listed as expected failures. |
| `npm run test:agent`: a Claude agent loads the plugin folder and must call both tools and answer from the data | passed: both tools called, right answer |
| `claude plugin validate` for the plugin and the marketplace | passes |
| Coworker Chat four times, and `ask_aep_agent` once | right answers, with the calls in the Worker log |

There are no unit tests: every check drives the running server.

- **The tests follow the data.** Every expected value is computed from the data file, so editing the data does not break them.
- **The tests catch bugs.** A readiness bug put into the server on purpose failed 10 checks.
- **A realistic edit passes.** Legal approving a campaign passed all of them.

Both the bug and the edit were reverted.

## Try it

- **In Coworker:** Customizations > Marketplaces > Add marketplace, GitHub `jackzhaojin/summit-2027-coworker-3-ways`, branch `main`. Install `campaign-approvals`, then ask in a new chat. Details are in [the plugin's README](../plugins/campaign-approvals/README.md).
- **Change the data:**
  - Edit [data/campaigns.json](../mcp-servers/campaign-approvals/data/campaigns.json).
  - Run `npm test`, then `npm run deploy`.
  - A push alone does not change the data the Worker serves.
- **Watch Coworker call it:** run `npm run tail` in the server's folder while Coworker answers.

## Caveats

- **Made-up data, no sign-in.** The data is made up and the server has no sign-in. Anyone with the address can read it. A real approvals system needs authentication, which Coworker's integration settings and Secrets appear to support. That is untested here.
- **Observed, not documented.** Coworker's plugin file format comes from what Coworker accepted, not from Adobe documentation, and may change.
- **A personal install in one trial org.** The marketplace and plugin are installed for Jack's user in the trial org only.
