/**
 * Test helpers: a RunContext whose events land in an array, and a scripted person.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RunEvent, RunEventBody } from "../src/shared/events.js";
import { RunContext, type PeopleGate } from "../src/server/engine/context.js";

export interface ScriptedPerson {
  answers?: Array<string | { by: "timeout" | "stopped" }>;
  approvals?: Array<"allow" | "deny" | "timeout">;
}

export function makeCtx(person: ScriptedPerson = {}, runId = "run-test-0001") {
  const bodies: RunEventBody[] = [];
  const asked: string[] = [];
  const approvalsAsked: unknown[] = [];
  const answers = [...(person.answers ?? [])];
  const approvals = [...(person.approvals ?? [])];
  const people: PeopleGate = {
    async ask(req) {
      asked.push(req.question);
      const a = answers.shift();
      if (a === undefined) return { answer: "", by: "timeout" };
      if (typeof a === "object") return { answer: "", by: a.by };
      return { answer: a, by: "dashboard" };
    },
    async approve(req) {
      approvalsAsked.push(req.input);
      const d = approvals.shift() ?? "timeout";
      if (d === "timeout") return { decision: "deny", note: "no answer in time", by: "timeout" };
      return { decision: d, by: "human", note: d === "deny" ? "not now" : undefined };
    },
  };
  const abort = new AbortController();
  const ctx = new RunContext(runId, (b) => bodies.push(b), people, abort.signal);
  const of = <T extends RunEventBody["type"]>(t: T) => bodies.filter((b) => b.type === t) as Array<Extract<RunEventBody, { type: T }>>;
  return { ctx, bodies, of, asked, approvalsAsked, abort };
}

/** Number a list of event bodies like a run log would. */
export function asEvents(bodies: RunEventBody[], runId = "run-test-0001", start = Date.parse("2026-12-05T00:00:00Z")): RunEvent[] {
  return bodies.map((b, i) => ({ ...b, v: 1, runId, seq: i, ts: new Date(start + i * 1000).toISOString() }) as RunEvent);
}

export function tempDir(prefix = "orch-test-"): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

export const canUseOpts = (toolUseID: string) => ({ signal: new AbortController().signal, toolUseID, requestId: `req-${toolUseID}` });
