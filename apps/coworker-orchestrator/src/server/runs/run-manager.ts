/**
 * Runs for the dashboard server: one active run at a time, its log, its pending questions
 * and approvals, and the feeds the SSE endpoints read.
 *
 * Runs that another process writes (the CLI) show up too: the manager rescans the run log
 * folder and follows unfinished logs as they grow, read-only. A log that stops changing
 * without finishing is shown as interrupted, in memory only: the file is never touched by a
 * process that does not own it.
 */
import { statSync } from "node:fs";
import { dirname } from "node:path";
import type { GlobalFeedMessage, RunEvent, RunRequest, RunStatus, RunSummary } from "../../shared/events.js";
import { applyEvent, createRunView, isTerminal, reduceRun, summarize, type RunView } from "../../shared/reduce.js";
import { loadConfig, type AppConfig } from "../config.js";
import { RunContext, type PeopleGate } from "../engine/context.js";
import { runAgent } from "../engine/run-engine.js";
import { listStoredRuns, newRunId, readEvents, RunLog } from "./run-store.js";

export type Runner = (p: { request: RunRequest; config: AppConfig; ctx: RunContext; abort: AbortController }) => Promise<RunStatus>;

export interface RunManagerOptions {
  runner?: Runner;
  config?: () => AppConfig;
  /** How long a question or approval waits for a person. Default 30 minutes. */
  personTimeoutMs?: number;
  /** An unfinished log from another process that has not changed for this long is interrupted. */
  staleMs?: number;
  dirs?: { runs?: string; replays?: string };
}

interface Pending {
  runId: string;
  kind: "ask" | "approve";
  resolve: (v: { answer?: string; decision?: "allow" | "deny"; note?: string; by: string }) => void;
}

interface Entry {
  log: RunLog;
  view: RunView;
  fixture: boolean;
  /** Started by this process: it owns the file and can stop the run. */
  abort?: AbortController;
  /** Written by another process and still being followed. */
  external?: { file: string; size: number; lastChange: number };
}

const IMPORTANT = new Set(["run.started", "run.status", "run.finished", "outcome", "human.request", "human.response", "permission.request", "permission.decision", "coworker.turn", "plan.set"]);

export class RunManager {
  private runs = new Map<string, Entry>();
  private pending = new Map<string, Pending>();
  private feed = new Set<(m: GlobalFeedMessage) => void>();
  private timer?: ReturnType<typeof setInterval>;
  activeRunId?: string;
  private readonly runner: Runner;
  private readonly config: () => AppConfig;
  private readonly personTimeoutMs: number;
  private readonly staleMs: number;

  constructor(private readonly opts: RunManagerOptions = {}) {
    this.runner = opts.runner ?? runAgent;
    this.config = opts.config ?? loadConfig;
    this.personTimeoutMs = opts.personTimeoutMs ?? 30 * 60_000;
    this.staleMs = opts.staleMs ?? 5 * 60_000;
  }

  // ---------------------------------------------------------------- logs on disk

  /** Load run logs that are not known yet, and follow unfinished ones written elsewhere. */
  scan(now = Date.now()) {
    for (const s of listStoredRuns(this.opts.dirs)) {
      if (this.runs.has(s.runId)) continue;
      const events = readEvents(s.file);
      if (!events.length) continue;
      const entry = this.track(new RunLog(s.runId, { dir: dirname(s.file), existing: events }), s.fixture, reduceRun(s.runId, events));
      if (!s.fixture && !entry.view.finished) {
        if (now - s.mtimeMs > this.staleMs) this.interrupt(entry, now);
        else entry.external = { file: s.file, size: statSync(s.file).size, lastChange: s.mtimeMs };
      }
      this.publish(entry);
    }
  }

  /** Read new lines of followed logs. */
  poll(now = Date.now()) {
    for (const entry of this.runs.values()) {
      const ext = entry.external;
      if (!ext) continue;
      let size: number;
      try {
        size = statSync(ext.file).size;
      } catch {
        entry.external = undefined;
        continue;
      }
      if (size !== ext.size) {
        ext.size = size;
        ext.lastChange = now;
        for (const e of readEvents(ext.file).slice(entry.log.events.length)) entry.log.ingest(e);
      }
      if (entry.view.finished) entry.external = undefined;
      else if (now - ext.lastChange > this.staleMs) this.interrupt(entry, now);
    }
  }

  startWatching(intervalMs = 1500) {
    this.stopWatching();
    this.timer = setInterval(() => {
      try {
        this.scan();
        this.poll();
      } catch {
        /* a bad file must not stop the server */
      }
    }, intervalMs);
    this.timer.unref?.();
  }

  stopWatching() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  private interrupt(entry: Entry, now: number) {
    entry.external = undefined;
    const started = entry.view.startedTs ? Date.parse(entry.view.startedTs) : now;
    entry.log.appendVolatile({
      type: "run.finished",
      status: "interrupted",
      ok: false,
      durationMs: Math.max(0, now - started),
      error: "The run log stopped changing before the run finished (the process that ran it stopped).",
    });
  }

  private track(log: RunLog, fixture: boolean, view: RunView, abort?: AbortController): Entry {
    const entry: Entry = { log, view, fixture, abort };
    this.runs.set(log.runId, entry);
    let lastPublish = 0;
    log.subscribe((e) => {
      applyEvent(entry.view, e);
      if (IMPORTANT.has(e.type) || Date.now() - lastPublish > 2000) {
        lastPublish = Date.now();
        this.publish(entry);
      }
    });
    return entry;
  }

