/**
 * The dashboard server: API, live event streams, webhook trigger and the built dashboard.
 *
 *   npm start          build the dashboard, then serve it and the API on http://127.0.0.1:4280
 *   npm run dev        API here, dashboard with hot reload on http://127.0.0.1:4281
 *
 * Listens on 127.0.0.1 only unless HOST says otherwise. POSTs must be JSON and, when the
 * browser sends an Origin, come from this server's own origin, so other web pages cannot
 * start runs or answer questions. Set WEBHOOK_SECRET before exposing the webhook.
 */
import "./quiet-warnings.js";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { serve } from "@hono/node-server";
import { Hono, type Context } from "hono";
import { streamSSE } from "hono/streaming";
import type { RunEvent } from "../shared/events.js";
import { redactValue } from "../shared/redact.js";
import { reduceRun } from "../shared/reduce.js";
import { runReport } from "../shared/report.js";
import { APP_NAME, APP_VERSION, SDK_VERSION, describeClaudeToken, loadConfig, WEB_DIST } from "./config.js";
import { readTokens } from "./coworker/oauth.js";
import { getServer } from "./coworker/servers.js";
import { RunManager } from "./runs/run-manager.js";
import { listSamples, parseRunRequest, webhookToRequest } from "./triggers.js";

const boot = loadConfig();
const manager = new RunManager();
manager.load();
const app = new Hono();

const httpError = (c: Context, status: number, error: string) => c.json({ error }, status as 400);

// ------------------------------------------------------------ request guard
const localOrigins = new Set(
  [boot.port, boot.port + 1].flatMap((p) => [`http://127.0.0.1:${p}`, `http://localhost:${p}`, `http://[::1]:${p}`]),
);
app.use("/api/*", async (c, next) => {
  if (c.req.method === "POST") {
    const ctype = c.req.header("content-type") ?? "";
    if (!ctype.includes("application/json")) return httpError(c, 415, "POST bodies must be application/json");
    const origin = c.req.header("origin");
    if (origin && !localOrigins.has(origin)) return httpError(c, 403, `Origin ${origin} is not allowed`);
  }
  await next();
});

// ------------------------------------------------------------ status
function coworkerSignIn(key: "coworker" | "aem") {
  try {
    const t = readTokens(getServer(key));
    if (!t) return { signedIn: false };
    const exp = t.expires_at ? Date.parse(t.expires_at) : undefined;
    return { signedIn: true, expiresAt: t.expires_at, expired: exp !== undefined && exp < Date.now(), canRefresh: !!t.refresh_token };
  } catch {
    return { signedIn: false };
  }
}

app.get("/api/health", (c) => {
  const cfg = loadConfig();
  return c.json({
    app: APP_NAME,
    version: APP_VERSION,
    sdkVersion: SDK_VERSION,
    claudeToken: { set: !!cfg.oauthToken, kind: describeClaudeToken(cfg.oauthToken) },
    coworker: { defaultMode: cfg.coworkerMode, live: { ...coworkerSignIn("coworker"), orgPinned: !!cfg.orgId } },
    aem: { enabled: cfg.aem, ...coworkerSignIn("aem") },
    model: cfg.model ?? null,
    webhookSecret: !!cfg.webhookSecret,
    activeRunId: manager.activeRunId ?? null,
    redactTerms: cfg.redactTerms,
  });
});

app.get("/api/samples", (c) => c.json(listSamples()));

// ------------------------------------------------------------ runs
app.get("/api/runs", (c) => c.json(manager.list()));

app.post("/api/runs", async (c) => {
  try {
    const request = parseRunRequest(await c.req.json(), { coworker: loadConfig().coworkerMode });
    const runId = manager.start(request);
    return c.json({ runId }, 201);
  } catch (e) {
    return httpError(c, (e as { status?: number }).status ?? 400, (e as Error).message);
  }
});

app.get("/api/runs/:id", (c) => {
  const r = manager.get(c.req.param("id"));
  return r ? c.json(r) : httpError(c, 404, "No such run");
});

app.get("/api/runs/:id/report.md", (c) => {
  const id = c.req.param("id");
  const r = manager.get(id);
  if (!r) return httpError(c, 404, "No such run");
  let md = runReport(reduceRun(id, r.events));
  if (c.req.query("redact") !== "0") md = redactValue(md, loadConfig().redactTerms);
  return c.body(md, 200, { "content-type": "text/markdown; charset=utf-8", "content-disposition": `inline; filename="${id}.md"` });
});

app.get("/api/runs/:id/export.jsonl", (c) => {
  const id = c.req.param("id");
  const r = manager.get(id);
  if (!r) return httpError(c, 404, "No such run");
  const terms = loadConfig().redactTerms;
  const body = r.events.map((e) => JSON.stringify(c.req.query("redact") === "0" ? e : redactValue(e, terms))).join("\n") + "\n";
  return c.body(body, 200, { "content-type": "application/x-ndjson", "content-disposition": `attachment; filename="${id}.jsonl"` });
});

app.post("/api/runs/:id/stop", (c) => (manager.stop(c.req.param("id")) ? c.json({ ok: true }) : httpError(c, 409, "Run is not active")));

app.post("/api/runs/:id/answers/:requestId", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { answer?: unknown };
  const answer = typeof body.answer === "string" ? body.answer.trim().slice(0, 4000) : "";
  if (!answer) return httpError(c, 400, "answer is required");
  return manager.answer(c.req.param("id"), c.req.param("requestId"), answer) ? c.json({ ok: true }) : httpError(c, 409, "Nothing is waiting for that answer");
});

