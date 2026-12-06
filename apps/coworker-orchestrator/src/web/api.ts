import type { GlobalFeedMessage, RunEvent, RunRequest, RunSummary } from "../shared/events";
import type { TwinMemory } from "../shared/stage";

export interface Health {
  app: string;
  version: string;
  sdkVersion?: string;
  claudeToken: { set: boolean; kind: string };
  coworker: { defaultMode: "mock" | "live"; live: { signedIn: boolean; expiresAt?: string; expired?: boolean; canRefresh?: boolean; orgPinned: boolean } };
  aem: { enabled: boolean; signedIn: boolean };
  model: string | null;
  webhookSecret: boolean;
  activeRunId: string | null;
  redactTerms: string[];
}

export interface Sample {
  name: string;
  title: string;
  goal: string;
  context?: string;
  trigger: RunRequest["trigger"];
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((body as { error?: string }).error ?? `HTTP ${res.status}`, res.status);
  return body as T;
}

const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const api = {
  health: () => fetch("/api/health").then((r) => json<Health>(r)),
  samples: () => fetch("/api/samples").then((r) => json<Sample[]>(r)),
  twin: () => fetch("/api/twin").then((r) => json<TwinMemory>(r)),
  runs: () => fetch("/api/runs").then((r) => json<RunSummary[]>(r)),
  run: (id: string) => fetch(`/api/runs/${id}`).then((r) => json<{ events: RunEvent[]; summary: RunSummary; fixture: boolean; external?: boolean }>(r)),
  start: (req: Partial<RunRequest> & { goal: string }) => post("/api/runs", req).then((r) => json<{ runId: string }>(r)),
  stop: (id: string) => post(`/api/runs/${id}/stop`, {}).then((r) => json<{ ok: boolean }>(r)),
  answer: (id: string, requestId: string, answer: string) => post(`/api/runs/${id}/answers/${requestId}`, { answer }).then((r) => json<{ ok: boolean }>(r)),
  decide: (id: string, requestId: string, decision: "allow" | "deny", note?: string) =>
    post(`/api/runs/${id}/decisions/${requestId}`, { decision, note }).then((r) => json<{ ok: boolean }>(r)),
  session: (token: string) => post("/api/session", { token }).then((r) => json<{ ok: boolean }>(r)),
  reportUrl: (id: string, redact: boolean) => `/api/runs/${id}/report.md${redact ? "" : "?redact=0"}`,
  exportUrl: (id: string, redact: boolean) => `/api/runs/${id}/export.jsonl${redact ? "" : "?redact=0"}`,
};

/** The global feed: run summaries as they change. Reconnects on its own. */
export function subscribeFeed(onMessage: (m: GlobalFeedMessage) => void): () => void {
  const es = new EventSource("/api/stream");
  es.addEventListener("feed", (e) => onMessage(JSON.parse((e as MessageEvent).data) as GlobalFeedMessage));
  return () => es.close();
}

/** One run's events: replays what exists, then streams live until the run finishes. */
export function subscribeRun(id: string, after: number, onEvent: (e: RunEvent) => void, onEnd: () => void): () => void {
  const es = new EventSource(`/api/runs/${id}/events?after=${after}`);
  es.addEventListener("run", (e) => onEvent(JSON.parse((e as MessageEvent).data) as RunEvent));
  es.addEventListener("end", () => {
    es.close();
    onEnd();
  });
  return () => es.close();
}
