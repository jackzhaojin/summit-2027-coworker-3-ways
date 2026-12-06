// Helpers for the board's browser tests: start a real board on a free port, made-up tail events
// and sessions, the data file, and a check of the page's layout and type floor.
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";

export const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const REPO = resolve(APP_DIR, "..", "..");
export const CAPTURES = join(REPO, ".playwright-cli", "board");
const DATA_FILE = join(REPO, "mcp-servers", "campaign-approvals", "data", "campaigns.json");
export const FAKE_TAIL = join(APP_DIR, "test", "fake-tail.mjs");

// ------------------------------------------------------------------ the data file, and the rules restated
interface Campaign {
  id: string;
  name: string;
  status: string;
  launchDate: string;
  approvals: { stage: string; decision: string }[];
  assets: { status: string }[];
  blockers: unknown[];
}
export const data = JSON.parse(readFileSync(DATA_FILE, "utf8")) as { brand: string; campaigns: Campaign[] };
export const campaigns = data.campaigns;
/** The MCP server's readiness rule, restated here apart from the server and the board. */
export const isReady = (c: Campaign) => c.status === "approved" && c.approvals.every((a) => a.decision === "approved") && c.blockers.length === 0 && c.assets.every((a) => a.status === "approved");
/** The server's list tool returns at most 25 by default. */
export const listed = (match: (c: Campaign) => boolean) => Math.min(25, campaigns.filter(match).length);

// ------------------------------------------------------------------ made-up calls
export const COWORKER_UA = "CXCoworker/1.0";
export const CURL_UA = "curl/0.0.0-test";
export const FAKE_NETWORK = "Example Net (made up)";
export const FAKE_COLO = "TST";

export interface LogLine {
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

let clock = Date.parse("2026-01-02T18:41:10.000Z");
export function line(userAgent: string, method: string | undefined, extra: Partial<LogLine> = {}): LogLine {
  clock += 211;
  return { at: new Date(clock).toISOString(), http: "POST 200", ...(method ? { method } : {}), protocol: "2025-11-25", userAgent, network: FAKE_NETWORK, colo: FAKE_COLO, ms: 2, ...extra };
}
export const toolCall = (userAgent: string, tool: string, args: unknown, extra: Partial<LogLine> = {}) => line(userAgent, "tools/call", { tool, ...(args === undefined ? {} : { args }), ...extra });

/** Coworker's exchange as it was seen live: initialize, initialized, one tool call, tools/list. */
export function coworkerExchange(args: unknown): LogLine[] {
  return [line(COWORKER_UA, "initialize"), line(COWORKER_UA, "notifications/initialized", { http: "POST 202" }), toolCall(COWORKER_UA, "list_campaign_approvals", args), line(COWORKER_UA, "tools/list")];
}

/** One event as wrangler prints it, with request details the board must drop. */
export function tailEvent(l: LogLine): string {
  const when = Date.parse(l.at);
  return (
    JSON.stringify(
      {
        outcome: "ok",
        scriptName: "made-up-worker",
        logs: [{ message: [JSON.stringify(l)], level: "log", timestamp: when }],
        eventTimestamp: when,
        event: { request: { url: "https://example.test/mcp", method: "POST", headers: { "cf-connecting-ip": "203.0.113.7" } }, response: { status: 200 } },
      },
      null,
      4,
    ) + "\n"
  );
}

/** A saved session file, as the board writes one. */
export function sessionText(lines: LogLine[]): string {
  const head = { type: "session", version: 1, startedAt: lines[0]?.at ?? new Date().toISOString(), source: "wrangler-tail", server: "example.test" };
  return [head, ...lines.map((l) => ({ type: "call", call: { receivedAt: l.at, ...l } }))].map((x) => JSON.stringify(x)).join("\n") + "\n";
}

// ------------------------------------------------------------------ a board under test
export interface Running {
  url: string;
  temp: string;
  output: () => string;
  stop: () => Promise<void>;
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

export function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "approvals-board-e2e-"));
}

