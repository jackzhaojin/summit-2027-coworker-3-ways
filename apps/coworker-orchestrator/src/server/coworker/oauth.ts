/**
 * OAuth 2.1 authorization code + PKCE against the authorization server an
 * Adobe MCP server publishes, with a loopback (localhost) callback.
 *
 * Flow, per the MCP authorization spec:
 *   1. POST to the MCP URL with no token -> 401 + WWW-Authenticate resource_metadata
 *   2. GET protected-resource metadata -> authorization_servers, scopes_supported
 *   3. GET authorization-server metadata -> endpoints, auth methods, PKCE support
 *   4. Dynamic client registration (once per server, cached in .adobe-auth/<server>/client.json)
 *   5. Browser sign-in (you type your own Adobe credentials), code back on localhost
 *   6. Code + PKCE verifier -> tokens, cached in .adobe-auth/<server>/tokens.json
 *   7. Refresh with the refresh_token when the access token is near expiry
 *
 * Nothing here prints a token, a client secret, an authorization code or a full
 * client_id (treat client_ids of confidential clients as sensitive too).
 */
import { createHash, randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import open, { apps } from "open";
import { join } from "node:path";
import { CALLBACK_PORT, CLIENT_NAME, REDIRECT_URI, type AdobeMcpServer } from "./servers.js";
import { BROWSER_PROFILE_DIR, readJson, serverDir, writeSecretJson } from "./store.js";

export interface Discovery {
  mcpUrl: string;
  wwwAuthenticate: string;
  resourceMetadataUrl: string;
  protectedResource: { resource: string; authorization_servers: string[]; scopes_supported?: string[] };
  authServer: {
    issuer: string;
    authorization_endpoint: string;
    token_endpoint: string;
    registration_endpoint?: string;
    revocation_endpoint?: string;
    token_endpoint_auth_methods_supported?: string[];
    code_challenge_methods_supported?: string[];
    scopes_supported?: string[];
  };
  fetchedAt: string;
}

export interface ClientRegistration {
  client_id: string;
  client_secret?: string;
  token_endpoint_auth_method: string;
  redirect_uris: string[];
  client_name?: string;
  registered_at: string;
  registration_endpoint: string;
}

export interface TokenSet {
  access_token: string;
  token_type?: string;
  expires_in?: number;
  refresh_token?: string;
  id_token?: string;
  scope?: string;
  obtained_at: string;
  expires_at?: string;
  scope_requested: string;
  [k: string]: unknown;
}

export type BrowserMode = "chrome" | "chrome-profile" | "default" | "print";

const paths = (s: AdobeMcpServer) => {
  const d = serverDir(s.key);
  return { discovery: join(d, "discovery.json"), client: join(d, "client.json"), tokens: join(d, "tokens.json") };
};

/** Short, non-reversible label for a client_id. */
export function clientLabel(id: string): string {
  return `${id.slice(0, 6)}… (${id.length} chars, sha256:${createHash("sha256").update(id).digest("hex").slice(0, 8)})`;
}

// ---------------------------------------------------------------- discovery

function parseResourceMetadata(header: string): string | undefined {
  return /resource_metadata="([^"]+)"/.exec(header)?.[1];
}

export async function discover(server: AdobeMcpServer): Promise<Discovery> {
  const res = await fetch(server.mcpUrl, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 0, method: "ping" }),
  });
  const wwwAuthenticate = res.headers.get("www-authenticate") ?? "";
  if (res.status !== 401 || !wwwAuthenticate) {
    throw new Error(`Expected 401 + WWW-Authenticate from ${server.mcpUrl}, got ${res.status}`);
  }
  const resourceMetadataUrl = parseResourceMetadata(wwwAuthenticate);
  if (!resourceMetadataUrl) throw new Error(`No resource_metadata in WWW-Authenticate: ${wwwAuthenticate}`);
  const protectedResource = (await (await fetch(resourceMetadataUrl)).json()) as Discovery["protectedResource"];
  const issuer = protectedResource.authorization_servers?.[0];
  if (!issuer) throw new Error("Protected-resource metadata lists no authorization server");
  const asUrl = new URL("/.well-known/oauth-authorization-server" + new URL(issuer).pathname.replace(/\/$/, ""), issuer);
  const asRes = await fetch(asUrl);
  if (!asRes.ok) throw new Error(`Authorization-server metadata ${asUrl} -> ${asRes.status}`);
  const authServer = (await asRes.json()) as Discovery["authServer"];
  const d: Discovery = {
    mcpUrl: server.mcpUrl,
    wwwAuthenticate,
    resourceMetadataUrl,
    protectedResource,
    authServer,
    fetchedAt: new Date().toISOString(),
  };
  writeSecretJson(paths(server).discovery, d);
  return d;
}

