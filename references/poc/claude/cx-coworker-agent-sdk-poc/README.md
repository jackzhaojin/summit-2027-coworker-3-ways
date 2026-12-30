# CX Coworker / AEM MCP from a Claude Agent SDK program

The first proof for pattern 2 (inbound, see the [repo README](../../../../README.md)): a TypeScript Claude Agent SDK program, run on your own machine, that

1. runs on your **Claude subscription OAuth token** (`CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token`), never on an API key, and proves it (Gate 1);
2. signs in to **Adobe's own MCP servers** (AEM, and CX Coworker) with your own Adobe ID through its own OAuth 2.1 flow (dynamic client registration, authorization code + PKCE, localhost callback), and calls them through the SDK's `mcpServers` HTTP transport, read-only by default (Gate 2).

It does not use the Adobe connector built into claude.ai. Built and tested on macOS on 2026-12-04. The Windows and Linux paths (browser opening, child env) are written but not yet tested.

## Status

| Gate | State |
|---|---|
| 1. Agent SDK on `CLAUDE_CODE_OAUTH_TOKEN` | **PASS** 2026-12-04: positive run and negative control both pass |
| 2. AEM MCP server via own OAuth | **PASS** 2026-12-04: own DCR client + PKCE sign-in, refresh, SDK lists tools and reads a trial org |
| Extra: CX Coworker MCP server | **PASS** 2026-12-04: own-OAuth sign-in, 7 tools; the SDK asked `ask_aep_agent` about the org and got an answer (it needed the CLI's legacy MCP handshake that day; not on 2026-12-30, when the tool was named `ask_coworker`) |
| claude.ai Coworker connector | **Would not connect** for the author; error text not captured yet. See [docs/2026-12-04-claudeai-coworker-connector.md](docs/2026-12-04-claudeai-coworker-connector.md) |

## Quick start

You need:

- Node 22 or newer (`nvm install 22 && nvm use 22`).
- A Claude subscription that can run `claude setup-token` (Claude Code installed once to get the token).
- An Adobe ID with access to AEM as a Cloud Service (for the AEM server) and/or CX Coworker (for the Coworker server). Use your own account and an org you are allowed to test against.
- Google Chrome is the default browser for the Adobe sign-in. Any browser works with `--browser default`.

From this folder:

```bash
npm ci
```

```bash
npm run setup
```

`setup` checks Node, creates `.env` from `.env.example` (gitignored), and tells you what is missing. Then:

1. Run `claude setup-token`, sign in in the browser, and copy the token it prints (it starts `sk-ant-oat`).
2. Open `.env` in an editor and paste it after `CLAUDE_CODE_OAUTH_TOKEN=`. Never paste a token into a chat or a commit.
3. Run the gates:

```bash
npm run hello
```

```bash
npm run hello:negative
```

```bash
npm run adobe:login
```

```bash
npm run agent
```

- `hello` must end with `GATE 1 PASS`. `hello:negative` runs the identical isolated setup with the token withheld and must end with `NEGATIVE CONTROL PASS` ("Not logged in").
- `adobe:login` registers this POC as an OAuth client once (cached), opens the Adobe sign-in, waits on `http://localhost:33418/callback`, exchanges the code, caches tokens in `.adobe-auth/aem/tokens.json` (owner-only), then does a raw MCP `initialize` + `tools/list`. You type your own Adobe credentials; the POC never sees them.
- `agent` runs the Agent SDK with the bearer token on the `aem` MCP server, lists tools, shows the programs and environments you can reach, and makes one read-only listing call. `npm run agent -- --prompt "..."` asks any read-only question.

CX Coworker:

```bash
npm run adobe:login -- --server coworker
```

```bash
npm run agent -- --server coworker --prompt "List my Adobe orgs."
```

`ask_coworker` is not marked read-only and each call creates a Coworker conversation in your account, so it runs only when you name it:

```bash
npm run agent -- --server coworker --allow ask_coworker --prompt "..."
```

Adobe called this tool `ask_aep_agent` until December 2026; the results below from 2026-12-04 use that name.

### Sign-in options

`--browser chrome` (default: your main Chrome profile, so Google or company SSO reuses your existing sign-in), `--browser chrome-profile` (an isolated POC-only Chrome profile in `.browser-profile/`, fully resettable but you sign in from scratch), `--browser default` (system default browser), `--browser print` (prints the URL to open yourself). Also `--force-login` and `--timeout-min N`.

### Corporate laptops

- Port `33418` on localhost must be free for the callback.
- Proxy and CA variables (`HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY`, `NODE_EXTRA_CA_CERTS`) are passed through to the SDK's CLI. The POC's own Adobe calls use Node's built-in `fetch`, which ignores proxy variables unless your Node version supports `NODE_USE_ENV_PROXY=1`. Not tested behind a proxy yet.
- API keys are refused on purpose: Gate 1 exists to prove the subscription token ran. If you can only use an API key, the `claude-env.ts` checks would need a change.

### Debugging and reset

```bash
npm run jwt
```

```bash
npm run reset
```

- `jwt` decodes the cached access and id tokens locally: issuer, audience, client, subject, scopes, org, expiry. It never prints a token, a signature, or any claim that carries token material. For any other token: `pbpaste | npm run jwt -- --stdin` (macOS).
- `reset` revokes the cached Adobe tokens at the server's revocation endpoint, deletes `.adobe-auth/` (tokens and client registrations), `.debug/`, and the POC-only Chrome profile `.browser-profile/` if one was used. `--keep-client` keeps the client registration; `--dry-run` shows what it would do. It never touches your main browser profile or `.claude-config/`. With the default main-Chrome sign-in, Adobe's browser session stays in your main Chrome; reset prints how to clear only Adobe's sites there (`chrome://settings/content/all`, search "adobe", delete adobelogin.com, adobe.com, adobeaemcloud.com). `prompt=login` cannot force a fresh AEM sign-in: the AEM authorize endpoint drops `prompt` and `max_age` before redirecting to IMS (tested 2026-12-04). The Coworker server always sends `prompt=login` to IMS on its own. Revocation has only been dry-run.

## How Gate 1 proves which credential ran

The SDK spawns the bundled Claude Code binary, which authenticates with whatever it finds: `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, a proxy in `ANTHROPIC_BASE_URL`, `CLAUDE_CODE_OAUTH_TOKEN`, or the interactive `claude /login` in the OS keychain. The SDK's `env` option replaces the child environment in TypeScript, so the POC builds it from an allowlist (`src/lib/claude-env.ts`):

- only OS variables pass through (PATH, HOME, locale, temp dir, the Windows system variables, proxy/CA vars);
- every `ANTHROPIC_*` and `CLAUDE*` shell variable is dropped, and their names are printed. When the POC is launched from inside a Claude Code session, that shell carries `ANTHROPIC_BASE_URL` plus 30+ `CLAUDE_CODE_*` variables, any of which could produce a false pass;
- `CLAUDE_CONFIG_DIR` points at `.claude-config/` in this folder, so the keychain login of `claude /login` is not found;
- `settingSources: []`, `tools: []`;
- `CLAUDE_CODE_OAUTH_TOKEN` is parsed from this folder's `.env` only (never loaded into `process.env`). The run refuses a `.env` that sets `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN`, and refuses an API key pasted into the OAuth slot.

`apiKeySource` in the SDK init message is `none` for any non-API-key session, so on its own it cannot tell the setup-token from the keychain login. The negative control closes that gap: with the token withheld, the same isolated run fails with "Not logged in · Please run /login", also with a dummy `ANTHROPIC_API_KEY` exported in the shell. So a passing positive run can only have used `CLAUDE_CODE_OAUTH_TOKEN`.

Per Claude Code's docs, a `setup-token` token can only make model requests, so claude.ai connectors are not available in such a run. The POC does not rely on them.

## Gate 2: what Adobe's servers publish

Endpoints come from Adobe's docs (Sources below). All three were called with no token on 2026-12-04:

| | AEM MCP Server (unified) | CX Coworker Gateway | CX Coworker |
|---|---|---|---|
| MCP URL | `https://mcp.adobeaemcloud.com/adobe/mcp/aem` | `https://cx-coworker-gateway.adobe.io/mcp` | `https://mcp.coworker.experience.adobe.io` |
| No-token reply | 401, `WWW-Authenticate` with `resource_metadata` | 401, same | 401, same |
| Authorization server | `https://oauth.adobeaemcloud.com` | the gateway itself | the server itself |
| Dynamic client registration | yes, `/register` | yes, `/register` | yes, `/register` |
| Localhost redirect | accepted | accepted (`localhost` and `127.0.0.1`) | accepted |
| Client auth at token endpoint | `client_secret_post` (confidential client) | `none` (public client) | `none` |
| PKCE | S256 | S256 | S256 |
| Scopes | `openid`, `AdobeID`, and `aem.mcp.<area>` / `aem.mcp.<area>.read` for 14 areas | `openid profile email` | `openid profile email` |
| Upstream sign-in | Adobe IMS, client `aem-oauth-cursor` | Adobe IMS, client `gpt_power_client`, `prompt=login` | same as gateway |
| Revocation endpoint | yes | no | no |

Notes:

- A local client can register and can use a localhost callback on all three.
- The authorization server is not Adobe IMS directly. Each MCP server runs its own OAuth server that brokers the IMS sign-in and issues its own tokens.
- The two Coworker hosts return the same `client_id` for the same redirect URI, so they are one backend.
- Adobe's AEM docs add a check after sign-in that is not visible in metadata: "the system verifies that the MCP client application is permitted in your organization and that the requested MCP server is allowed". A custom client may need to be allowlisted (Adobe names `aemcs-mcp-feedback@adobe.com`). The POC registers under its own honest name and does not imitate a listed client.
- Adobe's Coworker docs list the supported AI platforms and say Coworker cannot be connected to a custom agentic harness outside them, and the gateway needs org enablement. Treat the Coworker results below as an observation from one day of testing, not a supported path.

## Read-only enforcement

By default the POC is read-only in three independent ways:

1. The AEM token requests only `openid`, `AdobeID` and the 14 `aem.mcp.*.read` scopes.
2. Tool names come from a raw `tools/list`. A tool is allowed only if no word of its name is a write verb (create, update, patch, delete, publish, set, run, ...) and either the server marks it `readOnlyHint` or its first word is a read verb (get, list, search, ...). Allowed tools are pre-approved by exact name (never `mcp__aem__*`); every other server tool goes into `disallowedTools` and gets `permission_policy: always_deny`.
3. `canUseTool` denies anything not pre-approved. No built-in tools, no bypass permission mode.

`--allow <tool>` adds a non-read-only tool for one run. Tools the server marks destructive can never be allowed that way.

## What worked, what failed, and why

All results are from 2026-12-04 on macOS, against an AEM Sites trial org. Org ids, program and environment ids, host names and site names are left out on purpose.

### Gate 1

| Run | Child auth vars | `apiKeySource` | `accountInfo().tokenSource` | Result |
|---|---|---|---|---|
| `hello` with an old, revoked setup-token | `CLAUDE_CODE_OAUTH_TOKEN` | `none` | `CLAUDE_CODE_OAUTH_TOKEN` | FAIL: "OAuth token revoked" |
| `hello` with a fresh `claude setup-token` token | `CLAUDE_CODE_OAUTH_TOKEN` | `none` | `CLAUDE_CODE_OAUTH_TOKEN` | **PASS**: "Hello from the Claude Agent SDK." (claude-sonnet-5-5, CLI 2.1.337, SDK 0.3.337) |
| `hello:negative` (token withheld) | none | `none` | `none` | PASS: "Not logged in · Please run /login" |

- The revoked-token run is useful evidence too: the SDK failed on the token it was given instead of quietly falling back to the keychain login or an API key.
- `accountInfo().tokenSource` names the variable the CLI authenticated with, which settles "which credential ran" more directly than `apiKeySource`. `subscriptionType` and `email` are not reported for a setup-token session.

### Gate 2: AEM MCP server

**Sign-in.** `adobe:login` registered the POC's own client (`client_secret_post`, redirect `http://localhost:33418/callback`), opened `oauth.adobeaemcloud.com/oauth/authorize` in main Chrome, Adobe handed off to IMS (Google SSO), and the code came back to the loopback listener. The post-login "is this MCP client permitted" check did **not** reject the self-registered client. An isolated Chrome profile also works, but a fresh profile makes SSO sign-in slow, so main Chrome is the default.

**Tokens.** The token response granted every requested scope plus `read_organizations` (added by the server). No `id_token`, even with `openid` requested. The access token is an ES256 JWT issued by `https://oauth.adobeaemcloud.com`, audience `https://mcp.adobeaemcloud.com/adobe/mcp/aem`, with the IMS org in an `org` claim, about 23 hours of life, and a refresh token. It is not an IMS token: it wraps the encrypted IMS token in a `token` claim (with `token_kid`, `token_iv`), so `npm run jwt` hides that claim. The first token had no `sub`/`azp`; the token from the refresh grant adds `sub` (the IMS user id) and `azp: aem-oauth-cursor`, the same upstream IMS client the authorize step redirected through. So Adobe appears to map dynamically registered clients onto one IMS client. That is an observation, not something Adobe documents.

**Refresh.** `npm run adobe:login -- --refresh` ran the `refresh_token` grant; the new access token was accepted by raw MCP and by a second SDK run. The refresh response did not echo `scope`.

**The server.** `initialize` reports `aem-content-services-aem` 1.0.0, protocol `2025-06-18`, with a session id. It runs in what it calls "Code Mode": 6 tools, where most work is JavaScript sent to a sandbox.

| Tool | Annotation | POC |
|---|---|---|
| `list-aem-environments` | readOnlyHint | allowed |
| `list-aem-capabilities` | readOnlyHint | allowed |
| `lookup-api-spec` | readOnlyHint (sandboxed JS over read-only `spec`, `skills`, `recipes`) | allowed |
| `read-api` | readOnlyHint ("GET/HEAD" AEM calls from sandboxed JS) | allowed |
| `write-api` | readOnlyHint false | blocked |
| `delete-api` | destructiveHint | blocked |

**SDK runs** (`npm run agent`, claude-sonnet-5-5 on `CLAUDE_CODE_OAUTH_TOKEN`):

| Run | MCP status | Calls | Result |
|---|---|---|---|
| default prompt | `connected`, 4 tools visible | `list-aem-environments`, `lookup-api-spec`, `read-api` | **PASS**. One program with one production environment, matching the trial; one Edge Delivery site. 4 turns, $0.046 notional |
| refreshed token, page count prompt | `connected` | 5 calls, all OK | **PASS**. Same environment and site; the pages listing returned 112 pages. 6 turns, $0.060 notional |

Neither run attempted a blocked tool. The model still named `write-api` and `delete-api`, because the server's `instructions` describe them, but they were never in its tool list.

**SDK details worth knowing**

- With exact names in `allowedTools`, the SDK warns `CLAUDE_SDK_CAN_USE_TOOL_SHADOWED`: those tools are auto-approved before `canUseTool` runs. That is intended here; `canUseTool` is the deny-by-default net for anything else.
- `persistSession: false` still writes oversized tool results under `CLAUDE_CONFIG_DIR/projects/.../tool-results/`. In this POC that is the gitignored `.claude-config/`; a scan found no Adobe or Claude token material there or in `.debug/`.
- Adobe's `lookup-api-spec` can return results over the SDK's tool-output cap (77k characters for a broad `spec.search`). The model recovered by narrowing the query.

### CX Coworker MCP server

The claude.ai "Adobe CX Enterprise Coworker" plugin points at `https://mcp.coworker.experience.adobe.io`, so the POC ran its login probe against that URL: `npm run adobe:login -- --server coworker`.

- **Sign-in:** a public DCR client (`token_endpoint_auth_method: none`), PKCE, `openid profile email`, the same `localhost:33418` callback, and main Chrome. IMS is called with `prompt=login` and `max_age=900`, so Adobe always asks for a fresh sign-in. The self-registered client was not rejected.
- **Token:** unlike AEM, the Coworker server hands back a **raw Adobe IMS access token**: RS256, `client_id: gpt_power_client`, `type: access_token`, scopes `openid,AdobeID,session`, 24 hours, plus a refresh token, with no org claim. It is a general IMS user token, more powerful than AEM's audience-bound JWT. There is no revocation endpoint, so `npm run reset` can only delete it locally; it expires on its own.
- **Server:** `CXCoworker - cx_coworker` 0.1.0, protocol `2025-06-18`, session id issued.
- **Client ids:** the Coworker `client_id` is deterministic per redirect URI, and both Coworker hosts return the same id.

| Tool (POC `tools/list`) | Annotation | Purpose (server's description) |
|---|---|---|
| `core_list_orgs` | readOnlyHint | Adobe orgs the user belongs to |
| `core_list_sub_orgs` | readOnlyHint | sub-orgs of the current org |
| `core_list_sandboxes` | readOnlyHint | AEP sandboxes of the current org |
| `core_list_dataviews` | readOnlyHint | CJA dataviews of the current org |
| `core_list_workfront_instances` | readOnlyHint | Workfront instances |
| `ask_aep_agent` | readOnlyHint false, openWorldHint | runs a full Coworker agent turn (LLM + tools) for AEP tasks |
| `get_suspend_resolution` | readOnlyHint | widget-internal; the model must not call it |

That is the list of 2026-12-04. On 2026-12-30 it had `ask_coworker` in place of `ask_aep_agent`, and the other six names were the same.

The claude.ai plugin page lists a different set for the same URL: `ask_aep_agent`, `core_set_sandbox`, `core_set_dataview`, `core_set_sub_org`, `core_switch_org`, `core_list_sandboxes`, `core_list_dataviews`, `core_list_orgs`, `core_list_sub_orgs`. The four `core_set_*` / `core_switch_org` tools are missing from the POC's live list, and `core_list_workfront_instances` and `get_suspend_resolution` are missing from claude.ai's. The likely causes are that the plugin page shows a stored manifest rather than a live `tools/list`, or that the server varies tools by client (the POC declares no UI capabilities). Neither is confirmed.

**SDK run against Coworker.** `ask_aep_agent` was approved for one run with `--allow`. The question asked for a read-only overview, and the agent pinned the org first with `core_list_orgs`, because the Coworker token has no org claim and the user belongs to two orgs.

```bash
npm run agent -- --server coworker --allow ask_coworker --prompt "..."   # ask_aep_agent on 2026-12-04
```

- **First attempts saw 0 tools (2026-12-04; fixed by 2026-12-30).** With its default "modern" MCP negotiation (protocol `2026-07-28`), the CLI inside the SDK got a different answer from Coworker: server `CXCoworker`, `hasTools: false`, only prompts and resources. A plain client asking for `2025-06-18`, `2025-11-25` or even `2026-07-28` gets `CXCoworker - cx_coworker` and 7 tools, so the cause is the CLI's new handshake, not the version number. The CLI's undocumented `MCP_PROTOCOL_NEGOTIATION=legacy` switch restores the old handshake. With it on for Coworker (`legacyMcpHandshake` in `servers.ts`), the SDK saw all 7 tools. On 2026-12-30 the default handshake saw all 7 too (CLI 2.1.337 and 2.1.353), so the switch is now off; the option is still there. `npm run agent -- --debug` writes the CLI debug log (with the `Connection established with capabilities` line) to `.debug/`.
- **Result (3 turns, $0.019 notional):** `core_list_orgs`, then one `ask_aep_agent` call with `org_id` set to the trial org. It returned `completed` with no follow-up question. Coworker reported the org's sandbox (`prod`), one Adobe Experience Platform sub-org, an empty AEP sandbox list, access denied for Customer Journey Analytics data views, and no Workfront instances. It had no entitlement inventory tool, so it inferred AEM Sites from the org name. It said it changed nothing. It did not see AEM programs; the AEM MCP server is the one that sees AEM environments.
- **Side effect:** each `ask_aep_agent` call creates a Coworker conversation ("episode") in your account, viewable at `https://experience.adobe.com/coworker/<episode_id>`. That is one reason the tool is not marked read-only.

### claude.ai connector, for comparison

Full write-up: [docs/2026-12-04-claudeai-coworker-connector.md](docs/2026-12-04-claudeai-coworker-connector.md). In short:

- The claude.ai "Adobe CX Enterprise Coworker" connector would not connect for the author. The exact error text has not been captured yet. An agent cannot capture it: Claude in Chrome refuses claude.ai Settings and Plugins pages under any permission setting, so a person has to click Connect and record where it stops.
- The same server URL works from this POC's own OAuth client, as shown above.
- In claude.ai the connector's OAuth client, redirect URI and token storage belong to claude.ai, and a failure there is opaque. Here every hop is visible: discovery, registration, the IMS hand-off, the code on localhost, the token claims, and the MCP reply.
- A `claude setup-token` token can only make model requests, so claude.ai connectors are never available to an SDK run on that token. The CLI debug log says so directly: `[claudeai-mcp] Missing user:mcp_servers scope (scopes=user:inference)`.
- Candidate causes are in the doc, all unverified. The modern-handshake zero-tools behavior would look like "connected, no tools", not a failed connect, so it is not a good fit for that symptom.

## Layout

```
src/setup.ts            first-run check: Node, .env from .env.example, next steps
src/hello.ts            Gate 1 hello world (+ --no-token negative control)
src/lib/claude-env.ts   allowlisted child env, .env parsing, token checks
src/adobe/servers.ts    Adobe MCP endpoints (from Adobe docs)
src/adobe/oauth.ts      discovery, DCR, PKCE, loopback callback, token cache, refresh, revoke
src/adobe/mcp-http.ts   minimal MCP Streamable HTTP client for diagnostics
src/adobe-login.ts      login probe: discover, register, sign in, initialize, tools/list
src/agent.ts            Gate 2: Agent SDK + Adobe MCP, read-only by default
src/lib/readonly.ts     read-only tool classifier
src/inspect-jwt.ts      local JWT inspector
src/reset.ts            revoke + wipe Adobe state and the POC Chrome profile
docs/                   dated write-ups (claude.ai Coworker connector)
```

Gitignored local state: `.env`, `.claude-config/`, `.adobe-auth/`, `.browser-profile/`, `.debug/`.

## Sources

- [Using MCP with AEM as a Cloud Service](https://experienceleague.adobe.com/en/docs/experience-manager-cloud-service/content/ai-in-aem/mcp-support/using-mcp-with-aem-as-a-cloud-service) (endpoint, supported clients, allowlist check, read-only categories)
- [AEM MCP Server overview](https://experienceleague.adobe.com/en/docs/experience-manager-learn/cloud-service/ai/mcp-servers/overview)
- [Set up Claude with the AEM MCP server](https://experienceleague.adobe.com/en/docs/experience-manager-cloud-service/content/ai-in-aem/mcp-support/chat-applications/setup-claude)
- [Adobe CX Coworker Gateway overview](https://experienceleague.adobe.com/en/docs/cx-enterprise-ai/experience-cloud-ai/mcp/overview)
- [Adobe CX Enterprise Coworker for AI platforms](https://experienceleague.adobe.com/en/docs/coworker/content/ai-platforms) (supported platforms)
- Claude Agent SDK docs: [MCP](https://code.claude.com/docs/en/agent-sdk/mcp), [TypeScript reference](https://code.claude.com/docs/en/agent-sdk/typescript), [configuration](https://code.claude.com/docs/en/agent-sdk/configuration)
- The credential-stripping pattern comes from [anima-mesh](https://github.com/jackzhaojin/anima-mesh) (`src/providers/claude-agent-sdk.ts`, `references/poc/claude/agent-sdk-skills-poc/`).
