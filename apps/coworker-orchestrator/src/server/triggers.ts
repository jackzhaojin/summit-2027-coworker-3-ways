/**
 * Triggers: every way a run can start becomes one RunRequest.
 *   - samples: fixtures/requests/*.json (the dashboard's inbox and `npm run agent -- --sample`)
 *   - the dashboard's start form (POST /api/runs)
 *   - a generic webhook (POST /api/webhooks/:name) for Jira, Workfront, Notion or anything
 *     else later: map its payload onto the fields below.
 *
 * ask_aep_agent is never granted by a trigger in live mode: a webhook run asks a person in the
 * dashboard before each Coworker turn ("ask"). Only a person starting a run names "allow".
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { CoworkerActions, CoworkerMode, RunRequest, TriggerKind } from "../shared/events.js";
import { isRecord } from "../shared/coworker.js";
import { FIXTURES_DIR } from "./config.js";

export interface Sample {
  name: string;
  title: string;
  goal: string;
  context?: string;
  trigger: RunRequest["trigger"];
}

const str = (v: unknown, max = 8000) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

export function listSamples(): Sample[] {
  const dir = join(FIXTURES_DIR, "requests");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const raw = JSON.parse(readFileSync(join(dir, f), "utf8")) as Record<string, unknown>;
      return {
        name: basename(f, ".json"),
        title: str(raw.title) ?? basename(f, ".json"),
        goal: str(raw.goal) ?? "",
        context: str(raw.context),
        trigger: (isRecord(raw.trigger) ? raw.trigger : { kind: "sample" }) as RunRequest["trigger"],
      };
    });
}

export function defaultActions(mode: CoworkerMode, kind: TriggerKind): CoworkerActions {
  if (mode === "mock") return "allow";
  return kind === "webhook" ? "ask" : "off";
}

/** Validate a request body from the dashboard or a script. */
export function parseRunRequest(body: unknown, defaults: { coworker: CoworkerMode }): RunRequest {
  if (!isRecord(body)) throw new Error("Body must be a JSON object");
  const goal = str(body.goal, 500);
  if (!goal) throw new Error("goal is required");
  const t = isRecord(body.trigger) ? body.trigger : {};
  const kind = (["manual", "sample", "webhook", "cli"] as const).find((k) => k === t.kind) ?? "manual";
  const coworker: CoworkerMode = body.coworker === "live" ? "live" : body.coworker === "mock" ? "mock" : defaults.coworker;
  const actions = (["off", "ask", "allow"] as const).find((a) => a === body.coworkerActions) ?? defaultActions(coworker, kind);
  const maxTurns = typeof body.maxTurns === "number" && body.maxTurns > 0 && body.maxTurns <= 200 ? Math.floor(body.maxTurns) : undefined;
  return {
    goal,
    context: str(body.context),
    trigger: { kind, source: str(t.source, 120), ref: str(t.ref, 120), url: str(t.url, 500), requester: str(t.requester, 120) },
    coworker,
    coworkerActions: actions,
    model: str(body.model, 80),
    maxTurns,
  };
}

/**
 * Map any ticket-like JSON payload onto a RunRequest. Looks for the usual field names
 * (title/summary/name, description/body/details, id/key, url/link, requester/reporter).
 * Not tested against real Jira, Workfront or Notion webhooks: add a mapper per source
 * when one is wired in.
 */
export function webhookToRequest(name: string, payload: unknown, defaults: { coworker: CoworkerMode }): RunRequest {
  if (!isRecord(payload)) throw new Error("Webhook payload must be a JSON object");
  const pick = (...keys: string[]) => keys.map((k) => str(payload[k])).find(Boolean);
  const goal = pick("goal", "title", "summary", "name", "subject");
  if (!goal) throw new Error("Webhook payload needs a title (or goal, summary, name, subject)");
  const who = payload.requester ?? payload.reporter ?? payload.author;
  return {
    goal: goal.slice(0, 500),
    context: pick("context", "description", "body", "details", "text"),
    trigger: {
      kind: "webhook",
      source: `webhook:${name}`,
      ref: pick("id", "key", "ref", "number"),
      url: pick("url", "link", "self"),
      requester: str(who) ?? (isRecord(who) ? str(who.displayName ?? who.name) : undefined),
    },
    coworker: defaults.coworker,
    coworkerActions: defaultActions(defaults.coworker, "webhook"),
  };
}
