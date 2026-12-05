/**
 * Turn a recorded run into a replay fixture that ships with the repo:
 *
 *   npm run fixture -- <run-id> <name>     -> fixtures/replays/replay-<name>.jsonl
 *
 * Fixtures are public. Only mock runs are accepted (made-up data); ids are masked anyway,
 * REDACT_TERMS from .env are applied, and the file is scanned before it is written.
 * Anyone can then open the dashboard and press Replay with no Claude token and no Adobe access.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import type { RunEvent } from "../shared/events.js";
import { redactValue } from "../shared/redact.js";
import { loadConfig, RUNS_DIR } from "./config.js";
import { readEvents, REPLAYS_DIR } from "./runs/run-store.js";

const { positionals } = parseArgs({ allowPositionals: true });
const [runId, name] = positionals;
if (!runId || !name || !/^[a-z0-9-]{3,40}$/.test(name)) {
  console.error("Usage: npm run fixture -- <run-id> <name>   (name: lowercase letters, digits, dashes)");
  process.exit(1);
}
const file = join(RUNS_DIR, `${runId}.jsonl`);
if (!existsSync(file)) {
  console.error(`No run log ${file}`);
  process.exit(1);
}
const events = readEvents(file);
const started = events.find((e) => e.type === "run.started");
if (!started || started.type !== "run.started" || started.request.coworker !== "mock") {
  console.error("Only mock runs can become public fixtures (live runs carry real org data).");
  process.exit(1);
}
if (!events.some((e) => e.type === "run.finished")) {
  console.error("The run has not finished.");
  process.exit(1);
}

const fixtureId = `replay-${name}`;
const terms = loadConfig().redactTerms;
const out: RunEvent[] = events.map((e) => ({ ...redactValue(e, terms), runId: fixtureId }));
const text = out.map((e) => JSON.stringify(e)).join("\n") + "\n";

// Last check: nothing that looks like a real instance id, a token or a local path.
const findings = [
  [/[0-9A-F]{24}@AdobeOrg/g, "IMS org id"],
  [/sk-ant-[a-z]{3}/g, "Claude token"],
  [/Bearer [A-Za-z0-9._-]{20,}/g, "bearer token"],
  [/\/(Users|home)\/[a-z]/gi, "local path"],
  [/[A-Za-z]:\\\\Users/g, "Windows path"],
] as const;
const hits = findings.flatMap(([re, label]) => (text.match(re) ? [`${label} x${text.match(re)!.length}`] : []));
if (hits.length) {
  console.error(`Refusing to write the fixture: ${hits.join(", ")}`);
  process.exit(1);
}
mkdirSync(REPLAYS_DIR, { recursive: true });
const target = join(REPLAYS_DIR, `${fixtureId}.jsonl`);
writeFileSync(target, text);
console.log(`Wrote ${target} (${out.length} events). Read it before committing.`);
