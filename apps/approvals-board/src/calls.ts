// From a tail event to a call the board can show. A tail event carries far more than the log
// line (request headers with the client address, city, coordinates). Only the fields the Worker
// chose to log are read here, and nothing else is kept, stored or sent to the page.
import type { BoardCall, CallKind, Caller, Campaign, LoggedCall } from "./types.js";
import { highlightFor } from "./campaigns.js";

/** Splits a stream of concatenated JSON objects (pretty-printed or not) into values.
 *  `wrangler tail --format json` prints one indented object per event, back to back. */
export class JsonObjectSplitter {
  private buf = "";
  private depth = 0;
  private inString = false;
  private escaped = false;
  private scanned = 0;
  private start = -1;
  private readonly maxChars: number;

  constructor(maxChars = 2_000_000) {
    this.maxChars = maxChars;
  }

  push(chunk: string): unknown[] {
    this.buf += chunk;
    const out: unknown[] = [];
    for (let i = this.scanned; i < this.buf.length; i++) {
      const ch = this.buf[i]!;
      if (this.depth === 0) {
        // Outside a value: skip noise until an object opens.
        if (ch === "{") {
          this.start = i;
          this.depth = 1;
          this.inString = false;
          this.escaped = false;
        }
        continue;
      }
      if (this.inString) {
        if (this.escaped) this.escaped = false;
        else if (ch === "\\") this.escaped = true;
        else if (ch === '"') this.inString = false;
        continue;
      }
      if (ch === '"') this.inString = true;
      else if (ch === "{" || ch === "[") this.depth++;
      else if (ch === "}" || ch === "]") {
        this.depth--;
        if (this.depth === 0) {
          const text = this.buf.slice(this.start, i + 1);
          try {
            out.push(JSON.parse(text));
          } catch {
            // Not JSON after all (noise that happened to open a brace): drop it and carry on.
          }
          this.start = -1;
        }
      }
    }
    if (this.depth === 0) {
      this.buf = "";
      this.scanned = 0;
    } else {
      this.buf = this.buf.slice(this.start);
      this.start = 0;
      this.scanned = this.buf.length;
      if (this.buf.length > this.maxChars) {
        // A value that never closes: give up on it and wait for the next object.
        this.buf = "";
        this.scanned = 0;
        this.depth = 0;
        this.start = -1;
      }
    }
    return out;
  }
}

// Control characters and the Unicode direction marks and overrides, which could garble or disguise
// text on a shared screen. Anyone on the internet can put anything in a user agent or an argument.
function unsafe(code: number): boolean {
  return code <= 0x1f || (code >= 0x7f && code <= 0x9f) || code === 0x200e || code === 0x200f || (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);
}

function tidy(s: string): string {
  let out = "";
  for (const ch of s) out += unsafe(ch.codePointAt(0) ?? 0) ? " " : ch;
  return out;
}

function text(v: unknown, max: number): string | undefined {
  if (typeof v !== "string") return undefined;
  const s = tidy(v).trim();
  if (!s) return undefined;
  return s.length > max ? s.slice(0, max) : s;
}

function tidyArgs(v: unknown, depth = 0): unknown {
  if (typeof v === "string") return tidy(v).slice(0, 300);
  if (v === null || typeof v === "number" || typeof v === "boolean") return v;
  if (depth >= 4) return "[nested value not kept]";
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => tidyArgs(x, depth + 1));
  if (typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 20)) out[tidy(k).slice(0, 60)] = tidyArgs(x, depth + 1);
    return out;
  }
  return undefined;
}

