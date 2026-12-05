/**
 * Reset the POC's Adobe state so the next run signs in fresh.
 *
 *   npm run reset                 # revoke + wipe tokens, client registrations, the dedicated Chrome profile
 *   npm run reset -- --keep-client  # keep the DCR client registration, wipe tokens + browser profile
 *   npm run reset -- --dry-run
 *
 * Scope: ONLY this POC's folders (.adobe-auth/, .browser-profile/, .debug/).
 * It never touches your main Chrome profile (it prints how to clear only Adobe's sites there), any other
 * browser profile, or .claude-config/. Stopping the POC-only Chrome uses pgrep, so on Windows close it yourself.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { SERVERS } from "./adobe/servers.js";
import { revoke } from "./adobe/oauth.js";
import { AUTH_DIR, BROWSER_PROFILE_DIR, DEBUG_DIR } from "./lib/store.js";

const { values: args } = parseArgs({
  options: { "keep-client": { type: "boolean", default: false }, "dry-run": { type: "boolean", default: false } },
});
const dry = args["dry-run"];

function rm(path: string) {
  if (!existsSync(path)) return;
  console.log(`  ${dry ? "would delete" : "delete"} ${path}`);
  if (!dry) rmSync(path, { recursive: true, force: true });
}

function profilePids(): number[] {
  try {
    const out = execFileSync("pgrep", ["-f", `user-data-dir=${BROWSER_PROFILE_DIR}`], { encoding: "utf8" });
    return out.split("\n").map(Number).filter((n) => n > 0);
  } catch {
    return [];
  }
}

async function main() {
  console.log("=== reset POC Adobe state ===");
  // 1. Revoke server-side where the server supports it (AEM advertises a revocation endpoint).
  if (existsSync(AUTH_DIR)) {
    for (const key of readdirSync(AUTH_DIR)) {
      const server = SERVERS[key];
      if (!server) continue;
      if (dry) {
        console.log(`  would revoke cached tokens for ${key}`);
        continue;
      }
      const r = await revoke(server).catch((e: Error) => [`revocation failed: ${e.message}`]);
      for (const l of r) console.log(`  ${key}: ${l}`);
    }
  }
  // 2. Local token/client state.
  if (existsSync(AUTH_DIR)) {
    for (const key of readdirSync(AUTH_DIR)) {
      const dir = join(AUTH_DIR, key);
      if (args["keep-client"]) {
        rm(join(dir, "tokens.json"));
      } else rm(dir);
    }
  }
  rm(DEBUG_DIR);
  // 3. The dedicated Chrome profile that holds the Adobe sign-in cookies.
  const pids = profilePids();
  if (pids.length) {
    console.log(`  ${dry ? "would stop" : "stopping"} the POC's Chrome instance (pids ${pids.join(", ")}, profile ${BROWSER_PROFILE_DIR} only)`);
    if (!dry) {
      for (const p of pids) {
        try {
          process.kill(p, "SIGTERM");
        } catch {
          /* already gone */
        }
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  rm(BROWSER_PROFILE_DIR);
  console.log(dry ? "dry run: nothing changed" : "done: tokens and the POC-only Chrome profile are gone");
  console.log(
    "\n  If you signed in with the default --browser chrome, Adobe's browser session lives in your MAIN\n" +
      "  Chrome profile, which this reset never touches. To make the next sign-in fully fresh there,\n" +
      "  clear only Adobe's sites yourself: open chrome://settings/content/all , search \"adobe\",\n" +
      "  and delete the data for adobelogin.com, adobe.com and adobeaemcloud.com.\n" +
      "  Or run `npm run adobe:login -- --browser chrome-profile` for an isolated sign-in.",
  );
}

main().catch((e) => {
  console.error(`ERROR: ${(e as Error).message}`);
  process.exit(1);
});
