import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { RunRequest } from "../src/shared/events.js";
import type { AppConfig } from "../src/server/config.js";
import type { Runner } from "../src/server/runs/run-manager.js";
import { tempDir } from "./helpers.js";

const runs = tempDir();
const replays = tempDir();
process.env.ORCH_RUNS_DIR = runs;
const { RunManager } = await import("../src/server/runs/run-manager.js");
const { createApp, isLoopbackHost, sameSecret } = await import("../src/server/app.js");

const ORG = "0123456789ABCDEF01234567@AdobeOrg"; // made up, real format
let cfg: AppConfig = { values: {}, coworkerMode: "mock", aem: false, port: 4280, host: "127.0.0.1", redactTerms: ["Example Org Name"], mockLatency: 1, allowedHosts: ["demo.local:4280"] };
const config = () => cfg;

/** Runs that wait for one answer, mention an org id, then finish. */
const runner: Runner = async ({ request: r, ctx, abort }) => {
  ctx.emit({ type: "run.started", request: r, app: { name: "t", version: "0" }, environment: {} });
  ctx.emit({ type: "agent.text", text: `Working in ${ORG} for Example Org Name` });
  const a = await ctx.people.ask({ runId: ctx.runId, requestId: "ask-1", question: "Which?" }, abort.signal);
  ctx.emit({ type: "human.response", requestId: "ask-1", answer: a.answer, by: a.by });
  ctx.emit({ type: "outcome", status: "done", summary: "Done", deliverable: "# Result", nextActions: [], openQuestions: [] });
  ctx.emit({ type: "run.finished", status: abort.signal.aborted ? "stopped" : "completed", ok: !abort.signal.aborted, durationMs: 1 });
  return abort.signal.aborted ? "stopped" : "completed";
};

const web = tempDir();
mkdirSync(join(web, "assets"));
writeFileSync(join(web, "index.html"), "<!doctype html><title>dash</title>");
writeFileSync(join(web, "assets", "app.js"), "console.log(1)");
writeFileSync(join(runs, "..", "secret.txt"), "do not serve");

const manager = new RunManager({ runner, config, dirs: { runs, replays } });
const app = createApp({ manager, config, webDist: web, pingMs: 50 });
const json = { "content-type": "application/json" };
const post = (path: string, body: unknown, headers: Record<string, string> = {}) => app.request(path, { method: "POST", headers: { ...json, ...headers }, body: JSON.stringify(body) });
const until = async (cond: () => boolean, ms = 3000) => {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("timed out waiting");
    await new Promise((r) => setTimeout(r, 5));
  }
};
const request: Partial<RunRequest> = { goal: "Find assets", coworker: "mock" };
// eslint-style any: response bodies are checked field by field below.
// deno-lint-ignore no-explicit-any
const body = async (r: Response | Promise<Response>): Promise<any> => (await r).json();

test("health and samples", async () => {
  const h = await body(app.request("/api/health"));
  assert.equal(h.app, "coworker-orchestrator");
  assert.equal(h.claudeToken.set, false);
  assert.equal(h.coworker.defaultMode, "mock");
  assert.deepEqual(h.redactTerms, ["Example Org Name"]);
  const s = await body(app.request("/api/samples"));
  assert.ok(Array.isArray(s) && s.length >= 5);
});

