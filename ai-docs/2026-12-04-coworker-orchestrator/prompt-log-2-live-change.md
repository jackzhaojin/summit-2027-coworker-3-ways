# Prompt log 2: one live change in AEM Assets, approved through Coworker

Date: 2026-12-05, about 08:20 to 09:30 US Eastern
Session: the same Claude Code session as prompt logs 0 and 1, on `main`.

How the first approved change went, in order. Jack's words are quoted where they set direction. Account details, ids, host, environment and brand names, and quotes of Coworker's answers or AEM's errors are left out.

## 1. Direction

The live round ended with a question: should Claude approve one live Coworker plan, which makes a real change in the trial org? Jack answered: "Yeah, let's get it tested end to end. And yeah, let's use the agents... let's give it a try. I know we have AM [AEM] assets, so if you can try to use it to AM assets, that would be good. And this will be a agentic MCP connection."

Claude read that as:

- **One change, in AEM Assets, in the trial org.** Claude approves it on Jack's behalf.
- **Through the agents.** The Claude agent asks Coworker over MCP, and Coworker makes the change. Claude does not write to AEM itself.
- **Everything else stays as before:** the org pin, live runs one at a time, and every other plan, change or permission declined.

## 2. What Coworker can reach in AEM Assets, read-only

- **A direct question to Coworker** (`npm run probe`, about 160 s). Coworker found the AEM author environment. Its direct route to AEM's APIs was refused, because its client is not on the environment's allowlist. It switched to AEM's MCP server, which worked for reads, and listed the top-level folders of AEM Assets from an asset search. It said AEM's folder API returned server errors.
- **The same reads with Jack's own read-only AEM sign-in.** Claude used the AEM MCP server directly.
  - The folder API returned a server error here too, so creating a folder was ruled out.
  - Listing collections worked (none yet), and so did asset search.
  - That gave a baseline: 0 collections, and an asset count to compare against.

## 3. Choosing the change

The advisor reviewed the plan before anything ran. The change: **one new, empty collection with a unique demo name**. It adds one object, edits nothing that exists, and is easy to check by count. The rules for the run:

- **The agent run itself:** the dashboard, live, with `ask_aep_agent` on ask. A new sample work item, MKT-106, says what to create, says to change nothing else, and asks to see the plan first.
- **Read every card before answering it.** Approve only a plan that is exactly that change. Decline anything wider.
- **On `needs_auth`, stop for Jack.**
- **At most three attempts.** No writes through the AEM MCP server's write tool.
- **Check AEM after every attempt** with Jack's read-only sign-in, and leave a created collection in place for Jack.

The app's read-only AEM connection (`AEM_MCP=on`, local `.env`) was turned on, so the agent could check Coworker's work itself.

## 4. The runs

| Run | What happened | Coworker turns | AEM after |
|---|---|---|---|
| LC0 | The agent's plan had it approving the change itself before going to Coworker. Claude stopped the run. Its question showed it had already worked out that only Coworker could write. | 0 | unchanged |
| LC1 | The agent asked Coworker for the change, plan first. Coworker's plan: one create call for an empty collection, then a read-only check. Claude approved it, adding "run only that one call", and Coworker took the extra words as a change request: it sent a revised plan without its own check. A plain "Approve." ran it. Coworker made the one create call, AEM rejected it because a required type field was missing, and Coworker stopped as told. | 3 | unchanged |
| LC2 | A follow-up work item: look up the missing field's values first. Coworker said its schema for the create call has no such field. The agent stopped before any write. | 1 | unchanged |
| LC3 | The last attempt named the type and visibility values from Adobe's published experimental Assets API (its "metaall" bundle, which lists them for collections). The agent asked the person (Claude, standing in for Jack) to approve the exact request on the agent's own card, then asked Coworker to "please create" it without asking for a plan. Coworker made the write at once, with no approval step of its own. It also left out the two fields the request named. AEM rejected it the same way. The agent read the collections list afterwards: still empty. | 1 | unchanged |

Nothing in AEM changed: each check after a run found 0 collections and the same asset count.

## 5. What the runs showed

- **The approval path works end to end, live.** Coworker's plan reached the person, the person's reply went back word for word, Coworker carried out the approved plan against AEM, and the failure came back to the agent and into the run's outcome.
- **A plain approval runs a plan. More words make Coworker revise it.**
- **Coworker showed a plan when asked for one.** Asked once to "please create" something, without a word about a plan, it acted at once.
- **What Coworker sends can differ from what it was asked to send.**
- **AEM's collection create call needs a field that Coworker's schema does not show.** Adobe's published create schema doesn't show it either. That mismatch blocked the change, not the agents.

## 6. Fixes

- **The prompt has a "Changes in Adobe" section.** The agent asks Coworker for its plan in the same message as the change. Coworker's plan is the approval. The agent never asks the person to approve a change itself, never tells Coworker that a change is approved, and does not retry a failed change unless the person asks. When it has the read-only AEM connection, it checks Coworker's change itself.
- **The relay card offers only the app's replies.** Before, a relay of any kind other than a plan approval showed options the agent wrote, so one click would have sent Claude's words as the person's reply. A plan approval now offers "Approve." and "No, do not run it.", with a note that any other words read as changes.
- **Under Allow, the dashboard now warns** that nobody reads the agent's message first, and Coworker can act on it without a plan.
- **The mock has a collection flow.** It shows a plan, runs it on a plain approval, sends it back revised when the reply adds anything, and stops on a no. MKT-106 is recorded as a third replay fixture.
- **A browser test drives that flow in mock mode.** It passed 4 of 4 times. A test isolation bug in the orphaned-run test was fixed on the way.

## 7. The recheck, live

MKT-106 ran once more against live Coworker with the new prompt (LR1).

- The agent went straight to Coworker and asked for its plan. It asked the person nothing of its own.
- The plan card showed the app's two replies and the note.
- Claude declined with "No, do not run it.", and nothing was created.

Tally for these runs: 8 `ask_aep_agent` calls in 5 conversations, 2 create calls made by Coworker, both rejected by AEM, 0 changes.

## 8. Open

The values Adobe's experimental API names for the missing field never reached AEM: Coworker left them out of its call in LC3. So the open question is whether Coworker will send a field its own schema does not list. Ways forward:

- **One more plan-first run** (the advisor's pick), approved only if Coworker's own plan shows both fields in the request. It needs Jack's yes.
- **A collection Jack makes by hand,** so a read-only call can show the field as AEM stores it.
- **A different small change that Jack names,** such as an edit on the supported asset metadata path.
- **The request schema, from Adobe.**

Until then, every live run that would change Adobe stays declined.

## 9. After the review

The advisor's review of this write-up found two errors. It said the last attempt tested Adobe's values, and it gave a wrong reason for skipping the live suite: the prompt had changed, and `AEM_MCP=on` now attaches AEM to every live run. Both were corrected. The live suites were run again, with the AEM connection attached: `npm run test:live` 6 of 6 (5 calls in 3 conversations) and the live browser test 1 of 1 (2 calls in 1 conversation). Since the live work began, that makes 42 calls in 24 conversations. A test was added for the relay-card fix. Writing that test exposed an older bug: a run followed read-only showed clickable plan replies, which would have tried to answer a run this server does not own. They are hidden now.
