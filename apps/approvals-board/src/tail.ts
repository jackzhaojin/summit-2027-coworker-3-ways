// The live source: `wrangler tail <worker> --format json` as a child process, restarted when it
// stops. Its stdout is parsed into calls. Its stderr goes to this terminal only, never to the
// page, because it can name an account and the page is recorded.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { JsonObjectSplitter, parseTailEvent } from "./calls.js";
import type { LoggedCall, TailSource, TailState, TailStatus } from "./types.js";

const WIN = process.platform === "win32";
/** A tail that survives this long, or prints an event, counts as running. */
const SETTLE_MS = 4000;
const RETRY_MS = [2000, 5000, 15000, 30000];

export interface TailOptions {
  /** Folder with wrangler installed and the Worker's wrangler.jsonc. */
  serverDir: string;
  worker: string;
  /** Replaces the wrangler command (BOARD_TAIL_CMD). Runs through the shell. */
  customCommand?: string;
  onCall: (call: LoggedCall) => void;
  onStatus: (status: TailStatus) => void;
}

function describe(state: TailState, source: TailSource): TailStatus {
  const custom = source === "custom-command";
  const what = custom ? "The custom tail command" : "wrangler tail";
  switch (state) {
    case "off":
      return { state, source, title: "Replay only", message: "This board was started with --replay, so no live tail is running.", steps: [] };
    case "starting":
      return { state, source, title: "Starting the tail", message: `${what} is starting.`, steps: [] };
    case "listening":
      return { state, source, title: "Tail running", message: "Waiting for MCP requests.", steps: [] };
    case "restarting":
      return { state, source, title: "Tail stopped", message: `${what} stopped. The board is starting it again.`, steps: [] };
    case "missing":
      return {
        state,
        source,
        title: "wrangler is not installed",
        message: "The board reads the Worker's log with wrangler, from the MCP server's folder.",
        steps: ["cd mcp-servers/campaign-approvals", "npm install", "then restart the board"],
      };
    case "failed":
      return custom
        ? { state, source, title: "The tail command stopped", message: "The command in BOARD_TAIL_CMD exited before it printed an event. Its own output is in the terminal that runs the board. The board tries again every 30 seconds.", steps: [] }
        : {
            state,
            source,
            title: "wrangler tail could not start",
            message: "It exited before the first event. The usual cause is that wrangler is not signed in. Its own message is in the terminal that runs the board. The board tries again every 30 seconds.",
            steps: ["cd mcp-servers/campaign-approvals", "npx wrangler login", "npx wrangler tail campaign-approvals-mcp   (to check it by hand)"],
          };
  }
}

export class Tail {
  private child: ChildProcess | undefined;
  private stopped = false;
  private retry: NodeJS.Timeout | undefined;
  private settle: NodeJS.Timeout | undefined;
  private attempts = 0;
  private everRan = false;
  readonly source: TailSource;
  status: TailStatus;

  constructor(private readonly opts: TailOptions) {
    this.source = opts.customCommand ? "custom-command" : "wrangler-tail";
    this.status = describe("starting", this.source);
  }

  get pid(): number | undefined {
    return this.child?.pid;
  }

  private set(state: TailState) {
    if (this.status.state === state) return;
    this.status = describe(state, this.source);
    this.opts.onStatus(this.status);
  }

  start() {
    if (this.stopped) return;
    const { serverDir, worker, customCommand } = this.opts;
    const stdio: ["ignore", "pipe", "pipe"] = ["ignore", "pipe", "pipe"]; // no stdin: wrangler can never start an interactive sign-in
    const cwd = existsSync(serverDir) ? serverDir : process.cwd();
    let child: ChildProcess;
    if (customCommand) {
      // A shell so any command line works on any OS; its own process group so the whole tree can be stopped.
      child = spawn(customCommand, { shell: true, cwd, stdio, detached: !WIN, windowsHide: true });
    } else {
      // wrangler's own entry file with this Node: no shell and no .cmd shim, so the same call works on Windows.
      const entry = join(serverDir, "node_modules", "wrangler", "bin", "wrangler.js");
      if (!existsSync(entry)) {
        this.set("missing");
        this.retry = setTimeout(() => this.start(), 30_000);
        return;
      }
      child = spawn(process.execPath, [entry, "tail", worker, "--format", "json"], { cwd, stdio, windowsHide: true, env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" } });
    }
    this.child = child;
    const startedAt = Date.now();
    let sawEvent = false;
    let settled = false;
    if (!this.everRan) this.set("starting");

    this.settle = setTimeout(() => {
      settled = true;
      this.everRan = true;
      this.attempts = 0;
      this.set("listening");
    }, SETTLE_MS);

    const splitter = new JsonObjectSplitter();
    const decoder = new StringDecoder("utf8");
    child.stdout?.on("data", (chunk: Buffer) => {
      for (const event of splitter.push(decoder.write(chunk))) {
        if (!sawEvent) {
          sawEvent = true;
          this.everRan = true;
          this.attempts = 0;
          this.set("listening");
        }
        const receivedAt = new Date().toISOString();
        for (const call of parseTailEvent(event, receivedAt)) this.opts.onCall(call);
      }
    });
    child.stderr?.on("data", (chunk: Buffer) => process.stderr.write(`[tail] ${chunk.toString("utf8").trimEnd()}\n`));
    child.on("error", (e) => process.stderr.write(`[tail] could not start: ${e.message}\n`));
    child.on("close", () => {
      clearTimeout(this.settle);
      if (this.child === child) this.child = undefined;
      if (this.stopped) return;
      const ranFor = Date.now() - startedAt;
      if (sawEvent || settled || ranFor >= SETTLE_MS) {
        // It was running and stopped (a tail ends after a while, or on a redeploy): start it again.
        this.set("restarting");
        const wait = RETRY_MS[Math.min(this.attempts++, RETRY_MS.length - 1)]!;
        this.retry = setTimeout(() => this.start(), wait);
      } else {
        this.set("failed");
        this.retry = setTimeout(() => this.start(), 30_000);
      }
    });
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.retry);
    clearTimeout(this.settle);
    const child = this.child;
    if (!child || child.pid === undefined || child.exitCode !== null) return;
    if (WIN) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
    else if (this.opts.customCommand) {
      try {
        process.kill(-child.pid, "SIGTERM");
      } catch {
        child.kill("SIGTERM");
      }
    } else child.kill("SIGTERM");
  }
}

export function tailOff(): TailStatus {
  return describe("off", "none");
}
