# apps

Runnable programs. Each app has its own folder with `package.json`, `README.md` and `.env.example`.

| App | What | State |
|---|---|---|
| [coworker-orchestrator](coworker-orchestrator/) | The story app. A goal-driven Claude Agent SDK agent that owns a work item and uses Adobe CX Coworker as its coworker for the Adobe know-how it lacks (semantic and procedural memory). Comes with a live dashboard that shows who holds the work, what the agent is doing, what Coworker returns, what it learned, and a full trace, with replay and presenter mode. Triggers: dashboard, samples, webhook, CLI. Coworker can be mock, live or replayed. | **Working** (2026-12-05): runs end to end against a mock Coworker, and live in a trial org, where Coworker's questions and plans reach a person. One approved change was attempted in AEM Assets; AEM rejected the call, so nothing changed. Since v0.2.0: the **digital twin stage** (`#/stage/<run-id>`), the run full screen for pattern 2, live and recorded. |
| [approvals-board](approvals-board/) | A call board for pattern 3. A local page that shows each MCP request reaching the [campaign approvals server](../mcp-servers/campaign-approvals/) as it arrives: who sent it, what it asked for, and the campaign data the answer comes from. Live from the Worker's log, or a replay of a saved session. It only reads: it never calls the MCP server, Coworker or Adobe. | **Working** (2026-12-05): rebuilt on the shared stage frame in v0.2.0; 29 integration checks and 9 browser tests pass, and it ran live while Coworker called our server (9:34 PM ET). |

Both wear one look, `packages/theme/` (an Adobe-inspired dark theme and the stage frame); see its README.

The story app builds on what the [POC](../references/poc/claude/cx-coworker-agent-sdk-poc/) proved: running on a Claude subscription token, signing in to Adobe's MCP servers with its own OAuth client, and the legacy MCP handshake Coworker needs.
