# What works today, and what does not

2026-12-30, US Eastern. A check of all three patterns, live, before we build the talk's demos on them. It ran in a 30-day AEM trial org, with made-up campaigns. A Claude session typed every question below, installed our plugin in Coworker and answered the plan's three questions, through Claude in Chrome in Jack's signed-in browser, standing in for a marketer. Nothing in AEM changed. Coworker has one more plugin, and one unapproved plan is waiting in a chat.

The scripts that use this: [demo 1](../patterns/1-out-of-the-box/demo-script.md), [demo 2](../patterns/2-inbound/demo-script.md), [demo 3](../patterns/3-outbound/demo-script.md), and the [run of show](2026-12-30-run-of-show.md).

## In one table

| Pattern | What | Today | For the stage |
|---|---|---|---|
| 1 | Coworker checks an email against the brand's rules | **works** | yes |
| 1 | Coworker finds assets, lists the brand's rules | **works** | yes |
| 1 | Coworker checks a whole live page against the brand | **works** | yes |
| 1 | Coworker plans the fixes, asks questions, and waits for approval (`/plan`) | **works** | yes, the strongest moment of demo 1 |
| 1 | Coworker changes a page after a person approves its plan | not tried: the plan was left unapproved | after a rehearsal, with a person approving |
| 1 | Workfront steps | **not in this org** | needs another org |
| 1 | Adobe Brand Intelligence | **not what this org has**; it has AEM brand governance | needs an answer from Adobe |
| 2A | ChatGPT uses Coworker through Adobe's own plugin | **works**, end to end | yes, this is the one to show |
| 2A | A brand check from inside ChatGPT | **fails**: timed out 2 of 2 times | no; show it in demo 1 |
| 2A | Claude uses Coworker through its connector | listed by Adobe; not connected by us yet | maybe |
| 2B | The digital twin uses Coworker | **works**; not on Adobe's supported list | yes, as an illustration |
| 3A | Coworker reads campaign status from our MCP server | **works** | yes |
| 3B | Coworker asks our company's legal review agent | **works**, on a free model | yes |

## Pattern 2A: ChatGPT uses Coworker

This is new since our last write-up, and it needs no code. Adobe publishes a ChatGPT plugin named **Adobe CX Enterprise Coworker**. A Claude session found it under Plugins in Jack's ChatGPT, clicked Connect and signed in with his Google sign-on, at his request and while he watched. It worked the first time, on a personal Pro plan.

![The Adobe CX Enterprise Coworker plugin page in ChatGPT](2026-12-30-what-works-today/chatgpt-plugin-page.jpg)

**It chains to our own server.** We asked ChatGPT whether a campaign is ready to launch. ChatGPT asked Coworker. Coworker loaded the skill from our plugin and called our MCP server. Our server's log shows the two calls, from `CXCoworker/1.0`: a search by name, then the campaign's record. The answer came back in 37 seconds, both times it worked, with the open blocker and the people to talk to, none of which Adobe or ChatGPT stores.

**Coworker sometimes comes back empty.** The campaign question reached Coworker over MCP four times without naming our tools, twice from ChatGPT and twice from the digital twin. Two of those came back with nothing. Naming them ("with the campaign approvals tools") worked every time we did it, four times. That is safer wording on a small sample, not a fix, so have the question ready to ask again.

