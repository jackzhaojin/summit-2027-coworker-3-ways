# Initial intent: pattern 3, Coworker fetches campaign approval status from our MCP server

Date: 2026-12-05, about 13:00 US Eastern. Same Claude Code session as the story app folder (`../2026-12-04-coworker-orchestrator/`), on `main`.

## The ask

Jack, after the first write-up was done:

> let's work on the second use case. Basically using MCP's marketplace to fetch something. So for this case, let's use something that's very proprietary. Let's say you're saying, this usually is content supply chain. Maybe let's say fetch latest campaign approval status, right? And then maybe you'll return a list, and you'll be like, hey, these are the campaigns that's approved, and this is the details, right? So that AI can then call them and maybe have a get list and get detail for this thing.

> you'll need to obviously build an MCP server. I still like TypeScript over [Python] ... use the latest MCP server ... Use the most popular MCP server library ... Let's get a thing hosted. It can be mocked up. Data can be a JSON file. We don't need a database or anything, but it should be easily changeable by AI or human to adding more data.

> coworker would use the capability to make decisions ... the idea here is that to prove out that, hey, your campaign status, you don't have to paste them in. AI can kind of fetch it.

> let's have this run until it's done.

Then, while it ran:

- "validated by you and tested by you thoroughly ... I value integration testing over unit testing. I think unit testing is a waste of time, but integration testing, make sure things actually work, is well worth maintaining."
- "use the Chrome MCP capability if you need to log into Coworker and do anything. I'm logged in right now ... use my Chrome to change Coworker settings, adding the marketplace skills. Go ahead and push to Git ... If you need Adobe's Coworker to look at the latest things, just from main, it's perfectly fine."
- "Do a agentic loop where, you make sure it's thoroughly tested before exiting the loop ... You can test it using the coworker chat using my Chrome MCP, and it's all working."
- "mcp endpoint deployment need to be accessible via cloudflare ... i would prefer not to use containers unless we need to"
- "oh ofc map an mcp domain to it, and my github needs to be able to have skills and mcp as part of the plugin"
- "let's not have mcp.jack[zhaojin.com] ... Let's not make that my main MCP server ... Just don't name it generic MCP for the domain name."

## Jack's choices (multiple choice, 2026-12-05)

| Question | Answer |
|---|---|
| Hosting | "cloudflare workers for sure", done the way his other Cloudflare Workers projects are |
| Auth | No auth: made-up, read-only data |
| Data | Trail Season, the story app's made-up brand |
| Tools | List and detail, read-only |

## Constraints taken from the repo and the session

- Public repo: made-up data only, no org names or ids, no Coworker answers quoted beyond what the made-up data says.
- Live Coworker work stays read-only: no plan or change is approved (live changes have been on hold since the morning).
- Cloudflare changes are logged in Jack's private configs repo with rollback steps.
- Integration tests only, run by Claude, including through Coworker itself.
