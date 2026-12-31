# Demo 1 script: Coworker out of the box

About 7 minutes; steps 1 to 6 are what Adobe gives you, 7 to 10 are one rule of our own. **Why it matters:** the campaign is late because every change goes back through three people. Coworker does the checking and the fixing where the content already lives.

State on 2026-12-31: every step worked live in our trial org, on screen, in one chat for the page. The change was made on our own unpublished test page. Jack said yes to it first; an AI session did the clicking. See [what works today](../../docs/2026-12-30-what-works-today.md).

## Before you start

- Sign in to Adobe CX Enterprise, open **Coworker**, and collapse its sidebar (the chats list shows names).
- **Experience Context** (the building icon) must list the brand, and it must say Active.
- For the full flow you need a page in AEM with a planted problem, and approved images in AEM Assets.
- Use one new chat for the whole demo.

## The flow

| # | Say | Type | You should see | State |
|---|---|---|---|---|
| 1 | "This email goes out this week. Is it on brand?" | "Read only, please don't change anything. We want to send this launch email this week. Check it against our brand guidelines, tell me what fails and why, then suggest a version that would pass. Subject: The world's healthiest coffee is here!!! Body: Our new spring roast is guaranteed to cure your Monday fatigue and is 100% carbon neutral. BUY NOW before it's gone." | Coworker loads the Evaluate Text Against Brand skill. After about 20 s: failures, passes and a suggestion for each rule | **run**: 17 failed, 3 passed, 1 not applicable |
| 2 | "Those rules are not in the prompt. Marketing owns them here." | Open Experience Context, then the brand, then Governance Checks | Brand voice, approved claims, image and legal checks, each with its source | **run** (looked at, not changed) |
| 3 | "Now the page itself." | "Pick one page of our AEM site and evaluate it against our brand guidelines. Report only, change nothing." (or name the page) | A page report for text and images, each failure with **View suggestions** | **run**: 25 failed, 19 passed, 2 not applicable; about 2 min in all |
| 4 | "I want the plan before it touches anything." | Type `/plan` and pick it, then: "Plan the fixes for the failed claims checks on this page, then stop and wait for me. Do not change anything yet." | It asks 3 questions with choices, then shows a table of current copy and proposed rewrite, and stops at **Approve** or **Revise** | **run**: 14 rows, left unapproved |
| 4b | "It checked its own homework first." | On our own test page: "Plan the fix for this page: rewrite only its heading, its paragraph and its button text so they pass our brand checks ... wait for my approval." | Current and new text side by side, already run through the brand checks: 17 passed, 2 left that contradict each other, and a question about them | **run** on screen: 18 failures, then 8, then 1, then a question about the last one, because the trial has no product catalogue. "Accept 19/20 version" was the answer |
| 5 | "I read it, and I approve it." | Read every row, then **Approve**. Coworker then stops once more, at **AEM Write-Api**: open it, read what goes into the page, and allow it | The page changes in AEM. This is the only write in the demo. Coworker moved a few words of the paragraph, because the plan's own sentence failed one more check, and said so in its answer | **run** |
| 6 | "And is it clean now?" | "Check the saved page again against our brand guidelines. Report only." | 18 of 19 checks pass, 1 still fails, the one it asked about. Before: 18 of 21 failed | **run** |
| 7 | "Now a good email. And something only we know." | New chat: "Read only, please don't change anything. Check this launch email against our brand guidelines and tell me what fails and why. Subject: Meet House Blend. Body: Our House Blend is a medium roast with smooth, bold notes of caramel, toasted nuts and fruitiness. Make it part of your morning ritual. Button: Shop House Blend." | 17 of 21 pass, 2 fail on style, and nothing about nut allergies | **run** |
| 8 | "So I add our own rule. It's one file." | **Customizations > Skills > + Add skill**, and drop [SKILL.md](../../skills/tasting-notes-rule/SKILL.md) on the box. Open the card, then **View SKILL.md** | Personal goes from 2 to 3, and the card **Tasting Notes Rule** says Uploaded. There is no Save button | **run** |
| 9 | "Same email, same question. I don't mention the rule." | The words of step 7 again, in a new chat | "Loaded skill Tasting Notes Rule", Adobe's checks as before, and under them **Our own rule: FAIL** with the fix | **run**, about 40 s |
| 10 | "One sentence." | "Add that one sentence next to the flavor notes, change nothing else, and check the email again. Report only." | **Our own rule: now PASS**. Adobe's style notes stay | **run**, about 36 s |

Ask for "report only" every time you only want a check. "Make sure this is on brand" can be read as a request to fix it.

**Name a page by its title.** Asked by path, Coworker wanted the full address; asked again, the name of the site. This worked: "Find our page with the title "..." on the AEM author environment. Then check its text against our brand guidelines. Report only, change nothing." It took over three minutes, most of it looking for the page.

## If something goes wrong

- **Is a page published?** Do not go by the "last replication action". A page made as a copy carries the stamp of the page it was copied from, and Coworker read our unpublished test page as published because of it. Ask for the page's own `published` record.

- **Slow:** a brand check took about 21 s, then more time to draw the report. Talk through step 2 while it runs. The page report takes about 2 minutes: start it, then show the rules.
- **It comes back empty:** ask again in a new chat.
- **Coworker offers to change something you did not ask for:** say no, and carry on with step 2.
- **No live org:** use the recording.

## What not to say

- Do not call our rule a **brand rule**. It is a skill: it is not counted with the brand checks, and only the person who added it has it. The better place is next to Adobe's rules, which needs the manage permission ([the limitation](coworker-setup.md#1-the-brand-and-its-policy)).
- Do not say the coffee is **safe for people with allergies**. The rule never says it, and Coworker refused to.
- Say that the brand, the policy and the 28 checks are **Adobe's sample**, and that the customer with the allergy is made up.
- Do not call this **Adobe Brand Intelligence**. What the trial has is AEM's brand governance, fed by **Experience Context**. Adobe documents Brand Intelligence as a separate, learning engine in GenStudio. Our abstract promises Brand Intelligence, so either we get an org that has it, or the talk says "brand governance".
- Do not promise **Workfront** steps from this org: it has none. Gary's part needs an org that does.
