// The board's HTTP server: the page, the JSON endpoints and the event stream.
//
//   GET  /api/state       mode, tail status, counters
//   GET  /api/campaigns   the data file, as read at startup
//   GET  /api/board       the data as the page draws it: rows by launch date, stages, readiness
//   GET  /api/plugin      what the plugin gives Coworker, from the plugin's own files
//   GET  /api/calls       the calls in memory (the last few hundred) and the counters
//   GET  /api/sessions    saved sessions
//   GET  /api/events      Server-Sent Events: a snapshot, then each call as it arrives
//   GET  /api/events?replay=<session>&speed=<n>&from=<i>   the same stream, fed from a saved session
//   POST /api/clear       empty the live feed and counters (the session file keeps everything)
//
// It listens on 127.0.0.1 and answers only to a localhost Host header, so a web page on another
// domain cannot read it through DNS rebinding.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { toBoardCall } from "./calls.js";
import { boardData, loadCampaigns, type CampaignsLoad } from "./campaigns.js";
import { loadPlugin } from "./plugin.js";
import { readSession, SessionStore, SessionWriter } from "./sessions.js";
import { Tail, tailOff } from "./tail.js";
import type { BoardCall, BoardState, Counts, LoggedCall, ReplayInfo, Snapshot, TailStatus } from "./types.js";

export interface BoardOptions {
  port: number;
  publicDir: string;
  /** The shared theme, packages/theme at the repo root: served at /theme/. */
  themeDir: string;
  campaignsFile: string;
  /** The plugin Coworker installs (plugins/campaign-approvals), for the plugin card. */
  pluginDir: string;
  /** The repo's .claude-plugin/marketplace.json. */
  marketplaceFile: string;
  serverDir: string;
  worker: string;
  hostname: string;
  runsDir: string;
  /** BOARD_TAIL_CMD */
  tailCommand?: string;
  /** --replay <file>: play this session, start no tail. */
  replayFile?: string;
  /** --speed: the replay speed the page starts with. */
  replaySpeed?: number;
  /** --max-gap: the longest gap a replay keeps, in ms. 0 keeps every gap as recorded. */
  replayMaxGapMs?: number;
}

export interface Board {
  url: string;
  tailPid: () => number | undefined;
  close: () => Promise<void>;
}

const KEEP = 300;
/** A gap between two calls longer than this is played as this long (before the speed is applied). */
const DEFAULT_MAX_GAP_MS = 3000;
const FIRST_DELAY_MS = 500;

const STATIC: Record<string, [file: string, type: string]> = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/styles.css": ["styles.css", "text/css; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
};

/** The shared theme: its two stylesheets and the two font files they name. Nothing else is served from there. */
const THEME: Record<string, [file: string, type: string]> = {
  "/theme/theme.css": ["theme.css", "text/css; charset=utf-8"],
  "/theme/stage.css": ["stage.css", "text/css; charset=utf-8"],
  "/theme/fonts/inter-latin.woff2": ["fonts/inter-latin.woff2", "font/woff2"],
  "/theme/fonts/jetbrains-mono-latin.woff2": ["fonts/jetbrains-mono-latin.woff2", "font/woff2"],
};

const SECURITY = {
  // The page talks to this server only: no CDN fonts, scripts or beacons can load.
  "content-security-policy": "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "no-store",
};

