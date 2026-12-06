// A stand-in for `wrangler tail --format json`, for the tests only. It prints the text the test
// prepared (made-up events shaped like wrangler's), then stays open like a real tail.
//
//   node fake-tail.mjs <scenario.json>   { pidFile, steps: [{ waitMs?, waitFile?, text? }] }
//   node fake-tail.mjs --fail            prints a made-up error and exits, like a tail that cannot start
//
// A step with waitFile waits until that file exists, so a browser test can say when the next
// call arrives; then it waits waitMs and prints text.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const arg = process.argv[2];
if (arg === "--fail") {
  console.error("made-up failure for the test: made-up-account-marker is not signed in");
  process.exit(3);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const scenario = JSON.parse(readFileSync(arg, "utf8"));
writeFileSync(scenario.pidFile, String(process.pid));
for (const step of scenario.steps) {
  if (step.waitFile) while (!existsSync(step.waitFile)) await sleep(50);
  await sleep(step.waitMs ?? 0);
  if (step.text) process.stdout.write(step.text);
}
setInterval(() => {}, 60_000);
