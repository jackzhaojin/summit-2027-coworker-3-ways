/**
 * First-run check for anyone cloning the repo:
 *
 *   npm run setup
 *
 * - Node 22 or newer
 * - creates .env from .env.example (gitignored, owner-only) if it is missing
 * - says whether CLAUDE_CODE_OAUTH_TOKEN is filled in (never prints it)
 * - checks that the `claude` CLI is on PATH (needed once, for `claude setup-token`)
 * - prints the next steps
 *
 * It never writes a token and never contacts Adobe or Anthropic.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describeClaudeToken, ENV_FILE, readPocEnv } from "./lib/claude-env.js";
import { POC_ROOT } from "./lib/paths.js";

const ok = (msg: string) => console.log(`  ok    ${msg}`);
const todo = (msg: string) => console.log(`  TODO  ${msg}`);
let todos = 0;

console.log("\n=== setup check ===");

const major = Number(process.versions.node.split(".")[0]);
if (major >= 22) ok(`Node ${process.versions.node}`);
else {
  todo(`Node ${process.versions.node} is too old: install Node 22 (for example \`nvm install 22 && nvm use 22\`).`);
  todos++;
}

if (!existsSync(ENV_FILE)) {
  copyFileSync(join(POC_ROOT, ".env.example"), ENV_FILE);
  try {
    chmodSync(ENV_FILE, 0o600);
  } catch {
    /* Windows: file modes do not apply */
  }
  ok(`created ${ENV_FILE} from .env.example (gitignored)`);
} else ok(`${ENV_FILE} exists`);

const env = readPocEnv();
if (env.oauthToken) ok(`CLAUDE_CODE_OAUTH_TOKEN is set: ${describeClaudeToken(env.oauthToken)}`);
else {
  todo("Run `claude setup-token`, then paste the token after CLAUDE_CODE_OAUTH_TOKEN= in .env (in an editor, not in a chat).");
  todos++;
}

const cli = spawnSync("claude", ["--version"], { encoding: "utf8", shell: process.platform === "win32" });
if (cli.status === 0) ok(`claude CLI found (${cli.stdout.trim()})`);
else if (!env.oauthToken) {
  todo("Install Claude Code (https://code.claude.com) to get the `claude setup-token` command.");
  todos++;
} else ok("claude CLI not on PATH (fine: the token is already set, and the SDK ships its own CLI)");

console.log(
  todos
    ? `\n${todos} thing(s) to do, then run \`npm run setup\` again.`
    : "\nReady. Next:\n  npm run hello            # Gate 1: proves the SDK runs on your token\n  npm run adobe:login      # Adobe sign-in for the AEM MCP server\n  npm run agent            # SDK + AEM MCP, read-only",
);
