/**
 * JWT inspector: decodes header and claims locally to debug why access fails.
 * Never prints the token or signature and never sends it anywhere.
 *
 *   npm run jwt                          # cached AEM access + id token
 *   npm run jwt -- --server coworker-gateway
 *   pbpaste | npm run jwt -- --stdin     # any token you paste yourself (not echoed)
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { getServer } from "./adobe/servers.js";
import { readTokens } from "./adobe/oauth.js";
import { claimReport, decodeJwt, describeToken, keyClaims } from "./lib/jwt.js";

const { values: args } = parseArgs({
  options: {
    server: { type: "string", default: "aem" },
    stdin: { type: "boolean", default: false },
    all: { type: "boolean", default: false },
  },
});

function report(name: string, token: string | undefined) {
  console.log(`\n=== ${name}: ${describeToken(token)} ===`);
  if (!token) return;
  const d = decodeJwt(token);
  if (!d) {
    console.log("  not a JWT (opaque token): only the issuing server can introspect it.");
    return;
  }
  console.log("  -- key claims --");
  for (const [k, v] of Object.entries(keyClaims(d))) console.log(`  ${k.padEnd(10)} ${typeof v === "object" ? JSON.stringify(v) : v}`);
  console.log("  -- all claims --");
  for (const l of claimReport(d)) console.log(`  ${l}`);
}

if (args.stdin) {
  const token = readFileSync(0, "utf8").trim().replace(/^Bearer\s+/i, "");
  report("token from stdin", token);
} else {
  const server = getServer(args.server);
  const t = readTokens(server);
  if (!t) {
    console.error(`No cached tokens for ${server.key}. Run \`npm run adobe:login\` first.`);
    process.exit(1);
  }
  console.log(`cached tokens for ${server.key}: obtained ${t.obtained_at}, expires_at ${t.expires_at ?? "?"}, scope granted: ${t.scope ?? "(not echoed)"}`);
  report("access_token", t.access_token);
  report("id_token", t.id_token);
  if (args.all) report("refresh_token", t.refresh_token);
}