  // ---------------------------------------------------------------- reads

  private summary(e: Entry): RunSummary {
    return { ...summarize(e.view, { fixture: e.fixture }), external: e.external ? true : undefined };
  }

  list(): RunSummary[] {
    return [...this.runs.values()].map((e) => this.summary(e)).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  get(runId: string): { events: RunEvent[]; summary: RunSummary; fixture: boolean; external: boolean } | undefined {
    const e = this.runs.get(runId);
    return e && { events: e.log.events, summary: this.summary(e), fixture: e.fixture, external: !!e.external };
  }

  subscribe(runId: string, listener: (e: RunEvent) => void): (() => void) | undefined {
    return this.runs.get(runId)?.log.subscribe(listener);
  }

  subscribeFeed(listener: (m: GlobalFeedMessage) => void): () => void {
    this.feed.add(listener);
    return () => this.feed.delete(listener);
  }

  private publish(entry: Entry) {
    const m: GlobalFeedMessage = { type: "run.summary", summary: this.summary(entry) };
    for (const l of this.feed) {
      try {
        l(m);
      } catch {
        /* ignore a broken stream */
      }
    }
  }

  // ---------------------------------------------------------------- runs started here

  start(request: RunRequest): string {
    if (this.activeRunId) {
      const err = new Error(`Run ${this.activeRunId} is still active. Stop it or wait for it to finish.`);
      (err as Error & { status?: number }).status = 409;
      throw err;
    }
    const config = this.config();
    const runId = newRunId();
    const abort = new AbortController();
    const log = new RunLog(runId, { dir: this.opts.dirs?.runs });
    const entry = this.track(log, false, createRunView(runId), abort);
    this.activeRunId = runId;

    const ctx = new RunContext(runId, (b) => log.append(b), this.gate(), abort.signal);
    void this.runner({ request, config, ctx, abort })
      .catch((e: Error) => {
        if (!entry.view.finished) log.append({ type: "run.finished", status: "failed", ok: false, durationMs: 0, error: e.message });
      })
      .finally(() => {
        // Release anything still waiting on a person (clears its timer); the run has ended.
        for (const p of [...this.pending.values()]) {
          if (p.runId === runId) p.resolve(p.kind === "ask" ? { answer: "", by: "stopped" } : { decision: "deny", note: "the run ended", by: "human" });
        }
        if (this.activeRunId === runId) this.activeRunId = undefined;
        this.publish(entry);
      });
    return runId;
  }

  stop(runId: string): boolean {
    const e = this.runs.get(runId);
    if (!e?.abort || isTerminal(e.view.status) || e.view.finished) return false;
    e.log.append({ type: "log", level: "warn", message: "Stopped by a person from the dashboard." });
    // Release anything waiting on a person first, so the SDK can unwind.
    for (const [id, p] of this.pending) {
      if (p.runId !== runId) continue;
      this.pending.delete(id);
      p.resolve(p.kind === "ask" ? { answer: "", by: "stopped" } : { decision: "deny", note: "run stopped", by: "human" });
    }
    e.abort.abort();
    return true;
  }

  answer(runId: string, requestId: string, answer: string): boolean {
    const p = this.pending.get(requestId);
    if (!p || p.runId !== runId || p.kind !== "ask") return false;
    this.pending.delete(requestId);
    p.resolve({ answer, by: "dashboard" });
    return true;
  }

  decide(runId: string, requestId: string, decision: "allow" | "deny", note?: string): boolean {
    const p = this.pending.get(requestId);
    if (!p || p.runId !== runId || p.kind !== "approve") return false;
    this.pending.delete(requestId);
    p.resolve({ decision, note, by: "human" });
    return true;
  }

  /** Requests currently waiting on a person (for tests and diagnostics). */
  pendingIds(runId?: string): string[] {
    return [...this.pending.entries()].filter(([, p]) => !runId || p.runId === runId).map(([id]) => id);
  }

  private gate(): PeopleGate {
    const wait = <T>(runId: string, requestId: string, kind: Pending["kind"], signal: AbortSignal, onTimeout: T, onAbort: T) =>
      new Promise<T>((resolve) => {
        let settled = false;
        const done = (v: T) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this.pending.delete(requestId);
          resolve(v);
        };
        const timer = setTimeout(() => done(onTimeout), this.personTimeoutMs);
        if (signal.aborted) return done(onAbort);
        signal.addEventListener("abort", () => done(onAbort), { once: true });
        this.pending.set(requestId, { runId, kind, resolve: (v) => done(v as T) });
      });
    return {
      ask: (req, signal) =>
        wait(req.runId, req.requestId, "ask", signal, { answer: "", by: "timeout" }, { answer: "", by: "stopped" }).then((v) => ({
          answer: (v as { answer?: string }).answer ?? "",
          by: (v as { by: "dashboard" | "timeout" | "stopped" }).by,
        })),
      approve: (req, signal) =>
        wait(
          req.runId,
          req.requestId,
          "approve",
          signal,
          { decision: "deny" as const, note: "no answer in time", by: "timeout" as const },
          { decision: "deny" as const, note: "run stopped", by: "human" as const },
        ).then((v) => v as { decision: "allow" | "deny"; note?: string; by: "human" | "timeout" }),
    };
  }
}
