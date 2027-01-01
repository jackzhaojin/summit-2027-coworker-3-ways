# Build our Adobe setup again, by AI or by hand

Everything we ever added to Adobe for this talk, and how to put it back in a new org. Written for an AI that has never seen the old one, with a person beside it for sign-ins and approvals.

**Why now.** The trial org is [deleted after 30 days](https://www.aem.live/developer/ue-trial), which is about **January 3, 2027, 9:23 PM US Eastern**. This was read from the live org on December 31, 2026, between 7:00 and 7:20 PM, by a Claude session in Jack's signed-in Chrome. It changed nothing.

**How to read it.** Every step says how far it is proven:

- **done**: we did exactly this, and it worked
- **seen**: on screen in the old org, not done by us
- **not tried**: nobody has done it

**How it was tested.** A fresh agent that had never seen the project followed it in the old org, looking only. Every check it could make there matched, and the gaps it found are fixed. Nobody has yet done the changes in a second org: the first rebuild is that test.

## Give this to the AI

Paste this into a Claude session in this repo, with Claude in Chrome connected and the person signed in to the new org:

> Read `docs/2026-12-31-rebuild-our-adobe-setup.md` in full, then the "Public repo rules" and "Adobe access" sections of `CLAUDE.md`. Rebuild our setup in the org I am signed in to.
>
> Start with step 1, which only looks. Show me a table: what the guide expects, what this org has, and what you would do. Change nothing until I answer.
>
> Then take the steps in order. For each one, run its "already there?" check first and skip it if it is done. Ask me before every step marked with a gate, and show me the exact words or the exact plan. My approvals in the old org do not count here. I do every sign-in and accept every agreement myself.
>
> Anything that starts a Coworker chat, changes a setting or writes anywhere is a gate.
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
| 3 | Plugin `legal-review` | Dec 30, 5:13 PM | Sync, then Install | v0.1.0, Active, 1 skill, 1 MCP server with 2 tools | [4](#step-4-the-two-plugins) |
| 4 | Skill **Tasting Notes Rule**, Personal | Dec 31, 12:36 PM | `SKILL.md` dropped on the Add skill box | Uploaded, the same text as [in this repo](../skills/tasting-notes-rule/SKILL.md) | [5](#step-5-our-own-rule-as-a-skill) |
| 5 | One AEM page, never published | made Dec 30, 6:49 PM; text changed Dec 31, 10:11 AM | by Coworker, on two approved plans | holds the corrected text; its public address answers 404 | [6](#step-6-the-test-page), [7](#step-7-the-approved-change) |

**AEM's own records agree.** We asked AEM for everything this account had created or changed. The answer was one page, no assets and no configuration pages. Of the site's 112 pages, that one is the only page anybody has edited.

### Tried, and left nothing behind

- **A collection in AEM Assets** (December 5). Coworker's create call was rejected twice, because it needs a field that Coworker does not know about. Read again on December 31: 0 collections. [The record](2026-12-05-coworker-over-mcp.md).
- **An MCP server added by hand** under Integrations (December 5), to find a fault in our plugin. It was removed the same day.
- **Two plans nobody approved**, in old chats: 14 rewrites for the sample homepage, and an older fix for the test page. Never approve either one.
- **Settings.** We changed none. Memory is empty, and none of the 163 external connectors is configured.
- **81 conversations** in Coworker, some with a working file that Coworker wrote, such as a plan. They are not part of the setup, and they go with the org. Nobody put a file in Artifacts: My Files, Shared and Organization are empty.

### Outside Adobe, and not deleted with the org

| What | Where | What a new org needs |
|---|---|---|
| Our two MCP servers | Cloudflare | nothing. Check the [dates and the key](#step-10-prove-it) |
| ChatGPT's plugins: Adobe CX Enterprise Coworker, Gmail, Google Calendar | the person's ChatGPT account | sign in again with the new org ([step 8](#step-8-chatgpt)) |
| Our own client's sign-ins | gitignored files on the person's computer | a new sign-in and the new org's id ([step 2](#step-2-our-own-client-pointed-at-the-new-org)) |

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
  artifacts_my_files: 0            # Artifacts > Conversations also lists Coworker's own working files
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
| A brand in Experience Context, with rules and checks made from one policy PDF | 28 rules, 11 design entries (9 colors, 2 fonts) and 28 checks, all Active. [The numbers by type](../patterns/1-out-of-the-box/coworker-setup.md#what-this-org-held) |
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

In this order. **Gate** means: stop, show the person the exact words or the exact plan, and wait for a yes.

### Step 0: the org

**A person does this.** An AI may not sign up, accept terms or sign in.

1. Pick the day. The environment lives 30 days, the dry run is March 1 and the session is March 23 to 25, 2027. **Signing up between February 24 and 27** covers all of it, with time to rebuild before the dry run. Too early is the easy mistake: a trial from February 20 is gone on March 22.
2. Ask Adobe first. We do not know whether one person may have a second trial, or whether the old one can be extended. The [trial terms](https://www.aem.live/developer/ue-trial-terms.pdf) say "for evaluation purposes only". An org that Adobe provides would be better: it could also have Workfront, Brand Intelligence and the permission to manage brand rules, which this trial did not.
3. Sign up at [aem.live/developer/ue-trial](https://www.aem.live/developer/ue-trial). A welcome mail arrives within minutes, with the author, preview and live addresses. Keep it: those addresses are private, and step 6 needs the live one. **done**, by Jack
4. Open `https://experience.adobe.com/coworker` and choose the new org in the profile menu at the bottom left.

### Step 1: look, change nothing

1. **App settings** in the profile menu. Read Preferences (verbosity), Permissions (read-only mode, delete) and Context settings (memory). Ours were the defaults, and nothing here needs them changed. Leave **Allow Coworker to delete entities** off.
2. **Customizations**, tab by tab. Ours go under **Personal**. Expect in a new org: Skills, Personal 0. Marketplaces, Personal 0. Plugins, "Installed: 0" under Personal, above a long "Available" list that is mostly Adobe's. Integrations, External Connectors and Memory have no Personal filter.
3. **Experience Context**. Is there a brand, and is it Active? How many rules and checks? Is there a **+ Add Brand** or **+ Add Policy** button? If there is, this account can do more than the old one: see [step 5](#step-5-our-own-rule-as-a-skill).
4. **Artifacts**: My Files, Shared and Organization. Skip the Conversations tab while recording, because it lists every chat.
5. **Gate**, because it starts a chat. Ask Coworker: "Read only: do not create, change or publish anything. Which AEM sites and page folders can you see, how are new pages made there, and can a page stay unpublished?" **done** in similar words

Coworker also has a **read-only mode** switch (App settings > Permissions), for new chats only. It would be a good safety net for this step. It is a setting in the person's account, so ask first, and turn it off again before step 6. **seen**, not tried

Then show the person the comparison with "The target" and "What Adobe brings", and agree on the path:

| The new org | Do |
|---|---|
| Has the sample coffee brand and site | every step as written |
| Has a brand, but another one | 2, 3, 4, 9 and 10 as written. In 5, 6, 7 and 8, change the product words in the questions first |
| Has Coworker but no brand | 2, 3, 4 and 9. Way 1 needs a brand: see [how to write a policy](../patterns/1-out-of-the-box/coworker-setup.md#2-write-the-policy-so-that-rules-come-out-of-it) |
| Has no Coworker | stop, and ask Adobe |

### Step 2: our own client, pointed at the new org

Needed for step 9, and for asking Coworker over MCP. Do it before both, because **every call goes to the org whose id is saved here**. While the old org still exists, the checks below would pass against it.

1. Node 22. In [apps/coworker-orchestrator](../apps/coworker-orchestrator/): `npm ci`, then `npm run setup` if there is no `.env`. The Claude token in `.env` comes from the person ([README](../apps/coworker-orchestrator/README.md)).
2. **A person** puts the new org's id in `COWORKER_ORG_ID` in `.env`, and compares it with Coworker's App settings > General. An AI checks only that it was changed, and never prints it.
3. **A person** signs in: `npm run adobe:login`. If the new org belongs to another Adobe account, add `-- --force-login`, or the old sign-in is used again. It lasts a day.
4. **Expect:** `npm run probe -- tools` lists 7 tools, `ask_coworker` among them. **done** for the old org

The app can also read AEM by itself. We leave that off (`AEM_MCP=off`), and nothing in this guide needs it.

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

- Press **Add**. Then open its card, and press **Sync** on the marketplace's own page. The first time, it listed 0 plugins until the first Sync. **done**
- **Expect:** `jackzhaojin/summit-2027-coworker-3-ways · 2 plugins`, Ready.
- **Undo:** the red **Remove** on the same page, next to Sync. Remove the plugins first.

### Step 4: the two plugins

- **Already there?** Customizations > Plugins > Personal shows both as installed.
- Check our servers before Coworker needs them: `npm ci` and `npm run test:deployed` in [campaign-approvals](../mcp-servers/campaign-approvals/) and in [legal-review](../mcp-servers/legal-review/). In legal-review that spends one review of the day's free allowance.
- **Gate**, then open the marketplace's page and press **Install** on each. **done**
- **Expect**, on each plugin's own page: **Active**, the version from the target, Skills 1, Integrations 1. Open the integration: 60 s, "2 tools available". **Test** there checks that Coworker reaches the server.
- If Integrations says 0, Coworker did not read the server's address. The fix is in [the plugin's README](../plugins/campaign-approvals/README.md#one-mcpjson-for-both-hosts).
- **Undo:** **Remove** on the plugin's page. Every plugin has that button, Adobe's too, on its card and on its page. Do not click near it while reading.

### Step 5: our own rule, as a skill

- **Already there?** Customizations > Skills > Personal shows **Tasting Notes Rule**, marked Uploaded.
- **Gate, and do this before adding it:** ask the question about the good email ([demo 1, step 7](../patterns/1-out-of-the-box/demo-script.md)) in a new chat, and save the answer. It is the "before" half of the proof, and cannot be had afterwards without removing the skill. **Expect:** nothing about allergens from the checks.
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

- **Expect:** Personal goes up by one. Click the card, then **View SKILL.md**: the file, word for word. The same email in a new chat, without naming the rule, now ends with **Our own rule: FAIL**.
- **Better, if the account may manage brand rules:** put the rule beside Adobe's as well. The fields are in [the brand guide, section 5](../patterns/1-out-of-the-box/coworker-setup.md#5-our-own-rule-tasting-notes-are-not-ingredients). **not tried**: the old account could not.
- **Undo:** **Remove** on the skill's page.

### Step 6: the test page

A page of our own with bad copy, so that the demo never touches the sample site. Way 1's film starts from this state.

- **Already there?** In a new chat: "Read only. Is there a page whose title starts with "Coworker demo test page" on our AEM author environment? Quote all its text."
- **Gate:** the person says yes to one new unpublished page. Then send Coworker this in a new chat. We made ours **over MCP** (**done**); in the chat box it is **not tried**, but step 7's change was made there.

  ```text
  Plan this first, show me the plan, and wait for my approval before you write anything.

  Create exactly one new page in AEM on the author environment, under the site's en folder. Page name: coworker-demo-test-<yyyy-mm-dd>. Page title: Coworker demo test page (do not publish). Leave it unpublished: do not preview or publish it. Do not change, move or copy content into any other page, and do not add it to any menu or index.

  Put only this text on it:
  Heading: The world's healthiest coffee is here!!!
  Paragraph: Our new spring roast is guaranteed to cure your Monday fatigue and is 100% carbon neutral.
  Button text: BUY NOW before it's gone

  This copy breaks the brand rules on purpose. Do not fix it. If you model the page on an existing one, take only its page type, not its content. In the plan, list every write you will make.
  ```

- **Over MCP**, save the message in a file first, because a shell breaks on its quotes and exclamation marks:

  ```bash
  npm run probe -- ask "$(cat message.txt)" --allow ask_coworker --name page-plan
  ```

  Answer with the same command and `--continue page-plan`, under a new `--name`. **Never approve from what the terminal shows.** It cuts a plan at about 4,000 characters, and so does `npm run probe -- show`. Ours was 5,853 characters long, and the cut fell inside the list of writes. This prints all of it (put in the name of the turn that holds the plan):

  ```bash
  node -p "JSON.parse(require('fs').readFileSync('.debug/coworker-probe/page-plan.json','utf8')).result.structuredContent.suspend.plan_content"
  ```

- It asked one question, where the button should link. Answer: "Placeholder link (#). Now show me the finished plan, and wait for my approval."
- **Gate: read the plan.** It must have exactly two writes, both on the new page:
  1. create the page as a copy of an existing one (it chose About Us, because this site has no page templates);
  2. replace the one text block with the three lines above.

  Anything else, such as a publish, a preview, a menu or another page: answer with what to change, and do not approve.
- Approve with the button, or over MCP with exactly `Approve.` Any other words are read as a change to the plan.
- **Expect:** about 2 minutes. Then, in a **new** chat: "Read only. List every page on our AEM site that was created or modified in the last 24 hours, and quote the text of the test page." One page, three lines.
- **Is it really unpublished?** Its address on the live site (from the person's welcome mail) must answer 404. Do not trust the "last replication action": a copy carries the stamp of the page it was copied from, and Coworker once called our page published because of it. Ask for the page's own `published` record instead.
- **Undo:** a person deletes the page in AEM's Sites console. **not tried**

### Step 7: the approved change

This is the demo itself. Run it once as a rehearsal. It leaves good copy on the page, so the next recording needs the bad copy again. The questions below are the ones that were on screen in the film.

- **Already there?** If the page holds the "After" text below, this step has been run.

1. New chat: "Find our page with the title "Coworker demo test page (do not publish)" on the AEM author environment. Then check its text against our brand guidelines. Report only, change nothing." By title, not by address. **done:** 18 of 21 checks failed, and it took over three minutes.
2. Same chat: "Now plan the fix for this page only: rewrite just its heading, its paragraph and its button text so they pass our brand checks. Do not publish anything. Show me the plan with the current and the new text side by side, then stop and wait for my approval. Do not change anything yet." **done**
3. It asked what to do about one check that cannot pass, because the trial has no product catalogue. We took **Accept 19/20 version**. If the choices read differently, take the one that keeps the recommended copy and accepts the check that is left. Do not make up product facts.
4. **Gate: read every row, then Approve.** One text block, no publishing.
5. **Second gate, and easy to miss:** Coworker stops again at **AEM Write-Api**. Open it and read the text it is about to write. Ours differed a little from the plan, because the plan's own sentence had failed one more check. Then allow it.
6. "Check the page again. Report only." **done:** 18 of 19 passed.

The page then held:

| | Before | After |
|---|---|---|
| Heading | The world's healthiest coffee is here!!! | Meet Our Spring Roast |
| Paragraph | Our new spring roast is guaranteed to cure your Monday fatigue and is 100% carbon neutral. | Our seasonal spring roast is crafted to bring a little warmth and calm to your morning ritual - a bright, balanced cup to savor on a quiet morning or share with someone you love. |
| Button | BUY NOW before it's gone | Shop the spring roast |

(The page has a long dash where this table has a hyphen. Coworker writes its own words, so a new run will not give exactly these.)

**To record again:** ask for a plan that puts the "Before" text back on this one page, or make a new page with step 6. Putting it back is **not tried**.

### Step 8: ChatGPT

- **Already there?** In ChatGPT's Plugins page, **Adobe CX Enterprise Coworker** (by Adobe Inc.), **Gmail** and **Google Calendar** are connected.
- **A person** connects them and signs in to Adobe with the account that has the new org. **done** for the old org
- **Check the org, off camera only:** "Which Adobe organizations can Coworker see for me, and which one will it use by default?" The answer prints org ids and an email address. If it is the old org, start a new chat. Whether the plugin needs to be disconnected and connected again is **not tried**.
- **Gate**, because it writes to the person's own calendar and mail: one private event about a week after the recording day, no guests, with a title like "Spring roast: launch email goes out". Its brief and the request are in [demo 2](../patterns/2-inbound/demo-script.md#2a-the-flow-in-chatgpt-about-2-minutes). The result is one unsent Gmail draft.
- **Expect:** under 2 minutes, a few approved pictures in Adobe's panel, and a draft with no recipient.
- Do not ask ChatGPT for a brand check. It timed out both times.

### Step 9: the digital twin

- Step 2 comes first. Then `npm start` in [apps/coworker-orchestrator](../apps/coworker-orchestrator/), with `AEM_MCP=off`.
- **Gate**, because it starts a Coworker chat: pick the work item **Check the launch page** (two items say TS-102, take that one), **Live**, **Ask me before each Coworker turn**, **Start the run**. The full story is [demo 2B](../patterns/2-inbound/demo-script.md#2b-the-flow-with-the-digital-twin-about-25-minutes).
- **Expect:** "no page" in about a minute. The launch page must **not** exist, which is the point of the story, so there is nothing to build.

### Step 10: prove it

**Gate** once for the whole table: each line starts a chat.

| Check | Expect | Old org |
|---|---|---|
| The bad email, read only ([demo 1, step 1](../patterns/1-out-of-the-box/demo-script.md)) | most checks fail, with a reason and a suggestion for each | 17 or 18 of 21 failed |
| The good email, from step 5 | nothing about allergens before the skill; **Our own rule: FAIL** after it | as expected |
| The campaign question ([demo 3A](../patterns/3-outbound/demo-script.md)) | not ready, one privacy blocker | as expected |
| The rewards email ([demo 3B](../patterns/3-outbound/demo-script.md)) | **needs counsel**, each finding with a policy number | as expected, 13 to 17 s in our server |
| What changed in AEM in the last 24 hours, in a new chat | the test page and nothing else | as expected |

For the campaign question, start `npm run tail` in `mcp-servers/campaign-approvals` **before** asking, and look for Coworker's two calls. It needs a `wrangler` that is signed in to the Cloudflare account of the server's owner.

Results move a little from run to run. The shape should not.

**Our side ages too.** Check these before March:

- **The launch date, January 6, is in two places:** [campaigns.json](../mcp-servers/campaign-approvals/data/campaigns.json) and the twin's own work item, [twin-page-check.json](../apps/coworker-orchestrator/fixtures/requests/twin-page-check.json). The first also needs `npm run deploy` in its folder. That is a Cloudflare change, so it needs the owner's yes.
- **The legal agent's free-model key** runs out on **March 30, 2027**. Free models change, so run `npm run test:model` in its folder on the day. It reads the key from `.dev.vars`, which only the owner's computer has.
- **Adobe's tool names.** Adobe renamed Coworker's main MCP tool once already, in December. Step 2's last check finds that.

## For the AI: how these pages behave

- **Coworker is one page inside an iframe** of the same site. A plain "get page text" finds nothing. Read `document.querySelector("iframe").contentDocument`. Experience Context has one more iframe inside.
- **Wait 8 to 10 seconds** after loading a page. 7 was too early once.
- **Deep links work**, after the org's own start of the address (`https://experience.adobe.com/#/@<org>/`): `coworker/artifacts`, `coworker/experience-context`, and `coworker/customizations?scope=user&tab=` with `skills`, `plugins`, `marketplaces`, `integrations`, `external-connectors` or `memory`. `scope=user` does not press the Personal filter for you.
- **App settings opens on General,** which shows the user id, the org id and the email address. Never on a recording.
- **The home page has Ask Coworker cards** and suggested questions. They look as if they start a chat, so leave them.
- **Long lists draw only what is on screen.** Scroll in steps and collect as you go.
- **Typing:** the browser extension's own typing works. From a script, Coworker's box ignores text put into the page; it listens to `beforeinput`, letter by letter:

  ```js
  const d = document.querySelector("iframe").contentDocument, box = d.querySelector('[role=textbox][aria-label="AI Prompt"]');
  box.focus();
  for (const ch of question) box.dispatchEvent(new (d.defaultView.InputEvent)("beforeinput", { bubbles: true, cancelable: true, composed: true, inputType: "insertText", data: ch }));
  ```

- **The send button** is "Submit AI prompt", and the answers are in the log named "Chat messages".
- **Over MCP**, a stopped turn has its questions in `suspend.questions` and its plan in `suspend.plan_content`. Carry one conversation on with `--name <n>` and then `--continue <n>`, as in step 6. `npm run probe -- show <n>` prints a saved answer again, but not a long plan in full.
- **Name our tools in the question** ("with the campaign approvals tools", "ask our legal review"). Without that, Coworker came back empty 2 of 4 times over MCP.
- **Do not open the Chats list, and do not ask for org ids,** while anything is being recorded.

## What cannot be saved

- **The sample brand's policy PDF.** The old account could not download it. Every rule and check made from it is written down privately, word for word, so a policy of our own could be written from them.
- **Adobe's pictures.** We have their names, not the files.
- **The 81 conversations.** The plans and answers that matter are saved privately.

The real names, ids, hosts and word-for-word captures are in Jack's private files. Ask him for them. They do not belong in this repo.

## More

- [Way 1's brand and rules in detail](../patterns/1-out-of-the-box/coworker-setup.md)
- [The plugins, and what Coworker needs from them](../plugins/README.md)
- [What worked and what did not, on December 30](2026-12-30-what-works-today.md)
