// Saved sessions: one JSON Lines file per live run, a header line and then one line per call,
// holding only the logged fields. Replay reads them back.
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { cleanLogged, JsonObjectSplitter, parseTailEvent } from "./calls.js";
import type { LoggedCall, SessionInfo, TailSource } from "./types.js";

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,100}\.jsonl$/;

function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Appends this run's calls to its file. The file is created with the first call, so a run with no calls leaves nothing. */
export class SessionWriter {
  readonly name: string;
  readonly file: string;
  private started = false;
  private readonly startedAt = new Date();

  constructor(private readonly dir: string, private readonly source: TailSource, private readonly server: string) {
    this.name = `${stamp(this.startedAt)}${source === "custom-command" ? "-custom" : ""}.jsonl`;
    this.file = join(dir, this.name);
  }

  append(call: LoggedCall) {
    try {
      if (!this.started) {
        mkdirSync(this.dir, { recursive: true });
        appendFileSync(this.file, JSON.stringify({ type: "session", version: 1, startedAt: this.startedAt.toISOString(), source: this.source, server: this.server }) + "\n");
        this.started = true;
      }
      appendFileSync(this.file, JSON.stringify({ type: "call", call }) + "\n");
    } catch (e) {
      process.stderr.write(`[session] could not write ${this.file}: ${e instanceof Error ? e.message : String(e)}\n`);
    }
  }
}

export interface Session {
  info: SessionInfo;
  calls: LoggedCall[];
}

export function readSession(file: string): Session | null {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return null;
  }
  const info: SessionInfo = { name: basename(file), startedAt: null, source: "unknown", calls: 0 };
  const calls: LoggedCall[] = [];
  let sawRow = false;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    let row: { type?: unknown; startedAt?: unknown; source?: unknown; call?: { receivedAt?: unknown } };
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }
    if (row?.type === "session" || row?.type === "call") sawRow = true;
    if (row?.type === "session") {
      if (typeof row.startedAt === "string" && !Number.isNaN(Date.parse(row.startedAt))) info.startedAt = row.startedAt;
      if (row.source === "wrangler-tail" || row.source === "custom-command") info.source = row.source;
    } else if (row?.type === "call" && row.call) {
      const received = typeof row.call.receivedAt === "string" && !Number.isNaN(Date.parse(row.call.receivedAt)) ? row.call.receivedAt : new Date(0).toISOString();
      const call = cleanLogged(row.call, received);
      if (call) calls.push(call);
    }
  }
  if (!sawRow) {
    // Not a board session: take it as a raw capture of `wrangler tail --format json` (objects back
    // to back, indented or not). Each event is read exactly as a live one is, so only the Worker's
    // own log line is kept, timed by the event's timestamp.
    info.source = "wrangler-tail";
    for (const event of new JsonObjectSplitter(50_000_000).push(text)) {
      const ts = (event as { eventTimestamp?: unknown } | null)?.eventTimestamp;
      const when = typeof ts === "number" && Number.isFinite(ts) ? new Date(ts).toISOString() : undefined;
      for (const call of parseTailEvent(event, when ?? new Date(0).toISOString())) {
        if (!when && call.at) call.receivedAt = call.at;
        calls.push(call);
      }
    }
    if (calls.length) info.startedAt = calls[0]!.receivedAt;
  }
  info.calls = calls.length;
  return { info, calls };
}

export class SessionStore {
  /** A file given with --replay, which may live outside the runs folder. */
  private extra: string | undefined;

  constructor(readonly dir: string) {}

  addFile(file: string): string {
    this.extra = file;
    return basename(file);
  }

  /** The file for a session name, or undefined. Names come from the folder listing, never from a path. */
  resolve(name: string): string | undefined {
    if (this.extra && basename(this.extra) === name) return this.extra;
    if (!NAME.test(name)) return undefined;
    const file = join(this.dir, name);
    return existsSync(file) && statSync(file).isFile() ? file : undefined;
  }

  list(): SessionInfo[] {
    const files: string[] = [];
    try {
      for (const f of readdirSync(this.dir)) if (NAME.test(f)) files.push(join(this.dir, f));
    } catch {
      // No runs folder yet.
    }
    if (this.extra && !files.includes(this.extra)) files.push(this.extra);
    const out: SessionInfo[] = [];
    for (const f of files) {
      const s = readSession(f);
      if (s && s.info.calls > 0) out.push(s.info);
    }
    return out.sort((a, b) => (a.name < b.name ? 1 : -1));
  }
}
