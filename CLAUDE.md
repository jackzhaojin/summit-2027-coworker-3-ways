# summit-2027-coworker-3-ways

Working agreement for people and AI agents in this repo. `AGENTS.md` is a symlink to this file, so Claude Code, Codex and other agents read the same rules. Before working in a subfolder, also read its `README.md`.

**Start here:** the newest folder in `ai-docs/` says where things stand and what is next. Today that is `ai-docs/2026-12-30-v0.3-chatgpt-and-legal-agent/` (v0.3.0: what works live today, ChatGPT using Coworker, the legal review agent for pattern 3, the demo scripts): read `initial-intent.md`, `prompt-log-0-build.md`, `decisions.md`, `test-results.md` and `status-and-next.md`, in that order. Before it, `ai-docs/2026-12-05-v0.2-adobe-look-and-digital-twin/` (v0.2.0: one Adobe-inspired dark theme and stage frame for everything shown, the digital twin stage for pattern 2, the call board rebuilt for pattern 3, real captures of Coworker's UI): read `initial-intent.md`, `prompt-log-0-build.md`, `decisions.md`, `test-results.md` and `status-and-next.md`, in that order. What v0.1 built is in the folders before it. `ai-docs/2026-12-05-campaign-approvals-mcp/` (pattern 3: our MCP server and plugin, used by Coworker): read `initial-intent.md`, `prompt-log-0-build.md`, `prompt-log-1-review-and-data-edit.md`, `decisions.md`, `test-results.md` and `status-and-next.md`, in that order. The story app (pattern 2) is in `ai-docs/2026-12-04-coworker-orchestrator/`: `initial-intent.md`, `prompt-log-0-story-app.md` to `prompt-log-3-talk-docs.md`, `decisions.md`, `test-results.md`, `status-and-next.md`. The folder before it, `ai-docs/2026-12-04-intent-and-first-poc/`, has the project's intent and the POC. A first draft of a project film was made on 2026-12-05 and set aside (Jack: "We're just gonna leave it and know we can produce a film"); its notes are in `ai-docs/2026-12-05-project-video/`, starting with `status-and-next.md`.

## What this is

Code, demos and references for the Adobe Summit 2027 Skill Exchange session "3 Ways to Use Coworker" (Jack Jin and Gary Howell). Three architecture patterns for Adobe CX Enterprise Coworker across the content supply chain, told as one campaign demo:

1. **Out of the box:** Coworker with Workfront, AEM and Brand Intelligence, pure Adobe.
2. **Inbound:** an external enterprise AI calls Coworker as an MCP or A2A endpoint.
3. **Outbound:** Coworker calls external MCP servers we build for campaign and brand data.

See [README.md](README.md) for the vision and status.

## Layout and where new work goes

```
patterns/<n>-<name>/   story beats, demo script, which pieces the pattern uses
apps/<name>/           runnable programs (the Claude Agent SDK story app first)
mcp-servers/<name>/    MCP servers we build, and mocks for recorded demos
skills/<name>/         agent skills (SKILL.md folders)
plugins/<name>/        Claude Code plugins bundling skills and MCP connections
references/poc/<tool>/<name>/   proofs of concept and evidence, not product code
ai-docs/yyyy-mm-dd-<slug>/      AI working docs: intent, prompt logs, decisions, status
docs/                  talk material for people
```

- A question like "does this hop work at all?" starts as a POC in `references/poc/`. Once it works and something else needs it, build the reusable piece in `apps/`, `mcp-servers/`, `skills/` or `plugins/`. Do not import POC code from product code; copy what you need.
- Every app, server and POC has its own `package.json`, `README.md` (how to run, what it proved) and `.env.example` with variable names only.
- No root `package.json` or workspaces until two pieces share code that needs installing. Then add npm workspaces. Shared plain files (CSS, fonts) can live in `packages/` without a `package.json`, read by path, as `packages/theme/` does (see its README).
- The plugin marketplace manifest goes in `.claude-plugin/marketplace.json` at the root, added with the first plugin.
- A write-up for people about the talk or the demo goes in the root `docs/`, named `yyyy-mm-dd-topic.md` and listed in `docs/README.md`. It must read on GitHub with nothing to run: a Mermaid block, or a small GIF rendered from an HTML source next to it (see `docs/README.md`). Later work gets a new dated file; an old one stays as the record of its day.
- A write-up about one piece (like the claude.ai connector capture) goes in that piece's `docs/`, named `yyyy-mm-dd-topic.md`. Working notes about the project go in `ai-docs/` (next section). Times are US Eastern. No new markdown files at the repo root.

## ai-docs

`ai-docs/` is the AI-facing record of how the work went: intent, prompt logs, decisions, results and status, so any agent or person can pick it up cold. Same convention as Jack's other repos.

- One folder per working session or body of work: `ai-docs/yyyy-mm-dd-<slug>/`, dated by when it started. No files at the top level of `ai-docs/`.
- One file per logical step inside it. The folder carries the date, so file names do not repeat it. Usual files:
  - `initial-intent.md`: what and why, constraints, open questions.
  - `prompt-log-<N>-<topic>.md`: how the session went, in order, quoting the person's words where they set direction (N counts from 0 within the folder).
  - `decisions.md`: each decision, why, and who made it.
  - `status-and-next.md`: done and verified (with evidence), done but not verified, waiting on a person, next steps.
  - Results files (`<topic>-results.md`) for anything measured.
- At the end of a working session, update `status-and-next.md` or start a new dated folder, and point the "Start here" line above at the newest folder.
- Record why and what happened, not how the code works. Link to READMEs and code instead of copying them.
- The public repo rules below apply here too: no account details, ids or employer names, even in quotes.

## Public repo rules

This repo is public. These are hard rules.

- Personal accounts and trial or sandbox orgs only. Never name an employer, a client, or either presenter's firm. No employer tools or data.
- Never commit secrets: Claude tokens, API keys, client secrets, access or refresh tokens, `.env` files, OAuth caches (`.adobe-auth/`), Claude config dirs (`.claude-config/`), browser profiles, debug logs.
- Never commit run data that identifies an instance: IMS org ids, IMS user ids, AEM program and environment ids, author or publish hosts, site names, sandbox URLs, Coworker episode ids, email addresses. Use placeholders such as `<org-id>@AdobeOrg` or `author-p<program>-e<env>`.
- A possible security weakness in an Adobe or Anthropic service gets reported privately to the vendor. It is never published here.
- Before every push, read the staged diff (`git diff --cached`) for all of the above.

## Adobe access

- **A new org, or the old one is gone:** follow [docs/2026-12-31-rebuild-our-adobe-setup.md](docs/2026-12-31-rebuild-our-adobe-setup.md). When you add or change anything in Adobe, add it to that guide the same day.
- Read-only by default. Tools that write, or that start work inside Adobe (such as Coworker's `ask_coworker`, which creates a conversation), run only when named for that run (`--allow` in the POC).
- People sign in themselves and paste their own tokens into gitignored `.env` files. Agents never type passwords or tokens, and never print token values: show only names, claims and expiry.
- Adobe's Coworker docs say Coworker cannot be connected to custom agentic harnesses outside the supported AI platforms. Describe results from our own clients as observations, not a supported path.
- Coworker's main MCP tool is `ask_coworker`. It was `ask_aep_agent` until some time in December 2026, so recordings and notes from December 4 and 5 use that name: code reads both and calls only the new one. Adobe can change tools without notice, so run `npm run probe -- tools` in the story app before a live session.
- On 2026-12-04 the Claude Code CLI (2.1.337) saw 0 Coworker tools under its default MCP handshake and needed `MCP_PROTOCOL_NEGOTIATION=legacy`. On 2026-12-30 it sees all 7 without it. The switch is still in the code if it comes back.
- What the trial org has is AEM brand governance (Experience Context). Adobe documents Adobe Brand Intelligence separately, as part of GenStudio, so in write-ups name what was used. What the talk calls it is Jack and Gary's decision.
- ChatGPT reaches Coworker through Adobe's own plugin. Asking it which org it uses prints org ids and an email address, so never do that on a recording.
- A suspended Coworker turn (`status: "input_required"`) carries its questions in `suspend.questions`, not in `response`, and the model never sees `suspend`. Show the person what the structured reply holds; see the story app README.
- Live tests (`npm run test:live`, `E2E_LIVE=1`) create Coworker conversations in the signed-in account. They are opt-in, pinned to `COWORKER_ORG_ID`, and decline every plan or change unless Jack names one.
- A change in Adobe is made by Coworker and approved on Coworker's own plan, with a plain "Approve." (live, any other words read as changes to the plan). Live, Coworker showed a plan when asked for one, and once made a write without one when not asked, so ask for the plan in the same message as the change. Agents never write to AEM themselves. See the story app README, "Changes in Adobe".

## MCP servers and Coworker plugins

- Remote MCP servers run on Cloudflare Workers, one Worker per server, on a purpose-named hostname `<purpose>-mcp.jackzhaojin.com`. Never a bare `mcp.` (Jack). Log every Cloudflare change in Jack's private Cloudflare change log (outside this repo).
- Use the official MCP TypeScript SDK v2 (`@modelcontextprotocol/server`) with stateless Streamable HTTP, so 2025-era clients (Coworker speaks 2025-11-25) and 2026-07-28 clients both work.
- Guard `/mcp` with the SDK's `hostHeaderValidationResponse` and `originValidationResponse`: the server's own hostname and localhost pass, other origins get 403. Coworker sends no Origin header, so it is not affected.
- This repo is a plugin marketplace (`.claude-plugin/marketplace.json`) that Coworker installs from GitHub `main`. A plugin's `.mcp.json` must carry both shapes: `mcpServers` for Claude Code and `mcp_servers.servers[]` (`name`, `source`, `transport: streamable_http`, `tool_timeout_seconds`) for Coworker. Coworker ignores the Claude Code shape. Set `displayName`, bump the version on every change, run `claude plugin validate`, then in Coworker Sync the marketplace and Update the plugin. See `plugins/README.md`.
- A server's data change needs `npm run deploy`. A push to `main` only updates the plugin and its skill.
- Tests compute what to expect from the server's data file and never name a record, so a data edit never blocks a deploy.
- Tests are integration tests against the running server: real MCP clients on both protocol generations, the MCP Inspector CLI, the official MCP conformance suite (with the scenarios a server cannot pass listed as expected failures), an agent with the plugin loaded, and Coworker. Prove a Coworker fetch with the Worker's log (`npm run tail`) and facts that exist only in the data.

## Claude side

- Agent SDK programs run on `CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token`. Build the SDK child env from an allowlist so no shell `ANTHROPIC_*` or `CLAUDE*` variable decides which credential runs (see the POC's `src/lib/claude-env.ts`).
- A setup-token session has only `user:inference`, so claude.ai connectors are never available to it. Bring your own MCP server config and token.
- Claude in Chrome cannot open claude.ai Settings, Customize or Plugins pages. A person has to click through any claude.ai connector or plugin flow.

## Code

- TypeScript, ESM, Node 22 (`.nvmrc`). `tsx` runs scripts; `tsc --noEmit` typechecks.
- Code must run on macOS and Windows. Use cross-platform helpers (for example the `open` package) instead of shell commands like `open -a`.
- Check current library docs (for example with Context7) before writing code against a library; versions move fast.

## Writing

- No em dashes or other unicode dashes. Use a plain hyphen.
- Say what was tested and what was not. Mark guesses as unverified.

## Git

- Work on `main`. Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`).
- Stage exact paths, never `git add -A` or `git add .`. Several people and agents share checkouts.
- Never force-push.
- Recordings, renders and other large media stay out of git.
- Playwright output goes to `.playwright-cli/` or `.playwright-mcp/` (gitignored).