export function scopesFor(server: AdobeMcpServer, d: Discovery): string {
  const advertised = d.protectedResource.scopes_supported ?? d.authServer.scopes_supported ?? [];
  if (server.scopePolicy === "advertised") return advertised.join(" ");
  const base = advertised.filter((s) => s === "openid" || s === "AdobeID");
  const reads = advertised.filter((s) => s.endsWith(".read"));
  return [...base, ...reads].join(" ");
}

// ---------------------------------------------------------------- registration

export async function ensureClient(server: AdobeMcpServer, d: Discovery): Promise<{ client: ClientRegistration; fresh: boolean }> {
  const p = paths(server).client;
  const cached = readJson<ClientRegistration>(p);
  if (
    cached &&
    cached.redirect_uris.includes(REDIRECT_URI) &&
    cached.registration_endpoint === d.authServer.registration_endpoint
  ) {
    return { client: cached, fresh: false };
  }
  if (!d.authServer.registration_endpoint) {
    throw new Error("STOP: the authorization server has no registration_endpoint (no dynamic client registration).");
  }
  const methods = d.authServer.token_endpoint_auth_methods_supported ?? ["client_secret_basic"];
  const authMethod = methods.includes("none") ? "none" : methods.includes("client_secret_post") ? "client_secret_post" : methods[0]!;
  const res = await fetch(d.authServer.registration_endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_name: CLIENT_NAME,
      redirect_uris: [REDIRECT_URI],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: authMethod,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof body.client_id !== "string") {
    // Error bodies carry no secrets, so they are safe to show.
    throw new Error(`STOP: dynamic client registration refused (${res.status}): ${JSON.stringify(body)}`);
  }
  const client: ClientRegistration = {
    client_id: body.client_id,
    client_secret: typeof body.client_secret === "string" ? body.client_secret : undefined,
    token_endpoint_auth_method: String(body.token_endpoint_auth_method ?? authMethod),
    redirect_uris: (body.redirect_uris as string[]) ?? [REDIRECT_URI],
    client_name: typeof body.client_name === "string" ? body.client_name : CLIENT_NAME,
    registered_at: new Date().toISOString(),
    registration_endpoint: d.authServer.registration_endpoint,
  };
  writeSecretJson(p, client);
  return { client, fresh: true };
}

// ---------------------------------------------------------------- tokens

function clientAuthFields(client: ClientRegistration): Record<string, string> {
  const f: Record<string, string> = { client_id: client.client_id };
  if (client.token_endpoint_auth_method === "client_secret_post" && client.client_secret) {
    f.client_secret = client.client_secret;
  }
  return f;
}

