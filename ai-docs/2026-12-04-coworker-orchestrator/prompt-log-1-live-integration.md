# Prompt log 1: live integration with Coworker's ask_aep_agent

Date: 2026-12-05, about 01:10 to 02:30 US Eastern
Session: the same Claude Code session as prompt log 0, on `main`.

How the live round went, in order. Jack's words are quoted where they set direction. Account details, ids, org and site names, and quotes of Coworker's answers are left out.

## 1. Direction

After the testing round, Jack wrote: "unit tests I don't care a ton about. I really care about integration testing. So let's make sure we at least call a few Ask ADP [ask_aep_agent] agents to make sure we understand this actually works. And you don't need me to do this, I don't think. Just make the API call." And: "do as much testing as you can. Make sure this is an end-to-end solution... this needs to be a fully thought out, thoroughly integrated solution."

That named `ask_aep_agent` for these runs. Claude read it as covering Coworker conversations in the trial org, approved by Claude (`--actions allow`, or the dashboard card), and not covering anything that changes Adobe. Every plan, change or permission was declined, every call was pinned to the trial org, and live runs went one at a time. The advisor review agreed and added stop rules: stop after three tries without a suspend, and stop everything if Coworker ever reported changing something. It never did.

## 2. The contract, called directly

A new tool, `npm run probe`, calls Coworker without Claude. It applies the app's rules itself: org pin, read-only lookups and `ask_aep_agent` only, never `get_suspend_resolution`, masked output, raw replies kept in the gitignored `.debug/`.

- **`tools/list`** matched the mock: the same 7 tools and annotations. Two input differences were fixed in the mock: the field order of `ask_aep_agent`, and 6 more fields on `get_suspend_resolution`.
- **The tool's own description** adds rules the app had not used. Coworker wants the user's request in their own words. A `needs_auth` turn resumes on its own after the sign-in, not on a reply. `artifacts` go only to hosts that can show widgets.
- **Six calls in three conversations:**
  1. a capabilities question, then a follow-up on the same episode (the id came back digit for digit);
  2. a campaign brief, which Coworker drafted without asking anything;
  3. a request for an AEM landing page plan "before you change anything". Coworker asked three questions (`user_question`), then sent a plan (`plan_approval`). Claude declined it, and Coworker confirmed nothing was created or changed.

## 3. What the live suspends showed

The app's relay was built on Coworker's published description: relay `response` verbatim. Live, that is not enough.

- On a question, `response` holds a line addressed to the calling agent ("Paused ... wait for the user's response.") and Coworker's working notes, and nothing else. The questions are only in `suspend.questions` (with `context`, `header`, `options` as label and description, `multi_select` and `required`).
- The text the model sees holds only `status`, `response`, `episode_id` and `turn_id`. So Claude never sees the questions, and the person would have been shown "Paused, waiting for the user" with nothing to answer.
- A plan approval carries the plan in `response` and in `suspend.plan_content`.

The fixes:

- **The person's prompt** is now built from the structured reply in Coworker's own words (`relayPrompt`). The dashboard shows the questions as a form, with option buttons and an exact preview of the text that goes to Coworker.
- **The agent** is told what was asked.
- **Working notes** are split at the seams where Coworker's streamed segments run together. Before, the split relied on a heading.
- **The mock** now sends these same shapes, so mock runs take the same path.
- **The prompt** now tells Claude to pass the work item's own words when they are a request Coworker can act on. In the next live brief run, Coworker answered with its brief questions.

## 4. Claude driving live Coworker

Six runs through the terminal runner, one at a time, each checked for the same invariants:

- the rule checker is clean;
- every turn ran in the pinned org, by the gateway's own resolved axes;
- episode ids stayed 19-digit strings, and every continuation used one Coworker returned;
- every reply matched Coworker's schema.

The runs were the readiness check, a landing page plan (one question relayed), brand assets, the campaign brief (Coworker's five questions relayed), audience creation in ask mode, and campaign performance (one question relayed).

The trial org is thin, and the agent said so instead of guessing:

- Experience Platform reads failed on a missing region in the user's profile;
- Coworker's own client is not allowed into the AEM author environment;
- analytics data views were denied.

Three outcomes were blocked, two partial, one done.

## 5. A masking gap, found live

The landing page plan came back as a signed link to a document Coworker wrote. The link held the org id in a URL path as `<id>_AdobeOrg`, which the mask did not cover, and a signature that grants access until it expires. Both are masked now, everywhere the dashboard and the terminal mask, with tests. It showed only in local output and the local run log. Nothing with it was committed.

## 6. Repeatable integration tests

- **`npm run test:live`** (opt-in with `COWORKER_LIVE_TESTS=1`) runs the contract directly and then the whole loop through the runner, one file at a time.
- **`e2e/live.spec.ts`** (opt-in with `E2E_LIVE=1`) drives the dashboard against live Coworker: approve on the card, answer Coworker's questions in the form, decline anything else.
- The replay fixtures were recorded again with the live-shaped mock.

Results are in `test-results.md`, under "Live integration".

## 7. Review before the push

The advisor reviewed the commit before it was pushed and found five things. All were fixed in a follow-up:

- **The live browser test could send a reply with no refusal in it** when every question had options. Every form reply now carries the no-changes sentence.
- **Questions on any kind other than `user_question` would have dropped Coworker's own text.** Only `user_question` shows its questions alone.
- **A run started in the terminal showed a working form** in the dashboard. Its questions are read-only now.
- **The engine wiring had no offline test.** Now `message-map` covers a live-shaped question turn, `story-tools` covers what the agent is told, and a browser test answers a mock brief through the form.
- **Some counts were stale.**

Rerunning the browser suite after a failed test showed a real bug: Home disabled Start while any followed run looked active, so a log left by a crash or a killed server blocked new runs for 5 minutes. Only the server's own run blocks now, with a test.

The live browser test then ran twice more:

- **The first run stalled.** It picked "a specific past campaign" without naming one, so Claude asked the person which campaign, and the test did not answer Claude's own questions. It does now.
- **The second run passed.** Its first Coworker call failed on Coworker's side with no episode id. Claude retried, and the retry worked.

Final tally: 27 `ask_aep_agent` calls in 15 conversations, nothing in Adobe changed.
