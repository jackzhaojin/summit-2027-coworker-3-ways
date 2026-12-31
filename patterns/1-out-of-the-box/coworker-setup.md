# Set up Coworker for way 1, by hand or by AI

What was configured in the Coworker trial org on 2026-12-30, why each piece matters, and how to build it again somewhere else. The trial ends around January 3, 2027, so this file is the way back.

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
| The page, the copy, the images | AEM Sites and AEM Assets | Versions, permissions, publishing. Coworker reads and writes it with your own access | **seen** for reading; a write from an approved plan is **not tried** |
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
  skills: {total: 187, adobe: 184, organization: 1, personal: 2}
  plugins: {total: 78, adobe: 76, personal: 2}
  marketplaces: {total: 11, adobe: 10, personal: 1}
  external_connectors: {offered: 163, configured: 0}
  integrations: 8               # Adobe's own MCP servers
  memory: 0
artifacts: {files: 0, limit: 1.0 GB}
```

The personal skills, plugins and marketplace are ours, and come from this repo. The organization's one skill was put there by whoever runs the trial: it tells a trial user which AEM Assets folder is theirs.

## Build it again

### 1. The brand and its policy

1. Open **Experience Context** and choose **+ Add Brand**. Give it a name, the site's domain, and the brand policy as a PDF. *(docs)*
2. Wait for the rules. They arrive under **Brand Identity**, marked **Extracted**, each with **View sources**: the page and the sentence it came from. *(seen)*
3. Read them. New items are **Draft**, and [only Active ones count](https://experienceleague.adobe.com/en/docs/experience-manager-cloud-service/content/ai-in-aem/agents/governance/experience-context). Set the brand, the rules, the checks and the domains to **Active**. *(docs)*
4. Add another document later under **Enterprise Knowledge > Policies > [+ Add Policy](https://experienceleague.adobe.com/en/docs/experience-manager-cloud-service/content/ai-in-aem/agents/governance/how-to-import-a-brand-policy)**, as a PDF or a public page. *(docs)*
5. Under **Domains**, add the site, the asset delivery host and the AEM author host. That is how a page is matched to its brand. *(docs; the three domains were seen)*

Nobody saw an Add or Edit button in the trial, so who may do this in a new org is an open question for its administrator.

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

### 5. Prove it works

Ask these in a new chat and compare. The questions are in the [demo script](demo-script.md).

| Ask | Expect | On 2026-12-30 |
|---|---|---|
| "Show me the brand checks our content is checked against." | The list from step 3 | **not tried** in these words |
| The bad launch email, read only | A report with failures, passes, and a suggestion for each failure | 17 failed, 3 passed, 1 not applicable |
| A whole page, report only | The same, for text and images | 25 failed, 19 passed, 2 not applicable |
| `/plan` the fixes, then stop | Questions, a table of current and proposed copy, **Approve** or **Revise** | 14 rows, left unapproved |

The counts will differ from run to run and brand to brand. The shape should not.

## Not saved

- The policy PDF itself. Coworker showed its evidence sentences, not the file.
- The pages and images in AEM.
- The names of 29 of the 78 plugins. They come with Coworker.
