/**
 * Run logs: one JSONL file per run in .runs/ (gitignored, owner-only), one event per line.
 * Recorded demo runs that ship with the repo live in fixtures/replays/ (made-up data only).
 *
 * Only the process that runs a run writes its file. Other processes (the dashboard server
 * following a CLI run) read it and keep extra events in memory only.
 */
import { appendFileSync, chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { randomBytes } from "node:crypto";
import { EVENT_SCHEMA_VERSION, type RunEvent, type RunEventBody } from "../../shared/events.js";
import { FIXTURES_DIR, RUNS_DIR } from "../config.js";

export const REPLAYS_DIR = join(FIXTURES_DIR, "replays");

export function newRunId(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  return `run-${stamp}-${randomBytes(2).toString("hex")}`;
}

/** Run ids are file names: letters, digits and dashes only, so they can never be paths. */
export const SAFE_ID = /^[a-z0-9][a-z0-9-]{2,80}$/i;

export class RunLog {
  readonly events: RunEvent[] = [];
  private listeners = new Set<(e: RunEvent) => void>();
  readonly file: string;

  constructor(
    readonly runId: string,
    opts: { dir?: string; existing?: RunEvent[] } = {},
  ) {
    if (!SAFE_ID.test(runId)) throw new Error(`Bad run id ${runId}`);
    const dir = opts.dir ?? RUNS_DIR;
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.file = join(dir, `${runId}.jsonl`);
    if (opts.existing) this.events.push(...opts.existing);
  }

  /** Record a new event: written to the file, then given to listeners. */
  append(body: RunEventBody): RunEvent {
    const e = this.make(body);
    const fresh = !existsSync(this.file);
    appendFileSync(this.file, JSON.stringify(e) + "\n", { mode: 0o600 });
    if (fresh) {
      try {
        chmodSync(this.file, 0o600);
      } catch {
        /* Windows */
      }
    }
    this.publish(e);
    return e;
  }

  /** An event that lives in memory only (this process does not own the file). */
  appendVolatile(body: RunEventBody): RunEvent {
    const e = this.make(body);
    this.publish(e);
    return e;
  }

  /** An event read from the file (another process wrote it). */
  ingest(e: RunEvent) {
    if (e.seq !== this.events.length) return;
    this.publish(e);
  }

  private make(body: RunEventBody): RunEvent {
    return { ...body, v: EVENT_SCHEMA_VERSION, runId: this.runId, seq: this.events.length, ts: new Date().toISOString() } as RunEvent;
  }

  private publish(e: RunEvent) {
    this.events.push(e);
    for (const l of this.listeners) {
      try {
        l(e);
      } catch {
        /* a broken listener must not stop the run */
      }
    }
  }

  subscribe(listener: (e: RunEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

/** Every complete line of a run log. A torn last line (a write in progress) is skipped. */
export function readEvents(file: string): RunEvent[] {
  const out: RunEvent[] = [];
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line) as RunEvent);
    } catch {
      /* skip a torn last line */
    }
  }
  return out;
}

export interface StoredRun {
  runId: string;
  file: string;
  fixture: boolean;
  mtimeMs: number;
}

export function listStoredRuns(dirs: { runs?: string; replays?: string } = {}): StoredRun[] {
  const out: StoredRun[] = [];
  for (const [dir, fixture] of [
    [dirs.runs ?? RUNS_DIR, false],
    [dirs.replays ?? REPLAYS_DIR, true],
  ] as const) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      if (!f.endsWith(".jsonl")) continue;
      const runId = basename(f, ".jsonl");
      if (!SAFE_ID.test(runId)) continue;
      const file = join(dir, f);
      out.push({ runId, file, fixture, mtimeMs: statSync(file).mtimeMs });
    }
  }
  return out;
}
