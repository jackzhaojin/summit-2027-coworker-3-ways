/**
 * Start the approvals board.
 *
 *   npm start                        live: tails the Worker's log and shows each MCP request
 *   npm start -- --replay <file>     replay: plays a saved session, starts no tail
 *        [--speed 2] [--max-gap 3]   replay speed, and the longest gap kept in seconds (0: all)
 *
 * Serves http://127.0.0.1:4290 (BOARD_PORT changes the port).
 */
import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startBoard } from "./server.js";

const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SERVER_DIR = resolve(APP_DIR, "..", "..", "mcp-servers", "campaign-approvals");
const WORKER = "campaign-approvals-mcp";
const HOSTNAME = "campaign-mcp.jackzhaojin.com";

// The app's own .env, if there is one. Variables already set in the shell win.
const envFile = join(APP_DIR, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  process.stdout.write("npm start                      live, from the Worker's log\nnpm start -- --replay <file>   replay a saved session, or a raw capture of wrangler tail --format json\n      --speed <n>              replay speed, 0.25 to 16 (default 1)\n      --max-gap <seconds>      longest gap kept between calls (default 3, 0 keeps all)\n");
  process.exit(0);
}

const runsDir = process.env.BOARD_RUNS_DIR ? resolve(process.env.BOARD_RUNS_DIR) : join(APP_DIR, ".runs");
const port = Number(process.env.BOARD_PORT ?? "4290");
if (!Number.isInteger(port) || port < 1 || port > 65535) fail("BOARD_PORT must be a port number");

let replayFile: string | undefined;
const at = argv.indexOf("--replay");
if (at !== -1) {
  const given = argv[at + 1];
  if (!given) fail("--replay needs a session file, for example: npm start -- --replay .runs/2026-12-05-183012.jsonl");
  // npm runs scripts from the package folder; INIT_CWD is where the person typed the command.
  const bases = [process.env.INIT_CWD, process.cwd(), runsDir].filter((b): b is string => !!b);
  const names = given.endsWith(".jsonl") ? [given] : [given, `${given}.jsonl`];
  const found = names.flatMap((n) => (isAbsolute(n) ? [n] : bases.map((b) => resolve(b, n)))).find((f) => existsSync(f));
  if (!found) fail(`No session file found for "${given}". Saved sessions are in ${runsDir}`);
  replayFile = found;
}

/** The number after a flag, or undefined. */
function numberArg(flag: string, check: (n: number) => boolean, hint: string): number | undefined {
  const i = argv.indexOf(flag);
  if (i === -1) return undefined;
  const n = Number(argv[i + 1]);
  if (argv[i + 1] === undefined || !Number.isFinite(n) || !check(n)) fail(`${flag} needs ${hint}`);
  return n;
}
const replaySpeed = numberArg("--speed", (n) => n >= 0.25 && n <= 16, "a number from 0.25 to 16, for example --speed 2");
const maxGapSeconds = numberArg("--max-gap", (n) => n >= 0, "a number of seconds, for example --max-gap 3 (0 keeps every gap as recorded)");

const board = await startBoard({
  port,
  publicDir: join(APP_DIR, "public"),
  themeDir: join(APP_DIR, "..", "..", "packages", "theme"),
  campaignsFile: join(SERVER_DIR, "data", "campaigns.json"),
  pluginDir: join(APP_DIR, "..", "..", "plugins", "campaign-approvals"),
  marketplaceFile: join(APP_DIR, "..", "..", ".claude-plugin", "marketplace.json"),
  serverDir: SERVER_DIR,
  worker: WORKER,
  hostname: HOSTNAME,
  runsDir,
  tailCommand: process.env.BOARD_TAIL_CMD?.trim() || undefined,
  replayFile,
  replaySpeed,
  replayMaxGapMs: maxGapSeconds === undefined ? undefined : maxGapSeconds * 1000,
}).catch((e: NodeJS.ErrnoException) => fail(e.code === "EADDRINUSE" ? `Port ${port} is in use. Is the board already running? Set BOARD_PORT to use another.` : `Could not start: ${e.message}`));

const mode = replayFile ? `REPLAY of ${replayFile}` : process.env.BOARD_TAIL_CMD?.trim() ? "LIVE from the command in BOARD_TAIL_CMD" : `LIVE from wrangler tail ${WORKER}`;
process.stdout.write(`\nApprovals board  ${board.url}\n  source         ${mode}\n  sessions       ${runsDir}\n\n`);

let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  await board.close();
  process.exit(0);
}
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => void shutdown());
