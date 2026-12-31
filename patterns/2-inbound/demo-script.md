# Demo 2 script: your AI uses Coworker

About 6 minutes, in two halves of the same idea. **Why it matters:** people already work in an AI. With Coworker connected, Adobe's marketing know-how becomes something that AI can use, and nobody has to learn another screen.

- **2A, a person's AI:** a marketer asks in **ChatGPT**. ChatGPT reads the brief on their calendar, asks Coworker for approved pictures, and leaves a draft in their Gmail.
- **2B, the company's AI:** the **digital twin** notices a launch is close and asks Coworker by itself whether the page is ready. Coworker is the twin's coworker too.

State on 2026-12-31: 2A **ran live** end to end, with the calendar and Gmail, on 2026-12-31. 2B **ran live** with the page question on 2026-12-31. See [what works today](../../docs/2026-12-30-what-works-today.md).

## Set up ChatGPT once

1. In ChatGPT, open **Plugins** and search for **Adobe**.
2. Open **Adobe CX Enterprise Coworker**. Check that it says **By Adobe Inc.**
3. Click **Connect**, and sign in with the Adobe ID that has Coworker.
4. When it says it is ready, close the setup message or let it open Coworker's home panel.
5. Ask once, **off camera**: "Which Adobe organizations can Coworker see for me, and which one will it use by default?" The answer shows org ids and your email, so never ask it on a recording.

ChatGPT says it may share relevant chats and memories with the plugin. For a recording, use an account whose history you are happy to have on screen, or turn memory off first. The home page shows suggestions from your mail and other chats, so start recording inside a new chat.

On a Team or Enterprise plan an administrator must approve the plugin first. In **Claude** the steps are Customize > Connectors > Adobe CX Enterprise Coworker > Connect; we have not completed that one.

## 2A: the flow in ChatGPT (about 2 minutes)

One request, and three plugins: **Google Calendar** has the brief, **Adobe CX Enterprise Coworker** has the approved pictures, **Gmail** gets the draft. It shows what an AI you already have open is good for: it brings your own things and Adobe's together. (Jack, 2026-12-31: "demonstrate some value in doing work in chat gpt", "in my case maybe use my email or calendar". This replaces the shorter flow that only asked for pictures.)

Connect Gmail and Google Calendar in ChatGPT's Plugins page first. Then put one event on the calendar, next week, private, with no guests, and this in its description:

```text
The brief
- For: newsletter subscribers
- Say: our new spring roast is here. A bright, balanced cup for a quiet morning.
- Pictures: two approved ones from our Adobe library. One for the top, one smaller.
- No discount in this one. Nothing in the pictures may promise one.
- Tone: warm and short, under 80 words.
- Button: Shop the spring roast
```

| # | Say | Do | You should see | State |
|---|---|---|---|---|
| 1 | "The launch is on my calendar, and the brief is in the event." | Open that one event | The brief | **run** |
| 2 | "I pick three things. My calendar, Adobe's Coworker, and my Gmail." | New chat. Type `@Google Calendar`, `@Adobe CX` and `@Gmail`, and pick each | Three plugin names in the message box | **run** |
| 3 | "Then I just say what I want." | "Our spring roast launch is on my calendar next week, with the brief in it. Read that one event. Ask Coworker for approved coffee pictures in our AEM library that fit it, read only, and pick two. Then write the email and save it as a draft in my Gmail, with no recipient. Don't send anything. Keep your answer short." | "I'll read the launch event, find two approved AEM images..." | **run** |
| 4 | "Coworker knows which pictures are approved. ChatGPT doesn't." | Wait. It took 1 min 49 s | The clock, then Adobe's panel | **run** |
| 5 | "Look at what it picked for the top. My brief said a quiet morning." | Read its reasons | A main picture and a smaller one, a check for discounts, and that it cannot confirm usage rights | **run** |
| 6 | "The email is in my Gmail. Nobody is in the To line, and nothing was sent." | Open the draft in its own window: hold Shift and click the full screen icon | The email with both pictures | **run** |

- The pictures are Adobe's sample library. Show them. (Jack, 2026-12-31: "stop covering".)
- Typing `@` also lists your own files and contacts, and Google Calendar's side panel can show a map with your addresses. Close or hide both before you record. Look at the window first.
- ChatGPT may ask for permission before it uses a plugin. Read what it wants to send, then allow it once.
- The panel had twelve pictures, although an earlier try asked for five. The answers differ from run to run.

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

**Before recording:** check the first beat. The made-up campaigns are dated so that a launch is 6 days away on December 31; after January 6 it says "was due to launch". New dates go in `mcp-servers/campaign-approvals/data/campaigns.json`, then `npm run deploy` there.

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
- **It comes back empty:** ask again in a new chat.
- **Do not ask for a brand check here.** From ChatGPT it timed out 2 of 2 times. It belongs in demo 1.
- **Slow:** the images took 1 min 24 s. Record it and speed up the wait, or say step 4 while it runs.
