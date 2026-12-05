# apps

Runnable programs. Each app has its own folder with `package.json`, `README.md` and `.env.example`.

| App | What | State |
|---|---|---|
| [coworker-orchestrator](coworker-orchestrator/) | The story app. A goal-driven Claude Agent SDK agent that owns a work item and uses Adobe CX Coworker as its coworker for the Adobe know-how it lacks (semantic and procedural memory). Comes with a live dashboard that shows who holds the work, what the agent is doing, what Coworker returns, what it learned, and a full trace, with replay and presenter mode. Triggers: dashboard, samples, webhook, CLI. Coworker can be mock, live or replayed. | **Working** (2026-12-05): mock runs end to end, live read-only lookups. A live `ask_aep_agent` run from the app has not been made yet. |

It builds on what the [POC](../references/poc/claude/cx-coworker-agent-sdk-poc/) proved: running on a Claude subscription token, signing in to Adobe's MCP servers with its own OAuth client, and the legacy MCP handshake Coworker needs.
