/**
 * Gate 2, step 1: the smallest end-to-end login probe, no Agent SDK yet.
 *
 *   npm run adobe:discover                 # unauthenticated: what the server publishes about auth
 *   npm run adobe:login                    # sign in (your main Chrome), then raw initialize + tools/list
 *   npm run adobe:login -- --browser chrome-profile   # isolated POC-only Chrome profile instead
 *   npm run adobe:login -- --browser default|print
 *   npm run adobe:login -- --force-login   # ignore cached tokens
 *   npm run adobe:login -- --refresh       # exercise the refresh_token grant, then tools/list
 *   npm run adobe:login -- --server coworker-gateway   # not run so far; Adobe says the org must be enabled
 *
 * Prints names, claims and expiry only. Tokens, secrets and codes stay in .adobe-auth/.
 */
import { parseArgs } from "node:util";
import { getServer } from "./adobe/servers.js";
import { clientLabel, discover, ensureClient, getAccessToken, readTokens, refresh, scopesFor, type BrowserMode } from "./adobe/oauth.js";
import { McpHttpError, McpHttpSession } from "./adobe/mcp-http.js";
import { decodeJwt, describeToken, keyClaims } from "./lib/jwt.js";
import { writeDebugJson } from "./lib/store.js";

const { values: args } = parseArgs({
  options: {
    server: { type: "string", default: "aem" },
    browser: { type: "string", default: "chrome" },
    "force-login": { type: "boolean", default: false },
    "discover-only": { type: "boolean", default: false },
    scope: { type: "string" },
    "timeout-min": { type: "string", default: "5" },
    refresh: { type: "boolean", default: false },
  },
});

const line = (label: string, value: unknown) => console.log(`  ${label.padEnd(28)} ${value}`);

async function main() {
  const server = getServer(args.server);
  console.log(`\n=== Adobe MCP login probe: ${server.label} ===`);
  line("MCP URL", server.mcpUrl);
  if (server.note) line("note", server.note);

  // 1. Unauthenticated discovery
  const d = await discover(server);
  const as = d.authServer;
  console.log("\n  -- what the server publishes (unauthenticated) --");
  line("401 WWW-Authenticate", d.wwwAuthenticate);
  line("protected-resource meta", d.resourceMetadataUrl);
  line("resource", d.protectedResource.resource);
  line("authorization server", as.issuer);
  line("authorize endpoint", as.authorization_endpoint);
  line("token endpoint", as.token_endpoint);
  line("registration (DCR)", as.registration_endpoint ?? "NONE");
  line("revocation", as.revocation_endpoint ?? "none");
  line("token auth methods", (as.token_endpoint_auth_methods_supported ?? []).join(", "));
  line("PKCE methods", (as.code_challenge_methods_supported ?? []).join(", "));
  const scope = args.scope ?? scopesFor(server, d);
  line("scopes to request", scope);
  if (!as.registration_endpoint) throw new Error("STOP: no dynamic client registration; a local client cannot register.");
  if (args["discover-only"]) return;

  // 2. One client registration per server, cached
  const { client, fresh } = await ensureClient(server, d);
  console.log("\n  -- client registration --");
  line(fresh ? "registered new client" : "reusing cached client", clientLabel(client.client_id));
  line("client_name", client.client_name);
  line("redirect_uris", client.redirect_uris.join(", "));
  line("token_endpoint_auth_method", client.token_endpoint_auth_method);
  line("client_secret", client.client_secret ? "issued (kept in .adobe-auth, never printed)" : "none (public client)");

  // 3. Token: cache, refresh or browser sign-in (--refresh forces the refresh_token grant)
  const before = readTokens(server);
  const { tokens, how } = args.refresh
    ? { tokens: await refresh(server), how: "refresh (forced)" as const }
    : await getAccessToken(server, {
    interactive: true,
    browser: args.browser as BrowserMode,
    forceLogin: args["force-login"],
    scope,
        timeoutMs: Number(args["timeout-min"]) * 60_000,
      });
  if (args.refresh && before) {
    line("refresh rotated access", before.access_token !== tokens.access_token ? "yes" : "no");
    line("refresh rotated refresh", before.refresh_token !== tokens.refresh_token ? "yes" : "no (kept)");
  }
  console.log("\n  -- tokens (values stay in .adobe-auth/" + server.key + "/tokens.json) --");
  line("obtained via", how);
  line("token_type", tokens.token_type ?? "?");
  line("expires_at", tokens.expires_at ?? "(no expires_in)");
  line("scope granted", tokens.scope ?? "(not echoed)");
  line("access_token", describeToken(tokens.access_token));
  line("refresh_token", tokens.refresh_token ? `present (${tokens.refresh_token.length} chars)` : "absent");
  line("id_token", describeToken(tokens.id_token));
  for (const [name, tok] of [["access_token", tokens.access_token], ["id_token", tokens.id_token]] as const) {
    const dj = tok ? decodeJwt(tok) : undefined;
    if (dj) {
      console.log(`\n  -- ${name} key claims (decoded locally) --`);
      for (const [k, v] of Object.entries(keyClaims(dj))) line(k, typeof v === "object" ? JSON.stringify(v) : v);
    }
  }

  // 4. Raw MCP: initialize + tools/list
  console.log("\n  -- raw MCP over HTTP --");
  const mcp = new McpHttpSession(server.mcpUrl, tokens.access_token);
  try {
    const init = await mcp.initialize();
    line("initialize", "OK");
    line("serverInfo", JSON.stringify(init?.serverInfo ?? {}));
    line("protocolVersion", init?.protocolVersion);
    line("session id issued", mcp.hasSession ? "yes" : "no");
    if (init?.instructions) line("instructions", String(init.instructions).slice(0, 300).replace(/\s+/g, " "));
    const tools = await mcp.listTools();
    const file = writeDebugJson(`${server.key}-tools.json`, tools);
    line("tools/list", `${tools.length} tools (full list: ${file})`);
    for (const t of tools) {
      const a = t.annotations ?? {};
      const mark = a.readOnlyHint === true ? "RO" : a.destructiveHint ? "DESTRUCTIVE" : a.readOnlyHint === false ? "WRITE" : "?";
      console.log(`    [${mark.padEnd(5)}] ${t.name}`);
    }
    console.log("\n  LOGIN PROBE: PASS (signed in, token accepted, tools listed)");
  } catch (e) {
    if (e instanceof McpHttpError) {
      line("MCP error", e.message);
      line("status", e.status);
      if (e.wwwAuthenticate) line("WWW-Authenticate", e.wwwAuthenticate);
      line("body", e.body.slice(0, 800));
      console.log("\n  LOGIN PROBE: FAIL at MCP (token obtained but the server refused it). Run `npm run jwt` to inspect claims.");
      process.exitCode = 1;
      return;
    }
    throw e;
  }
}

main().catch((e) => {
  console.error(`\nERROR: ${(e as Error).message}`);
  process.exit(1);
});
