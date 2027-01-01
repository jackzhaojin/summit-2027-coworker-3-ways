# Set up Coworker for way 1, by hand or by AI

What was configured in the Coworker trial org on 2026-12-30, why each piece matters, and how the brand part is built. **To put our whole setup back in a new org, start with [Build our Adobe setup again](../../docs/2026-12-31-rebuild-our-adobe-setup.md)**: it lists everything we ever added, in order, for all three ways. This page is the detail behind its brand steps. The trial is deleted around January 3, 2027.

**How this was made.** A Claude session read every settings page in Jack's signed-in browser. It changed nothing. The org came with Adobe's sample brand, which is left out here: this file has the shape, the numbers and our own additions. The word-for-word record is kept privately.

Each step below says where it comes from:

- **seen**: on screen in this org
- **docs**: from Adobe's documentation, read through a summary, so check the button names on the live page
- **not tried**: nobody has done it yet

## The idea: put the rules in the product, not in the prompt

Ask any chat tool "is this on brand?" and the answer depends on what you pasted in. In Coworker, one policy document becomes rules, the rules become checks, and every check runs on every question, whoever asks.

```mermaid
flowchart LR
  P["Brand policy<br/>one PDF"] --> R["28 rules<br/>each with the page<br/>it came from"]
  R --> C["28 checks<br/>text, images, legal"]
  C --> E["An email"]
  C --> W["A whole page"]
  C --> A["An image in Assets"]
  C --> S["A scoreboard<br/>for the whole site"]
```

| Piece | Where in Coworker | What it gives you | What people do without it |
|---|---|---|---|
| Brand rules | Experience Context > **Brand Identity** | One set of rules, each with the page of the policy behind it | Paste guidelines into every prompt, a little different each time |
| Checks | Experience Context > **Governance Checks** | The same list of checks for everybody, with pass, fail or not applicable | Hope the AI remembers the rules |
| Segments | on a rule or a check | A stricter rule for one audience or country, on top of the global one | One rule for all, or a second document |
| Scoreboard | Experience Context > **Governance Insights** | Every page of a site scored, not only the one you asked about | Check pages one at a time |
| Skills | Customizations > **Skills** | A written way of doing a job, picked by itself from what you ask | Explain the steps again in every chat |
| Plan first | `/plan`, or **Plan mode** in the chat box | Coworker asks, shows a plan, and waits for **Approve** or **Revise** | Find out afterwards what changed |
| Artifacts | the **Artifacts** page | Files that are there in every new conversation | Upload the same file again |
| Memory | Customizations > **Memory** | Your own preferences, such as how you like answers laid out | Say it every time |

## Where the work should live

A chat is a bad place to keep anything. A person and an AI need one place that both can open, and that is still there tomorrow.

| What | Keep it in | Why there | State here |
|---|---|---|---|
| The brand's rules | Experience Context | Marketing owns it, and every check reads it | **seen** |
| The page, the copy, the images | AEM Sites and AEM Assets | Versions, permissions, publishing. Coworker reads and writes it with your own access | **done**: read, and two writes from approved plans, both on our own test page |
| The request, the tasks, who approves | Workfront | The person and Coworker look at the same task and the same status | **not in this org**: the plugin is installed, with no Workfront behind it |
| Working files, such as a brief | Artifacts | "Persisted files seeded to every new session", up to 1 GB | the page is **seen**, empty; using one is **not tried** |
| How you like answers | Memory | Personal, small | **seen**, empty |

