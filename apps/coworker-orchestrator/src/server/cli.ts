/**
 * Run one work item from the terminal, with the same engine and run log as the dashboard.
 *
 *   npm run agent -- --list
 *   npm run agent -- --sample campaign-brief                 # mock Coworker by default
 *   npm run agent -- --goal "..." --context "..."
 *   npm run agent -- --sample org-readiness --coworker live   # read-only: ask_aep_agent off
 *   npm run agent -- --sample org-readiness --coworker live --allow ask_aep_agent
 *   npm run agent -- --sample org-readiness --coworker live --actions ask
 *
 * Questions and approvals are asked in the terminal when it is interactive; otherwise
 * questions go unanswered and approvals are denied. For scripted runs (tests, recordings):
 * --answer "text" (repeatable, used in order) answers questions, --approve approves calls. The run log lands in .runs/, so the
 * dashboard lists the run too.
 */
import "./quiet-warnings.js";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import type { CoworkerActions, RunEvent, RunRequest } from "../shared/events.js";
import { describeClaudeToken, loadConfig } from "./config.js";
import { RunContext, type PeopleGate } from "./engine/context.js";
import { runAgent } from "./engine/run-engine.js";
import { newRunId, RunLog } from "./runs/run-store.js";
import { defaultActions, listSamples } from "./triggers.js";

const { values: args } = parseArgs({
  options: {
    list: { type: "boolean", default: false },
    sample: { type: "string" },
    goal: { type: "string" },
    context: { type: "string" },
    coworker: { type: "string" },
    actions: { type: "string" },
    allow: { type: "string", default: "" },
    model: { type: "string" },
    "max-turns": { type: "string" },
    quiet: { type: "boolean", default: false },
    answer: { type: "string", multiple: true, default: [] },
    approve: { type: "boolean", default: false },
  },
});

const tty = process.stdout.isTTY;
const c = (code: string) => (s: string) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const dim = c("2"), bold = c("1"), orange = c("38;5;173"), blue = c("38;5;69"), green = c("38;5;71"), red = c("31"), yellow = c("33");
const short = (s: string, n = 220) => (s.length > n ? `${s.slice(0, n).replace(/\s+/g, " ")}...` : s.replace(/\s+/g, " "));
const secs = (ms?: number) => (ms === undefined ? "" : `${(ms / 1000).toFixed(1)}s`);

function print(e: RunEvent, quiet: boolean) {
  switch (e.type) {
    case "run.started":
      console.log(`\n${bold("Work item:")} ${e.request.goal}`);
      console.log(dim(`  coworker ${e.request.coworker}, ask_aep_agent ${e.request.coworkerActions}, run ${e.runId}`));
      break;
    case "sdk.init":
      console.log(dim(`  model ${e.model}, Claude Code ${e.claudeCodeVersion ?? "?"}, MCP ${e.mcpServers.map((s) => `${s.name}:${s.status}`).join(" ")}`));
      break;
    case "policy.tools":
      if (!quiet) console.log(dim(`  policy ${e.server}: ${e.tools.map((t) => `${t.name}=${t.decision}`).join(", ")}`));
      break;
    case "plan.set":
      console.log(`\n${orange(bold("Plan"))}  ${e.goal}`);
      e.steps.forEach((s, i) => console.log(`  ${i + 1}. [${s.owner}] ${s.title}  ${dim(s.why ?? "")}`));
      break;
    case "step.update":
      if (e.status === "in_progress") {
        console.log(`\n${orange(">")} ${bold(e.stepId)} ${e.doing ?? ""}`);
        if (e.coworkerUse) console.log(`  ${blue("Coworker:")} ${e.coworkerUse}`);
      } else console.log(`  ${e.status === "done" ? green("done") : yellow(e.status)} ${e.result ?? ""}`);
      break;
    case "agent.text":
      if (!quiet) console.log(`  ${orange("Claude:")} ${short(e.text, 400)}`);
      break;
    case "tool.call":
      if (e.category !== "story") console.log(`  ${blue("->")} ${e.server}.${e.tool} ${dim(short(JSON.stringify(e.input ?? {}), 200))}`);
      break;
    case "coworker.turn": {
      const t = e.turn;
      console.log(`  ${blue("<- Coworker")} ${t.status} ${secs(e.durationMs)} ${dim(`episode ${t.episode_id ?? "?"}${e.mock ? " (mock)" : ""}`)}`);
      for (const n of e.notes) console.log(dim(`     ${n}`));
      console.log(`     ${short(e.answer, quiet ? 200 : 600)}`);
      break;
    }
    case "tool.result":
      if (!e.ok && !e.denied) console.log(`  ${red("tool error")} ${short(e.text, 300)}`);
      break;
    case "memory.add":
      console.log(`  ${green("+ learned")} ${dim(`(${e.kind}, from ${e.source})`)} ${e.fact}`);
      break;
    case "permission.decision":
      if (e.decision === "deny" || e.by !== "policy") console.log(`  ${e.decision === "deny" ? red("denied") : green("allowed")} ${e.tool} ${dim(`by ${e.by}${e.note ? `: ${e.note}` : ""}`)}`);
      break;
    case "human.response":
      console.log(`  ${green("person:")} ${e.answer || dim(`(no answer: ${e.by})`)}`);
      break;
    case "outcome":
      console.log(`\n${bold(green(`Outcome: ${e.status}`))}  ${e.summary}\n`);
      console.log(e.deliverable);
      if (e.nextActions.length) console.log(`\n${bold("Next actions")}\n${e.nextActions.map((a) => `  - ${a}`).join("\n")}`);
      if (e.openQuestions.length) console.log(`\n${bold("Open questions")}\n${e.openQuestions.map((a) => `  - ${a}`).join("\n")}`);
      break;
    case "run.finished":
      console.log(
        `\n${e.ok ? green("Run completed") : red(`Run ${e.status}`)}: ${secs(e.durationMs)}, ${e.turns ?? "?"} turns, $${e.costUsd?.toFixed(4) ?? "?"} notional${e.error ? `\n  ${red(e.error)}` : ""}`,
      );
      break;
    case "log":
      if (e.level !== "info" || !quiet) console.log(`  ${e.level === "error" ? red(e.level) : e.level === "warn" ? yellow(e.level) : dim(e.level)} ${e.message}`);
      break;
    default:
      break;
  }
}

