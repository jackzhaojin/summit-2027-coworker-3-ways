# Initial intent: the story app

Date: 2026-12-04, started about 23:20 US Eastern, ran into 2026-12-05
Author: Jack Jin, with Claude Code
Status: built and tested with a mock Coworker and live read-only lookups. See `status-and-next.md`.

## What Jack asked for

After reading the first ai-docs folder into context, Jack set the direction for the story app (the first next piece in `../2026-12-04-intent-and-first-poc/status-and-next.md`):

> "the dream here is to kind of have this, AI knows a lot, and the AI could use coworker as AI's coworker, right? And then the concept here is that AI has a goal, right? It's going to do all the work completely. However, it does not have, the semantic and procedural memories, right, of coworker."

> "we haven't worked our exact storyline and our use case, but maybe build out enough generic code so that it all works. Basically, be able to use coworker to do stuff"

> "We might use content supply chain later, but yeah, don't worry about access for now."

On triggers: "maybe it's a work front trigger, maybe it's other triggers, but maybe it's like, hey, a Jira ticket got opened ... or any Notion ticket. I wouldn't worry about what the trigger is for now. We'll wire that in later."

On the demo: "of course this needs to be demoed. So there has to be some display of things ... a user interface kind of showing off where it is in the process". The Claude Agent SDK orchestrates and uses CX Coworker as a tool.

Then: "Go deep and thorough - think about a presentation and dashboard on what AI agent is doing, observability and tracability for this demo is important, what cx co worker returns, etc"

## What that means in the build

- **An agent with a goal.** A work item arrives through a trigger, and the agent owns it end to end: plan, work, deliverable.
- **Coworker as the agent's coworker.**
  - Claude brings general knowledge and owns the decisions.
  - Coworker brings the Adobe semantic memory (what is in the org) and procedural memory (how the work is done there).
  - The agent records what it learns from Coworker, sorted into those two kinds.
- **Generic, not scripted.** Any goal, sample work items, and a generic trigger. The storyline and use case are open.
- **A display made to be presented.** It shows:
  - who holds the work (Claude, Coworker, a person);
  - what the agent is trying to do now and how it is using Coworker;
  - the plan, what Coworker returns, and what was learned;
  - full observability and traceability of every call.
- **Easy to demo.**
  - A mock Coworker for rehearsal without Adobe access.
  - Replay of recorded runs for pre-recorded demos.
  - A presenter mode, and id masking for recordings.

## Constraints carried over

From `CLAUDE.md` and the first session:

- The repo is public. Personal accounts only, no secrets, no instance ids in anything committed.
- Read-only against Adobe by default. `ask_aep_agent` starts a Coworker conversation, so it runs only when named for a run.
- The SDK runs on a Claude subscription token only, with the POC's credential isolation.
- Copy from the POC, never import it.
- No em dashes.

"Don't worry about access for now" was read as "don't depend on which Adobe products or orgs we can reach", which led to the generic agent and the mock. It was not read as lifting the read-only rule above, which stays as written. Jack can say otherwise.

## Open questions

- The storyline and use case for the talk (Jack and Gary).
- Whether a live `ask_aep_agent` run from the app is wanted now, and in which org.
- What Coworker's live `input_required`, `suspend` and `artifacts` payloads look like. They have never been observed.
- Which triggers the talk uses (Workfront, Jira, Notion), and their payloads.