app.post("/api/runs/:id/decisions/:requestId", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { decision?: unknown; note?: unknown };
  if (body.decision !== "allow" && body.decision !== "deny") return httpError(c, 400, "decision must be allow or deny");
  const note = typeof body.note === "string" ? body.note.slice(0, 500) : undefined;
  return manager.decide(c.req.param("id"), c.req.param("requestId"), body.decision, note) ? c.json({ ok: true }) : httpError(c, 409, "Nothing is waiting for that decision");
});

// ------------------------------------------------------------ webhook trigger
app.post("/api/webhooks/:name", async (c) => {
  const cfg = loadConfig();
  if (cfg.webhookSecret && c.req.header("x-webhook-secret") !== cfg.webhookSecret) return httpError(c, 401, "Bad or missing x-webhook-secret");
  const name = c.req.param("name");
  if (!/^[a-z0-9-]{1,40}$/i.test(name)) return httpError(c, 400, "Bad webhook name");
  try {
    const request = webhookToRequest(name, await c.req.json(), { coworker: cfg.coworkerMode });
    const runId = manager.start(request);
    return c.json({ runId, dashboard: `/#/runs/${runId}` }, 202);
  } catch (e) {
    return httpError(c, (e as { status?: number }).status ?? 400, (e as Error).message);
  }
});

// ------------------------------------------------------------ live streams
app.get("/api/runs/:id/events", (c) => {
  const id = c.req.param("id");
  const run = manager.get(id);
  if (!run) return httpError(c, 404, "No such run");
  const after = Number(c.req.query("after") ?? c.req.header("last-event-id") ?? -1);
  return streamSSE(c, async (stream) => {
    const queue: RunEvent[] = [];
    let wake: (() => void) | undefined;
    const unsubscribe = manager.subscribe(id, (e) => {
      queue.push(e);
      wake?.();
    });
    stream.onAbort(() => {
      unsubscribe?.();
      wake?.();
    });
    let sent = Number.isFinite(after) ? after : -1;
    let finished = false;
    const send = async (e: RunEvent) => {
      if (e.seq <= sent) return;
      sent = e.seq;
      if (e.type === "run.finished") finished = true;
      await stream.writeSSE({ id: String(e.seq), event: "run", data: JSON.stringify(e) });
    };
    for (const e of [...run.events]) await send(e);
    while (!finished && !stream.aborted) {
      if (!queue.length) {
        await new Promise<void>((resolve) => {
          wake = resolve;
          setTimeout(resolve, 15_000);
        });
        wake = undefined;
      }
      if (!queue.length) {
        await stream.writeSSE({ event: "ping", data: "{}" });
        continue;
      }
      while (queue.length) await send(queue.shift()!);
    }
    unsubscribe?.();
    if (!stream.aborted) await stream.writeSSE({ event: "end", data: "{}" });
  });
});

app.get("/api/stream", (c) =>
  streamSSE(c, async (stream) => {
    const queue: string[] = [];
    let wake: (() => void) | undefined;
    const unsubscribe = manager.subscribeFeed((m) => {
      queue.push(JSON.stringify(m));
      wake?.();
    });
    stream.onAbort(() => {
      unsubscribe();
      wake?.();
    });
    await stream.writeSSE({ event: "feed", data: JSON.stringify({ type: "hello", activeRunId: manager.activeRunId }) });
    while (!stream.aborted) {
      if (!queue.length) {
        await new Promise<void>((resolve) => {
          wake = resolve;
          setTimeout(resolve, 15_000);
        });
        wake = undefined;
      }
      if (!queue.length) {
        await stream.writeSSE({ event: "ping", data: "{}" });
        continue;
      }
      while (queue.length) await stream.writeSSE({ event: "feed", data: queue.shift()! });
    }
  }),
);

app.all("/api/*", (c) => httpError(c, 404, "No such endpoint"));

// ------------------------------------------------------------ the built dashboard
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".map": "application/json",
};

app.get("*", (c) => {
  const index = join(WEB_DIST, "index.html");
  if (!existsSync(index)) {
    return c.html(`<p style="font:16px system-ui;margin:3em">The dashboard is not built yet. Run <code>npm start</code> (builds and serves) or <code>npm run dev</code>.</p>`);
  }
  const rel = normalize(decodeURIComponent(new URL(c.req.url).pathname)).replace(/^(\.\.[/\\])+/, "");
  const file = join(WEB_DIST, rel);
  if (file.startsWith(WEB_DIST) && existsSync(file) && statSync(file).isFile()) {
    const long = rel.includes("/assets/");
    return c.body(readFileSync(file), 200, {
      "content-type": MIME[extname(file)] ?? "application/octet-stream",
      "cache-control": long ? "public, max-age=31536000, immutable" : "no-cache",
    });
  }
  return c.body(readFileSync(index), 200, { "content-type": MIME[".html"]!, "cache-control": "no-cache" });
});

// ------------------------------------------------------------ start
serve({ fetch: app.fetch, port: boot.port, hostname: boot.host }, (info) => {
  const loopback = ["127.0.0.1", "localhost", "::1"].includes(boot.host);
  console.log(`\n${APP_NAME} ${APP_VERSION} (Agent SDK ${SDK_VERSION ?? "?"})`);
  console.log(`  dashboard   http://${boot.host === "::1" ? "[::1]" : boot.host}:${info.port}`);
  console.log(`  Claude      ${describeClaudeToken(boot.oauthToken)}${boot.tokenFile ? "" : " (set CLAUDE_CODE_OAUTH_TOKEN in .env)"}`);
  console.log(`  Coworker    default ${boot.coworkerMode}; live sign-in: ${coworkerSignIn("coworker").signedIn ? "yes" : "no (npm run adobe:login -- --server coworker)"}`);
  console.log(`  runs        ${manager.list().length} on disk`);
  if (!loopback && !boot.webhookSecret) console.log("  WARNING     listening beyond localhost without WEBHOOK_SECRET");
});
