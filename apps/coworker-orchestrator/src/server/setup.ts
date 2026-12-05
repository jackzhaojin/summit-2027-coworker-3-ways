/**
 * First-run check: npm run setup
 *   - Node 22 or newer
 *   - creates .env from .env.example (gitignored, owner-only) if it is missing
 *   - says whether the Claude token is set (never prints it) and whether Adobe sign-in exists
 *   - prints the next steps
 * It never writes a token and never contacts Adobe or Anthropic.
 */
import { chmodSync, copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { APP_ROOT, AUTH_DIR, describeClaudeToken, ENV_FILE, loadConfig } from "./config.js";
import { readTokens } from "./coworker/oauth.js";
import { getServer } from "./coworker/servers.js";

const ok = (m: string) => console.log(`  ok    ${m}`);
const todo = (m: string) => console.log(`  TODO  ${m}`);
const info = (m: string) => console.log(`  info  ${m}`);
let todos = 0;

console.log("\n=== coworker-orchestrator setup check ===");
const major = Number(process.versions.node.split(".")[0]);
if (major >= 22) ok(`Node ${process.versions.node}`);
else {
  todo(`Node ${process.versions.node} is too old: install Node 22 (nvm install 22 && nvm use 22).`);
  todos++;
}

if (!existsSync(ENV_FILE)) {
  copyFileSync(join(APP_ROOT, ".env.example"), ENV_FILE);
  try {
    chmodSync(ENV_FILE, 0o600);
  } catch {
    /* Windows */
  }
  ok(`created ${ENV_FILE} from .env.example (gitignored)`);
} else ok(`${ENV_FILE} exists`);

const cfg = loadConfig();
if (cfg.oauthToken) ok(`Claude token: ${describeClaudeToken(cfg.oauthToken)}${cfg.tokenFile !== ENV_FILE ? ` (from ${cfg.tokenFile})` : ""}`);
else {
  todo("Run `claude setup-token`, then paste the token after CLAUDE_CODE_OAUTH_TOKEN= in .env (in an editor, not in a chat).");
  todos++;
}

ok("Mock Coworker: always available (made-up data)");
const cw = readTokens(getServer("coworker"));
if (cw) info(`Live Coworker: signed in (auth dir ${AUTH_DIR}), token until ${cw.expires_at ?? "?"}${cw.refresh_token ? ", refreshable" : ""}`);
else info("Live Coworker: not signed in. Optional: npm run adobe:login");
info(cfg.orgId ? "COWORKER_ORG_ID is set" : "COWORKER_ORG_ID is not set (optional; pin it if you belong to more than one Adobe org)");

console.log(
  todos
    ? `\n${todos} thing(s) to do, then run npm run setup again.`
    : "\nReady. Next:\n  npm start                                   # dashboard on http://127.0.0.1:4280\n  npm run agent -- --sample campaign-brief    # one run in the terminal",
);