/** Keep only the logged fields, with sane lengths. Used for live log lines and for session files. */
export function cleanLogged(raw: unknown, receivedAt: string): LoggedCall | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const http = text(r.http, 20);
  if (!http || !/^[A-Z]{3,10} \d{3}$/.test(http)) return null;
  const call: LoggedCall = { receivedAt, http };
  const at = text(r.at, 40);
  if (at && !Number.isNaN(Date.parse(at))) call.at = at;
  const method = text(r.method, 80);
  if (method) call.method = method;
  const tool = text(r.tool, 80);
  if (tool) call.tool = tool;
  if (r.args !== undefined) {
    const tidy = tidyArgs(r.args);
    const before = JSON.stringify(r.args);
    const after = JSON.stringify(tidy);
    if (after !== undefined && after.length <= 4000) {
      call.args = tidy;
      if (after !== before || r.argsAltered === true) call.argsAltered = true;
    } else {
      call.args = "[arguments too large to show]";
      call.argsAltered = true;
    }
  }
  const protocol = text(r.protocol, 24);
  if (protocol) call.protocol = protocol;
  const userAgent = text(r.userAgent, 200);
  if (userAgent) call.userAgent = userAgent;
  const network = text(r.network, 80);
  if (network) call.network = network;
  const colo = text(r.colo, 8);
  if (colo) call.colo = colo;
  if (typeof r.ms === "number" && Number.isFinite(r.ms) && r.ms >= 0) call.ms = Math.round(r.ms);
  return call;
}

/** The calls in one tail event: each log message that is the Worker's JSON request line. */
export function parseTailEvent(event: unknown, receivedAt: string): LoggedCall[] {
  if (!event || typeof event !== "object") return [];
  const logs = (event as { logs?: unknown }).logs;
  if (!Array.isArray(logs)) return [];
  const calls: LoggedCall[] = [];
  for (const log of logs) {
    const message = (log as { message?: unknown } | null)?.message;
    const first = Array.isArray(message) ? message[0] : message;
    if (typeof first !== "string" || !first.startsWith("{")) continue;
    let line: unknown;
    try {
      line = JSON.parse(first);
    } catch {
      continue;
    }
    const call = cleanLogged(line, receivedAt);
    if (call) calls.push(call);
  }
  return calls;
}

/** A short name for the caller, from the user agent the client chose to send. Coworker is known
 *  from the repo's own logs; the rest fall back to the user agent's product name. */
export function callerOf(userAgent: string | undefined): Caller {
  if (!userAgent) return { key: "unknown", label: "Unknown client", coworker: false };
  const ua = userAgent.trim();
  const lower = ua.toLowerCase();
  if (lower.startsWith("cxcoworker/")) return { key: "coworker", label: "Coworker", coworker: true };
  if (lower.startsWith("curl/")) return { key: "curl", label: "curl", coworker: false };
  if (lower.includes("inspector")) return { key: "inspector", label: "MCP Inspector", coworker: false };
  if (lower.startsWith("claude-code/")) return { key: "claude", label: "Claude Code", coworker: false };
  if (lower.startsWith("claude")) return { key: "claude", label: "Claude agent", coworker: false };
  if (lower === "node" || lower.startsWith("node/") || lower.startsWith("undici")) return { key: "node", label: "Node client", coworker: false };
  if (lower.startsWith("python")) return { key: "python", label: "Python client", coworker: false };
  if (lower.startsWith("mozilla/")) return { key: "browser", label: "Browser", coworker: false };
  const product = ua.split(/[\/\s(;]/)[0] ?? "";
  return { key: "other", label: product ? product.slice(0, 22) : "Unknown client", coworker: false };
}

export function kindOf(method: string | undefined): CallKind {
  if (method === "tools/call") return "tool";
  if (method === "initialize" || method === "tools/list" || method === "ping" || method?.startsWith("notifications/")) return "handshake";
  return "other";
}

export function toBoardCall(logged: LoggedCall, seq: number, campaigns: Campaign[] | null): BoardCall {
  const m = /^([A-Z]+) (\d{3})$/.exec(logged.http ?? "");
  return {
    ...logged,
    seq,
    caller: callerOf(logged.userAgent),
    kind: kindOf(logged.method),
    httpMethod: m ? m[1]! : null,
    httpStatus: m ? Number(m[2]) : null,
    highlight: campaigns ? highlightFor(logged, campaigns) : null,
  };
}
