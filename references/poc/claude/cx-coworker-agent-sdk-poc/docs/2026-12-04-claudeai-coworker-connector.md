# claude.ai "Adobe CX Enterprise Coworker" connector would not connect (2026-12-04)

Written 2026-12-04 22:32 US Eastern, from the CX Coworker Agent SDK POC in this folder ([README](../README.md)).

Search terms: claude.ai connector, claude.ai plugin, Adobe CX Enterprise Coworker, CX Coworker MCP, `mcp.coworker.experience.adobe.io`, "Not connected", "would not connect", `hasTools: false`, `MCP_PROTOCOL_NEGOTIATION=legacy`, `user:mcp_servers`, Claude in Chrome blocked on claude.ai Settings.

## Summary

- **Symptom:** Jack's claude.ai connector for the "Adobe CX Enterprise Coworker" plugin (connector URL `https://mcp.coworker.experience.adobe.io`) would not connect. That is Jack's report. The exact error has **not** been captured yet (see "Not observed").
- **The same server works from our own client.** This POC signs in to the same URL with its own OAuth client (DCR, PKCE, localhost callback) in Jack's main Chrome. It lists 7 tools, and a Claude Agent SDK run called `ask_aep_agent` and got an answer. Adobe did not reject the self-registered client.
- **The Agent SDK needs a workaround for Coworker.** With the CLI's default "modern" MCP handshake, Coworker answers `hasTools: false` and the SDK sees 0 tools. Setting `MCP_PROTOCOL_NEGOTIATION=legacy` in the SDK child env gives all 7 tools.
- **An agent cannot capture the claude.ai flow.** Claude in Chrome refuses claude.ai Settings, Customize and Plugins pages under any permission setting. Only Jack can click Connect and record what happens.
- **No shortcut from the SDK:** a `claude setup-token` token has only `user:inference`, so an SDK run on it never sees claude.ai connectors at all.

## Observed first-hand

| What | Source | When |
|---|---|---|
| "Adobe's connector in claude.ai would not connect" | Jack, in the task brief for this POC | 2026-12-04 |
| Plugin page for "Adobe CX Enterprise Coworker": connector URL `https://mcp.coworker.experience.adobe.io`, state "Not connected", a Connect button, a plugin "Add" button, and a 9-tool list (`ask_aep_agent`, `core_set_sandbox`, `core_set_dataview`, `core_set_sub_org`, `core_switch_org`, `core_list_sandboxes`, `core_list_dataviews`, `core_list_orgs`, `core_list_sub_orgs`) | Jack's screenshot of claude.ai Settings > Plugins | 2026-12-04 |
| Claude in Chrome refused to open that page. Its error said these pages "are left to the user" and that it "cannot use them under any permission setting". The refusal covers the Settings, Customize and Plugins dialogs even when they open over a chat URL. | Claude in Chrome `navigate` result | 2026-12-04 ~22:30 US Eastern |

## Not observed

- No error text, no URL or host where the flow stops, no time of the failed attempt, and no network or console trace from claude.ai.
- "Not connected" in the screenshot may be the state before any attempt, not proof of a failure.
- No claude.ai-side OAuth details: which redirect URI it registers, which `client_id` Adobe gives it, or which MCP protocol version its client negotiates.

So the cause of the claude.ai failure is **unknown**. Everything under "Candidate causes" is a hypothesis.

## Same server, our own client: what worked

Full details are in the [README](../README.md), section "CX Coworker MCP server". Short version:

| | claude.ai connector | This POC |
|---|---|---|
| MCP URL | `https://mcp.coworker.experience.adobe.io` | same |
| OAuth client | registered and owned by claude.ai | own DCR public client, name `cx-coworker-agent-sdk-poc (...)` |
| Redirect | claude.ai's own callback (not seen) | `http://localhost:33418/callback` |
| Browser for Adobe sign-in | claude.ai's popup or tab | Jack's main Chrome, Google SSO |
| Sign-in result | would not connect (Jack) | code returned, tokens issued |
| Token | not visible | raw Adobe IMS access token, RS256, `client_id: gpt_power_client`, scopes `openid,AdobeID,session`, 24 h, refresh token, no org claim, no revocation endpoint |
| `tools/list` | plugin page shows 9 tools (stored list?) | 7 tools: `core_list_orgs`, `core_list_sub_orgs`, `core_list_sandboxes`, `core_list_dataviews`, `core_list_workfront_instances`, `ask_aep_agent`, `get_suspend_resolution` |
| Tool call | none | SDK run: `core_list_orgs`, then `ask_aep_agent` on the trial org, `completed` |