async function tokenRequest(
  server: AdobeMcpServer,
  d: Discovery,
  client: ClientRegistration,
  fields: Record<string, string>,
  scopeRequested: string,
): Promise<TokenSet> {
  const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded", accept: "application/json" };
  if (client.token_endpoint_auth_method === "client_secret_basic" && client.client_secret) {
    headers.authorization = "Basic " + Buffer.from(`${encodeURIComponent(client.client_id)}:${encodeURIComponent(client.client_secret)}`).toString("base64");
  }
  const res = await fetch(d.authServer.token_endpoint, {
    method: "POST",
    headers,
    body: new URLSearchParams({ ...fields, ...clientAuthFields(client), resource: server.mcpUrl }),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof body.access_token !== "string") {
    const safe = Object.fromEntries(Object.entries(body).filter(([k]) => !/token|secret|code/i.test(k) || k === "error" || k === "error_description"));
    throw new Error(`Token endpoint ${res.status}: ${JSON.stringify(safe)}`);
  }
  const now = Date.now();
  const tokens: TokenSet = {
    ...(body as Record<string, unknown>),
    access_token: body.access_token,
    obtained_at: new Date(now).toISOString(),
    expires_at: typeof body.expires_in === "number" ? new Date(now + body.expires_in * 1000).toISOString() : undefined,
    scope_requested: scopeRequested,
  };
  writeSecretJson(paths(server).tokens, tokens);
  return tokens;
}

export function readTokens(server: AdobeMcpServer): TokenSet | undefined {
  return readJson<TokenSet>(paths(server).tokens);
}

export function readClient(server: AdobeMcpServer): ClientRegistration | undefined {
  return readJson<ClientRegistration>(paths(server).client);
}

export function readDiscovery(server: AdobeMcpServer): Discovery | undefined {
  return readJson<Discovery>(paths(server).discovery);
}

function isFresh(t: TokenSet, skewSec = 120): boolean {
  if (!t.expires_at) return true; // unknown expiry: let the server decide
  return Date.parse(t.expires_at) - skewSec * 1000 > Date.now();
}

export async function refresh(server: AdobeMcpServer): Promise<TokenSet> {
  const t = readTokens(server);
  const client = readClient(server);
  const d = readDiscovery(server) ?? (await discover(server));
  if (!t?.refresh_token || !client) throw new Error("No refresh_token or client cached; sign in again.");
  const next = await tokenRequest(server, d, client, { grant_type: "refresh_token", refresh_token: t.refresh_token }, t.scope_requested);
  // Some servers do not rotate the refresh token: keep the old one.
  if (!next.refresh_token && t.refresh_token) {
    next.refresh_token = t.refresh_token;
    writeSecretJson(paths(server).tokens, next);
  }
  return next;
}

// ---------------------------------------------------------------- browser sign-in

function pkce() {
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

/**
 * Open the sign-in URL. Uses the `open` package, so it works on macOS, Windows and Linux.
 * A browser that fails to start does not always report an error, so the caller also
 * prints a hint to rerun with `--browser print`.
 */
async function openBrowser(url: string, mode: BrowserMode): Promise<void> {
  if (mode === "print") {
    console.log(`\n  Open this URL in a browser and sign in:\n  ${url}\n`);
    return;
  }
  try {
    if (mode === "default") {
      await open(url);
    } else if (mode === "chrome") {
      // Your main Chrome (last-used profile), so an Adobe ID that signs in through
      // Google or company SSO reuses the existing sign-in. Adobe cookies then live in
      // that profile, which `npm run reset` does not touch: it prints how to clear
      // only the Adobe sites there instead.
      await open(url, { app: { name: apps.chrome } });
    } else {
      // Dedicated Chrome profile: Adobe cookies live only in .browser-profile/,
      // so `npm run reset` can wipe them without touching any other browser profile.
      await open(url, {
        newInstance: true,
        app: {
          name: apps.chrome,
          arguments: [`--user-data-dir=${BROWSER_PROFILE_DIR}`, "--no-first-run", "--no-default-browser-check"],
        },
      });
    }
  } catch (e) {
    console.log(`  Could not open a browser (${(e as Error).message}). Rerun with --browser default or --browser print.`);
  }
}

/** Text from the callback URL is attacker-controllable: escape it before it goes into HTML. */
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const DONE_PAGE = (title: string, msg: string) =>
  `<!doctype html><meta charset="utf-8"><title>${escapeHtml(title)}</title><body style="font:16px system-ui;margin:3em">` +
  `<h2>${escapeHtml(title)}</h2><p>${escapeHtml(msg)}</p><p>You can close this tab and return to the terminal.</p></body>`;

export function waitForCallback(expectedState: string, timeoutMs: number): Promise<{ code: string }> {
  return new Promise((resolve, reject) => {
    const servers: Server[] = [];
    const finish = (err: Error | null, code?: string) => {
      clearTimeout(timer);
      // Close keep-alive sockets too, so a later sign-in never talks to a stale listener.
      for (const s of servers) {
        s.close();
        s.closeAllConnections();
      }
      if (err) reject(err);
      else resolve({ code: code! });
    };
    const handler = (req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse) => {
      const u = new URL(req.url ?? "/", REDIRECT_URI);
      if (u.pathname !== "/callback") {
        res.writeHead(404).end();
        return;
      }
      const error = u.searchParams.get("error");
      const state = u.searchParams.get("state");
      const code = u.searchParams.get("code");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", connection: "close" });
      if (error) {
        const desc = u.searchParams.get("error_description") ?? "";
        res.end(DONE_PAGE("Sign-in failed", `${error}: ${desc}`));
        finish(new Error(`Authorization server returned error=${error} ${desc}`));
      } else if (state !== expectedState) {
        res.end(DONE_PAGE("Sign-in rejected", "State mismatch."));
        finish(new Error("State mismatch on callback (possible CSRF or stale tab)"));
      } else if (!code) {
        res.end(DONE_PAGE("Sign-in failed", "No code in callback."));
        finish(new Error("Callback had no code"));
      } else {
        res.end(DONE_PAGE("Signed in", "coworker-orchestrator received the authorization code."));
        finish(null, code);
      }
    };
    // "localhost" may resolve to ::1 or 127.0.0.1 in the browser: listen on both, loopback only.
    for (const host of ["127.0.0.1", "::1"]) {
      const s = createServer(handler);
      s.on("error", (e) => {
        if ((e as NodeJS.ErrnoException).code === "EADDRINUSE") finish(new Error(`Port ${CALLBACK_PORT} on ${host} is busy`));
      });
      s.listen(CALLBACK_PORT, host);
      servers.push(s);
    }
    const timer = setTimeout(
      () =>
        finish(
          new Error(
            `No callback within ${Math.round(timeoutMs / 1000)}s. If the browser showed an Adobe error such as ` +
              `"MCP Client not permitted", the server's post-login client allowlist rejected this client.`,
          ),
        ),
      timeoutMs,
    );
  });
}

export async function login(
  server: AdobeMcpServer,
  d: Discovery,
  client: ClientRegistration,
  opts: { browser: BrowserMode; timeoutMs?: number; scope?: string },
): Promise<TokenSet> {
  if (!(d.authServer.code_challenge_methods_supported ?? []).includes("S256")) {
    throw new Error("STOP: authorization server does not advertise PKCE S256");
  }
  const scope = opts.scope ?? scopesFor(server, d);
  const { verifier, challenge } = pkce();
  const state = randomBytes(16).toString("base64url");
  const url = new URL(d.authServer.authorization_endpoint);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: REDIRECT_URI,
    scope,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: server.mcpUrl,
  }).toString();
  const waiting = waitForCallback(state, opts.timeoutMs ?? 5 * 60_000);
  console.log(`  Opening the Adobe sign-in (${opts.browser}). Sign in yourself; the app only waits on ${REDIRECT_URI}.`);
  if (opts.browser !== "print") console.log("  No browser window? Stop with Ctrl+C and rerun with --browser default or --browser print.");
  await openBrowser(url.toString(), opts.browser);
  const { code } = await waiting;
  return tokenRequest(server, d, client, { grant_type: "authorization_code", code, redirect_uri: REDIRECT_URI, code_verifier: verifier }, scope);
}