function isLocalHost(host: string | undefined): boolean {
  if (!host) return false;
  const h = host.toLowerCase();
  const name = h.startsWith("[") ? h.slice(0, h.indexOf("]") + 1) : h.split(":")[0]!;
  return name === "127.0.0.1" || name === "localhost" || name === "[::1]";
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { ...SECURITY, "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function sse(res: ServerResponse, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function count(calls: Iterable<BoardCall>): Counts {
  const c: Counts = { total: 0, coworker: 0, toolCalls: 0 };
  for (const call of calls) bump(c, call);
  return c;
}

function bump(c: Counts, call: BoardCall) {
  c.total++;
  if (call.caller.coworker) c.coworker++;
  if (call.kind === "tool") c.toolCalls++;
}

export async function startBoard(opts: BoardOptions): Promise<Board> {
  const campaigns: CampaignsLoad = loadCampaigns(opts.campaignsFile);
  const list = campaigns.ok ? campaigns.data.campaigns : null;
  if (!campaigns.ok) process.stderr.write(`[board] could not read the campaign data: ${campaigns.error}\n`);
  const plugin = loadPlugin(opts.pluginDir, opts.marketplaceFile, join(opts.serverDir, "src", "server.ts"));
  if (!plugin.ok) process.stderr.write(`[board] could not read the plugin: ${plugin.error}\n`);

  const sessions = new SessionStore(opts.runsDir);
  const startupReplay = opts.replayFile ? sessions.addFile(opts.replayFile) : null;
  const live = !opts.replayFile;
  const startupSpeed = opts.replaySpeed ?? 1;
  const startupMaxGapMs = opts.replayMaxGapMs ?? DEFAULT_MAX_GAP_MS;

  // ------------------------------------------------------------ live state
  let calls: BoardCall[] = [];
  let counts: Counts = { total: 0, coworker: 0, toolCalls: 0 };
  let seq = 0;
  const liveClients = new Set<ServerResponse>();
  const allClients = new Set<ServerResponse>();
  let tailStatus: TailStatus = tailOff();
  let writer: SessionWriter | undefined;
  let tail: Tail | undefined;

  const broadcast = (event: string, data: unknown) => {
    for (const res of liveClients) sse(res, event, data);
  };
  const liveSnapshot = (): Snapshot => ({ mode: "live", tail: tailStatus, counts, calls, session: writer?.name ?? null, replay: null });

  function onCall(logged: LoggedCall) {
    writer?.append(logged);
    const call = toBoardCall(logged, ++seq, list);
    calls.push(call);
    if (calls.length > KEEP) calls = calls.slice(-KEEP);
    bump(counts, call);
    broadcast("call", call);
  }

  if (live) {
    tail = new Tail({
      serverDir: opts.serverDir,
      worker: opts.worker,
      customCommand: opts.tailCommand,
      onCall,
      onStatus: (s) => {
        tailStatus = s;
        broadcast("tail", s);
      },
    });
    tailStatus = tail.status;
    writer = new SessionWriter(opts.runsDir, tail.source, opts.hostname);
  }

  // ------------------------------------------------------------ replay, one player per connection
  function replay(res: ServerResponse, name: string, speedIn: number, fromIn: number, maxGapIn: number): boolean {
    const file = sessions.resolve(name);
    const session = file ? readSession(file) : null;
    if (!session) return false;
    const speed = Math.min(16, Math.max(0.25, Number.isFinite(speedIn) ? speedIn : 1));
    const all = session.calls.map((c, i) => toBoardCall(c, i + 1, list));
    const from = Math.min(all.length, Math.max(0, Number.isInteger(fromIn) ? fromIn : 0));
    const maxGapMs = Number.isFinite(maxGapIn) && maxGapIn >= 0 ? maxGapIn : startupMaxGapMs;
    const info: ReplayInfo = { name: session.info.name, total: all.length, from, speed, source: session.info.source, startedAt: session.info.startedAt, maxGapMs };
    const shown = all.slice(0, from);
    const snap: Snapshot = { mode: "replay", tail: tailStatus, counts: count(shown), calls: shown.slice(-KEEP), session: null, replay: info };
    sse(res, "snapshot", snap);

    let i = from;
    let timer: NodeJS.Timeout | undefined;
    const next = () => {
      if (i >= all.length) {
        sse(res, "replay-end", { name: info.name, total: all.length });
        return;
      }
      let wait = FIRST_DELAY_MS;
      if (i > 0) {
        const gap = Date.parse(all[i]!.receivedAt) - Date.parse(all[i - 1]!.receivedAt);
        // The idle time before the first call is always skipped. Later gaps are kept, up to maxGapMs (0: no limit).
        wait = Math.min(maxGapMs > 0 ? maxGapMs : Infinity, Math.max(0, Number.isFinite(gap) ? gap : 0)) / speed;
      }
      timer = setTimeout(() => {
        sse(res, "call", all[i]!);
        i++;
        next();
      }, wait);
    };
    next();
    res.on("close", () => clearTimeout(timer));
    return true;
  }

  // ------------------------------------------------------------ requests
  function events(req: IncomingMessage, res: ServerResponse, url: URL) {
    const name = url.searchParams.get("replay");
    res.writeHead(200, { ...SECURITY, "content-type": "text/event-stream; charset=utf-8", connection: "keep-alive", "x-accel-buffering": "no" });
    res.write("retry: 2000\n\n");
    allClients.add(res);
    const ping = setInterval(() => res.write(": ping\n\n"), 15_000);
    req.on("close", () => {
      clearInterval(ping);
      allClients.delete(res);
      liveClients.delete(res);
    });
    if (name !== null) {
      const num = (key: string, fallback: number) => (url.searchParams.has(key) ? Number(url.searchParams.get(key)) : fallback);
      if (!replay(res, name, num("speed", startupSpeed), num("from", 0), num("maxGap", startupMaxGapMs))) {
        sse(res, "replay-missing", { name: name.slice(0, 120) });
      }
      return;
    }
    sse(res, "snapshot", liveSnapshot());
    liveClients.add(res);
  }

  const server: Server = createServer((req, res) => {
    try {
      if (!isLocalHost(req.headers.host)) return sendJson(res, 403, { error: "This board answers only on localhost." });
      const url = new URL(req.url ?? "/", "http://localhost");
      const path = url.pathname;

      if (req.method === "POST") {
        const media = (req.headers["content-type"] ?? "").split(";")[0]!.trim().toLowerCase();
        const origin = req.headers.origin;
        if (media !== "application/json") return sendJson(res, 415, { error: "POST bodies must be application/json" });
        if (origin && !isLocalHost(origin.replace(/^https?:\/\//, ""))) return sendJson(res, 403, { error: "Origin not allowed" });
        if (path === "/api/clear") {
          req.resume();
          calls = [];
          counts = { total: 0, coworker: 0, toolCalls: 0 };
          broadcast("snapshot", liveSnapshot());
          return sendJson(res, 200, { ok: true });
        }
        return sendJson(res, 404, { error: "Not found" });
      }
      if (req.method !== "GET" && req.method !== "HEAD") return sendJson(res, 405, { error: "Method not allowed" });

      if (path === "/api/state") {
        const state: BoardState = {
          mode: live ? "live" : "replay",
          startupReplay,
          liveAvailable: live,
          startupSpeed,
          maxGapMs: startupMaxGapMs,
          tail: tailStatus,
          counts,
          session: writer?.name ?? null,
          server: { hostname: opts.hostname, worker: opts.worker },
        };
        return sendJson(res, 200, state);
      }
      if (path === "/api/campaigns") return campaigns.ok ? sendJson(res, 200, campaigns.data) : sendJson(res, 500, { error: `Could not read the campaign data file: ${campaigns.error}` });
      if (path === "/api/board") return campaigns.ok ? sendJson(res, 200, boardData(campaigns.data)) : sendJson(res, 500, { error: `Could not read the campaign data file: ${campaigns.error}` });
      if (path === "/api/plugin") return plugin.ok ? sendJson(res, 200, plugin.data) : sendJson(res, 500, { error: `Could not read the plugin: ${plugin.error}` });
      if (path === "/api/calls") return sendJson(res, 200, { calls, counts });
      if (path === "/api/sessions") return sendJson(res, 200, { sessions: sessions.list(), current: writer?.name ?? null });
      if (path === "/api/events") return events(req, res, url);

      const asset = STATIC[path];
      if (asset) {
        res.writeHead(200, { ...SECURITY, "content-type": asset[1] });
        return res.end(readFileSync(join(opts.publicDir, asset[0])));
      }
      const themed = THEME[path];
      if (themed) {
        res.writeHead(200, { ...SECURITY, "content-type": themed[1] });
        return res.end(readFileSync(join(opts.themeDir, themed[0])));
      }
      return sendJson(res, 404, { error: "Not found" });
    } catch (e) {
      process.stderr.write(`[board] ${e instanceof Error ? e.stack ?? e.message : String(e)}\n`);
      if (!res.headersSent) sendJson(res, 500, { error: "Server error" });
      else res.end();
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port, "127.0.0.1", () => resolve());
  });
  // Only now, with the port held: a second board on a busy port must not leave a tail behind.
  tail?.start();

  return {
    url: `http://127.0.0.1:${opts.port}`,
    tailPid: () => tail?.pid,
    close: async () => {
      tail?.stop();
      for (const res of allClients) res.end();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    },
  };
}
