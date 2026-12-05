/**
 * Runs for the dashboard server: one active run at a time, its log, its pending questions
 * and approvals, and the feeds the SSE endpoints read.
 */
import type { GlobalFeedMessage, RunEvent, RunRequest, RunSummary } from "../../shared/events.js";
import { applyEvent, createRunView, isTerminal, reduceRun, summarize, type RunView } from "../../shared/reduce.js";
import { loadConfig } from "../config.js";
import { RunContext, type PeopleGate } from "../engine/context.js";
import { runAgent } from "../engine/run-engine.js";
import { dirname } from "node:path";
import { listStoredRuns, newRunId, readEvents, RunLog } from "./run-store.js";

const PERSON_TIMEOUT_MS = 30 * 60_000;

interface Pending {
  runId: string;
  kind: "ask" | "approve";
  resolve: (v: { answer?: string; decision?: "allow" | "deny"; note?: string; by: string }) => void;
}

interface Entry {
  log: RunLog;
  view: RunView;
  fixture: boolean;
  abort?: AbortController;
}

export class RunManager {
  private runs = new Map<string, Entry>();
  private pending = new Map<string, Pending>();
  private feed = new Set<(m: GlobalFeedMessage) => void>();
  activeRunId?: string;

  /** Load run logs from disk. A run that never finished was cut off by a server stop. */
  load() {
    for (const s of listStoredRuns()) {
      if (this.runs.has(s.runId)) continue;
      const events = readEvents(s.file);
      if (!events.length) continue;
      const log = new RunLog(s.runId, { dir: dirname(s.file), existing: events });
      const entry: Entry = { log, view: reduceRun(s.runId, events), fixture: s.fixture };
      if (!s.fixture && !isTerminal(entry.view.status) && !entry.view.finished) {
        // Record that this run was cut off (only for our own logs, never fixtures).
        const started = entry.view.startedTs ? Date.parse(entry.view.startedTs) : Date.now();
        const e = log.append({ type: "run.finished", status: "interrupted", ok: false, durationMs: Date.now() - started, error: "The server stopped while this run was active." });
        applyEvent(entry.view, e);
      }
      this.runs.set(s.runId, entry);
    }
  }

  list(): RunSummary[] {
    return [...this.runs.values()]
      .map((e) => summarize(e.view, { fixture: e.fixture }))
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  get(runId: string): { events: RunEvent[]; summary: RunSummary; fixture: boolean } | undefined {
    const e = this.runs.get(runId);
    return e && { events: e.log.events, summary: summarize(e.view, { fixture: e.fixture }), fixture: e.fixture };
  }

  subscribe(runId: string, listener: (e: RunEvent) => void): (() => void) | undefined {
    return this.runs.get(runId)?.log.subscribe(listener);
  }

  subscribeFeed(listener: (m: GlobalFeedMessage) => void): () => void {
    this.feed.add(listener);
    return () => this.feed.delete(listener);
  }

  private publish(entry: Entry) {
    const m: GlobalFeedMessage = { type: "run.summary", summary: summarize(entry.view, { fixture: entry.fixture }) };
    for (const l of this.feed) l(m);
  }

  start(request: RunRequest): string {
    if (this.activeRunId) {
      const err = new Error(`Run ${this.activeRunId} is still active. Stop it or wait for it to finish.`);
      (err as Error & { status?: number }).status = 409;
      throw err;
    }
    const config = loadConfig();
    const runId = newRunId();
    const log = new RunLog(runId);
    const entry: Entry = { log, view: createRunView(runId), fixture: false, abort: new AbortController() };
    this.runs.set(runId, entry);
    this.activeRunId = runId;

    let lastPublish = 0;
    log.subscribe((e) => {
      applyEvent(entry.view, e);
      // Publish list changes on status-like events, and at most every 2 s otherwise.
      const important = ["run.started", "run.status", "run.finished", "outcome", "human.request", "human.response", "permission.request", "permission.decision", "coworker.turn"].includes(e.type);
      if (important || Date.now() - lastPublish > 2000) {
        lastPublish = Date.now();
        this.publish(entry);
      }
    });

    const ctx = new RunContext(runId, (b) => log.append(b), this.gate(), entry.abort!.signal);
    void runAgent({ request, config, ctx, abort: entry.abort! })
      .catch((e: Error) => {
        log.append({ type: "run.finished", status: "failed", ok: false, durationMs: 0, error: e.message });
      })
      .finally(() => {
        for (const [id, p] of this.pending) if (p.runId === runId) this.pending.delete(id);
        if (this.activeRunId === runId) this.activeRunId = undefined;
        this.publish(entry);
      });
    return runId;
  }

  stop(runId: string): boolean {
    const e = this.runs.get(runId);
    if (!e?.abort || isTerminal(e.view.status)) return false;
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

  private gate(): PeopleGate {
    const wait = <T>(runId: string, requestId: string, kind: Pending["kind"], signal: AbortSignal, onTimeout: T, onAbort: T) =>
      new Promise<T>((resolve) => {
        const timer = setTimeout(() => {
          this.pending.delete(requestId);
          resolve(onTimeout);
        }, PERSON_TIMEOUT_MS);
        const done = (v: T) => {
          clearTimeout(timer);
          resolve(v);
        };
        signal.addEventListener("abort", () => {
          this.pending.delete(requestId);
          done(onAbort);
        });
        this.pending.set(requestId, { runId, kind, resolve: (v) => done(v as T) });
      });
    return {
      ask: (req, signal) =>
        wait(req.runId, req.requestId, "ask", signal, { answer: "", by: "timeout" as const }, { answer: "", by: "stopped" as const }).then((v) => ({
          answer: (v as { answer?: string }).answer ?? "",
          by: (v as { by: "dashboard" | "timeout" | "stopped" }).by,
        })),
      approve: (req, signal) =>
        wait(req.runId, req.requestId, "approve", signal, { decision: "deny" as const, note: "no answer within 30 minutes", by: "timeout" as const }, { decision: "deny" as const, note: "run stopped", by: "human" as const }).then(
          (v) => v as { decision: "allow" | "deny"; note?: string; by: "human" | "timeout" },
        ),
    };
  }
}
