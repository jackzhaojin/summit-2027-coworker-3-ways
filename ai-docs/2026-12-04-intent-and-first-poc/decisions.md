# Decisions and the thinking behind them

Date: 2026-12-04 (US Eastern)

Each entry says what was decided, why, and who decided. Read this before changing any of it.

## Claude side

- **The Agent SDK runs on a Claude subscription token, never an API key.** Jack's ask ("the OAuth version"). The SDK spawns a CLI that will take any credential it finds, and a shell launched from Claude Code carries `ANTHROPIC_BASE_URL` and many `CLAUDE_CODE_*` variables. So the child env is built from an allowlist, `CLAUDE_CONFIG_DIR` points at an empty POC folder, and a negative control (token withheld must fail) proves which credential ran. `accountInfo().tokenSource` confirms it by name.
- **No claude.ai connectors from the SDK.** A `setup-token` token carries only `user:inference`; the CLI logs "Missing user:mcp_servers scope". So every program here brings its own MCP config and Adobe token.
- **`MCP_PROTOCOL_NEGOTIATION=legacy` for Coworker only.** The CLI's newer handshake gets "no tools" from Coworker. Found by comparing the CLI debug log with a raw MCP client. It is undocumented, so it is set per server (`legacyMcpHandshake` in `servers.ts`), not globally.

## Adobe side

- **Our own OAuth client instead of the claude.ai connector.** The connector would not connect and its failures are opaque. Our own client makes every hop visible: discovery, registration, IMS hand-off, the code on localhost, token claims, the MCP reply. Gate 2 was allowed to start only after probing showed dynamic registration and a localhost redirect are accepted.
- **Sign in through the user's main Chrome by default.** Jack's Adobe ID goes through Google SSO, and a fresh browser profile made that painful. An isolated profile stays available as `--browser chrome-profile`, and `reset` never touches the main profile.
- **Read-only by default, enforced three ways.** Read-only scopes on the AEM token, an allowlist of tools by exact name (with blocked tools denied), and `canUseTool` denying the rest. Jack's rule until he says otherwise. `ask_aep_agent` is not read-only (it starts a Coworker conversation), so it runs only when named with `--allow`; Jack approved it for the first run.
- **Results from our own client are observations, not a supported path.** Adobe's Coworker docs say custom agentic harnesses are not supported. We say so wherever results are reported, and ask Adobe before the talk depends on it.

## Repo

- **One tiered monorepo** (Jack): `references/` proves a hop works, `apps/`, `mcp-servers/`, `skills/` and `plugins/` are the reusable pieces, `patterns/` ties them into the story. Room was made for every piece Jack named, each as a README only, so nothing is built before it is needed.
- **The POC lives in `references/poc/claude/`**, like Jack's anima-mesh. Product code never imports from it.
- **Fresh git history for the public repo.** The original POC's history had org ids and hosts in it. It stays in a private local copy; the public copy was scrubbed and scanned before the first push.
- **No root `package.json` or `.env.example` yet.** Nothing at the root reads them. Each piece has its own. Workspaces come when two pieces share code; the marketplace manifest comes with the first plugin.
- **Easy for others to run.** `npm run setup`, cross-platform browser opening through the `open` package, Windows variables in the child env allowlist, and a quick start in the POC README (Jack's ask). The Windows path is written but untested.
- **A possible security weakness found in an Adobe service stays out of the repo.** It goes to Adobe privately.
- **AI working docs go in `ai-docs/yyyy-mm-dd-<slug>/`**, the same convention as Jack's other repos (Jack, 2026-12-04). `docs/` is for the talk itself.