![ChatGPT's answer: the campaign is not ready, one open privacy blocker, and the approval stages](2026-12-30-what-works-today/chatgpt-asks-coworker.jpg)

```mermaid
sequenceDiagram
    actor P as Marketer
    participant G as ChatGPT
    participant C as Adobe Coworker
    participant S as Our approvals server
    P->>G: Is this campaign ready to launch?
    G->>C: ask_coworker (Adobe's plugin)
    C->>S: list_campaign_approvals, get_campaign_approval (our plugin)
    S-->>C: status, blocker, approvers
    C-->>G: the answer
    G-->>P: Not ready, and who to talk to
```

**It brings Adobe's screens with it.** Asked for approved images, Coworker searched AEM Assets and opened its own asset panel inside ChatGPT. That took 1 minute 24 seconds.

**What failed: a brand check from inside ChatGPT.** Two tries, a full email and a single tagline, both ended with "Coworker timed out" after about 2 minutes 10 seconds. ChatGPT then gave its own opinion of the copy, and did say it was not checked against the brand's rules. The same tagline sent through our own client came back in 116 seconds, so the check works over MCP but is too slow for ChatGPT. Inside Coworker's own screen it takes about 21 seconds. Show brand checks there, in demo 1.

What to know before showing it:

- Adobe's page says Coworker inside an AI platform gives read-only insights and does not support everything the Coworker interface does.
- ChatGPT says it may share relevant chats and memories with the plugin.
- Asking which org it uses prints org ids and your email. Ask that off camera.
- On a Team or Enterprise plan, an administrator approves the plugin first.
- ChatGPT's home page shows suggestions from your mail and other chats. Start a recording inside a new chat, never on that page.

## Pattern 1: out of the box

Coworker lists 184 skills from Adobe in this org. Searching them for "brand" shows the ones demo 1 needs: create or update an AEM page, evaluate text, an image, an asset or a page against the brand, and translate content.

![Coworker's skills, searched for brand](2026-12-30-what-works-today/coworker-brand-skills.jpg)

We gave Coworker a deliberately bad launch email. It ran the brand's checks in about 21 seconds and drew a report: **17 failed, 3 passed, 1 not applicable**, with a suggestion for each. (The trial's sample brand is covered in the capture.)

![Coworker's report: 17 checks failed, 3 passed, with the reason for each](2026-12-30-what-works-today/brand-check.jpg)

**Then a whole page.** Asked to pick one page of the site and report only, Coworker checked the sample brand's homepage, text and images: **25 failed, 19 passed, 2 not applicable**. The check took 27 seconds and the finished report about two minutes.

**Then a plan, and a stop.** With the `/plan` command, Coworker drafted fixes for the five failed claims checks and asked three questions first, such as what to do with a testimonial line that has no evidence. It then showed 14 rows of current copy and proposed rewrite, and waited at **Approve** or **Revise**. We left it there. Nothing changed.

![The end of Coworker's plan: decisions confirmed, two to-dos, and the Approve and Revise buttons](2026-12-30-what-works-today/coworker-plan-waits.jpg)

The rules live in **Experience Context**: brand voice, approved claims, market positioning, compliance, and the checks made from them, each linked to the policy document it came from.

**One name to get right.** Our abstract says "Brand Intelligence". Adobe documents [Adobe Brand Intelligence](https://news.adobe.com/news/2026/04/adobe-introduces-brand-intelligence) as a learning engine in GenStudio that goes beyond written guidelines. What we used is AEM's brand governance with [Experience Context](https://experienceleague.adobe.com/en/docs/experience-manager-cloud-service/content/ai-in-aem/agentic-capabilities/brand-governance/experience-context). We found no Adobe page that calls them the same thing.

## Pattern 2B: the digital twin

The twin from [v0.2.0](2026-12-05-the-digital-twin-and-the-call-board.md) is the other half of pattern 2. In 2A a person's AI uses Coworker. In 2B the company's own AI does, with nobody asking: an event starts it, and Coworker is its coworker.

It ran live twice today. At 4:39 PM its first question to Coworker came back empty; it asked again, naming the campaign approvals plugin, and had all 11 campaigns. At 5:05 PM one question was enough: Coworker answered in 17 seconds, and the whole run took 33. **Open the same chat in Coworker** still works; Adobe had moved that link to another part of the reply, and the app now reads it there.

![The digital twin's stage after the 5:05 PM run: a launch in 7 days, the calendar coloured from Coworker's answer, 2 of 11 campaigns ready](2026-12-30-what-works-today/twin-stage-live.jpg)

In the first run the twin also noticed that the approval data was 25 days old and that a launch date had passed. It was right, and we have since moved the made-up campaigns' dates.

## Pattern 3: Coworker asks our systems

- **3A, a fact.** Asked in Coworker's own chat, it loaded our skill, called our server and answered from the data. Our server answered each call in under a second. The same question gets the same answer.
- **3B, a judgement.** New: a [legal review server](../mcp-servers/legal-review/) with an agent inside. It picks the company policies that apply, reads them, and returns a decision with findings and a rewrite, using a free model on OpenRouter. In the same chat as 3A, Coworker sent it a rewards email. The review took 14 seconds: **needs counsel**, with seven findings that each name a policy and quote the email. Coworker connected the location finding to the open privacy blocker from 3A by itself.

![Coworker's table of the legal agent's findings: policy, issue and flagged words](2026-12-30-what-works-today/legal-review-findings.jpg)

**The guardrails earned their place on day one.** A free model argues well and also makes things up:

- The agent missed the rewards policy. The fixed rule check that always runs caught it.
- The first live rewrite invented an offer end date. Since then, code marks any date or number that is in none of the sources. The second rewrite invented a street address, and its numbers came back as `[confirm: 123]` and `[confirm: 80301]`.
- The random free model OpenRouter picks once took over 45 seconds. The server now asks one fast model first and switches when it is busy or slow.

## What Adobe changed since December 5

| Change | Effect on us |
|---|---|
| Coworker's main MCP tool is now `ask_coworker`; `ask_aep_agent` is gone | Our live runs would have failed. Updated in v0.3.0; old recordings still play |
| Clients on the newer MCP handshake now see Coworker's tools. On December 4 they saw none | Our workaround (`MCP_PROTOCOL_NEGOTIATION=legacy`) is no longer needed |
| The link to open a chat in Coworker moved from the reply to its `_meta` | The twin's last beat would have lost its link. Fixed |
| Not new, but seen for the first time: ChatGPT draws Coworker's `artifacts` as panels | The ChatGPT demo looks like a product, not a chat |
| Coworker has [credit limits](https://experienceleague.adobe.com/en/docs/coworker/content/more-resources/release-notes) an administrator can set (December 10) | Watch the credits while rehearsing |

## What stands between this and a stage

1. **Our access is due to end.** [Adobe's trial terms](https://www.aem.live/developer/ue-trial-terms.pdf) give 30 days, and ours started on December 4. Whether Adobe cuts it off on the day is not known. Record what we need before January 3, and get an org that lasts through March 25.
2. **Brand Intelligence and Workfront** need that other org too.
3. **One brand for the whole story.** Demo 1 used the trial's sample brand, a coffee company. Demos 2 and 3 use our made-up outdoor brand. A new org should hold one brand for all three.
4. **Dates get old.** The made-up campaigns were moved on December 30 so that a launch is a week away. Move them again before recording or presenting.
5. **Waiting on screen.** Answers took 16 seconds to 1 minute 24. Record the demos, or plan what to say while they run.
