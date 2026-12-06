// Integration test: starts the real board server as a child process and talks to it over HTTP.
//
// The live source is replaced through BOARD_TAIL_CMD by test/fake-tail.mjs, which prints made-up
// events shaped like `wrangler tail --format json` (indented objects back to back, with request
// headers the board must drop). Sessions go to a temp folder, so nothing made up can show in the
// real board's session list. Nothing here calls the deployed server, wrangler or Coworker.
//
// What a tool call should light is not written down here: it is computed from the data file by
// the MCP server's own functions (mcp-servers/campaign-approvals/src/data.ts), so the board's
// copy of that logic is checked against the original and a data edit never breaks this test.
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { BoardCall, BoardData, BoardState, Campaign, CampaignsFile, Counts, PluginInfo, SessionInfo, Snapshot } from "../src/types.js";

const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SERVER_DIR = resolve(APP_DIR, "..", "..", "mcp-servers", "campaign-approvals");
const DATA_FILE = join(SERVER_DIR, "data", "campaigns.json");
const FAKE_TAIL = join(APP_DIR, "test", "fake-tail.mjs");
const PLUGIN_DIR = resolve(APP_DIR, "..", "..", "plugins", "campaign-approvals");
const WIN = process.platform === "win32";

// Made-up values. The address is from a range reserved for documentation.
const FAKE_IP = "203.0.113.7";
const FAKE_CITY = "Testville";
const FAKE_NETWORK = "Example Net (made up)";
const FAKE_COLO = "TST";
const COWORKER_UA = "CXCoworker/1.0";
const CURL_UA = "curl/0.0.0-test";
const OTHER_UA = "made-up-client/9.9 (test)";
const LONG_GAP_MS = 3200;

let failed = 0;
async function check(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`ok    ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${e instanceof Error ? e.message.split("\n").join("\n      ") : String(e)}`);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitFor<T>(what: string, fn: () => T | undefined | false | Promise<T | undefined | false>, ms = 10_000): Promise<T> {
  const until = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await sleep(50);
  }
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const s = createServer();
    s.once("error", fail);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => done(port));
    });
  });
}

// ------------------------------------------------------------------ the board under test
interface Running {
  url: string;
  child: ChildProcess;
  output: () => string;
  stop: () => Promise<number | null>;
}
const running: Running[] = [];

