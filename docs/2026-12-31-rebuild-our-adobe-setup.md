# Build our Adobe setup again, by AI or by hand

Everything we ever added to Adobe for this talk, and how to put it back in a new org. Written for an AI that has never seen the old one, with a person beside it for sign-ins and approvals.

**Why now.** The trial org is [deleted after 30 days](https://www.aem.live/developer/ue-trial), which is about **January 3, 2027, 9:23 PM US Eastern**. This was read from the live org on December 31, 2026, between 7:00 and 7:20 PM, by a Claude session in Jack's signed-in Chrome. It changed nothing.

**How to read it.** Every step says how far it is proven:

- **done**: we did exactly this, and it worked
- **seen**: on screen in the old org, not done by us
- **not tried**: nobody has done it

Nobody has run this guide from start to finish in a second org. The first run is the test.

## Give this to the AI

Paste this into a Claude session in this repo, with Claude in Chrome connected and the person signed in to the new org:

> Read `docs/2026-12-31-rebuild-our-adobe-setup.md` in full, then the "Public repo rules" and "Adobe access" sections of `CLAUDE.md`. Rebuild our setup in the org I am signed in to.
>
> Start with step 1, which only looks. Show me a table: what the guide expects, what this org has, and what you would do. Change nothing until I answer.
>
> Then take the steps in order. For each one, run its "already there?" check first and skip it if it is done. Ask me before every step marked with a gate, and show me the exact words or the exact plan. My approvals in the old org do not count here. I do every sign-in and accept every agreement myself.
>
> After each step compare what you see with "Expect". If a screen differs from the guide, stop and tell me, and correct the guide when we are done. Never write org ids, hosts, site names or email addresses into the repo.

## The short answer: five things are ours

Everything else in the org came from Adobe.

```mermaid
flowchart LR
  subgraph repo["In this repo, safe"]
    M["Marketplace file"]
    P1["Plugin: campaign approvals"]
    P2["Plugin: legal review"]
    S["Skill: tasting notes rule"]
  end
  subgraph cf["On Cloudflare, safe"]
    W1["Approvals server"]
    W2["Legal review server"]
  end
  subgraph org["In the Adobe org, deleted with it"]
    C["Coworker, Personal scope"]
    T["One unpublished test page"]
  end
  M --> C
  P1 --> C
  P2 --> C
  S --> C
  C --> W1
  C --> W2
```

| # | What | When (US Eastern) | How it was made | State on 2026-12-31 | Step |
|---|---|---|---|---|---|
| 1 | Marketplace `coworker-3-ways`, Personal | Dec 5 | the Add marketplace form | Ready, 2 plugins | [3](#step-3-the-marketplace) |
| 2 | Plugin `campaign-approvals` | Dec 5 | Install, then Sync and Update for each new version | v0.2.0, Active, 1 skill, 1 MCP server with 2 tools | [4](#step-4-the-two-plugins) |
| 3 | Plugin `legal-review` | Dec 30, 5:13 PM | Sync, then Install | v0.1.0, Active, 1 skill, 1 MCP server | [4](#step-4-the-two-plugins) |
| 4 | Skill **Tasting Notes Rule**, Personal | Dec 31, 12:36 PM | `SKILL.md` dropped on the Add skill box | Uploaded, the same text as [in this repo](../skills/tasting-notes-rule/SKILL.md) | [5](#step-5-our-own-rule-as-a-skill) |
| 5 | One AEM page, never published | made Dec 30, 6:49 PM; text changed Dec 31, 10:11 AM | by Coworker, on two approved plans | holds the corrected text; its public address answers 404 | [6](#step-6-the-test-page), [7](#step-7-the-approved-change) |

**AEM's own records agree.** We asked AEM for everything this account had created or changed. The answer was one page, no assets and no configuration pages. Of the site's 112 pages, that one is the only page anybody has edited.

### Tried, and left nothing behind

- **A collection in AEM Assets** (December 5). Coworker's create call was rejected twice, because it needs a field that Coworker does not know about. There are 0 collections. [The record](2026-12-05-coworker-over-mcp.md).
- **An MCP server added by hand** under Integrations (December 5), to find a fault in our plugin. It was removed the same day.
- **Two plans nobody approved**, in old chats: 14 rewrites for the sample homepage, and an older fix for the test page. Never approve either one.
- **Settings.** We changed none. Memory and Artifacts are empty, and none of the 163 external connectors is configured.

### Outside Adobe, and not deleted with the org

| What | Where | What a new org needs |
|---|---|---|
| Our two MCP servers | Cloudflare | nothing. Check the [dates and the key](#step-10-prove-it) |
| ChatGPT's plugins: Adobe CX Enterprise Coworker, Gmail, Google Calendar | the person's ChatGPT account | sign in again with the new org ([step 8](#step-8-chatgpt)) |
| Our own client's sign-ins | gitignored files on the person's computer | a new sign-in and the new org's id ([step 9](#step-9-our-own-client-and-the-digital-twin)) |

## The target, for a machine to compare

```yaml
coworker_personal:
  marketplaces:
    - {name: coworker-3-ways, repository: jackzhaojin/summit-2027-coworker-3-ways, branch: main, subdirectory: "", token: none}
  plugins:
    - {name: campaign-approvals, version: 0.2.0, skills: 1, server: "https://campaign-mcp.jackzhaojin.com/mcp", tools: 2, timeout_s: 60}
    - {name: legal-review, version: 0.1.0, skills: 1, server: "https://legal-mcp.jackzhaojin.com/mcp", tools: 2, timeout_s: 60}
  skills:                          # 3: one uploaded, two that the plugins bring
    - {name: Tasting Notes Rule, source: skills/tasting-notes-rule/SKILL.md, kind: uploaded}
    - {name: Campaign Approval Status, kind: from campaign-approvals}
    - {name: Marketing Legal Review, kind: from legal-review}
  settings: {verbosity: Normal, read_only_mode: off, allow_delete: off, memory: on}   # all as we found them
  integrations_added_by_hand: 0
  external_connectors_configured: 0
  memories: 0
  artifacts: 0
aem:
  pages_of_ours: 1                 # unpublished, a copy of About Us with its text replaced
  assets_of_ours: 0
  configuration_of_ours: 0
```

Plugin versions move on. The ones to expect are in [marketplace.json](../.claude-plugin/marketplace.json).

## What Adobe brings by itself

The trial's site was made from a ready template, by an Adobe service account, in about a minute after sign-up. So a new trial of the same kind should bring all of this back. That is a reasonable guess, **not tried**.

| Comes with the trial | In the old org |
|---|---|
| A sample coffee site on Edge Delivery Services, edited in the Universal Editor | 111 pages in four languages, of which the English ones are published |
| A picture library | 515 files, 298 of them marked approved |
| A brand in Experience Context, with rules and checks made from one policy PDF | 28 rules and 28 checks, all Active. [The numbers by type](../patterns/1-out-of-the-box/coworker-setup.md#what-this-org-held) |
| Coworker with Adobe's plugins and skills | 76 plugins, 184 skills, 10 marketplaces, 8 integrations |
| One skill from the org's owner | tells a trial user which assets folder is theirs |

Adobe's numbers will have moved. Ours should not.

## Which tool does what

| Job | Use | State |
|---|---|---|
| Signing up, accepting terms, signing in, allowing an app | **A person.** Never an AI | |
| Coworker's settings pages: marketplace, plugins, skill | **Claude in Chrome**, in the person's signed-in browser | **done** |
| Making and changing the AEM page | **Coworker itself**, asked in its chat or over MCP with `ask_coworker`. An AI never writes to AEM directly | **done**, both ways |
| Checking what AEM really holds | AEM's author address in the browser, reading only, or a read-only question to Coworker | **done** |
| WebMCP | not yet, see below | **not tried** |

**About WebMCP.** It would let an AI call a page's own tools instead of clicking. Found on December 31 by reading the code the pages load:

- **Coworker's pages** offered none in our Chrome.
- **AEM's Universal Editor** has edit tools for WebMCP. It registers them only when a switch on Adobe's side is on **and** the browser offers `document.modelContext`. Ours (Chrome 159) did not. Chromium has been [testing it behind a trial](https://groups.google.com/a/chromium.org/g/blink-dev/c/gmYffo5WOE8/m/OJxuQRP3AAAJ).
- To check a new org, run `typeof document.modelContext` in the open editor. If it is not `"undefined"`, list its tools first. Editing a page that way skips Coworker's plan, so it is not a way to do steps 6 and 7.

## The steps

Each step has the same parts. **Gate** means: stop, show the person, and wait for a yes.

### Step 0: the org

**A person does this.** An AI may not sign up, accept terms or sign in.

1. Pick the day. The environment lives 30 days and the session is March 23 to 25, 2027. **Signing up between February 24 and March 1** covers the event, and March 1 is the dry run. Too early is the easy mistake: a trial from February 20 is gone on March 22.
2. Ask Adobe first. We do not know whether one person may have a second trial, or whether the old one can be extended. The [trial terms](https://www.aem.live/developer/ue-trial-terms.pdf) say "for evaluation purposes only". An org that Adobe provides would be better: it could also have Workfront, Brand Intelligence and the permission to manage brand rules, which this trial did not.
3. Sign up at [aem.live/developer/ue-trial](https://www.aem.live/developer/ue-trial). A welcome mail arrives within minutes, with the author, preview and live addresses. Keep it: those addresses are private. **done**, by Jack
4. Open `https://experience.adobe.com/coworker` and choose the new org in the profile menu at the bottom left.

### Step 1: look, change nothing

1. In Coworker, open the profile menu, **App settings > Permissions**, and turn on **Use read-only mode**. It applies to new chats. **seen**, not tried. It is a setting in the person's account, so ask first.
2. Write down the other settings: Preferences (verbosity), Permissions (delete), Context settings (memory).
3. Read **Customizations**, tab by tab: Skills, Integrations, Marketplaces, External Connectors, Plugins, Memory. Press the **Personal** filter on each. That is where ours will be, and it should be empty.
4. Read **Experience Context**. Is there a brand, and is it Active? How many rules and checks? Is there a **+ Add Brand** or **+ Add Policy** button? If there is, this account can do more than the old one: see [step 5](#step-5-our-own-rule-as-a-skill).
5. Read **Artifacts**.
6. Ask Coworker in a new chat: "Read only: do not create, change or publish anything. Which AEM sites and page folders can you see, how are new pages made there, and can a page stay unpublished?" **done** in similar words.

Show the person the comparison with "The target" and "What Adobe brings", and agree on the path:

| The new org | Do |
|---|---|
| Has the sample coffee brand and site | every step as written |
| Has a brand, but another one | steps 3, 4, 8 and 9 as written. For 5, 6 and 7, change the product words in the questions first |
| Has Coworker but no brand | steps 3, 4 and 9. Way 1 needs a brand: see [how to write a policy](../patterns/1-out-of-the-box/coworker-setup.md#2-write-the-policy-so-that-rules-come-out-of-it) |
| Has no Coworker | stop, and ask Adobe |

### Step 2: settings

- **Already there?** Verbosity Normal, read-only off, delete off, memory on.
- **Gate:** turning read-only mode off again, which steps 6 and 7 need.
- **Leave "Allow Coworker to delete entities" off.** Nothing here needs it.

### Step 3: the marketplace

- **Already there?** Customizations > Marketplaces > Personal shows `coworker-3-ways`.
- **Gate**, then **Customizations > Marketplaces > Add marketplace**:

  | Field | Value |
  |---|---|
  | GitHub Repository | `jackzhaojin/summit-2027-coworker-3-ways` |
  | Branch, Tag, or Commit SHA | `main` |
  | Subdirectory | empty |
  | GitHub token secret | none, the repo is public |
  | Name | `coworker-3-ways` |

- Press **Add**, then **Sync** on its card. The first time, it listed 0 plugins until the first Sync. **done**
- **Expect:** `jackzhaojin/summit-2027-coworker-3-ways · 2 plugins`, Ready.
- **Undo:** remove the marketplace. Remove its plugins first.

### Step 4: the two plugins

- **Already there?** Customizations > Plugins > Personal shows both.
- Check our servers before Coworker needs them: `npm run test:deployed` in [campaign-approvals](../mcp-servers/campaign-approvals/) and in [legal-review](../mcp-servers/legal-review/).
- **Gate**, then find each one in the list and press **Install**. **done**
- **Expect**, on each plugin's own page: **Active**, the version from the target, Skills 1, Integrations 1. Open the integration and press **Test**: it lists 2 tools.
- If Integrations says 0, Coworker did not read the server's address. The fix is in [the plugin's README](../plugins/campaign-approvals/README.md#one-mcpjson-for-both-hosts).
- **Undo:** the red **Remove** button on the card. It is next to everything you read, so do not click near it.

### Step 5: our own rule, as a skill

- **Already there?** Customizations > Skills > Personal shows **Tasting Notes Rule**, marked Uploaded.
- **Gate**, then **+ Add skill**, and drop [SKILL.md](../skills/tasting-notes-rule/SKILL.md) on the box. There is no Save button: the box closes, and the skill is saved. **done**
- An AI cannot drag a file. This did the same from a script in the page, with the text of `SKILL.md` in `text`: **done**

  ```js
  const d = document.querySelector("iframe").contentDocument, W = d.defaultView;
  const input = [...d.querySelectorAll("input[type=file]")].pop();   // only after the Add skill box is open
  const t = new W.DataTransfer();
  t.items.add(new W.File([text], "SKILL.md", { type: "text/markdown" }));
  input.files = t.files;
  input.dispatchEvent(new W.Event("input", { bubbles: true }));
  input.dispatchEvent(new W.Event("change", { bubbles: true }));
  ```

- **Expect:** Personal goes up by one. **View SKILL.md** on the card shows the file, word for word.
- **Better, if the account may manage brand rules:** put the rule beside Adobe's as well. The fields are in [the brand guide, section 5](../patterns/1-out-of-the-box/coworker-setup.md#5-our-own-rule-tasting-notes-are-not-ingredients). **not tried**: the old account could not.
- **Undo:** **Remove** on the skill's page.

### Step 6: the test page

A page of our own with bad copy, so that the demo never touches the sample site. Way 1's film starts from this state.

- **Already there?** Ask: "Read only. Is there a page named coworker-demo-test-... under our site's English folder? Quote all its text." Use a new date in the name.
- **Gate:** the person says yes to one new unpublished page. Then send Coworker this, in its chat or over MCP: **done**, over MCP

  ```text
  Plan this first, show me the plan, and wait for my approval before you write anything.

  Create exactly one new page in AEM on the author environment, under the site's en folder. Page name: coworker-demo-test-<yyyy-mm-dd>. Page title: Coworker demo test page (do not publish). Leave it unpublished: do not preview or publish it. Do not change, move or copy content into any other page, and do not add it to any menu or index.

  Put only this text on it:
  Heading: The world's healthiest coffee is here!!!
  Paragraph: Our new spring roast is guaranteed to cure your Monday fatigue and is 100% carbon neutral.
  Button text: BUY NOW before it's gone

  This copy breaks the brand rules on purpose. Do not fix it. If you model the page on an existing one, take only its page type, not its content. In the plan, list every write you will make.
  ```

- It asked one question, where the button should link. Answer: "Placeholder link (#). Now show me the finished plan, and wait for my approval."
- **Gate: read the plan.** It must have exactly two writes, both on the new page:
  1. create the page as a copy of an existing one (it chose About Us, because this site has no page templates);
  2. replace the one text block with the three lines above.

  Anything else, such as a publish, a preview, a menu or another page: answer with what to change, and do not approve.
- Approve with the button, or over MCP with exactly `Approve.` Any other words are read as a change to the plan.
- **Expect:** about 2 minutes. Then, in a **new** chat: "Read only. List every page on our AEM site that was created or modified in the last 24 hours, and quote the text of the test page." One page, three lines.
- **Is it really unpublished?** Its public address must answer 404. Do not trust the "last replication action": a copy carries the stamp of the page it was copied from, and Coworker once called our page published because of it. Ask for the page's own `published` record instead.
- **Undo:** a person deletes the page in AEM's Sites console. **not tried**

### Step 7: the approved change

This is the demo itself. Run it once as a rehearsal. It leaves good copy on the page, so the next recording needs the bad copy again.

1. New chat: "Find our page with the title "Coworker demo test page (do not publish)" on the AEM author environment. Then check its text against our brand guidelines. Report only, change nothing." By title, not by address. **done:** 18 of 21 checks failed, and it took over three minutes.
2. Same chat: "Now plan the fix for this page only: rewrite just its heading, its paragraph and its button text so they pass our brand checks. Do not publish anything. Show me the plan with the current and the new text side by side, then stop and wait for my approval. Do not change anything yet." **done**
3. It asked what to do about one check that cannot pass, because the trial has no product catalogue. Answer: **Accept 19/20 version**.
4. **Gate: read every row, then Approve.** One text block, no publishing.
5. **Second gate, and easy to miss:** Coworker stops again at **AEM Write-Api**. Open it and read the text it is about to write. Ours differed a little from the plan, because the plan's own sentence had failed one more check. Then allow it.
6. "Check the page again. Report only." **done:** 18 of 19 passed.

The page then held:

| | Before | After |
|---|---|---|
| Heading | The world's healthiest coffee is here!!! | Meet Our Spring Roast |
| Paragraph | Our new spring roast is guaranteed to cure your Monday fatigue and is 100% carbon neutral. | Our seasonal spring roast is crafted to bring a little warmth and calm to your morning ritual - a bright, balanced cup to savor on a quiet morning or share with someone you love. |
| Button | BUY NOW before it's gone | Shop the spring roast |

(The page has a long dash where this table has a hyphen.)

**To record again:** ask for a plan that puts the "Before" text back on this one page, or make a new page with step 6. Putting it back is **not tried**.

### Step 8: ChatGPT

- **Already there?** In ChatGPT's Plugins page, **Adobe CX Enterprise Coworker** (by Adobe Inc.), **Gmail** and **Google Calendar** are connected.
- **A person** connects them and signs in to Adobe with the account that has the new org. **done** for the old org
- **Check the org, off camera only:** "Which Adobe organizations can Coworker see for me, and which one will it use by default?" The answer prints org ids and an email address. If it is the old org, start a new chat. Whether the plugin needs to be disconnected and connected again is **not tried**.
- The calendar event, its brief and the request are in [demo 2](../patterns/2-inbound/demo-script.md#2a-the-flow-in-chatgpt-about-2-minutes). Put the event about a week after the recording day.
- **Expect:** under 2 minutes, a few approved pictures in Adobe's panel, and a draft in Gmail with no recipient.
- Do not ask ChatGPT for a brand check. It timed out both times.

### Step 9: our own client, and the digital twin

- **Already there?** `npm run probe -- tools` in [apps/coworker-orchestrator](../apps/coworker-orchestrator/) lists 7 tools, `ask_coworker` among them.
- **A person** signs in again: `npm run adobe:login`. Each sign-in lasts a day. For the checks that read AEM itself, also `npm run adobe:login -- --server aem`. That one had expired on December 31 and could not renew itself. **done** for the old org
- **A person** puts the new org's id in `COWORKER_ORG_ID` in the app's `.env`. It is on Coworker's App settings > General page. Every call is pinned to it, so the old id would fail or reach the wrong org.
- The twin asks about a launch page that must **not** exist, which is the point of the story. Nothing to build.
- **Expect:** the twin's run **TS-102, Check the launch page**, live, answers "no page" in about a minute.

### Step 10: prove it

| Check | Expect | Old org |
|---|---|---|
| The bad email, read only ([demo 1, step 1](../patterns/1-out-of-the-box/demo-script.md)) | most checks fail, with a reason and a suggestion for each | 17 or 18 of 21 failed |
| The good email before step 5, and after ([demo 1, steps 7 and 9](../patterns/1-out-of-the-box/demo-script.md)) | nothing about allergens before; **Our own rule: FAIL** after, without naming the rule | as expected |
| The campaign question ([demo 3A](../patterns/3-outbound/demo-script.md)) | not ready, one privacy blocker, and two calls in our server's log (`npm run tail`) | as expected |
| The rewards email ([demo 3B](../patterns/3-outbound/demo-script.md)) | **needs counsel**, each finding with a policy number | as expected, 14 to 17 s |
| What changed in AEM in the last 24 hours, in a new chat | the test page and nothing else | as expected |

Results move a little from run to run. The shape should not.

**Our side ages too.** Check these before March:

- The made-up campaigns are dated "as of 2026-12-30", and the next launch is January 6. Move the dates in [campaigns.json](../mcp-servers/campaign-approvals/data/campaigns.json) and deploy. That is a Cloudflare change, so it needs the owner's yes.
- The legal agent's free-model key runs out on **March 30, 2027**. Free models change, so run `npm run test:model` in its folder on the day.
- Adobe renamed Coworker's main MCP tool once already, in December. Step 9's first check finds that.

## For the AI: how these pages behave

- **Coworker is one page inside an iframe** of the same site. A plain "get page text" finds nothing. Read `document.querySelector("iframe").contentDocument`. Experience Context has one more iframe inside.
- **Deep links work:** `.../coworker/customizations?scope=user&tab=skills`, and the same with `plugins`, `marketplaces`, `integrations`, `external-connectors`.
- **Long lists draw only what is on screen.** Scroll in steps and collect as you go.
- **Typing:** the browser extension's own typing works. From a script, Coworker's box ignores text put into the page; it listens to `beforeinput`, letter by letter:

  ```js
  const d = document.querySelector("iframe").contentDocument, box = d.querySelector('[role=textbox][aria-label="AI Prompt"]');
  box.focus();
  for (const ch of question) box.dispatchEvent(new (d.defaultView.InputEvent)("beforeinput", { bubbles: true, cancelable: true, composed: true, inputType: "insertText", data: ch }));
  ```

- **The send button** is "Submit AI prompt", and the answers are in the log named "Chat messages".
- **Over MCP**, a stopped turn has its questions in `suspend.questions` and its plan in `suspend.plan_content`. Carry one conversation on with `npm run probe -- ask "..." --allow ask_coworker --name <n>` and then `--continue <n>`.
- **Name our tools in the question** ("with the campaign approvals tools", "ask our legal review"). Without that, Coworker came back empty 2 of 4 times over MCP.
- **Do not open the Chats list, and do not ask for org ids,** while anything is being recorded.

## What cannot be saved

- **The sample brand's policy PDF.** The old account could not download it. Every rule and check made from it is written down privately, word for word, so a policy of our own could be written from them.
- **Adobe's pictures.** We have their names, not the files.
- **The chats.** The plans and answers that matter are saved privately.

The real names, ids, hosts and word-for-word captures are in Jack's private files, in the talk's folder on his Drive, under `coworker-setup/`. Ask him for them. They do not belong in this repo.

## More

- [Way 1's brand and rules in detail](../patterns/1-out-of-the-box/coworker-setup.md)
- [The plugins, and what Coworker needs from them](../plugins/README.md)
- [What worked and what did not, on December 30](2026-12-30-what-works-today.md)
