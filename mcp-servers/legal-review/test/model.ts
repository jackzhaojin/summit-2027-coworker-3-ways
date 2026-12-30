// The agent with a real free model on OpenRouter: every policy's bad and good example, plus one
// longer email. Opt-in, because each review spends 2 to 4 of the key's free daily requests.
//
//   npm run test:model                 one bad example, one good one and the email (about 7 requests)
//   npm run test:model -- --all        every policy's examples (about 40 requests)
//
// The key is read from OPENROUTER_API_KEY or .dev.vars and is never printed.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { POLICIES } from "../src/policies";
import { review, type Review } from "../src/review";

const PKG = join(fileURLToPath(import.meta.url), "..", "..");
const vars = join(PKG, ".dev.vars");
const fromFile = existsSync(vars) ? /^OPENROUTER_API_KEY\s*=\s*"?([^"\r\n]+)"?/m.exec(readFileSync(vars, "utf8"))?.[1]?.trim() : undefined;
const apiKey = process.env.OPENROUTER_API_KEY || fromFile;
if (!apiKey) {
  console.error("No OpenRouter key. Put OPENROUTER_API_KEY in mcp-servers/legal-review/.dev.vars (gitignored) yourself, then run this again.");
  process.exit(1);
}

const list = process.argv.includes("--all") ? POLICIES.policies : POLICIES.policies.slice(0, 1);
const cases = [
  ...list.flatMap((p) => [
    { name: `${p.id} breaks`, copy: p.examples.breaks, bad: true },
    { name: `${p.id} follows`, copy: p.examples.follows, bad: false },
  ]),
  { name: "a launch email that breaks several", copy: `Subject: ${POLICIES.policies.map((p) => p.examples.breaks).slice(0, 4).join(" ")}`, bad: true },
];

let failed = 0;
for (const c of cases) {
  const r: Review = await review({ copy: c.copy, contentType: "email", markets: ["US"] }, { apiKey, models: process.env.OPENROUTER_MODELS });
  // Hard requirements: the agent answered, it read a policy, and bad copy is never cleared. A good
  // example that gets a finding is a judgement call by the model, so it is shown and not failed.
  const ok = r.reviewer.kind === "agent" && r.reviewer.policiesRead.length > 0 && !(c.bad && r.decision === "cleared");
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${c.name}: ${r.decision}; ${r.findings.map((f) => `${f.policyId}(${f.foundBy})`).join(" ") || "no findings"}; ${r.reviewer.model ?? "no model"}, ${r.reviewer.modelCalls} calls, read ${r.reviewer.policiesRead.join(" ") || "nothing"}, ${(r.reviewer.ms / 1000).toFixed(1)} s${r.reviewer.note ? `; ${r.reviewer.note}` : ""}`);
  if (!c.bad && r.decision !== "cleared") console.log(`      note: the good example got: ${r.findings.map((f) => `${f.policyId} "${f.quote}" ${f.problem}`).join(" | ")}`);
}
console.log(`\n${cases.length - failed} of ${cases.length} passed`);
process.exit(failed ? 1 : 0);
