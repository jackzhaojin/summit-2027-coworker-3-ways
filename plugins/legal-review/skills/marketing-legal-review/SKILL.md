---
name: marketing-legal-review
description: Send marketing copy to Trail Season's own legal review agent, through the legal-review MCP server, and act on its decision. Use it whenever someone asks whether an email, landing page, app prompt, social post or program terms can run, asks for a legal, claims, privacy or compliance check on copy, or wants to know what a marketing legal policy says, and before copy is published or sent. This is the company's legal review, which is separate from a brand check.
---

# Marketing legal review

Trail Season's Legal team runs its own review agent outside Adobe. It knows the company's marketing policies and judges copy against them. Reach it through the `legal-review` MCP server. Its tools only read: they never approve, publish or change anything.

## When to use it

- Someone asks whether copy can run, or asks for a legal, claims, privacy or compliance check.
- Copy is about to be published or sent.
- Someone asks what a marketing legal policy says.

A brand check (voice, tone, look) is different work with Adobe's own brand tools. When both are asked for, run both and report them separately.

## How

1. Call `review_marketing_copy` once for each piece of copy:
   - `copy`: the full text, word for word, with an email's subject line. Do not summarize or fix it first.
   - `contentType` and `markets`: from the request. Ask only if you cannot tell what the copy is.
   - `context`: the campaign's name, and any open legal or privacy blocker you already know about.
2. It can take up to 45 seconds. Do not call it again while it runs.
3. Report what came back:
   - the `decision` and what it means;
   - each finding with its policy id, the quoted words and the suggested fix, most serious first;
   - the rewritten copy, if there is one, labelled as a suggestion from the legal agent.
4. If `reviewer.kind` is `rules_only`, say that only the fixed word check ran, and give the `note`.
5. For a question about a policy, call `list_legal_policies` instead.

## Rules

- `cleared` is not an approval. The campaign's Legal approver still signs off.
- For `needs_counsel`, stop: say which policy, and that a person in Legal must decide. Do not suggest a way around it.
- Never soften, drop or add a finding, and never state a policy the tools did not return.
- After the copy changes, send the new version for another review before calling it clean.

## Notes

- Trail Season and its policies are made-up demo data for the session "3 Ways to Use Coworker". Nothing here is legal advice.
