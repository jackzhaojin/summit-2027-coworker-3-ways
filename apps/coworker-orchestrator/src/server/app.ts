/**
 * The dashboard server's routes: API, live event streams, webhook trigger and the built
 * dashboard. main.ts starts it; tests call createApp() with their own RunManager.
 *
 * POSTs must be JSON and, when the browser sends an Origin, come from this server's own
 * origin, so other web pages cannot start runs or answer questions. The webhook takes a
 * shared secret when WEBHOOK_SECRET is set.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { Hono, type Context } from "hono";
import { streamSSE } from "hono/streaming";
import type { RunEvent } from "../shared/events.js";
import { redactValue } from "../shared/redact.js";
import { reduceRun } from "../shared/reduce.js";
import { runReport } from "../shared/report.js";
import { APP_NAME, APP_VERSION, SDK_VERSION, describeClaudeToken, loadConfig, WEB_DIST, type AppConfig } from "./config.js";
import { readTokens } from "./coworker/oauth.js";
import { getServer } from "./coworker/servers.js";
import type { RunManager } from "./runs/run-manager.js";
import { listSamples, parseRunRequest, webhookToRequest } from "./triggers.js";
import { loadTwin } from "./twin.js";

export interface AppOptions {
  manager: RunManager;
  config?: () => AppConfig;
  /** Folder of the built dashboard. */
  webDist?: string;
  /** Keep-alive interval for SSE streams. */
  pingMs?: number;
}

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

/** No Host header (a local script) or a loopback host name, any port. */
export function isLoopbackHost(host: string | undefined): boolean {
  if (!host) return true;
  const name = host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.split(":")[0]!;
  return name === "127.0.0.1" || name === "localhost" || name === "[::1]";
}

/** Constant-time comparison of two secrets. */
export function sameSecret(given: string | undefined, expected: string): boolean {
  if (typeof given !== "string") return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(given), h(expected));
}

function cookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

export function coworkerSignIn(key: "coworker" | "aem") {
  try {
    const t = readTokens(getServer(key));
    if (!t) return { signedIn: false };
    const exp = t.expires_at ? Date.parse(t.expires_at) : undefined;
    return { signedIn: true, expiresAt: t.expires_at, expired: exp !== undefined && exp < Date.now(), canRefresh: !!t.refresh_token };
  } catch {
    return { signedIn: false };
  }
}

