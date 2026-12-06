# approvals-board

A local board for pattern 3 (outbound). It shows each MCP request that reaches the [campaign approvals server](../../mcp-servers/campaign-approvals/) as it arrives: who sent it, what it asked for, and the campaign data the answer comes from. Coworker calls that server by itself, and until now the only way to see it was the raw log (`npm run tail`). The board is made to be screen-recorded at 1920 x 1080 and shown on a stage. Since v0.2.0 it is drawn on the repo's shared stage frame (`packages/theme/stage.css`, the same frame as the pattern 2 digital twin): dark, the Adobe-inspired theme, the firm on the left and Adobe on the right with the MCP gate between them. Type floor at 1920 x 1080: content text 16 px and up, small uppercase mono labels 14 px. The page is a fixed 1920 x 1080 canvas scaled to the window on the smaller of its width and height, so record it full screen; a 1920 wide window that loses height to a toolbar shows the same layout a little smaller.

It only reads. It never calls the MCP server, Coworker or any Adobe service.

## Run

Node 22. The live source is `wrangler`, installed in the MCP server's folder and signed in to the Cloudflare account that owns the Worker.

```
cd mcp-servers/campaign-approvals && npm install     # once: wrangler, and the server's own rules the tests load
cd apps/approvals-board && npm install               # once
npm start                                            # http://127.0.0.1:4290
```

Give the tail about 5 seconds. The badge turns green: `LIVE`, "from the Worker's log". Then ask Coworker about a Trail Season campaign, or send a request yourself:

```
curl -s -X POST https://campaign-mcp.jackzhaojin.com/mcp \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_campaign_approvals","arguments":{"status":"in_review"}}}'
```

If wrangler is missing or not signed in, the Calls panel says so and gives the commands to fix it. Wrangler's own error text is printed in the terminal only, never on the page.

The operator controls (mode note, replay speed, the session picker, Back to live, mask, clear) sit in a strip that appears only while the mouse moves, so a recording shows none of them. Keys: `m` shows or hides the network and colo values (hidden by default), `c` clears the feed and counters.

| Variable | What |
|---|---|
| `BOARD_PORT` | Port, default 4290. The board listens on 127.0.0.1 only. |
| `BOARD_TAIL_CMD` | A command to run instead of `wrangler tail` (see `.env.example`). The page then says `custom tail command`. |
| `BOARD_RUNS_DIR` | Folder for saved sessions, default `.runs/` here (gitignored). |

## Live and replay

**Live.** `npm start` runs `wrangler tail campaign-approvals-mcp --format json` as a child process and restarts it when it stops. Every call it parses is appended to `.runs/<date>-<time>.jsonl`, one line per call.

**Replay.** Plays a recording back with the gaps it had.

```
npm start -- --replay .runs/2026-12-05-184833.jsonl
npm start -- --replay <file> --speed 2 --max-gap 3
```

- `<file>` is a saved session, or a raw capture of `wrangler tail <worker> --format json` (the indented objects, one after another, as wrangler prints them). A capture is timed by each event's own timestamp.
- The idle time before the first call is skipped. A gap longer than `--max-gap` seconds (default 3) is played as that long; `--max-gap 0` keeps every gap in full. `--speed` is 0.25 to 16.
- Started this way the board runs no tail. A live board can replay too: move the mouse, pick a session from "Replay a session" in the controls strip, change speed with the 1x to 8x buttons, and go back with "Back to live". Live calls keep being recorded meanwhile.
- The badge always reads `LIVE` or `REPLAY` (its tooltip and the controls strip name the recording), so one is never mistaken for the other. A live feed from `BOARD_TAIL_CMD` shows `LIVE` in gold, not green: it is not the Worker's log.

## What it shows

- **Top bar.** What this is, the pattern, the server's hostname, and the `LIVE` or `REPLAY` badge. `made-up data` shows when the data file says it is made up.
- **The path, right to left.** A person asks, Coworker, the MCP gate on the boundary, Our MCP server, Campaign data. Dots run along it for each request, red where Coworker is. Above the line: the JSON-RPC method and the tool; below it: the HTTP status and the time. For any caller other than Coworker, the person and Coworker give way to one node named from that caller's user agent, and the right side stops saying Adobe.
- **Calls.** Newest on top, only as many as fit whole. Time, JSON-RPC method, HTTP status; for a tool call, the tool, its arguments and how many campaigns it matches in the data file. A Coworker row has a red edge; other callers are named on their row. Under the list: the user agent, MCP version, network and location of the call the screen is talking about (the last two masked).
- **The data.** Every campaign in `mcp-servers/campaign-approvals/data/campaigns.json`, by launch date: id, name, launch date, one glyph per approval stage (approved mint, pending gold ring, changes requested rose with `!`, not started dashed), and the status, with the server's own readiness rule. A tool call lights the rows it asked about until the next tool call. Rows that do not fit fold into a "+N more" line.
- **Adobe's side.** Three counters (calls, from Coworker, tool calls) and what the plugin gave Coworker: its name and version, the marketplace that lists it, its skill, its server and the tools the server registers, all read from `plugins/campaign-approvals/`, `.claude-plugin/marketplace.json` and the server's source.
- **Now.** One sentence about the latest exchange's tool call (or its latest call), and its beats: the calls of that exchange, from one caller, less than 30 seconds apart.

