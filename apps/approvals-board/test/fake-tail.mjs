// A stand-in for `wrangler tail --format json`, for the integration test only. It prints the text
// the test prepared (made-up events shaped like wrangler's), then stays open like a real tail.
//
//   node fake-tail.mjs <scenario.json>   { pidFile, steps: [{ waitMs, text }] }
//   node fake-tail.mjs --fail            prints a made-up error and exits, like a tail that cannot start
import { readFileSync, writeFileSync } from "node:fs";

const arg = process.argv[2];
if (arg === "--fail") {
  console.error("made-up failure for the test: made-up-account-marker is not signed in");
  process.exit(3);
}

const scenario = JSON.parse(readFileSync(arg, "utf8"));
writeFileSync(scenario.pidFile, String(process.pid));
for (const step of scenario.steps) {
  await new Promise((r) => setTimeout(r, step.waitMs));
  process.stdout.write(step.text);
}
setInterval(() => {}, 60_000);
