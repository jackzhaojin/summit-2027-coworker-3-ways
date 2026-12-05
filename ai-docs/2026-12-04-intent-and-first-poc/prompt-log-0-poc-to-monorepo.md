# Prompt log 0: from a POC request to a public monorepo

Date: 2026-12-04, about 20:00 to 23:15 US Eastern
Sessions: one Claude Code session that briefed a side session; the side session did all the work below.

This is how the work started and in what order. Jack's words are quoted where they set direction. Account details are left out.

## 1. The brief

The parent session handed over Jack's situation: a free AEM Sites trial org with Coworker visible in experience.adobe.com, and "Adobe's connector in claude.ai would not connect". The task: build a local TypeScript POC where a Claude Agent SDK program, on Jack's Claude subscription token, talks to Adobe's AEM / CX Coworker MCP server with Jack's own Adobe sign-in, without the claude.ai connector. Two gates, in order:

- **Gate 1:** the SDK runs on `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`) and proves no API key was used.
- **Gate 2:** find Adobe's MCP endpoint in Adobe's docs, probe its auth unauthenticated, stop if a local client cannot register or use a localhost callback, then build OAuth 2.1 + PKCE with a localhost callback, list tools, make one read-only call.

Extras: a reset command scoped to Adobe state, a local JWT inspector, and a capture of the claude.ai connector failure if possible.

## 2. Gate 1

- The first token Jack pasted was an old one: "OAuth token revoked". Useful anyway: the SDK failed on the token it was given instead of falling back to another login.
- Jack ran `claude setup-token` and pasted a fresh one. PASS, plus a negative control that fails with "Not logged in" when the token is withheld.

## 3. Gate 2 on the AEM MCP server

- Probing showed all three Adobe MCP hosts accept dynamic client registration and a localhost redirect, so neither stop condition was hit.
- Jack: "with adobe sign in - can you we use my main chrome? it's through my gmail's sso and if i use incognito it's going to be painful". The sign-in moved from an isolated Chrome profile to his main Chrome.
- PASS: own client, sign-in, refresh, SDK lists tools and reads the trial environment.

## 4. Coworker

- Jack shared the claude.ai plugin page for "Adobe CX Enterprise Coworker" and asked: "in your poc see if you can see a list of tools". Our own client signed in to the same URL and listed 7 tools, a different set from the plugin page.
- Jack: "as a hello world test - ask the aep agent and see how the IMS org is set up and what's in it". The SDK first saw 0 tools. Root cause: the CLI's newer MCP handshake; `MCP_PROTOCOL_NEGOTIATION=legacy` fixed it. Then `ask_aep_agent` answered.

## 5. The claude.ai connector

- Jack: "let's capture it. Make sure you date it to today's date." Claude in Chrome refused the claude.ai Settings and Plugins pages under any permission setting, so the failure could not be watched.
- Jack: "don't worry about the Gmail. Just make sure you capture it clearly in documentation so AI can find it." Result: the dated write-up in the POC's `docs/`, with what was and was not observed.

## 6. The monorepo

- Jack: "make this a mono repo, and then put this under references, just like my Anima Mesh." He described the plan: the Agent SDK for the story, then a skills repo, plugins and a marketplace, and MCP servers Coworker connects to.
- Jack pasted the session context (section 1 of `initial-intent.md`) and asked for an Apache 2.0 LICENSE, a README with the vision, CLAUDE.md with AGENTS.md symlinked, a home for each pattern, `.gitignore` and `.env.example`, and to see the plan and file list before the first commit.
- Jack, while it was built: "be sure to set up so there's room", "one tiered mono repo", and the POC should be easy for others to run on their own laptops.
- Jack reviewed the file list and said "Yes, publish it". Created public at github.com/jackzhaojin/summit-2027-coworker-3-ways.

## 7. Handover

- Jack asked for an emailed summary for himself, kept as an unsent draft for him to edit.
- Jack: "make sure it's clearly documented in CLAUDE.md... AI-docs... categorize today's state with a folder... talk about initialize the process, our thought process, and what's being done, so the other agents can pick it up." This folder is that.