function terminalGate(scripted: string[], autoApprove: boolean): PeopleGate {
  const interactive = process.stdin.isTTY && process.stdout.isTTY;
  return {
    async ask(req) {
      console.log(`\n${bold(yellow("The agent needs a person:"))}\n${req.question}\n`);
      const next = scripted.shift();
      if (next !== undefined) {
        console.log(`${green("scripted answer> ")}${next}`);
        return { answer: next, by: "cli" };
      }
      if (!interactive) {
        console.log(dim("  (not an interactive terminal: no answer)"));
        return { answer: "", by: "timeout" };
      }
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const answer = (await rl.question(`${green("your answer> ")}`)).trim();
      rl.close();
      return { answer, by: "cli" };
    },
    async approve(req) {
      console.log(`\n${bold(yellow("Approve this Coworker call?"))} ${req.tool}\n${dim(JSON.stringify(req.input, null, 2))}`);
      if (autoApprove) {
        console.log(green("  approved (--approve)"));
        return { decision: "allow", note: "approved with --approve", by: "human" };
      }
      if (!interactive) {
        console.log(dim("  (not an interactive terminal: denied)"));
        return { decision: "deny", note: "no person at the terminal", by: "timeout" };
      }
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const a = (await rl.question(`${green("approve? [y/N] ")}`)).trim().toLowerCase();
      rl.close();
      return a === "y" || a === "yes" ? { decision: "allow", by: "human" } : { decision: "deny", note: "declined at the terminal", by: "human" };
    },
  };
}

async function main() {
  const samples = listSamples();
  if (args.list) {
    for (const s of samples) console.log(`${s.name.padEnd(24)} ${s.goal}`);
    return;
  }
  const config = loadConfig();
  const sample = args.sample ? samples.find((s) => s.name === args.sample) : undefined;
  if (args.sample && !sample) throw new Error(`No sample "${args.sample}". Try --list.`);
  const goal = args.goal ?? sample?.goal;
  if (!goal) throw new Error("Pass --sample <name> or --goal \"...\" (see --list).");
  const coworker = args.coworker === "live" ? "live" : args.coworker === "mock" ? "mock" : config.coworkerMode;
  const allowList = args.allow.split(",").map((s) => s.trim()).filter(Boolean);
  for (const t of allowList) if (t !== "ask_aep_agent") throw new Error(`--allow ${t}: only ask_aep_agent can be allowed for a run`);
  const actions: CoworkerActions =
    (["off", "ask", "allow"] as const).find((a) => a === args.actions) ?? (allowList.includes("ask_aep_agent") ? "allow" : defaultActions(coworker, "cli"));

  const request: RunRequest = {
    goal,
    context: args.context ?? sample?.context,
    trigger: sample ? { ...sample.trigger, kind: "cli", source: `cli:${sample.name}` } : { kind: "cli", source: "cli" },
    coworker,
    coworkerActions: actions,
    model: args.model,
    maxTurns: args["max-turns"] ? Number(args["max-turns"]) : undefined,
  };
  console.log(dim(`Claude credential: CLAUDE_CODE_OAUTH_TOKEN (${describeClaudeToken(config.oauthToken)})`));

  const runId = newRunId();
  const log = new RunLog(runId);
  log.subscribe((e) => print(e, args.quiet));
  const abort = new AbortController();
  process.on("SIGINT", () => {
    console.log(red("\nStopping..."));
    abort.abort();
  });
  const ctx = new RunContext(runId, (b) => log.append(b), terminalGate([...(args.answer ?? [])], args.approve), abort.signal);
  const status = await runAgent({ request, config, ctx, abort });
  console.log(dim(`Run log: ${log.file}`));
  process.exitCode = status === "completed" ? 0 : 1;
}

main().catch((e) => {
  console.error(`\nERROR: ${(e as Error).message}`);
  process.exit(1);
});