/**
 * A usable access token: cached if fresh, refreshed if possible, else a browser
 * sign-in (only when interactive). Returns the token string: callers must not print it.
 */
export async function getAccessToken(
  server: AdobeMcpServer,
  opts: { interactive: boolean; browser: BrowserMode; forceLogin?: boolean; scope?: string; timeoutMs?: number },
): Promise<{ tokens: TokenSet; how: "cache" | "refresh" | "login" }> {
  const cached = readTokens(server);
  if (cached && !opts.forceLogin) {
    if (isFresh(cached)) return { tokens: cached, how: "cache" };
    if (cached.refresh_token) {
      try {
        return { tokens: await refresh(server), how: "refresh" };
      } catch (e) {
        console.log(`  refresh failed: ${(e as Error).message}`);
      }
    }
  }
  if (!opts.interactive) throw new Error("No valid Adobe token cached. Run `npm run adobe:login` first.");
  const d = await discover(server);
  const { client } = await ensureClient(server, d);
  return { tokens: await login(server, d, client, { browser: opts.browser, scope: opts.scope, timeoutMs: opts.timeoutMs }), how: "login" };
}

export async function revoke(server: AdobeMcpServer): Promise<string[]> {
  const out: string[] = [];
  const d = readDiscovery(server);
  const t = readTokens(server);
  const client = readClient(server);
  if (!d?.authServer.revocation_endpoint || !t || !client) return out;
  for (const [hint, tok] of [["refresh_token", t.refresh_token], ["access_token", t.access_token]] as const) {
    if (!tok) continue;
    const res = await fetch(d.authServer.revocation_endpoint, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: tok, token_type_hint: hint, ...clientAuthFields(client) }),
    }).catch((e: Error) => ({ status: `network error ${e.message}` }) as const);
    out.push(`${hint}: revocation -> ${"status" in res ? res.status : "?"}`);
  }
  return out;
}
