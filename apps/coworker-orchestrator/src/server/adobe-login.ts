/**
 * Sign in to an Adobe MCP server with this app's own OAuth client (dynamic client
 * registration, PKCE, localhost callback), then check the token with a raw initialize and
 * tools/list. Copied from the POC's adobe-login, trimmed.
 *
 *   npm run adobe:login                          # Coworker (default), your main Chrome
 *   npm run adobe:login -- --server aem          # AEM MCP server, read-only scopes
 *   npm run adobe:login -- --browser default|chrome-profile|print
 *   npm run adobe:login -- --force-login
 *
 * You type your own Adobe credentials in the browser; the app never sees them. Prints names,
 * claims and expiry only. Tokens stay in the auth dir (default .adobe-auth/, gitignored).
 */
import { parseArgs } from "node:util";
import { AUTH_DIR } from "./config.js";
import { getServer } from "./coworker/servers.js";
import { clientLabel, discover, ensureClient, getAccessToken, scopesFor, type BrowserMode } from "./coworker/oauth.js";
import { McpHttpError, McpHttpSession } from "./coworker/mcp-http.js";
import { decodeJwt, describeToken, keyClaims } from "./coworker/jwt.js";

const { values: args } = parseArgs({
  options: {
    server: { type: "string", default: "coworker" },
    browser: { type: "string", default: "chrome" },
    "force-login": { type: "boolean", default: false },
    "timeout-min": { type: "string", default: "5" },
  },
});

const line = (label: string, value: unknown) => console.log(`  ${label.padEnd(26)} ${value}`);

async function main() {
  const server = getServer(args.server);
  console.log(`\n=== Adobe sign-in: ${server.label} ===`);
  line("MCP URL", server.mcpUrl);
  line("auth dir", AUTH_DIR);
  const d = await discover(server);
  line("authorization server", d.authServer.issuer);
  const { client, fresh } = await ensureClient(server, d);
  line(fresh ? "registered new client" : "reusing cached client", clientLabel(client.client_id));
  const { tokens, how } = await getAccessToken(server, {
    interactive: true,
    browser: args.browser as BrowserMode,
    forceLogin: args["force-login"],
    scope: scopesFor(server, d),
    timeoutMs: Number(args["timeout-min"]) * 60_000,
  });
  line("token obtained via", how);
  line("expires_at", tokens.expires_at ?? "?");
  line("access_token", describeToken(tokens.access_token));
  line("refresh_token", tokens.refresh_token ? "present" : "absent");
  const dj = decodeJwt(tokens.access_token);
  if (dj) for (const [k, v] of Object.entries(keyClaims(dj))) line(k, typeof v === "object" ? JSON.stringify(v) : v);

  const mcp = new McpHttpSession(server.mcpUrl, tokens.access_token);
  try {
    const init = await mcp.initialize();
    line("serverInfo", JSON.stringify(init?.serverInfo ?? {}));
    const tools = await mcp.listTools();
    line("tools/list", `${tools.length} tools`);
    for (const t of tools) {
      const a = t.annotations ?? {};
      console.log(`    [${a.readOnlyHint === true ? "RO" : a.destructiveHint ? "DESTRUCTIVE" : "WRITE"}] ${t.name}`);
    }
    console.log("\n  SIGNED IN. Start the dashboard (npm start) and pick Live, or run npm run agent -- --coworker live.");
  } catch (e) {
    if (e instanceof McpHttpError) {
      line("MCP error", `${e.message} ${e.body.slice(0, 400)}`);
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
