# Demo 2 script: your AI uses Coworker

About 5 minutes, in two halves of the same idea. **Why it matters:** people already work in an AI. With Coworker connected, Adobe's marketing know-how becomes something that AI can use, and nobody has to learn another screen.

- **2A, a person's AI:** a marketer asks in **ChatGPT**, and ChatGPT asks Coworker.
- **2B, the company's AI:** the **digital twin** notices a launch is close and asks Coworker by itself whether the page is ready. Coworker is the twin's coworker too.

State on 2026-12-30: 2A **ran live** end to end. 2B **ran live** the same day, on Adobe's renamed tool. See [what works today](../../docs/2026-12-30-what-works-today.md).

## Set up ChatGPT once

1. In ChatGPT, open **Plugins** and search for **Adobe**.
2. Open **Adobe CX Enterprise Coworker**. Check that it says **By Adobe Inc.**
3. Click **Connect**, and sign in with the Adobe ID that has Coworker.
4. When it says it is ready, close the setup message or let it open Coworker's home panel.
5. Ask once, **off camera**: "Which Adobe organizations can Coworker see for me, and which one will it use by default?" The answer shows org ids and your email, so never ask it on a recording.

ChatGPT says it may share relevant chats and memories with the plugin. For a recording, use an account whose history you are happy to have on screen, or turn memory off first. The home page shows suggestions from your mail and other chats, so start recording inside a new chat.

On a Team or Enterprise plan an administrator must approve the plugin first. In **Claude** the steps are Customize > Connectors > Adobe CX Enterprise Coworker > Connect; we have not completed that one.

## 2A: the flow in ChatGPT (about 2.5 minutes)

| # | Say | Do | You should see | State |
|---|---|---|---|---|
| 1 | "I'm in ChatGPT, like every morning. I'm not opening Adobe." | New chat, sidebar closed. Type `@Adobe CX` and pick **Adobe CX Enterprise Coworker** | The plugin's name in the message box | **run** |
| 2 | "I want to know if I can launch." | "is our Trailhead Check-in Rewards campaign ready to launch? Check its approval status with the campaign approvals tools. If not, what is holding it up and who do I need to talk to? Read only, please don't change anything." | "Opened CX Enterprise Coworker", then the answer: not ready, the open privacy blocker, and the three people to talk to | **run** twice: 37 s |
| 3 | "Three systems just worked together. ChatGPT asked Coworker, and Coworker asked our own approvals system, which is not Adobe's." | Show the call board, or `npm run tail` in `mcp-servers/campaign-approvals` | Coworker's two calls: a search, then the campaign | **run** |
| 4 | "And I can work with what's in Adobe without leaving." | "find approved coffee lifestyle images in our AEM asset library that would work for a spring launch email. Show me the best five. Read only, please don't change anything." | Adobe's own asset panel opens inside ChatGPT, with five approved images to tick | **run**: 1 min 24 s, so record it |

**Keep "with the campaign approvals tools" in the question.** Without it, Coworker came back empty 2 of 4 times that day; with it, never in 4.

Typing `@` also lists files from your ChatGPT library. Type the full `@Adobe CX` quickly, or clear the library first.

## 2B: the flow with the digital twin (about 2.5 minutes)

The twin asks about something that is **in Adobe**: a page. Coworker answers it with its own skills. None of our MCP servers take part; that story belongs to [demo 3](../3-outbound/demo-script.md). (Jack, 2026-12-31: "we really wanna separate that out.")

| # | Say | Do | You should see |
|---|---|---|---|
| 1 | "This is the company's own AI. It knows the calendar, the people and the playbooks. A launch is days away, so there's a job waiting." | On the home page pick **TS-102, Check the launch page** | The work item, with the twin's playbook in Details |
| 2 | "I read what it's been told, I set it to ask me first, and I start it." | **Live**, **Ask me before each Coworker turn**, **Start the run** | The run page, planning |
| 3 | "It can't see Adobe. So it asks its coworker, and I see the exact question first." | Read it, then **Approve this call** | The question, word for word |
| 4 | "Now Coworker looks through the site. That's its job, and it knows how." | **Open on the stage** | The call crosses to Adobe; about a minute |
| 5 | "No page. Six days to go. And the twin knows who to tell." | Wait for the answer | Step 3 of the playbook marked, the campaign held back, the owner's name lit |

Start the app with `npm start` in `apps/coworker-orchestrator`. The recorded run needs no sign-in. A live run needs `npm run adobe:login -- --server coworker` on the day (the sign-in had expired after 26 days), and `AEM_MCP=off` unless you also sign in to AEM.

**Before recording:** check the first beat. The made-up campaigns were dated so that a launch was 7 days away on December 30; after January 6 it says "was due to launch". New dates go in `mcp-servers/campaign-approvals/data/campaigns.json`, then `npm run deploy` there.

## The difference to land

| | 2A, ChatGPT | 2B, the digital twin |
|---|---|---|
| Who starts | a person | an event, such as a launch date |
| Setup | a plugin, a few minutes | your own agent, built and run by you |
| Good for | questions, checks, one-off help | watching many campaigns all the time |
| Supported by Adobe | **yes**, listed on Adobe's setup page | **no**: their page says a custom agent cannot be connected outside the listed platforms. It works in our tests; ask Adobe before relying on it |

## If something goes wrong

- **ChatGPT answers without Coworker:** the plugin was not picked. Start a new chat and pick it from the list.
- **It uses the wrong org:** start a new chat; Coworker cannot switch orgs in the middle of one.
- **It comes back empty:** ask again in a new chat, naming the campaign approvals tools.
- **Do not ask for a brand check here.** From ChatGPT it timed out 2 of 2 times. It belongs in demo 1.
- **Slow:** answers took 37 to 46 s, and images 1 min 24 s. Record it and trim the wait, or say step 3 while it runs.