Adobe's Coworker docs say "You cannot connect Coworker to a custom agentic harness outside the supported AI platforms". In practice the custom client was not rejected on 2026-12-04.

## Candidate causes (all unverified)

| # | Hypothesis | Fits "would not connect"? | Evidence | How to check |
|---|---|---|---|---|
| 1 | Forced re-authentication breaks in claude.ai's sign-in window. Coworker sends IMS `prompt=login` and `max_age=900`, so every connect is a full Adobe sign-in, and Jack's Adobe ID goes through Google SSO. | Yes | The POC saw both parameters on every sign-in. In a fresh browser profile the same SSO hop was painful enough that Jack switched to his main Chrome. | Jack clicks Connect and notes where the window stops (host and error text). |
| 2 | Adobe's post-sign-in check ("the MCP client application is permitted in your organization and the requested MCP server is allowed") rejects claude.ai's client for one of Jack's two orgs. | Yes | Documented by Adobe for the AEM MCP server. The POC client passed it, so the check is not a blanket block. Jack belongs to two orgs (an AEM Sites trial org and a partner sandbox org), and the token has no org claim. | Error text on the Adobe page after sign-in; which org profile was picked. |
| 3 | The plugin's stored manifest is out of date with the live server. | Partly (could break a plugin install) | The plugin page lists `core_set_*` and `core_switch_org`, which the live `tools/list` lacks, and misses `core_list_workfront_instances` and `get_suspend_resolution`. | Compare after a successful connect; ask Anthropic or Adobe which list the plugin ships. |
| 4 | claude.ai's MCP client uses a "modern" handshake that Coworker answers with `hasTools: false`. | No. This would look like "connected, no tools", not a failed connect. | Seen with the Claude Code CLI 2.1.337 inside Agent SDK 0.3.337. Not known whether claude.ai's web client does the same. | After a connect, check whether claude.ai shows any Coworker tools. |

The POC did not register a client with claude.ai's callback URL to test Adobe's redirect handling. That would mean registering under someone else's redirect, so it was left out.

## Separate fact: setup-token SDK runs cannot use claude.ai connectors

The CLI debug log of an SDK run on `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`) says:

```
[claudeai-mcp] Missing user:mcp_servers scope (scopes=user:inference)
```

So even a working claude.ai connector would not reach an Agent SDK program on a setup-token. The SDK has to bring its own MCP server config and token, which is what this POC does.

## To complete this capture (Jack only)

1. In claude.ai, open Settings > Plugins > Adobe CX Enterprise Coworker and click Connect (or Add first, if it asks).
2. Sign in to Adobe as usual.
3. Wherever it stops, record: the error text, the host in the address bar, and the time (US Eastern). Crop out anything after `code=` or `token=`.
4. Add the result to "Observed first-hand" above and update the hypotheses table.

## Workaround that works today

From this folder, on Node 22:

```bash
npm run adobe:login -- --server coworker
```

```bash
npm run agent -- --server coworker --allow ask_aep_agent --prompt "..."
```

`ask_aep_agent` is not read-only (each call creates a Coworker episode in Jack's account), so it runs only when named in `--allow`. `src/adobe/servers.ts` sets `legacyMcpHandshake: true` for Coworker, which puts `MCP_PROTOCOL_NEGOTIATION=legacy` in the SDK child env.

## Report summary (paste-ready, no ids)

> On 2026-12-04 the claude.ai "Adobe CX Enterprise Coworker" plugin connector (https://mcp.coworker.experience.adobe.io) would not connect for an Adobe ID that signs in through Google SSO. The same MCP server works from a self-built OAuth client: dynamic client registration, PKCE, a localhost callback, Adobe sign-in in the user's normal Chrome. It returns 7 tools, and `ask_aep_agent` completes. The claude.ai plugin page lists a different tool set from the server's live `tools/list` (`core_set_*` and `core_switch_org` present only on the page; `core_list_workfront_instances` and `get_suspend_resolution` only on the server). Separately, Claude Code CLI 2.1.337 (Agent SDK 0.3.337) sees 0 tools from this server under its default MCP negotiation (server answers `hasTools: false`); `MCP_PROTOCOL_NEGOTIATION=legacy` fixes that. Exact claude.ai error text: not yet captured.
