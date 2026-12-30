# Decisions: v0.3.0

"Jack" decided, "Claude" decided (with the advisor's review where noted), or both.

## The talk

- **Pattern 2 is two beats: 2A, a person's AI (ChatGPT), and 2B, the company's AI (the digital twin).** Jack.
- **ChatGPT, not Claude, for 2A.** It connected at once and Adobe's plugin draws its own panels. Claude stays possible once Jack connects it. Jack: "The whole ChatGPT plugins fine. That's great."
- **Pattern 3 is two beats: 3A, a fact, and 3B, a judgement from the company's own agent.** Jack.
- **Say "brand governance" for what the trial shows, not "Brand Intelligence".** Adobe documents them separately. Claude; for Jack and Gary to confirm, because the abstract uses the name.

## The tool rename

- **Read both names, call only the new one.** Old recordings are the record of their day, so they still say `ask_aep_agent` and still play. New runs, the mock, the policy and the prompt use `ask_coworker`. Claude, from the advisor's review.
- **The legacy handshake is off by default and kept as a switch.** It was needed on December 4 and is not on December 30. Claude.

## The legal review agent

- **The model argues, the code decides.** Findings must name an existing policy and quote the copy; severity comes from the policy file; a fixed rule check always runs. A free model that changes from call to call cannot be trusted to hold a decision steady on stage. Claude.
- **When the model fails, answer from the rules and say so.** A demo that degrades honestly beats one that times out. Claude.
- **Free models only, enforced in code.** Jack asked for a free OpenRouter account. OpenRouter bills a paid fallback at its own price, so the server refuses any model id that is not free. Claude.
- **No sign-in on the endpoint, with a cap of 6 model reviews a minute.** Same as the approvals server: made-up company, nothing stored. The cost of abuse is the day's free requests. Claude; the README says what a real one needs.
- **Its own Worker and hostname,** `legal-mcp.jackzhaojin.com`, by the repo's convention. Deployed on Jack's word, 2026-12-30.
- **One free model first, then others, not the random free router.** Nemotron 3 Ultra finished every review; the router once took over 45 seconds. Claude, from a race on December 30.
- **A made-up fact is marked in code, not only forbidden in the prompt.** The first live rewrite invented a deadline. Claude.
- **Stay on free models although pennies would be fine.** Jack: "as long as it's pennies, we should be okay." The free model is fast enough, and the endpoint is open to anyone. Claude.
- **It returns, it never approves.** `cleared` still needs the Legal approver, and `needs_counsel` stops. Claude.

## The demos

- **Leave Coworker's plan unapproved.** The trial is shared, and a change in Adobe is a person's click. Claude.
- **Move the made-up dates 25 days on, and only the next launch with them.** The other launches are seasonal. Claude.
- **Four videos: a hype film and one 5-minute video for each way.** Jack.

## The version

- **0.3.0, not 0.2.0,** because `v0.2.0` is already a tag on December 5's work. Jack: "Yes, 0.3.0 makes sense."