test("guards: JSON only, own origin only, known hosts only", async () => {
  assert.equal((await app.request("/api/runs", { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" })).status, 415);
  assert.equal((await post("/api/runs", request, { origin: "https://evil.example" })).status, 403);
  assert.equal((await app.request("/api/health", { headers: { host: "attacker.example:4280" } })).status, 403, "DNS rebinding host");
  assert.equal((await app.request("/api/health", { headers: { host: "127.0.0.1:4280" } })).status, 200);
  assert.equal((await app.request("/api/health", { headers: { host: "localhost:4281" } })).status, 200, "the Vite dev server port");
  const remote = await app.request("/api/health", { headers: { host: "demo.local:4280" } });
  assert.equal(remote.status, 403, "an ALLOWED_HOSTS host still needs DASHBOARD_TOKEN");
  assert.match((await body(remote)).error, /set DASHBOARD_TOKEN/);
  assert.equal((await post("/api/runs", { goal: "" }, { origin: "http://localhost:4280", host: "localhost:4280" })).status, 400, "own origin passes the guard");
  const bad = await app.request("/api/runs", { method: "POST", headers: json, body: "{not json" });
  assert.equal(bad.status, 400);
  assert.match((await body(bad)).error, /not valid JSON/);
  assert.equal((await app.request("/api/nope")).status, 404);
  assert.equal((await app.request("/api/runs/run-unknown-1")).status, 404);
});

test("a run: start, conflict, live events over SSE, answer, report, export", async () => {
  const res = await post("/api/runs", request);
  assert.equal(res.status, 201);
  const { runId } = await body(res);
  assert.equal((await post("/api/runs", request)).status, 409);

  // Live stream: open it while the run waits on a person, then answer.
  const stream = await app.request(`/api/runs/${runId}/events`);
  assert.match(stream.headers.get("content-type") ?? "", /text\/event-stream/);
  const reader = stream.body!.getReader();
  let text = "";
  const reading = (async () => {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      text += new TextDecoder().decode(value);
      if (text.includes("event: end")) break;
    }
  })();
  await until(() => manager.pendingIds(runId).includes("ask-1"));
  assert.equal((await post(`/api/runs/${runId}/answers/ask-1`, {})).status, 400);
  assert.equal((await post(`/api/runs/${runId}/answers/nope`, { answer: "x" })).status, 409);
  assert.equal((await post(`/api/runs/${runId}/decisions/ask-1`, { decision: "maybe" })).status, 400);
  assert.equal((await post(`/api/runs/${runId}/decisions/ask-1`, { decision: "allow" })).status, 409, "a question is not an approval");
  assert.equal((await post(`/api/runs/${runId}/answers/ask-1`, { answer: "Lapsed runners" })).status, 200);
  await reading;
  const ids = [...text.matchAll(/^id: (\d+)$/gm)].map((m) => Number(m[1]));
  assert.deepEqual(ids, ids.map((_, i) => i), "every event once, in order");
  assert.match(text, /"type":"run.finished"/);
  assert.match(text, /event: end/);
  await until(() => manager.activeRunId === undefined);

  // Reconnect from a seq: only later events.
  const again = await (await app.request(`/api/runs/${runId}/events?after=3`)).text();
  assert.deepEqual([...again.matchAll(/^id: (\d+)$/gm)].map((m) => Number(m[1]))[0], 4);

  // Run list and detail.
  const list = await body(app.request("/api/runs"));
  assert.equal(list[0].runId, runId);
  assert.equal(list[0].status, "completed");
  const detail = await body(app.request(`/api/runs/${runId}`));
  assert.ok(detail.events.length >= 5);

  // Report and export mask ids and extra terms unless asked not to.
  const md = await (await app.request(`/api/runs/${runId}/report.md`)).text();
  assert.match(md, /# Run report: Find assets/);
  const masked = await (await app.request(`/api/runs/${runId}/export.jsonl`)).text();
  assert.ok(!masked.includes(ORG) && masked.includes("<org-id>@AdobeOrg") && masked.includes("<redacted>"));
  const raw = await (await app.request(`/api/runs/${runId}/export.jsonl?redact=0`)).text();
  assert.ok(raw.includes(ORG));
  assert.equal(raw.trim().split("\n").length, detail.events.length);
});

test("stop: only an active run here", async () => {
  const { runId } = await body(post("/api/runs", request));
  await until(() => manager.pendingIds(runId).length > 0);
  assert.equal((await post(`/api/runs/${runId}/stop`, {})).status, 200);
  await until(() => manager.activeRunId === undefined);
  assert.equal((await post(`/api/runs/${runId}/stop`, {})).status, 409);
  assert.equal((await body(app.request(`/api/runs/${runId}`))).summary.status, "stopped");
});

test("webhook: secret, name and payload checks; a valid ticket starts a run", async () => {
  cfg = { ...cfg, webhookSecret: "s3cret-value" };
  assert.equal((await post("/api/webhooks/tracker", { title: "x" })).status, 401);
  assert.equal((await post("/api/webhooks/tracker", { title: "x" }, { "x-webhook-secret": "wrong" })).status, 401);
  assert.equal((await post("/api/webhooks/bad name!", { title: "x" }, { "x-webhook-secret": "s3cret-value" })).status, 400);
  assert.equal((await post("/api/webhooks/tracker", { description: "no title" }, { "x-webhook-secret": "s3cret-value" })).status, 400);
  const ok = await post("/api/webhooks/tracker", { id: "MKT-9", title: "Hook goal", description: "d" }, { "x-webhook-secret": "s3cret-value" });
  assert.equal(ok.status, 202);
  const { runId, dashboard } = await body(ok);
  assert.equal(dashboard, `/#/runs/${runId}`);
  const detail = await body(app.request(`/api/runs/${runId}`));
  const started = detail.events[0];
  assert.equal(started.request.trigger.kind, "webhook");
  assert.equal(started.request.trigger.ref, "MKT-9");
  assert.equal(started.request.coworkerActions, "allow", "mock mode");
  manager.stop(runId);
  await until(() => manager.activeRunId === undefined);
  cfg = { ...cfg, webhookSecret: undefined };
});

test("the global feed says hello and reports run changes", async () => {
  const res = await app.request("/api/stream");
  const reader = res.body!.getReader();
  const first = new TextDecoder().decode((await reader.read()).value);
  assert.match(first, /event: feed/);
  assert.match(first, /"type":"hello"/);
  const { runId } = await body(post("/api/runs", request));
  let text = "";
  while (!text.includes(runId)) text += new TextDecoder().decode((await reader.read()).value);
  await reader.cancel();
  manager.stop(runId);
  await until(() => manager.activeRunId === undefined);
});

test("content types are parsed, not substring-matched", async () => {
  const send = (ctype: string) => app.request("/api/runs", { method: "POST", headers: { "content-type": ctype }, body: JSON.stringify({ goal: "" }) });
  assert.equal((await send("text/plain;x=application/json")).status, 415);
  assert.equal((await send("application/jsonx")).status, 415);
  assert.equal((await send("application/json; charset=utf-8")).status, 400, "passes the guard, fails validation");
});

test("remote hosts: the API needs DASHBOARD_TOKEN, webhooks need WEBHOOK_SECRET; loopback needs neither", async () => {
  const remote = { host: "demo.local:4280" };
  assert.equal((await app.request("/api/runs", { headers: remote })).status, 403, "remote access is off without a token");
  assert.equal((await post("/api/webhooks/tracker", { title: "x" }, remote)).status, 403, "remote webhooks are off without a secret");
  cfg = { ...cfg, dashboardToken: "dash-token-123", webhookSecret: "hook-secret-456" };
  assert.equal((await app.request("/api/runs", { headers: remote })).status, 401);
  assert.equal((await app.request("/api/runs", { headers: { ...remote, "x-dashboard-token": "wrong" } })).status, 401);
  assert.equal((await app.request("/api/runs", { headers: { ...remote, "x-dashboard-token": "dash-token-123" } })).status, 200);
  assert.equal((await post("/api/session", { token: "wrong" }, remote)).status, 401);
  const session = await post("/api/session", { token: "dash-token-123" }, remote);
  assert.equal(session.status, 200);
  const cookie = session.headers.get("set-cookie") ?? "";
  assert.match(cookie, /orch_token=dash-token-123; HttpOnly; SameSite=Strict/);
  assert.equal((await app.request("/api/runs", { headers: { ...remote, cookie: cookie.split(";")[0]! } })).status, 200);
  assert.equal((await post("/api/webhooks/tracker", { title: "x" }, { ...remote, "x-webhook-secret": "nope" })).status, 401);
  assert.equal((await app.request("/api/runs", { headers: { host: "127.0.0.1:4280" } })).status, 200, "loopback needs no token");
  cfg = { ...cfg, dashboardToken: undefined, webhookSecret: undefined };
});

test("a stream asked to start past the end closes at once", async () => {
  const { runId } = await body(post("/api/runs", request));
  await until(() => manager.pendingIds(runId).length > 0);
  manager.answer(runId, "ask-1", "ok");
  await until(() => manager.activeRunId === undefined);
  const last = (await body(app.request(`/api/runs/${runId}`))).events.length - 1;
  const t0 = Date.now();
  const text = await (await app.request(`/api/runs/${runId}/events?after=${last + 5}`)).text();
  assert.match(text, /event: end/);
  assert.doesNotMatch(text, /event: run/);
  assert.ok(Date.now() - t0 < 1000, "did not wait for a ping");
});

test("static files: the dashboard, its assets, and nothing outside its folder", async () => {
  const index = await app.request("/");
  assert.match(await index.text(), /<title>dash<\/title>/);
  const js = await app.request("/assets/app.js");
  assert.match(js.headers.get("content-type") ?? "", /javascript/);
  assert.match(js.headers.get("cache-control") ?? "", /immutable/);
  for (const path of ["/../secret.txt", "/%2e%2e/secret.txt", "/assets/../../secret.txt", "/runs/run-x/trace"]) {
    const r = await app.request(path);
    const body = await r.text();
    assert.ok(!body.includes("do not serve"), path);
    assert.match(body, /<title>dash<\/title>/, `${path} falls back to the app shell`);
  }
  const noDist = createApp({ manager, config, webDist: join(tempDir(), "missing") });
  assert.match(await (await noDist.request("/")).text(), /not built yet/);
});

test("loopback detection and secret comparison", () => {
  for (const h of [undefined, "127.0.0.1:4280", "localhost", "localhost:1", "[::1]:4280"]) assert.equal(isLoopbackHost(h), true, String(h));
  for (const h of ["demo.local:4280", "127.0.0.1.evil.com:4280", "localhost.evil.com", "10.0.0.5:4280", "[::2]:4280"]) assert.equal(isLoopbackHost(h), false, h);
  assert.equal(sameSecret("abc", "abc"), true);
  assert.equal(sameSecret("abd", "abc"), false);
  assert.equal(sameSecret(undefined, "abc"), false);
  assert.equal(sameSecret("", "abc"), false);
});