Red is Coworker's colour and never means a failure: a refused call shows its status code in rose.

## What it knows and what it does not

The board knows one thing per request: the log line the Worker writes (`src/worker.ts` in the server). Everything on screen comes from that line and from the local data file.

- **The caller is the user agent the client sent.** `CXCoworker/...` is shown as Coworker because the repo's own logs show Coworker sending it. Anyone can send any user agent to a public server, so the badge is a label, not proof.
- **Other caller names.** `curl/...` was seen live. `node` (what Node's built-in fetch sends, so the MCP TypeScript SDK clients and probably the MCP Inspector CLI) is shown as "Node client"; `claude-code/...`, `python...` and browser user agents have names too. None of these four were seen live by this app: unverified. Anything else is shown by its own product name.
- **The first nodes of the path are the story, not an observation.** The board sees a request arrive at the server. It does not see the person, the question, or whether Coworker reached the server through the plugin or through a server added by hand. "Person asks" lights only for a Coworker tool call, and its text is never shown because it is never known. It draws the pattern, not who asked: in the live session of 2026-12-05 (9:34 PM ET), a Claude session typed the question into Coworker's chat through Claude in Chrome, standing in for a person.
- **"Campaign data" lights only for a tool call that got HTTP 200.** A handshake stops at the server.
- **The highlight is worked out locally, not read from the answer.** The answer is not in the log. `src/campaigns.ts` holds a copy of the server's filter, lookup and argument checks (`listCampaigns`, `findCampaign`, the input schemas). When the arguments are ones the copy reproduces exactly, the matching cards light, with the server's own sort and limit. When they are not (a value the schema rejects, a key it does not know, arguments too long to keep), nothing lights and the panel says "all filters applied on the server".
- **The data file is the one on disk, read at startup.** The deployed server answers from the file as it was at its last `npm run deploy`. After a data edit that is not deployed yet, the board and the server differ; the board does not check. Restart the board after an edit.
- **A JSON-RPC batch** shows as its first message, because that is what the log line holds.

## Privacy

- A tail event carries the whole request: client address, city, coordinates, every header. The board reads only the fields of the Worker's log line and drops the rest before anything is stored or sent to the page. A raw capture given to `--replay` goes through the same reader.
- The log line has no IP address. It does have the client's network name and Cloudflare location; the page hides both until `m` is pressed. They are in the session files, which is why `.runs/` is gitignored. Do not commit a session or a raw capture.
- The server listens on 127.0.0.1, refuses any Host header that is not localhost, and sends a content security policy that lets the page talk to nothing else. The page loads no font or script from the network.
- Text from the log (user agent, tool, arguments) is untrusted: it is length-limited, stripped of control characters and written to the page as text only.

## Layout

```
src/main.ts        arguments, .env, start and stop
src/server.ts      HTTP routes, the event stream, replay
src/tail.ts        the wrangler tail child process and its states
src/calls.ts       tail event to call: the JSON stream reader, the field allowlist, caller names
src/campaigns.ts   the data file, the copy of the server's filter and lookup, and the table rows
src/plugin.ts      the plugin card, read from the plugin's files and the server's source
src/sessions.ts    session files and raw captures
public/            the page: index.html, styles.css, app.js (plain JS, type-checked, no build step)
test/              the integration test and its stand-in tail
e2e/               the browser tests (Playwright)
```

`/api/state`, `/api/campaigns`, `/api/board` (the table: rows by launch date, stages, the readiness rule), `/api/plugin` (the plugin card), `/api/calls`, `/api/sessions` return JSON. `/theme/` serves the shared theme, the stage frame and their two font files, and nothing else. `/api/events` is the Server-Sent Events stream (a snapshot, then each call); with `?replay=<session>&speed=&from=&maxGap=` it plays a saved session to that page only. `POST /api/clear` empties the live feed.

## Tests

```
npm run typecheck
npm test
npm run test:e2e
```

`npm test` starts the real server as a child process three times and talks to it over HTTP. It never calls the deployed server, wrangler or Coworker.

- **Live, fed by `BOARD_TAIL_CMD`.** `test/fake-tail.mjs` prints made-up events shaped like wrangler's: indented objects, two in one write, one cut mid-string, noise, an event with no logs, log messages that are not request lines, and request headers with a documentation-range address. The test checks the stream, the JSON endpoints, the counters, the session file, a late page's snapshot, the Host and Origin guards, clear, and that stopping the board stops its tail.
- **Highlights against the original.** For about 30 argument sets built from the data file, what the board lights must equal what the MCP server's own `listCampaigns` and `findCampaign` return (the test imports them from `mcp-servers/campaign-approvals/src/data.ts`; the app itself does not). No campaign is named in the test, so a data edit does not break it. A deliberately broken readiness rule made this check fail, then was reverted.
- **Replay.** A session replays in order with the long gap shortened and the speed applied, carries on from an index, and changes neither the live feed nor the file. A board started with `--replay` on a raw capture plays the same calls and writes nothing.
- **A tail that cannot start** becomes the setup message, and its error text stays off the page.

- **The table and the plugin card.** `/api/board` must list every campaign by launch date with the readiness the MCP server's own `listCampaigns({ readyToLaunch: true })` gives; `/api/plugin` must match the plugin's manifest and `.mcp.json`, and every tool it names must be registered in the server's source and named in the plugin's skill.

`npm run test:e2e` runs the page in headless Chromium, each test against its own board on a free port, fed by the stand-in tail (which can wait for a file, so each call arrives when the test says) or by a made-up session:

- a saved session and a raw wrangler capture replayed to their end: `REPLAY`, the tool row with its arguments, the lit rows counted against the data file, the counters, the Now line and its beats, the table in launch order, the plugin card filled;
- live from the stand-in tail: `LIVE`, a client that is not Coworker getting its own node, Coworker's exchange lighting Coworker and the rows it asked about, then another client's lookup of one campaign;
- a refused call and filters the board cannot repeat: no rows lit, and the row and the Now line say why;
- the setup message for a tail that exits, without its error text;
- network and location masked by default, `m` showing and hiding them;
- the controls strip hidden until the mouse moves, and hidden again after it stops;
- a session picked in a live board, then Back to live;
- at 1920 x 1080 and 1280 x 720: no text clipped or spilling out of its box, nothing under the type floor (checked on every text element), and no request to any host but the board's own.

A deliberately shrunk label and a deliberately overflowing tool name made the layout check fail, then were reverted. Captures from the last run are in `.playwright-cli/board/` at the repo root (gitignored).

Made-up test sessions go to a temp folder, never to `.runs/`, so they cannot show in the board's session list.

## Tested and not tested

The v0.2.0 rebuild, tested on 2026-12-05 (US Eastern), macOS, Node 22.22.3, Playwright 1.65.2 with its Chromium:

- `npm run typecheck` passes (server, page and browser tests); `npm test`: 29 checks pass; `npm run test:e2e`: 8 tests pass.
- The real Coworker capture of 2026-12-05 18:41 ET (`initialize`, `notifications/initialized`, `tools/call` with no arguments, `tools/list` from `CXCoworker/1.0`) replayed on the new board at 1920 x 1080 with no page errors: 11 of 11 rows lit, the four beats, the Now line.

Before the rebuild (the v0.1 layout), tested the same day with wrangler 4.171.0:

- Live against the deployed server: two curl requests (`list_campaign_approvals` with `status: in_review`, `get_campaign_approval` for one id) appeared within about a second. The cards the board lit were the ids in the server's answers.
- By hand, on a made-up feed: a call whose filters could not be reproduced, a refused call, replay with a speed change. On the new page the first two are covered by a browser test; a speed change mid-replay has not been tried there.

Not tested:

- A Coworker call arriving while the board runs live against the real Worker (only the replay of one, and the stand-in tail in the browser tests).
- Windows. The tail is started without a shell (`node wrangler.js`), and the stop path uses `taskkill`, but neither has run there.
- The "wrangler is not installed" and "not signed in" messages against a real wrangler in that state. The test covers a tail command that exits at once.
- A tail that ends after hours, or a Worker redeploy under a running board. The restart path is there; it has not been watched.
- Many more campaigns than today's 11. The table tightens its rows, then folds the latest launches into a "+N more" line; neither step has run on real data.
- Safari and Firefox.
