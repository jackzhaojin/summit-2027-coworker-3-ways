# references: proof-of-concept lineage

Proofs of concept and evidence that inform the real pieces. **Not product code**: nothing in `apps/`, `mcp-servers/`, `skills/` or `plugins/` imports from here. Each POC is self-contained, with its own `package.json`, `README.md` and `.env.example`.

## poc/claude: Claude Agent SDK studies

- [`cx-coworker-agent-sdk-poc/`](poc/claude/cx-coworker-agent-sdk-poc/): the Claude Agent SDK on a Claude subscription token, signing in to Adobe's AEM and CX Coworker MCP servers with its own OAuth 2.1 client (DCR, PKCE, localhost callback). Lists tools, makes read-only calls, and got an answer from Coworker's main tool (then `ask_aep_agent`, now `ask_coworker`). Includes a dated write-up of the claude.ai Coworker connector failure. First proof for pattern 2.

## Hygiene

Imported from a local, private working copy after a secrets scan, with instance-specific run data removed. Anything added here must pass the same bar: no credentials, no org or user ids, no sandbox or author URLs, no employer or client names.
