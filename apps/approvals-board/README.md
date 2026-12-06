# approvals-board

A local board for pattern 3 (outbound). It shows each MCP request that reaches the [campaign approvals server](../../mcp-servers/campaign-approvals/) as it arrives: who sent it, what it asked for, and the campaign data the answer comes from. Coworker calls that server by itself, and until now the only way to see it was the raw log (`npm run tail`). The board is made to be screen-recorded at 1920 x 1080 and shown on a stage: dark, one screen, no text under 20 px. Record it full screen: everything scales with the window, on the smaller of its width and height, so a 1920 wide window that loses height to a toolbar shows the same layout a little smaller (about 18 px at 1920 x 970).

It only reads. It never calls the MCP server, Coworker or any Adobe service.

## Run

Node 22. The live source is `wrangler`, installed in the MCP server's folder and signed in to the Cloudflare account that owns the Worker.

```
cd mcp-servers/campaign-approvals && npm install     # once, for wrangler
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

Keys: `m` shows or hides the network and colo values (hidden by default), `c` clears the feed and counters.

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
- Started this way the board runs no tail. A live board can replay too: pick a session from "Replay a session" in the Calls panel, change speed with the 1x to 8x buttons, and go back with "Back to live". Live calls keep being recorded meanwhile.
- The badge always reads `LIVE` or `REPLAY`, and a replay names its recording, so one is never mistaken for the other.

## What it shows

- **Header.** The server's hostname, the LIVE or REPLAY badge, and three counters: calls this session, calls from Coworker, tool calls.
- **The path.** Person asks, Coworker, Plugin: skill + MCP, Our MCP server, Campaign data. A pulse runs along it for each request. For any caller other than Coworker the first three nodes are replaced by one node named from that caller's user agent.
- **Calls.** Newest on top. Caller, JSON-RPC method, the tool and its arguments for a tool call, protocol version, HTTP status, milliseconds, time of day. Handshake calls (`initialize`, `notifications/*`, `tools/list`, `ping`) are quieter rows. Coworker has its own colour.
- **Campaigns.** Every campaign in `mcp-servers/campaign-approvals/data/campaigns.json`, in columns by status, with id, name, launch date and one line per approval stage coloured by its decision. A tool call lights the campaigns it asked about for 4 seconds.

## What it knows and what it does not

The board knows one thing per request: the log line the Worker writes (`src/worker.ts` in the server). Everything on screen comes from that line and from the local data file.

- **The caller is the user agent the client sent.** `CXCoworker/...` is shown as Coworker because the repo's own logs show Coworker sending it. Anyone can send any user agent to a public server, so the badge is a label, not proof.
- **Other caller names.** `curl/...` was seen live. `node` (what Node's built-in fetch sends, so the MCP TypeScript SDK clients and probably the MCP Inspector CLI) is shown as "Node client"; `claude-code/...`, `python...` and browser user agents have names too. None of these four were seen live by this app: unverified. Anything else is shown by its own product name.
- **The first nodes of the path are the story, not an observation.** The board sees a request arrive at the server. It does not see the person, the question, or whether Coworker reached the server through the plugin or through a server added by hand. "Person asks" lights only for a Coworker tool call, and its text is never shown because it is never known.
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
src/campaigns.ts   the data file and the copy of the server's filter and lookup
src/sessions.ts    session files and raw captures
public/            the page: index.html, styles.css, app.js (plain JS, type-checked, no build step)
test/              the integration test and its stand-in tail
```

`/api/state`, `/api/campaigns`, `/api/calls`, `/api/sessions` return JSON. `/api/events` is the Server-Sent Events stream (a snapshot, then each call); with `?replay=<session>&speed=&from=&maxGap=` it plays a saved session to that page only. `POST /api/clear` empties the live feed.

## Tests

```
npm run typecheck
npm test
```

`npm test` starts the real server as a child process three times and talks to it over HTTP. It never calls the deployed server, wrangler or Coworker.

- **Live, fed by `BOARD_TAIL_CMD`.** `test/fake-tail.mjs` prints made-up events shaped like wrangler's: indented objects, two in one write, one cut mid-string, noise, an event with no logs, log messages that are not request lines, and request headers with a documentation-range address. The test checks the stream, the JSON endpoints, the counters, the session file, a late page's snapshot, the Host and Origin guards, clear, and that stopping the board stops its tail.
- **Highlights against the original.** For about 30 argument sets built from the data file, what the board lights must equal what the MCP server's own `listCampaigns` and `findCampaign` return (the test imports them from `mcp-servers/campaign-approvals/src/data.ts`; the app itself does not). No campaign is named in the test, so a data edit does not break it. A deliberately broken readiness rule made this check fail, then was reverted.
- **Replay.** A session replays in order with the long gap shortened and the speed applied, carries on from an index, and changes neither the live feed nor the file. A board started with `--replay` on a raw capture plays the same calls and writes nothing.
- **A tail that cannot start** becomes the setup message, and its error text stays off the page.

Made-up test sessions go to a temp folder, never to `.runs/`, so they cannot show in the board's session list.

## Tested and not tested

Tested on 2026-12-05 (US Eastern), macOS, Node 22.22.3, wrangler 4.171.0:

- `npm run typecheck` and `npm test` (27 checks) pass.
- Live against the deployed server: two curl requests (`list_campaign_approvals` with `status: in_review`, `get_campaign_approval` for one id) appeared within about a second. The cards the board lit were the ids in the server's answers.
- Replay of a raw tail capture holding a real Coworker call (`initialize`, `notifications/initialized`, `tools/call`, `tools/list` from `CXCoworker/1.0`) and a curl request before it.
- In headless Chromium at 1920 x 1080: no scrolling, smallest text 20 px, every request to 127.0.0.1, no console errors. Text that can be long (user agent, arguments, the line under the path) is cut with an ellipsis.
- By hand in the same browser, on a made-up feed: Coworker and other callers, a call whose filters could not be reproduced, a refused call, the setup message for a tail that exits, replay picked in the page with a speed change and back to live, `m` and `c`, and a column of 4 campaigns.

Not tested:

- A Coworker call arriving while the board runs live (only the replay of one).
- Windows. The tail is started without a shell (`node wrangler.js`), and the stop path uses `taskkill`, but neither has run there.
- The "wrangler is not installed" and "not signed in" messages against a real wrangler in that state. The test covers a tail command that exits at once.
- A tail that ends after hours, or a Worker redeploy under a running board. The restart path is there; it has not been watched.
- Many more campaigns than today's 11. With 4 in a column the board switches every card's stages to a row of icons (checked by hand). More than that was not tried.
- Safari and Firefox.
