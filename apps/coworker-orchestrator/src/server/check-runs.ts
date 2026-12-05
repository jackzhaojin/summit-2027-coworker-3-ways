/**
 * Check run logs against the run rules (src/shared/check.ts):
 *
 *   npm run check:runs                    every log in .runs/ and fixtures/replays/
 *   npm run check:runs -- path/to/x.jsonl one or more files
 *   npm run check:runs -- --verbose       list every finding
 *
 * Exits 1 when any log has an error. Warnings (a run stopped early, a step left open) are listed.
 */
import { parseArgs } from "node:util";
import { checkRun } from "../shared/check.js";
import { listStoredRuns, readEvents } from "./runs/run-store.js";

const { values: args, positionals } = parseArgs({ allowPositionals: true, options: { verbose: { type: "boolean", default: false } } });
const files = positionals.length ? positionals : listStoredRuns().map((s) => s.file);
let bad = 0;
for (const file of files.sort()) {
  const events = readEvents(file);
  const r = checkRun(events);
  const name = file.split(/[\\/]/).slice(-2).join("/");
  const status = events.find((e) => e.type === "run.finished");
  const label = r.errors ? "FAIL" : r.warnings ? "warn" : "ok  ";
  console.log(`${label} ${name.padEnd(58)} ${String(events.length).padStart(3)} events  ${status && status.type === "run.finished" ? status.status : "unfinished"}  errors ${r.errors}, warnings ${r.warnings}`);
  if (r.errors || args.verbose) {
    for (const rule of r.rules) for (const f of rule.findings) console.log(`       ${f.level} [${rule.id}]${f.seq !== undefined ? ` #${f.seq}` : ""} ${f.message}`);
  }
  if (r.errors) bad++;
}
console.log(`\n${files.length} log(s), ${bad} with errors`);
process.exitCode = bad ? 1 : 0;