export function createApp(opts: AppOptions): Hono {
  const { manager } = opts;
  const config = opts.config ?? loadConfig;
  const webDist = opts.webDist ?? WEB_DIST;
  const pingMs = opts.pingMs ?? 15_000;
  const app = new Hono();
  const httpError = (c: Context, status: number, error: string) => c.json({ error }, status as 400);

  // ------------------------------------------------------------ request guard
  // 1. Host allowlist: loopback on the API and dev ports, plus ALLOWED_HOSTS. It stops DNS
  //    rebinding (a web page whose own domain resolves to 127.0.0.1) from reading or driving runs.
  // 2. POSTs must be JSON, and a browser Origin must be one of the allowed hosts.
  // 3. From any host but loopback, the API needs DASHBOARD_TOKEN (cookie or header) and a webhook
  //    needs WEBHOOK_SECRET. Without them those calls are refused: nothing is open by default.
  app.use("/api/*", async (c, next) => {
    const cfg = config();
    const hosts = new Set([cfg.port, cfg.port + 1].flatMap((p) => [`127.0.0.1:${p}`, `localhost:${p}`, `[::1]:${p}`]));
    for (const h of cfg.allowedHosts) hosts.add(h);
    const host = c.req.header("host")?.toLowerCase();
    if (host && !hosts.has(host)) return httpError(c, 403, `Host ${host} is not allowed (set ALLOWED_HOSTS to serve it)`);
    if (c.req.method === "POST") {
      const media = (c.req.header("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
      if (media !== "application/json") return httpError(c, 415, "POST bodies must be application/json");
      const origin = c.req.header("origin")?.toLowerCase();
      if (origin && !hosts.has(origin.replace(/^https?:\/\//, ""))) return httpError(c, 403, `Origin ${origin} is not allowed`);
    }
    const path = new URL(c.req.url).pathname;
    if (!isLoopbackHost(host) && !path.startsWith("/api/webhooks/") && path !== "/api/session") {
      if (!cfg.dashboardToken) return httpError(c, 403, "Remote access is off: set DASHBOARD_TOKEN to use the dashboard from another host");
      const given = c.req.header("x-dashboard-token") ?? cookie(c.req.header("cookie"), "orch_token");
      if (!sameSecret(given, cfg.dashboardToken)) return httpError(c, 401, "Dashboard token required");
    }
    await next();
  });

  // Exchange the dashboard token for an HttpOnly cookie (remote access only).
  app.post("/api/session", async (c) => {
    const cfg = config();
    const body = (await c.req.json().catch(() => ({}))) as { token?: unknown };
    if (!cfg.dashboardToken || typeof body.token !== "string" || !sameSecret(body.token, cfg.dashboardToken)) return httpError(c, 401, "Wrong token");
    c.header("set-cookie", `orch_token=${encodeURIComponent(body.token)}; HttpOnly; SameSite=Strict; Path=/`);
    return c.json({ ok: true });
  });

  // ------------------------------------------------------------ status
  app.get("/api/health", (c) => {
    const cfg = config();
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

  // What the digital twin knows, for the stage: calendar, people, playbooks. No approval status.
  app.get("/api/twin", (c) => {
    try {
      return c.json(loadTwin());
    } catch (e) {
      return httpError(c, 500, `Could not read the twin's memory: ${(e as Error).message}`);
    }
  });

  // ------------------------------------------------------------ runs
  app.get("/api/runs", (c) => c.json(manager.list()));

  app.post("/api/runs", async (c) => {
    try {
      const body = await c.req.json().catch(() => {
        throw Object.assign(new Error("Body is not valid JSON"), { status: 400 });
      });
      const request = parseRunRequest(body, { coworker: config().coworkerMode });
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
    if (c.req.query("redact") !== "0") md = redactValue(md, config().redactTerms);
    return c.body(md, 200, { "content-type": "text/markdown; charset=utf-8", "content-disposition": `inline; filename="${id}.md"` });
  });

  app.get("/api/runs/:id/export.jsonl", (c) => {
    const id = c.req.param("id");
    const r = manager.get(id);
    if (!r) return httpError(c, 404, "No such run");
    const terms = config().redactTerms;
    const body = r.events.map((e) => JSON.stringify(c.req.query("redact") === "0" ? e : redactValue(e, terms))).join("\n") + "\n";
    return c.body(body, 200, { "content-type": "application/x-ndjson", "content-disposition": `attachment; filename="${id}.jsonl"` });
  });

  app.post("/api/runs/:id/stop", (c) => (manager.stop(c.req.param("id")) ? c.json({ ok: true }) : httpError(c, 409, "Run is not active here")));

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
    const cfg = config();
    const remote = !isLoopbackHost(c.req.header("host")?.toLowerCase());
    if (remote && !cfg.webhookSecret) return httpError(c, 403, "Set WEBHOOK_SECRET to accept webhooks from other hosts");
    if (cfg.webhookSecret && !sameSecret(c.req.header("x-webhook-secret"), cfg.webhookSecret)) return httpError(c, 401, "Bad or missing x-webhook-secret");
    const name = c.req.param("name");
    if (!/^[a-z0-9-]{1,40}$/i.test(name)) return httpError(c, 400, "Bad webhook name");
    try {
      const payload = await c.req.json().catch(() => {
        throw Object.assign(new Error("Body is not valid JSON"), { status: 400 });
      });
      const request = webhookToRequest(name, payload, { coworker: cfg.coworkerMode });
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
    const afterRaw = Number(c.req.query("after") ?? c.req.header("last-event-id") ?? -1);
    const after = Number.isFinite(afterRaw) ? afterRaw : -1;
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
      let sent = after;
      let finished = false;
      const send = async (e: RunEvent) => {
        if (e.seq <= sent) return;
        sent = e.seq;
        if (e.type === "run.finished") finished = true;
        await stream.writeSSE({ id: String(e.seq), event: "run", data: JSON.stringify(e) });
      };
      for (const e of [...run.events]) await send(e);
      // A client that reconnects past the end gets nothing more: close now.
      if (run.events.some((e) => e.type === "run.finished")) finished = true;
      while (!finished && !stream.aborted) {
        if (!queue.length) {
          await new Promise<void>((resolve) => {
            wake = resolve;
            setTimeout(resolve, pingMs);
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
            setTimeout(resolve, pingMs);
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
  app.get("*", (c) => {
    const index = join(webDist, "index.html");
    if (!existsSync(index)) {
      return c.html(`<p style="font:16px system-ui;margin:3em">The dashboard is not built yet. Run <code>npm start</code> (builds and serves) or <code>npm run dev</code>.</p>`);
    }
    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(c.req.url).pathname);
    } catch {
      return httpError(c, 400, "Bad path");
    }
    const file = normalize(join(webDist, pathname));
    // Only files inside the dashboard folder are served; anything else gets the app shell.
    if ((file === webDist || file.startsWith(webDist + sep)) && existsSync(file) && statSync(file).isFile()) {
      return c.body(readFileSync(file), 200, {
        "content-type": MIME[extname(file)] ?? "application/octet-stream",
        "cache-control": file.includes(`${sep}assets${sep}`) ? "public, max-age=31536000, immutable" : "no-cache",
      });
    }
    return c.body(readFileSync(index), 200, { "content-type": MIME[".html"]!, "cache-control": "no-cache" });
  });

  return app;
}
