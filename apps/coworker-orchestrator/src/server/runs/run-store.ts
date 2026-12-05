/**
 * Run logs: one JSONL file per run in .runs/ (gitignored, owner-only), one event per line.
 * Recorded demo runs that ship with the repo live in fixtures/replays/ (made-up data only).
 */
import { appendFileSync, chmodSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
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

const SAFE_ID = /^[a-z0-9][a-z0-9-]{2,80}$/i;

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

  append(body: RunEventBody): RunEvent {
    const e = { ...body, v: EVENT_SCHEMA_VERSION, runId: this.runId, seq: this.events.length, ts: new Date().toISOString() } as RunEvent;
    this.events.push(e);
    const fresh = !existsSync(this.file);
    appendFileSync(this.file, JSON.stringify(e) + "\n", { mode: 0o600 });
    if (fresh) {
      try {
        chmodSync(this.file, 0o600);
      } catch {
        /* Windows */
      }
    }
    for (const l of this.listeners) {
      try {
        l(e);
      } catch {
        /* a broken listener must not stop the run */
      }
    }
    return e;
  }

  subscribe(listener: (e: RunEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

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
}

export function listStoredRuns(): StoredRun[] {
  const out: StoredRun[] = [];
  for (const [dir, fixture] of [
    [RUNS_DIR, false],
    [REPLAYS_DIR, true],
  ] as const) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      if (!f.endsWith(".jsonl")) continue;
      const runId = basename(f, ".jsonl");
      if (SAFE_ID.test(runId)) out.push({ runId, file: join(dir, f), fixture });
    }
  }
  return out;
}
