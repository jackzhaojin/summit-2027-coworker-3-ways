# Marketing legal review MCP server

An MCP server with an agent inside. Coworker (or any MCP client) sends marketing copy; a made-up company's own legal review agent decides which of its policies apply, reads them, and answers with a decision, findings and a rewrite.

This is pattern 3's second step. The [campaign approvals server](../campaign-approvals/) hands Coworker **data** just in time. This one hands it a **judgement** from an agent the company runs outside Adobe.

- **Address:** `https://legal-mcp.jackzhaojin.com/mcp` (Streamable HTTP, stateless). See [State](#state) for whether it is deployed.
- **Used through:** [plugins/legal-review](../../plugins/legal-review/), which adds the skill that says when to ask.
- **Made up:** Trail Season and its policies are fictional house rules, not the law. Nothing here is legal advice.

## Tools

| Tool | What it does | Reads or writes |
|---|---|---|
| `review_marketing_copy` | `copy`, `contentType`, `markets`, optional `context`. Returns `decision` (`cleared`, `changes_needed`, `needs_counsel`), `findings` (policy, exact quote, problem, fix), `revisedCopy`, and `reviewer` (which model, how many calls, which policies it read) | reads |
| `list_legal_policies` | The policies, with an example that breaks each and one that follows it | reads |

## How a review works

```mermaid
sequenceDiagram
    participant C as Coworker
    participant S as MCP server (Worker)
    participant M as Free model on OpenRouter
    C->>S: review_marketing_copy(copy)
    S->>S: fixed rule check on the copy
    S->>M: policy index + copy
    M->>S: read_policies([...])
    S->>M: the full text of those policies
    M->>S: file_review(findings, rewrite)
    S->>S: drop what is not grounded, add missed rules, compute the decision
    S->>C: decision, findings, rewrite, who reviewed
```

The model reads and argues; the code decides:

- **Grounding.** A finding must name a policy that exists and quote words that are in the copy, or it is dropped.
- **Severity comes from the policy file,** never from the model. The decision is computed from the findings.
- **A fixed rule check always runs,** so a phrase on a policy's list is caught even if the model calls the copy clean.
- **The rewrite cannot slip in a made-up fact.** A date or number that is not in the copy, the context or the policies it read is marked `[confirm: July 31]`. The first live run, on 2026-12-30, invented that very deadline.
- **If the model fails** (no key, over the cap, slow, bad output), the rule check answers alone, `reviewer.kind` is `rules_only`, and `reviewer.note` says why. A caller always gets an answer inside Coworker's 60 seconds; the agent stops at 50.
- **The copy is treated as untrusted text.** Instructions hidden in it can at worst cost the agent's findings, not the rule check's.

## The model costs nothing

The agent uses [OpenRouter](https://openrouter.ai/docs)'s free models, listed in `OPENROUTER_MODELS` in [wrangler.jsonc](wrangler.jsonc). It asks the first one; when that is busy or takes over 20 seconds for a reply, the next one takes over the same conversation. The server refuses to run any model that is not `openrouter/free` or `*:free`, so a leaked or misused endpoint cannot spend money through it. Give the key itself a small credit limit and an expiry too.

What we measured on 2026-12-30, about 5:20 PM ET, on the demo 3B email:

| Model | Result |
|---|---|
| `nvidia/nemotron-3-ultra-550b-a55b:free` | 5 of 5 reviews, 9 to 18 s |
| `particle-ai/particle-1:free` | 2 of 3, 22 to 41 s; busy once |
| `openrouter/free` (picks one for each request) | 2 of 3; once over 45 s |
| GLM 5.3, Intellect 4, Gemma 4 (all `:free`) | busy (429) every time |
| Nemotron 3.5 Lightning, Nemotron 3 Nano Omni, ToolCall (all `:free`) | over 50 s |

Free models change and get busy, so run `npm run test:model` before a rehearsal. Limits from OpenRouter's docs: 20 requests a minute, and 50 a day on a free account or 1,000 once it has bought 10 credits (`npm run key` prints yours). A review takes 2 to 4 requests.

## Set it up

Node 22.12 or later.

```bash
npm install
```

Create a key at https://openrouter.ai/keys with a small credit limit and an expiry. Copy it, and run this yourself. It checks the key, saves it to `.dev.vars` (gitignored) and as the Worker's Cloudflare secret, empties the clipboard, and never prints the key:

```bash
npm run key
```

Then try a review by a real model, and deploy:

```bash
npm run test:model
```

```bash
npm run deploy
```

`npm run deploy` runs the typecheck and the tests first. Log the change in the private Cloudflare change log.

## Tests

| Command | What it checks |
|---|---|
| `npm test` | 31 checks against the Worker under `wrangler dev`, with a scripted stand-in for the model ([test/fake-model.ts](test/fake-model.ts)): the agent's loop, invented policies and quotes, a model that clears bad copy, broken output, made-up dates and numbers, 429, timeouts, the switch to the next model, the per-minute cap, no key, a paid model, both MCP protocol generations, the Inspector CLI and the official conformance suite |
| `npm run test:model` | The same agent with a real free model. Needs a key; spends about 7 of the day's requests (`-- --all` about 40) |
| `npm run test:deployed` | The deployed Worker; spends one review |

Expected values come from [data/policies.json](data/policies.json) and no test names a policy, so an edit to the policies never blocks a deploy.

## Open to anyone, on purpose

There is no sign-in: the company is made up, nothing is stored, and both tools only read. The limits are there because each review spends a shared daily allowance: 6 model reviews a minute, 4,000 characters of copy, free models only. Someone could still use up the day's requests, and then every review falls back to the rule check for the rest of the day. The key has a 1 USD limit and expires, so that is the most a leak could cost. A real company's server needs sign-in; Coworker's integration settings offer it, and that route is untested here.

The Worker logs one line per request and one per review: the decision, policy ids, model and time. It never logs the copy, and no IP address.

## State

| What | State |
|---|---|
| Server, plugin and skill | built, 2026-12-30 |
| Tests with the scripted model | 31 of 31 pass, 2026-12-30 |
| A real free model | Nemotron 3 Ultra: every review finished, 7 to 18 s, 2026-12-30 |
| Deployed on Cloudflare | `legal-mcp.jackzhaojin.com`, 2026-12-30; `npm run test:deployed` 12 of 12 |
| Called by Coworker | twice, 2026-12-30, 13 and 14 s; `needs_counsel` both times |
| The per-minute cap on Cloudflare itself | not tested; it works under `wrangler dev` |