Adobe says to treat Memory as personalization and [not as a system of record](https://experienceleague.adobe.com/en/docs/coworker/content/customizations/memory/what-is-memory). This org's page says preferences are "inferred from past conversations"; the documentation says Coworker saves one only when you ask. Test it before saying either on stage.

**The Workfront version of this demo**, for an org that has it. A request sits in Workfront. Coworker reads the brief from it, does the work in AEM, and puts the result and its open questions back on the same task, where a person approves. Tomorrow, another person or another AI picks up from the task and not from a chat. Adobe lists [Workfront skills](https://experienceleague.adobe.com/en/docs/workfront/using/basics/coworker-in-workfront/coworker-skills) that find and change projects, tasks and issues. **Not tried.**

## What this org held

An AI that rebuilds this can check its work against these numbers.

```yaml
experience_context:
  brands: 1                     # Active
  brand_identity:
    brand_voice: {imagery: 3, lexicon: 5, tone: 1, writing_style: 6}   # 15; one of them is there twice
    design_system: {colors: 9, fonts: 2}
    claim_guardrails: {approved_claims: 11}
    market_positioning: {comparative: 2}
    compliance: 0
    data_loss_prevention: 0
  governance_checks:            # 28, all Active, all made from the policy
    text: 24
    image: 3
    compliance_legal: 1
    metadata: 0
  enterprise_knowledge:
    policies: 1                 # one PDF, "28 linked checks"
    domains: 3                  # the public site, the asset delivery host, and author-*.adobeaemcloud.com
  governance_insights:          # the whole org's, on 2026-12-30
    pages_evaluated: 219
    pages_aligned: 19
    checks: {total: 3397, passing: 2027, failed: 410, not_applicable: 960}
customizations:
  skills: {total: 188, adobe: 184, organization: 1, personal: 3}    # 2 personal until 2026-12-31, when we added our own rule
  plugins: {total: 78, adobe: 76, personal: 2}
  marketplaces: {total: 11, adobe: 10, personal: 1}
  external_connectors: {offered: 163, configured: 0}
  integrations: 8               # Adobe's own MCP servers
  memory: 0
artifacts: {files: 0, limit: 1.0 GB}
settings: {verbosity: Normal, read_only_mode: off, allow_delete: off, memory: on}   # seen 2026-12-31, never changed
read_again: 2026-12-31          # customizations, artifacts and the brand's first page: the same but for the third skill
```

The personal skills, plugins and marketplace are ours, and come from this repo. The organization's one skill was put there by whoever runs the trial: it tells a trial user which AEM Assets folder is theirs.

## Build it again

### 1. The brand and its policy

1. Open **Experience Context** and choose **+ Add Brand**. Give it a name, the site's domain, and the brand policy as a PDF. *(docs)*
2. Wait for the rules. They arrive under **Brand Identity**, marked **Extracted**, each with **View sources**: the page and the sentence it came from. *(seen)*
3. Read them. New items are **Draft**, and [only Active ones count](https://experienceleague.adobe.com/en/docs/experience-manager-cloud-service/content/ai-in-aem/agents/governance/experience-context). Set the brand, the rules, the checks and the domains to **Active**. *(docs)*
4. Add another document later under **Enterprise Knowledge > Policies > [+ Add Policy](https://experienceleague.adobe.com/en/docs/experience-manager-cloud-service/content/ai-in-aem/agents/governance/how-to-import-a-brand-policy)**, as a PDF or a public page. *(docs)*
5. Under **Domains**, add the site, the asset delivery host and the AEM author host. That is how a page is matched to its brand. *(docs; the three domains were seen)*

**A limitation, found on 2026-12-31.** Our trial account could not do any of this. It could read every rule and run checks; the buttons to add or edit a brand, a rule, a check or a policy are missing, from Coworker and from Experience Manager's own menu alike. The page decides that from the account's permissions: reading and evaluating were on, and managing was off. Adobe's documentation describes the buttons and does not say which role shows them. Ask the org's administrator for the permission to **manage** brand governance and Experience Context before planning a demo on it.

### 2. Write the policy so that rules come out of it

This is what the sample policy held, page by page, going by the evidence links. Every rule and check above came from it, so the same outline is a good start for a new brand.

| Page | Holds | Rules it fed |
|---|---|---|
| 3 | Personality, in a few adjectives, each with an example line | Tone, vocabulary, several claims |
| 4 | Voice: what it is and what it must not turn into ("warm, not saccharine"), sentence style, audiences | Tone, writing style, the business audience's own rule |
| 5 to 6 | Vocabulary, signature phrases, words to avoid, how to explain a technical term, the value proposition | Lexicon, claims |
| 7 | Key messages, numbered | Messaging, claims |
| 8 | Do, and the visual identity: logo, photography, illustration | Imagery, writing style |
| 9 | Don't | Claims, positioning, tone |
| 10 | Product names with their one true description, and copy that is wrong with the reason | Product claims |
| 11 | Market context, trust signals, regulation | Positioning, and the one legal check, for one country |

What made it work:

- **Say what is allowed, not only what is banned.** "You may claim only ..." gave the most useful checks.
- **Give each adjective its limit.** "Playful, never unprofessional" can be checked. "Playful" cannot.
- **Name the audience or country in the sentence.** That is how a rule got its own segment.
- **One true description for each product.** A claim is then right or wrong, not a matter of taste.

What it did not give: compliance and data loss rules, and metadata checks. Those pages stayed empty, so add them by hand or in a second policy.

### 3. The checks that came out

Grouped as Coworker groups them, in our words.

| Category | Checks |
|---|---|
| Claims (8) | nothing unsupported; no price guarantees or discount hype; product claims match that product; only approved durability, innovation, and quality and delivery claims; no generic quality claims; sustainability claims are specific |
| Tone (2) | no hard sell or clichés; no tone that tips over into sweet, pushy or vague |
| Vocabulary (2), messaging (2), clarity (1), calls to action (1) | the brand's words; approved phrases; technical terms explained; preferred verbs |
| Writing style and brand voice (6) | conversational and readable; warm and honest; not distant; two for business audiences only, and a business version of "not distant" |
| Market positioning (2) | no running down competitors; be specific about how you differ |
| Images (3) | approved colours; the photo style; the illustration style |
| Legal (1) | United States only: no digital messages without consent |

### 4. Our own additions

1. **Customizations > Marketplaces > Add marketplace**: `jackzhaojin/summit-2027-coworker-3-ways`. *(seen: it is named `coworker-3-ways`, 2 plugins, Ready)*
2. **Plugins**: install **Campaign approvals** and **Marketing legal review**. Each brings its skill. They belong to way 3; way 1 needs neither. See [plugins](../../plugins/README.md).
3. Nothing in Integrations, External Connectors, Memory or Artifacts was set.

### 5. Our own rule: tasting notes are not ingredients

*Added on 2026-12-31 as a personal skill, on screen, and it worked the first time.*

The one rule that is ours and not Adobe's. When copy uses a flavor note that is also a common allergen, such as "toasted nuts", it has to say that this is a tasting note and not an ingredient. The story behind it is made up. The full text is in [tasting-notes-rule](../../skills/tasting-notes-rule/SKILL.md), and that file is what survives a reset.

**With the manage permission: beside Adobe's rules.** The field names are Adobe's *(docs)*; the clicks are **not tried**.

| Field | The rule, under Claim Guardrails | The check, under Text Checks |
|---|---|---|
| Name | Tasting Notes Are Not Ingredients | Say that tasting notes are not ingredients |
| Category | Approved Claims | Claims |
| Rule | When copy uses a flavor note that is also a common food allergen (nuts, milk, chocolate, soy, wheat, sesame), the same piece of copy must say that it is a tasting note and not an ingredient. | Fail copy that uses such a flavor note without saying so. Not applicable when there is none. Never ask for a claim that a product is free of an allergen. |
| Segments, scope | none, which means Global | Text |
| Status | Active | Active |

Adding a second policy PDF is the other way in. What that does to the rules already there is not documented, so do not try it first.

**Without it: as a skill.** *(seen: this is what we did)*

1. **Customizations > Skills > + Add skill**. The box takes a .zip, .tar.gz, .tgz or a `SKILL.md`.
2. Drop the `SKILL.md` on it. There is no Save button: the box closes and the skill is saved.
3. Open **Personal**. The count goes up by one, and the card **Tasting Notes Rule** says **Uploaded**. Click it, then **View SKILL.md**, to read the rule in Coworker. The red **Remove** button next to it takes it out again.

It works for the person who added it, and it is not a brand rule: Coworker reports it under its own heading and does not count it with the brand checks. A [plugin](../../plugins/README.md) can give a skill to a team.

**Prove it.** Ask for a read-only check of this email, before and after adding the rule:

> Subject: Meet House Blend. Body: Our House Blend is a medium roast with smooth, bold notes of caramel, toasted nuts and fruitiness. Make it part of your morning ritual. Button: Shop House Blend.

Before, on 2026-12-31: 17 passed, 2 failed on style, 2 not applicable, and nothing about allergens from the checks. After, with the same words and no mention of the rule: Coworker loaded **Tasting Notes Rule** by itself, gave the brand checks as before (1 failed, 19 passed), and then **Our own rule: FAIL**, with the two words it found and the one sentence to add. It also refused to call the coffee safe for people with allergies, as the file asks.

Then ask: "Add that one sentence next to the flavor notes, change nothing else, and check the email again. Report only." Our rule passed. The brand checks showed 2 failed and 18 passed: one of them can land either way on the same words, and Coworker said so itself.

### 6. Give this to an AI

Paste this into Claude (Opus 5.6 wrote it for itself) with a browser that is signed in to the new org:

> Read `patterns/1-out-of-the-box/coworker-setup.md` and `skills/tasting-notes-rule/SKILL.md` in this repo. Look at the org first and change nothing: is there an Active brand in Experience Context, how many rules and checks does it have, and does this account see **+ Add Brand**, **+ Add Policy** and a way to edit a check? Tell me how that differs from "What this org held".
>
> If there is no brand, stop: Adobe's sample policy is not in this repo, and we need a new org that comes with it or a policy of our own. If the buttons are there, show me the rule and the check from section 5 as you would enter them, and wait for my yes. If they are not, offer the skill, and wait for my yes.
>
> Then run the before and after check from section 5, read only. Write down what you saw next to what was expected, and correct this file where the screens have changed.

### 7. Prove it works

Ask these in a new chat and compare. The questions are in the [demo script](demo-script.md).

| Ask | Expect | On 2026-12-30 |
|---|---|---|
| "Show me the brand checks our content is checked against." | The list from step 3 | **not tried** in these words |
| The bad launch email, read only | A report with failures, passes, and a suggestion for each failure | 17 failed, 3 passed, 1 not applicable |
| A whole page, report only | The same, for text and images | 25 failed, 19 passed, 2 not applicable |
| `/plan` the fixes, then stop | Questions, a table of current and proposed copy, **Approve** or **Revise** | 14 rows, left unapproved |

The counts will differ from run to run and brand to brand. The shape should not.

## Not saved

- The policy PDF itself. Coworker showed its evidence sentences, not the file, and this account may not download it.
- The images in AEM. The pages and images came with Adobe's trial template. Their names, and the text of the public pages, are kept privately.
