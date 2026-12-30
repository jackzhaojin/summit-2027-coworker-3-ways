# Demo 3 script: Coworker asks your company

About 5 minutes, in two halves. **Why it matters:** Adobe should not need a copy of everything you know. Coworker does the work and asks your systems at the moment it needs them.

- **3A, it fetches a fact:** Coworker reads a campaign's approval status from our server, just in time.
- **3B, it asks for a judgement:** Coworker sends copy to the company's **own legal review agent** and gets back a decision. One agent asks another.

State on 2026-12-30: 3A **ran live** today. 3B **ran live** twice, in the same chat. See [what works today](../../docs/2026-12-30-what-works-today.md).

## Before you start

- In Coworker, **Customizations > Marketplaces**: Sync `coworker-3-ways`. Under **Plugins**, both **Campaign approvals** and **Marketing legal review** are installed.
- Start the call board (`npm start` in `apps/approvals-board`) next to Coworker, or `npm run tail` in each server's folder.
- Run `npm run test:model` in `mcp-servers/legal-review` an hour before. Free models change and get busy; it says which one answers and how fast.
- Use one chat for both halves. Coworker then connects the two answers by itself.

## 3A: the flow (about 2 minutes)

| # | Say | Type in Coworker | You should see | State |
|---|---|---|---|---|
| 1 | "I'm in Coworker now. I don't paste a status report in." | "Is the Trailhead Check-in Rewards campaign ready to launch? Check its approval status with the campaign approvals tools. Read only, please don't change anything." | It loads the Campaign Approval Status skill, calls our server, and answers: not ready, one privacy blocker, waiting on Brand | **run** |
| 2 | "Adobe never stored that. It asked us, just now." | Show the call board | Coworker's requests as they arrived | **run** (log checked) |

## 3B: the flow (about 3 minutes)

| # | Say | Type in the same chat | You should see | State |
|---|---|---|---|---|
| 3 | "The rewards email is written. Our lawyers have their own rules, and their own AI." | "Here is the rewards email. Can we send it? Ask our legal review. Subject: Earn unlimited points at every trailhead! Body: Turn on location, check in and get free gear. Hurry, before it's gone." | It loads the Marketing Legal Review skill and calls the legal agent, about 30 s in all | **run**: the review itself took 14 s |
| 4 | "It didn't look up a rule. Another agent read our policies and argued with the copy." | Point at the table | The decision **needs counsel**, each finding with a policy number and the exact words, and a rewrite | **run**: 5 findings, then 7 |
| 5 | "And it knows what it can't decide." | Point at the location finding | A person in Legal must decide, which is the same blocker 3A found (PRIV-2208). Coworker says so itself | **run** |
| 6 | "The AI can be wrong. So code checks it." | Point at a `[confirm: ...]` or a blank like `[end date]` in the rewrite | A made-up date or number never passes as a fact | **run** |

The two halves meet: 3A says a privacy review is open, and 3B says why the copy needs one.

## The difference to land

| | 3A | 3B |
|---|---|---|
| What comes back | a record | a judgement, with reasons |
| Same question twice | same answer | may be worded differently; the decision is held steady by fixed rules |
| What you must add | an API over your data | guardrails: every finding must quote the copy and name a policy that exists |
| Who is responsible | the system of record | still a person: the agent never approves |

## If something goes wrong

- **The answer says "only the fixed word check ran":** the free model was slow or used up. The decision still holds. Say so, it is the guardrail working.
- **Coworker's tool list shows calls marked with an x at 2 ms:** normal. It retries, and those never reach our server.
- **It comes back empty:** ask again, naming the campaign approvals tools or our legal review.
- **Coworker does not find the tools:** Sync the marketplace, Update the plugin, and start a new chat.