export async function startBoard(opts: { temp?: string; env?: Record<string, string>; args?: string[] } = {}): Promise<Running> {
  const temp = opts.temp ?? tempDir();
  const port = await freePort();
  const child: ChildProcess = spawn(process.execPath, ["--import", "tsx", "src/main.ts", ...(opts.args ?? [])], {
    cwd: APP_DIR,
    env: { ...process.env, BOARD_TAIL_CMD: "", BOARD_RUNS_DIR: join(temp, "runs"), ...opts.env, BOARD_PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  child.stdout?.on("data", (d: Buffer) => (out += d.toString()));
  child.stderr?.on("data", (d: Buffer) => (out += d.toString()));
  const until = Date.now() + 20_000;
  while (!out.includes("Approvals board")) {
    if (child.exitCode !== null) throw new Error(`the board exited: ${out}`);
    if (Date.now() > until) throw new Error(`the board did not start: ${out}`);
    await new Promise((r) => setTimeout(r, 50));
  }
  return {
    url: `http://127.0.0.1:${port}`,
    temp,
    output: () => out,
    stop: async () => {
      if (child.exitCode === null) {
        const exited = new Promise((r) => child.once("exit", r));
        child.kill("SIGTERM");
        await Promise.race([exited, new Promise((r) => setTimeout(r, 4000))]);
        if (child.exitCode === null) child.kill("SIGKILL");
      }
      try {
        const pid = Number(readFileSync(join(temp, "fake-tail.pid"), "utf8"));
        process.kill(pid, "SIGKILL");
      } catch {
        // No fake tail, or it has stopped.
      }
      rmSync(temp, { recursive: true, force: true });
    },
  };
}

/** A fake tail command that prints the steps, each after its file appears (if it names one). */
export function fakeTail(temp: string, steps: { waitMs?: number; waitFile?: string; text?: string }[]): string {
  const scenario = join(temp, "scenario.json");
  writeFileSync(scenario, JSON.stringify({ pidFile: join(temp, "fake-tail.pid"), steps }));
  return [process.execPath, FAKE_TAIL, scenario].map((s) => `"${s}"`).join(" ");
}

// ------------------------------------------------------------------ what the page loads, and its layout
/** Every request the page makes, to check none leaves the board's own server. */
export function watchRequests(page: Page): { urls: string[]; errors: string[] } {
  const seen = { urls: [] as string[], errors: [] as string[] };
  page.on("request", (r) => seen.urls.push(r.url()));
  page.on("pageerror", (e) => seen.errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") seen.errors.push(m.text());
  });
  return seen;
}

export interface LayoutProblem {
  text: string;
  problem: string;
}

/**
 * Text that is clipped or spills out of its box, and text under the type floor (content 16 px,
 * uppercase mono labels 14 px, in canvas pixels). Hidden things (display none, visibility
 * hidden, opacity 0, like the controls strip before the mouse moves) are skipped.
 */
export async function layoutProblems(page: Page): Promise<LayoutProblem[]> {
  return page.evaluate(() => {
    const out: { text: string; problem: string }[] = [];
    const canvas = document.getElementById("canvas")!;
    const canvasBox = canvas.getBoundingClientRect();
    const scale = canvasBox.width / 1920;
    const hidden = (e: Element | null): boolean => {
      for (let x = e; x && x !== document.documentElement; x = x.parentElement) {
        const cs = getComputedStyle(x);
        if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return true;
      }
      return false;
    };
    const clips = (cs: CSSStyleDeclaration) => cs.overflowX !== "visible" || cs.overflowY !== "visible";
    for (const el of canvas.querySelectorAll<HTMLElement>("*")) {
      const own = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? "").join("").trim();
      if (!own || hidden(el) || el.closest("svg, select, option")) continue;
      const cs = getComputedStyle(el);
      const size = parseFloat(cs.fontSize);
      // A label is small mono type in capitals: set by text-transform or written that way ("MCP", "PATTERN 03").
      const label = /mono/i.test(cs.fontFamily) && (cs.textTransform === "uppercase" || !/[a-z]/.test(own));
      const text = own.slice(0, 60);
      if (size < 14 || (!label && size < 16)) out.push({ text, problem: `font ${size}px` });
      if (clips(cs) && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) out.push({ text, problem: `clipped in itself ${el.scrollWidth}x${el.scrollHeight} > ${el.clientWidth}x${el.clientHeight}` });
      // Its text must sit inside every ancestor that clips, and inside the canvas.
      const range = document.createRange();
      range.selectNodeContents(el);
      const box = range.getBoundingClientRect();
      for (let a = el.parentElement; a; a = a.parentElement) {
        const acs = getComputedStyle(a);
        if (a !== canvas && !clips(acs)) continue;
        const ab = a.getBoundingClientRect();
        const tol = 1.5 * Math.max(scale, 1);
        if (box.left < ab.left - tol || box.right > ab.right + tol || box.top < ab.top - tol || box.bottom > ab.bottom + tol) {
          out.push({ text, problem: `spills out of ${a.id || a.className || a.tagName}` });
          break;
        }
        if (a === canvas) break;
      }
    }
    return out;
  });
}
