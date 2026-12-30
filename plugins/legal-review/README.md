# legal-review plugin

One install lets an agent ask another agent. Coworker sends marketing copy to a made-up company's own legal review agent and gets back a judgement:

- **a skill**, [skills/marketing-legal-review](skills/marketing-legal-review/SKILL.md), that says when to ask Legal, how it differs from a brand check, and how to report the answer;
- **an MCP server connection** to [mcp-servers/legal-review](../../mcp-servers/legal-review/), at `https://legal-mcp.jackzhaojin.com/mcp`, with two read-only tools.

The company and its policies are made up. Nothing here is legal advice.

Install it the same way as [campaign-approvals](../campaign-approvals/README.md): in Coworker, Sync the `coworker-3-ways` marketplace, then Install `legal-review`; in Claude Code, `claude plugin install legal-review@coworker-3-ways`. The two plugins work together: one says where a campaign stands, the other says whether its copy can run.

`tool_timeout_seconds` is 60 in [.mcp.json](.mcp.json), and the server's agent gives up at 45, so the caller always gets an answer.

Try: "Can we send this rewards email? Subject: Earn unlimited points! Body: Turn on location and get free gear at every trailhead."
