# What works today, and what does not

2026-12-30, US Eastern. A check of all three patterns, live, before we build the talk's demos on them. Everything was read only, in a 30-day AEM trial org, with made-up campaigns. Every question below was typed by a Claude session through Claude in Chrome in Jack's signed-in browser, standing in for a marketer.

The scripts that use this: [demo 1](../patterns/1-out-of-the-box/demo-script.md), [demo 2](../patterns/2-inbound/demo-script.md), [demo 3](../patterns/3-outbound/demo-script.md), and the [run of show](2026-12-30-run-of-show.md).

## In one table

| Pattern | What | Today | For the stage |
|---|---|---|---|
| 1 | Coworker checks an email against the brand's rules | **works** | yes |
| 1 | Coworker finds assets, lists the brand's rules | **works** | yes |
| 1 | Coworker changes a page after a person approves its plan | documented by Adobe, not tried by us | after a rehearsal |
| 1 | Workfront steps | **not in this org** | needs another org |
| 1 | Adobe Brand Intelligence | **not what this org has**; it has AEM brand governance | needs an answer from Adobe |
| 2A | ChatGPT uses Coworker through Adobe's own plugin | **works**, end to end | yes, this is the one to show |
| 2A | A brand check from inside ChatGPT | **fails**: timed out 2 of 2 times | no; show it in demo 1 |
| 2A | Claude uses Coworker through its connector | listed by Adobe; not connected by us yet | maybe |
| 2B | The digital twin uses Coworker | **works**; not on Adobe's supported list | yes, as an illustration |
| 3A | Coworker reads campaign status from our MCP server | **works** | yes |
| 3B | Coworker asks our company's legal review agent | built and tested with a scripted model; not deployed | after it runs live |

## Pattern 2A: ChatGPT uses Coworker

This is new since our last write-up, and it needs no code. Adobe publishes a ChatGPT plugin named **Adobe CX Enterprise Coworker**. A Claude session found it under Plugins in Jack's ChatGPT, clicked Connect and signed in with his Google sign-on, at his request and while he watched. It worked the first time, on a personal Pro plan.

![The Adobe CX Enterprise Coworker plugin page in ChatGPT](2026-12-30-what-works-today/chatgpt-plugin-page.jpg)

**It chains to our own server.** We asked ChatGPT whether a campaign is ready to launch. ChatGPT asked Coworker. Coworker loaded the skill from our plugin and called our MCP server. Our server's log shows the two calls, from `CXCoworker/1.0`: a search by name, then the campaign's record. The answer came back in 37 seconds with the open blocker and the people to talk to, none of which Adobe or ChatGPT stores.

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

## Pattern 1: out of the box

Coworker lists 184 skills from Adobe in this org. Searching them for "brand" shows the ones demo 1 needs: create or update an AEM page, evaluate text, an image, an asset or a page against the brand, and translate content.

![Coworker's skills, searched for brand](2026-12-30-what-works-today/coworker-brand-skills.jpg)

We gave Coworker a deliberately bad launch email. It ran the brand's checks in about 21 seconds and drew a report: **17 failed, 3 passed, 1 not applicable**, with a suggestion for each. (The trial's sample brand is covered in the capture.)

![Coworker's report: 17 checks failed, 3 passed, with the reason for each](2026-12-30-what-works-today/brand-check.jpg)

The rules live in **Experience Context**: brand voice, approved claims, market positioning, compliance, and the checks made from them, each linked to the policy document it came from.

**One name to get right.** Our abstract says "Brand Intelligence". Adobe documents [Adobe Brand Intelligence](https://news.adobe.com/news/2026/04/adobe-introduces-brand-intelligence) as a learning engine in GenStudio that goes beyond written guidelines. What we used is AEM's brand governance with [Experience Context](https://experienceleague.adobe.com/en/docs/experience-manager-cloud-service/content/ai-in-aem/agentic-capabilities/brand-governance/experience-context). We found no Adobe page that calls them the same thing.

## Pattern 2B: the digital twin

The twin from [v0.2.0](2026-12-05-the-digital-twin-and-the-call-board.md) is the other half of pattern 2. In 2A a person's AI uses Coworker. In 2B the company's own AI does, with nobody asking: an event starts it, and Coworker is its coworker.

It ran live again today at 4:39 PM. Its first question to Coworker did not mention our plugin and came back empty. It asked again, naming the campaign approvals plugin, and had all 11 campaigns in 16 seconds. The whole run took 44. **Open the same chat in Coworker** still works; Adobe had moved that link to another part of the reply, and the app now reads it there.

![The digital twin's stage after a live run: the calendar coloured from Coworker's answer, 2 of 11 campaigns ready](2026-12-30-what-works-today/twin-stage-live.jpg)

The twin also noticed that the approval data is from December 5 and that one launch date has passed. It is right: our made-up data needs new dates before we record.

## Pattern 3: Coworker asks our systems

- **3A, a fact.** Asked in Coworker's own chat, it loaded our skill, called our server and answered from the data. The server and plugin from December 5 needed no change.
- **3B, a judgement.** New: a [legal review server](../mcp-servers/legal-review/) with an agent inside. It picks the company policies that apply, reads them, and returns a decision with findings and a rewrite, using free models on OpenRouter. Code checks everything the model says, and a fixed rule check answers if the model cannot. It passes 28 checks with a scripted model. It has not run with a real model or with Coworker yet.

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
4. **Say which system to ask.** One question that did not name our approvals system came back empty. The scripts name the campaign or the tools.
5. **Fresh dates.** The made-up campaigns are dated around December. Move them so a launch is a week away on the day we record.
6. **Waiting on screen.** Answers took 16 seconds to 1 minute 24. Record the demos, or plan what to say while they run.