async function startBoard(env: Record<string, string>, args: string[] = []): Promise<Running> {
  const port = await freePort();
  const child = spawn(process.execPath, ["--import", "tsx", "src/main.ts", ...args], {
    cwd: APP_DIR,
    env: { ...process.env, BOARD_TAIL_CMD: "", ...env, BOARD_PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  child.stdout?.on("data", (d: Buffer) => (out += d.toString()));
  child.stderr?.on("data", (d: Buffer) => (out += d.toString()));
  const exited = new Promise<number | null>((done) => child.once("exit", (code) => done(code)));
  const board: Running = {
    url: `http://127.0.0.1:${port}`,
    child,
    output: () => out,
    stop: async () => {
      if (child.exitCode === null) child.kill("SIGTERM");
      return Promise.race([exited, sleep(5000).then(() => (child.kill("SIGKILL"), null))]);
    },
  };
  running.push(board);
  await waitFor("the board to start", () => out.includes("Approvals board") || (child.exitCode !== null && Promise.reject(new Error(`the board exited: ${out}`))));
  return board;
}

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  assert.equal(r.status, 200, `${url} answered ${r.status}`);
  return (await r.json()) as T;
}

/** An HTTP request with headers fetch will not let a test set (Host). */
function raw(url: string, opts: { method?: string; headers?: Record<string, string>; body?: string }): Promise<{ status: number; body: string }> {
  return new Promise((done, fail) => {
    const u = new URL(url);
    const req = request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method: opts.method ?? "GET", headers: opts.headers }, (res) => {
      let body = "";
      res.on("data", (d: Buffer) => (body += d.toString()));
      res.on("end", () => done({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", fail);
    req.end(opts.body);
  });
}

interface StreamEvent {
  event: string;
  data: any;
  at: number;
}
/** Read a Server-Sent Events stream with fetch (Node has no EventSource to lean on). */
function openStream(url: string) {
  const ctrl = new AbortController();
  const events: StreamEvent[] = [];
  let text = "";
  void (async () => {
    const res = await fetch(url, { signal: ctrl.signal });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      text += value;
      buf += value;
      for (let i = buf.indexOf("\n\n"); i !== -1; i = buf.indexOf("\n\n")) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        let event = "message";
        let data = "";
        for (const line of block.split("\n")) {
          if (line.startsWith("event: ")) event = line.slice(7);
          else if (line.startsWith("data: ")) data += line.slice(6);
        }
        if (data) events.push({ event, data: JSON.parse(data), at: Date.now() });
      }
    }
  })().catch(() => undefined);
  return { events, text: () => text, of: (name: string) => events.filter((e) => e.event === name), close: () => ctrl.abort() };
}

// ------------------------------------------------------------------ made-up tail events
interface LogLine {
  at: string;
  http: string;
  method?: string;
  tool?: string;
  args?: unknown;
  protocol?: string;
  userAgent?: string;
  network?: string;
  colo?: string;
  ms: number;
}

let clock = Date.parse("2026-01-02T03:04:05.000Z");
function line(userAgent: string, method: string | undefined, extra: Partial<LogLine> = {}): LogLine {
  clock += 137;
  return { at: new Date(clock).toISOString(), http: "POST 200", ...(method ? { method } : {}), protocol: "2025-11-25", userAgent, network: FAKE_NETWORK, colo: FAKE_COLO, ms: 3, ...extra };
}
const toolCall = (userAgent: string, tool: string, args: unknown, extra: Partial<LogLine> = {}) => line(userAgent, "tools/call", { tool, ...(args === undefined ? {} : { args }), ...extra });

/** One event as wrangler prints it: an indented object, with the request details the board must not keep. */
function tailEvent(logs: unknown[], when: number): string {
  return (
    JSON.stringify(
      {
        outcome: "ok",
        scriptName: "made-up-worker",
        exceptions: [],
        logs: logs.map((l) => ({ message: [typeof l === "string" ? l : JSON.stringify(l)], level: "log", timestamp: when })),
        eventTimestamp: when,
        event: {
          request: {
            url: "https://example.test/mcp",
            method: "POST",
            headers: { "cf-connecting-ip": FAKE_IP, "x-real-ip": FAKE_IP, "user-agent": "from the header, not the log line" },
            cf: { city: FAKE_CITY, asOrganization: "header network (made up)", colo: "HDR" },
          },
          response: { status: 200 },
        },
      },
      null,
      4,
    ) + "\n"
  );
}

// ------------------------------------------------------------------ the scenario, built from the data file
const data = JSON.parse(readFileSync(DATA_FILE, "utf8")) as CampaignsFile;
const campaigns: Campaign[] = data.campaigns;
const first = campaigns[0]!;
const last = campaigns[campaigns.length - 1]!;
const days = campaigns.map((c) => c.launchDate).sort();
const midDay = days[Math.floor(days.length / 2)]!;
const word = first.name.split(/\s+/)[0]!;
const TRICKY = `a "quoted" {brace} [x] \\ back`;

/** List arguments the tool accepts, each a different filter, all from values in the data file. */
const validLists: unknown[] = [
  {},
  undefined,
  ...[...new Set(campaigns.map((c) => c.status))].map((status) => ({ status })),
  { readyToLaunch: true },
  { readyToLaunch: false },
  { channel: first.channels[0] },
  { market: last.markets[0] },
  { launchFrom: midDay },
  { launchTo: midDay },
  { launchFrom: days[0], launchTo: midDay, status: first.status },
  { search: word },
  { search: word.toUpperCase() + " " },
  { search: "   " },
  { search: TRICKY },
  { limit: 1 },
  { market: first.markets[0], limit: 2 },
];
/** Arguments the tool's schema rejects, or that carry a key it does not know: nothing may be lit. */
const unknowableLists: unknown[] = [{ status: "not_a_status" }, { owner: "someone" }, { limit: 0 }, { limit: 1.5 }, { search: "" }, { readyToLaunch: "yes" }, { launchFrom: "next week" }, "not an object"];
const gets: string[] = [first.id, last.id.toLowerCase(), ` ${last.name.toUpperCase()} `, first.name.slice(0, Math.max(3, first.name.length - 2)), word, "zzz no such campaign zzz", "a"];

interface Sent {
  line: LogLine;
  /** undefined: no log line the board should show. */
  expect: "call";
}
const sent: Sent[] = [];
const steps: { waitMs: number; text: string }[] = [];
function emit(waitMs: number, lines: LogLine[], render: (texts: string[]) => string[] = (t) => [t.join("")]) {
  for (const l of lines) sent.push({ line: l, expect: "call" });
  const texts = lines.map((l) => tailEvent([l], Date.parse(l.at)));
  render(texts).forEach((text, i) => steps.push({ waitMs: i === 0 ? waitMs : 40, text }));
}

// Noise, an event with no logs (like GET /health), and log messages that are not request lines.
steps.push({ waitMs: 300, text: "this line is not JSON\n" + tailEvent([], clock) + tailEvent(["plain text, not a request line", { level: "error", message: "made-up error line" }], clock) });
emit(100, [line(CURL_UA, "tools/list")]);
// Two events in one write, then one event cut in the middle of a string.
emit(150, [line(COWORKER_UA, "initialize", { protocol: undefined }), line(COWORKER_UA, "notifications/initialized", { http: "POST 202" })]);
emit(150, [line(COWORKER_UA, "tools/list")], ([t]) => {
  const cut = t!.indexOf("userAgent") + 4;
  return [t!.slice(0, cut), t!.slice(cut)];
});
const coworkerCall = toolCall(COWORKER_UA, "list_campaign_approvals", { status: first.status });
emit(150, [coworkerCall]);
const beforeGap = sent.length;
emit(LONG_GAP_MS, [toolCall(OTHER_UA, "get_campaign_approval", { campaign: first.id })]);
emit(100, validLists.map((args) => toolCall(OTHER_UA, "list_campaign_approvals", args)));
emit(100, unknowableLists.map((args) => toolCall(OTHER_UA, "list_campaign_approvals", args)));
emit(100, gets.map((campaign) => toolCall(CURL_UA, "get_campaign_approval", { campaign })));
const refused = toolCall(OTHER_UA, "list_campaign_approvals", {}, { http: "POST 403" });
const noMethod = line(OTHER_UA, undefined, { http: "GET 405" });
const unknownTool = toolCall(OTHER_UA, "undefined", { anything: 1 });
const noAgent = line(OTHER_UA, "ping", { userAgent: undefined });
emit(100, [refused, noMethod, unknownTool, noAgent]);
const N = sent.length;

// ------------------------------------------------------------------ run
const temp = mkdtempSync(join(tmpdir(), "approvals-board-test-"));
const runsDir = join(temp, "runs");
const pidFile = join(temp, "fake-tail.pid");
const scenarioFile = join(temp, "scenario.json");
writeFileSync(scenarioFile, JSON.stringify({ pidFile, steps }));
const rawCapture = join(temp, "raw-capture.jsonl");
writeFileSync(rawCapture, steps.map((s) => s.text).join(""));
const quoted = (s: string) => `"${s}"`;

const hardStop = setTimeout(() => {
  console.log("FAIL  the test ran past 90 s");
  cleanup();
  process.exit(1);
}, 90_000);

function cleanup() {
  for (const b of running) if (b.child.exitCode === null) b.child.kill("SIGKILL");
  try {
    if (existsSync(pidFile)) process.kill(Number(readFileSync(pidFile, "utf8")), "SIGKILL");
  } catch {
    // Already gone.
  }
  rmSync(temp, { recursive: true, force: true });
}

const sameIds = (a: string[], b: string[]) => assert.deepEqual([...a].sort(), [...b].sort());

try {
  // The MCP server's own filter and lookup, as the yardstick for the board's copy.
  let oracle: { listCampaigns: (f: any) => { total: number; campaigns: { id: string }[] }; findCampaign: (q: string) => { id: string } } | undefined;
  await check("the MCP server's own logic can be loaded to compare against (needs npm install in mcp-servers/campaign-approvals)", async () => {
    oracle = await import(pathToFileURL(join(SERVER_DIR, "src", "data.ts")).href);
    assert.equal(typeof oracle!.listCampaigns, "function");
  });

  // ---------------------------------------------------------------- live, fed by the fake tail
  const board = await startBoard({ BOARD_RUNS_DIR: runsDir, BOARD_TAIL_CMD: [process.execPath, FAKE_TAIL, scenarioFile].map(quoted).join(" ") });
  const stream = openStream(`${board.url}/api/events`);
  const started = Date.now();

  await check("the first stream event is a snapshot, in live mode, from a custom tail command", async () => {
    const snap = (await waitFor("a snapshot", () => stream.of("snapshot")[0])).data as Snapshot;
    assert.equal(snap.mode, "live");
    assert.equal(snap.tail.source, "custom-command");
    assert.equal(snap.replay, null);
  });

  await check("a request with another Host header is refused", async () => {
    assert.equal((await raw(`${board.url}/api/calls`, { headers: { host: "evil.example" } })).status, 403);
    assert.equal((await raw(`${board.url}/`, { headers: { host: "evil.example:4290" } })).status, 403);
    assert.equal((await raw(`${board.url}/api/calls`, { headers: { host: "localhost:1" } })).status, 200);
  });

  await check("a POST from another origin, or not JSON, is refused", async () => {
    assert.equal((await raw(`${board.url}/api/clear`, { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" }, body: "{}" })).status, 403);
    assert.equal((await raw(`${board.url}/api/clear`, { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" })).status, 415);
  });

  await check("/api/campaigns serves the data file", async () => {
    assert.deepEqual(await getJson(`${board.url}/api/campaigns`), data);
  });

  await check("the page, its two files and the shared theme and stage frame are served, with a policy that keeps every request on this server", async () => {
    for (const path of ["/", "/styles.css", "/app.js", "/theme/theme.css", "/theme/stage.css"]) {
      const r = await fetch(board.url + path);
      assert.equal(r.status, 200, path);
      assert.match(r.headers.get("content-security-policy") ?? "", /default-src 'none'/);
      assert.doesNotMatch(await r.text(), /https?:\/\/(?!www\.w3\.org\/2000\/svg)/, `${path} names an outside address`);
    }
    // The page loads the theme, then the stage frame, then its own styles; every font the theme names is served.
    const page = await (await fetch(board.url + "/")).text();
    const at = (s: string) => page.indexOf(s);
    assert.ok(at("/theme/theme.css") > 0 && at("/theme/theme.css") < at("/theme/stage.css") && at("/theme/stage.css") < at("/styles.css"), "theme, then stage frame, then the board's styles");
    const theme = await (await fetch(board.url + "/theme/theme.css")).text();
    const fonts = [...theme.matchAll(/url\("\.\/(fonts\/[^"]+)"\)/g)].map((m) => m[1]!);
    assert.ok(fonts.length > 0, "the theme names its font files");
    for (const font of fonts) {
      const r = await fetch(`${board.url}/theme/${font}`);
      assert.equal(r.status, 200, font);
      assert.equal(r.headers.get("content-type"), "font/woff2", font);
      assert.ok((await r.arrayBuffer()).byteLength > 10_000, `${font} is a real font file`);
    }
    assert.equal((await fetch(`${board.url}/../package.json`)).status, 404);
    assert.equal((await fetch(`${board.url}/theme/fonts/OFL-Inter.txt`)).status, 404, "nothing else is served from the theme folder");
    assert.equal((await fetch(`${board.url}/theme/%2e%2e/%2e%2e/README.md`)).status, 404);
  });

  await check("/api/board lists every campaign by launch date, with its stages and the MCP server's own readiness rule", async () => {
    const board_ = await getJson<BoardData>(`${board.url}/api/board`);
    assert.equal(board_.brand, data.brand);
    assert.equal(board_.rows.length, campaigns.length);
    const byDate = [...campaigns].sort((a, b) => a.launchDate.localeCompare(b.launchDate) || a.id.localeCompare(b.id));
    assert.deepEqual(board_.rows.map((r) => r.id), byDate.map((c) => c.id));
    const stages = [...new Set(campaigns.flatMap((c) => c.approvals.map((a) => a.stage)))];
    assert.deepEqual(board_.stages, stages);
    assert.ok(oracle, "the server's logic was not loaded");
    const readyIds = new Set(oracle.listCampaigns({ readyToLaunch: true, limit: 50 }).campaigns.map((c) => c.id));
    for (const row of board_.rows) {
      const c = campaigns.find((x) => x.id === row.id)!;
      assert.equal(row.ready, readyIds.has(row.id), `${row.id} readiness`);
      assert.equal(row.status, c.status);
      assert.equal(row.openBlockers, c.blockers.length);
      assert.deepEqual(row.decisions, stages.map((s) => c.approvals.find((a) => a.stage === s)?.decision ?? "not_started"));
    }
    assert.equal(board_.madeUp, /made[- ]up/i.test(String((data as { note?: unknown }).note ?? "")));
  });

  await check("/api/plugin reads the plugin's own manifest, MCP config and skills, and the tools the MCP server registers", async () => {
    const p = await getJson<PluginInfo>(`${board.url}/api/plugin`);
    const manifest = JSON.parse(readFileSync(join(PLUGIN_DIR, ".claude-plugin", "plugin.json"), "utf8"));
    const mcp = JSON.parse(readFileSync(join(PLUGIN_DIR, ".mcp.json"), "utf8"));
    assert.equal(p.name, manifest.name);
    assert.equal(p.displayName, manifest.displayName ?? manifest.name);
    assert.equal(p.version, manifest.version ?? null);
    assert.deepEqual(p.servers, mcp.mcp_servers.servers.map((s: { name: string; source: string }) => ({ name: s.name, url: s.source })));
    const skillDirs = readdirSync(join(PLUGIN_DIR, "skills"));
    assert.equal(p.skills.length, skillDirs.length);
    for (const s of p.skills) assert.ok(readFileSync(join(PLUGIN_DIR, "skills", s.name, "SKILL.md"), "utf8").includes(`name: ${s.name}`), s.name);
    // Every tool the card names is registered by the server, and the plugin's skill names it too.
    assert.ok(p.tools.length > 0, "no tools found");
    const serverSource = readFileSync(join(SERVER_DIR, "src", "server.ts"), "utf8");
    const skillText = skillDirs.map((d) => readFileSync(join(PLUGIN_DIR, "skills", d, "SKILL.md"), "utf8")).join("\n");
    for (const t of p.tools) {
      assert.ok(serverSource.includes(`"${t}"`), `${t} in the server source`);
      assert.ok(skillText.includes(t), `${t} in the skill`);
    }
    const market = JSON.parse(readFileSync(resolve(APP_DIR, "..", "..", ".claude-plugin", "marketplace.json"), "utf8"));
    assert.equal(p.marketplace, market.plugins.some((x: { name: string }) => x.name === manifest.name) ? market.name : null);
  });

  let calls: BoardCall[] = [];
  let counts: Counts = { total: 0, coworker: 0, toolCalls: 0 };
  await check(`all ${N} made-up requests arrive, in order, on the stream and in /api/calls`, async () => {
    await waitFor(`${N} calls`, () => stream.of("call").length >= N, 20_000);
    const body = await getJson<{ calls: BoardCall[]; counts: Counts }>(`${board.url}/api/calls`);
    calls = body.calls;
    counts = body.counts;
    assert.equal(calls.length, N);
    assert.deepEqual(stream.of("call").map((e) => e.data), calls);
    assert.deepEqual(calls.map((c) => c.seq), sent.map((_, i) => i + 1));
    assert.deepEqual(calls.map((c) => c.at), sent.map((s) => s.line.at));
  });
  const liveMs = Date.now() - started;
  const callFor = (l: LogLine) => calls[sent.findIndex((s) => s.line === l)]!;

  await check("the Coworker tool call is parsed in full and marked as Coworker", () => {
    const c = callFor(coworkerCall);
    assert.equal(c.caller.coworker, true);
    assert.equal(c.caller.label, "Coworker");
    assert.equal(c.kind, "tool");
    assert.equal(c.method, "tools/call");
    assert.equal(c.tool, "list_campaign_approvals");
    assert.deepEqual(c.args, { status: first.status });
    assert.equal(c.protocol, "2025-11-25");
    assert.equal(c.userAgent, COWORKER_UA);
    assert.equal(c.httpMethod, "POST");
    assert.equal(c.httpStatus, 200);
    assert.equal(c.ms, 3);
    assert.equal(c.network, FAKE_NETWORK);
    assert.equal(c.colo, FAKE_COLO);
    sameIds(c.highlight!.ids, campaigns.filter((x) => x.status === first.status).map((x) => x.id));
  });

  await check("every call carries the log line's fields, its caller and its kind", () => {
    sent.forEach((s, i) => {
      const c = calls[i]!;
      const l = s.line;
      assert.equal(c.http, l.http);
      assert.equal(c.method, l.method);
      assert.equal(c.tool, l.tool);
      assert.equal(c.userAgent, l.userAgent);
      assert.equal(c.protocol, l.protocol);
      assert.equal(c.caller.coworker, l.userAgent === COWORKER_UA);
      assert.equal(c.kind, l.method === "tools/call" ? "tool" : l.method ? "handshake" : "other");
      if (l.args !== undefined) assert.deepEqual(c.args, l.args, "arguments must come through unchanged");
    });
    assert.equal(calls.find((c) => c.userAgent === CURL_UA)!.caller.label, "curl");
    assert.equal(callFor(noAgent).caller.label, "Unknown client");
    assert.equal(callFor(noMethod).httpStatus, 405);
  });

  await check("the counters match what was sent", () => {
    assert.deepEqual(counts, {
      total: N,
      coworker: sent.filter((s) => s.line.userAgent === COWORKER_UA).length,
      toolCalls: sent.filter((s) => s.line.method === "tools/call").length,
    });
  });

  await check("list calls light exactly what the MCP server's own filter returns", () => {
    assert.ok(oracle, "the server's logic was not loaded");
    for (const args of validLists) {
      const c = calls[sent.findIndex((s) => s.line.tool === "list_campaign_approvals" && s.line.args === args && s.line.userAgent === OTHER_UA && s.line.http === "POST 200")]!;
      const want = oracle.listCampaigns(args ?? {});
      const label = `arguments ${JSON.stringify(args)}`;
      assert.ok(c.highlight, label);
      assert.equal(c.highlight.exact, true, label);
      assert.deepEqual(c.highlight.ids, want.campaigns.map((x) => x.id), label);
      assert.equal(c.highlight.total, want.total, label);
    }
  });

  await check("arguments the board cannot reproduce light nothing and say the server applied the filters", () => {
    for (const args of unknowableLists) {
      const c = calls[sent.findIndex((s) => s.line.args === args)]!;
      assert.deepEqual(c.highlight, { tool: "list_campaign_approvals", ids: [], total: 0, exact: false, note: "all filters applied on the server" }, JSON.stringify(args));
    }
  });

  await check("get calls light the campaign the MCP server's own lookup finds, or none when it would refuse", () => {
    assert.ok(oracle, "the server's logic was not loaded");
    for (const campaign of gets) {
      const c = calls[sent.findIndex((s) => s.line.tool === "get_campaign_approval" && (s.line.args as { campaign: string }).campaign === campaign && s.line.userAgent === CURL_UA)]!;
      let want: string[] = [];
      try {
        want = [oracle.findCampaign(campaign).id];
      } catch {
        // The server answers with an error: no campaign to light.
      }
      assert.deepEqual(c.highlight!.ids, want, `campaign "${campaign}"`);
      assert.equal(c.highlight!.exact, true);
    }
  });

  await check("a refused request, an unknown tool and a non-tool call light nothing", () => {
    assert.equal(callFor(refused).highlight, null);
    assert.equal(callFor(unknownTool).highlight, null);
    assert.equal(callFor(noMethod).highlight, null);
    assert.equal(calls[0]!.highlight, null);
  });

  let sessionName = "";
  let sessionText = "";
  await check("the session file holds a header and one line per call, with the logged fields only", () => {
    const files = readdirSync(runsDir);
    assert.equal(files.length, 1);
    sessionName = files[0]!;
    assert.match(sessionName, /^\d{4}-\d{2}-\d{2}-\d{6}-custom\.jsonl$/);
    sessionText = readFileSync(join(runsDir, sessionName), "utf8");
    const rows = sessionText.trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(rows[0].type, "session");
    assert.equal(rows[0].source, "custom-command");
    assert.equal(rows.length, N + 1);
    const allowed = new Set(["receivedAt", "at", "http", "method", "tool", "args", "argsAltered", "protocol", "userAgent", "network", "colo", "ms"]);
    for (const row of rows.slice(1)) for (const k of Object.keys(row.call)) assert.ok(allowed.has(k), `unexpected field ${k}`);
  });

  await check("nothing from the request headers (address, city) reaches the stream, the API or the session file", async () => {
    const api = JSON.stringify(await getJson(`${board.url}/api/calls`));
    for (const [where, text] of [["stream", stream.text()], ["/api/calls", api], ["session file", sessionText]] as const) {
      for (const secret of [FAKE_IP, FAKE_CITY, "cf-connecting-ip", "header network", "from the header"]) assert.ok(!text.includes(secret), `${where} contains "${secret}"`);
    }
  });

  await check("a page opened later gets every call in its snapshot", async () => {
    const late = openStream(`${board.url}/api/events`);
    const snap = (await waitFor("a snapshot", () => late.of("snapshot")[0])).data as Snapshot;
    late.close();
    assert.deepEqual(snap.calls, calls);
    assert.deepEqual(snap.counts, counts);
    assert.equal(snap.session, sessionName);
  });

  await check("/api/sessions lists the session, marked as a custom feed", async () => {
    const body = await getJson<{ sessions: SessionInfo[]; current: string }>(`${board.url}/api/sessions`);
    assert.deepEqual(body.sessions.map((s) => [s.name, s.calls, s.source]), [[sessionName, N, "custom-command"]]);
    assert.equal(body.current, sessionName);
  });

  await check("replay plays the session back in order, faster, with the long gap shortened, and says REPLAY", async () => {
    const t0 = Date.now();
    const replay = openStream(`${board.url}/api/events?replay=${sessionName}&speed=2&maxGap=1000`);
    await waitFor("the replay to end", () => replay.of("replay-end")[0], 20_000);
    replay.close();
    const took = Date.now() - t0;
    const snap = replay.of("snapshot")[0]!.data as Snapshot;
    assert.equal(snap.mode, "replay");
    assert.deepEqual([snap.replay!.name, snap.replay!.total, snap.replay!.from, snap.replay!.speed, snap.replay!.source], [sessionName, N, 0, 2, "custom-command"]);
    assert.equal(snap.calls.length, 0);
    const played = replay.of("call");
    assert.deepEqual(played.map((e) => e.data), calls);
    // The gap that was LONG_GAP_MS live is capped at 1000 ms and halved by the speed.
    const gap = played[beforeGap]!.at - played[beforeGap - 1]!.at;
    assert.ok(gap > 350 && gap < 950, `the long gap replayed in ${gap} ms`);
    assert.ok(took < liveMs, `replay took ${took} ms, live took ${liveMs} ms`);
  });

  await check("replay can carry on from a call index", async () => {
    const replay = openStream(`${board.url}/api/events?replay=${sessionName}&speed=8&from=${N - 2}`);
    await waitFor("the replay to end", () => replay.of("replay-end")[0]);
    replay.close();
    const snap = replay.of("snapshot")[0]!.data as Snapshot;
    assert.deepEqual(snap.calls, calls.slice(0, N - 2));
    assert.deepEqual(replay.of("call").map((e) => e.data), calls.slice(N - 2));
  });

  await check("replay of a name that is not a saved session is refused, and a path is not a name", async () => {
    for (const name of ["nope.jsonl", "../test/fake-tail.mjs", encodeURIComponent(join("..", "..", "package.json"))]) {
      const replay = openStream(`${board.url}/api/events?replay=${name}`);
      await waitFor(`an answer for ${name}`, () => replay.of("replay-missing")[0]);
      replay.close();
      assert.equal(replay.of("snapshot").length, 0);
    }
  });

  await check("replays changed neither the live feed nor the session file", async () => {
    assert.equal((await getJson<{ calls: BoardCall[] }>(`${board.url}/api/calls`)).calls.length, N);
    assert.equal(readFileSync(join(runsDir, sessionName), "utf8"), sessionText);
    assert.equal(readdirSync(runsDir).length, 1);
  });

  await check("clear empties the feed and counters for every open page, and keeps the session file", async () => {
    const r = await fetch(`${board.url}/api/clear`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    assert.equal(r.status, 200);
    const snap = (await waitFor("a second snapshot", () => stream.of("snapshot")[1])).data as Snapshot;
    assert.deepEqual([snap.calls.length, snap.counts.total], [0, 0]);
    assert.deepEqual(await getJson(`${board.url}/api/calls`), { calls: [], counts: { total: 0, coworker: 0, toolCalls: 0 } });
    assert.equal(readFileSync(join(runsDir, sessionName), "utf8"), sessionText);
  });

  stream.close();
  await check("stopping the board stops its tail", async () => {
    const pid = Number(readFileSync(pidFile, "utf8"));
    process.kill(pid, 0); // throws if it is not running
    await board.stop();
    assert.notEqual(board.child.exitCode ?? board.child.signalCode, null);
    if (WIN) return; // a Windows kill gives the board no chance to clean up; cleanup() below stops the tail
    await waitFor("the fake tail to stop", () => {
      try {
        process.kill(pid, 0);
        return false;
      } catch {
        return true;
      }
    }, 5000);
  });

  // ---------------------------------------------------------------- started with --replay, on a raw tail capture
  const replayRuns = join(temp, "replay-runs");
  const replayBoard = await startBoard({ BOARD_RUNS_DIR: replayRuns, BOARD_TAIL_CMD: "exit 9" }, ["--replay", rawCapture, "--speed", "8", "--max-gap", "1"]);
  await check("--replay starts no tail and says so", async () => {
    const state = await getJson<BoardState>(`${replayBoard.url}/api/state`);
    assert.deepEqual([state.mode, state.startupReplay, state.liveAvailable, state.tail.state, state.tail.source], ["replay", "raw-capture.jsonl", false, "off", "none"]);
    assert.deepEqual([state.startupSpeed, state.maxGapMs], [8, 1000]);
  });
  await check("--replay reads a raw `wrangler tail --format json` capture, keeps only the log lines, and writes nothing", async () => {
    const replay = openStream(`${replayBoard.url}/api/events?replay=raw-capture.jsonl`);
    await waitFor("the replay to end", () => replay.of("replay-end")[0], 20_000);
    replay.close();
    const snap = replay.of("snapshot")[0]!.data as Snapshot;
    assert.deepEqual([snap.mode, snap.replay!.total, snap.replay!.speed, snap.replay!.maxGapMs], ["replay", N, 8, 1000]);
    const played = replay.of("call").map((e) => e.data as BoardCall);
    // The same calls as live. Only the arrival time differs: a capture is timed by its events.
    assert.deepEqual(played.map((c) => ({ ...c, receivedAt: "" })), calls.map((c) => ({ ...c, receivedAt: "" })));
    assert.deepEqual(played.map((c) => c.receivedAt), sent.map((s) => s.line.at));
    for (const secret of [FAKE_IP, FAKE_CITY, "cf-connecting-ip"]) assert.ok(!replay.text().includes(secret), `the stream contains "${secret}"`);
    assert.equal(existsSync(replayRuns), false, "a replay must not write a session");
    assert.deepEqual((await getJson<{ calls: BoardCall[] }>(`${replayBoard.url}/api/calls`)).calls, []);
  });
  await replayBoard.stop();

  // ---------------------------------------------------------------- a tail that cannot start
  const failRuns = join(temp, "fail-runs");
  const failBoard = await startBoard({ BOARD_RUNS_DIR: failRuns, BOARD_TAIL_CMD: [process.execPath, FAKE_TAIL, "--fail"].map(quoted).join(" ") });
  await check("a tail that exits at once becomes a setup message, without the tail's own error text", async () => {
    const state = await waitFor("the failed state", async () => {
      const s = await getJson<BoardState>(`${failBoard.url}/api/state`);
      return s.tail.state === "failed" ? s : undefined;
    });
    assert.ok(state.tail.title.length > 0 && state.tail.message.length > 0);
    assert.ok(!JSON.stringify(state).includes("made-up-account-marker"), "the page must not get the tail's stderr");
    assert.match(failBoard.output(), /\[tail\] made-up failure/, "the terminal does get it");
    assert.equal(existsSync(failRuns), false);
  });
  await failBoard.stop();
} catch (e) {
  failed++;
  console.log(`FAIL  the test stopped early\n      ${e instanceof Error ? e.stack : String(e)}`);
  for (const b of running) if (b.output()) console.log(b.output().split("\n").map((l) => `      | ${l}`).join("\n"));
} finally {
  clearTimeout(hardStop);
  cleanup();
}

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
