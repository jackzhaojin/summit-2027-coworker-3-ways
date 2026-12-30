/**
 * Shared setup for the live integration tests (npm run test:live). They call Adobe's real
 * Coworker server, so every ask_coworker call starts or continues a Coworker conversation in
 * your Adobe account. They are opt-in (COWORKER_LIVE_TESTS=1), every call is pinned to
 * COWORKER_ORG_ID, and scripted replies always refuse to change anything in Adobe.
 *
 * Needs: a Claude token (.env or ORCH_TOKEN_ENV_FILE), an Adobe sign-in (npm run adobe:login, or
 * ORCH_ADOBE_AUTH_DIR) and COWORKER_ORG_ID. Run logs land in .runs/ like any other run.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { APP_ROOT, loadConfig } from "../src/server/config.js";
import { getServer } from "../src/server/coworker/servers.js";
import { getAccessToken } from "../src/server/coworker/oauth.js";
import { McpHttpSession } from "../src/server/coworker/mcp-http.js";
import { checkRun } from "../src/shared/check.js";
import { ASK_TOOL } from "../src/shared/coworker.js";
import type { EventOf, RunEvent } from "../src/shared/events.js";

export const LIVE = process.env.COWORKER_LIVE_TESTS === "1";
/** Passed as `skip` to every live test: a reason when not opted in. */
export const skip = LIVE ? false : "live tests are opt-in: COWORKER_LIVE_TESTS=1 (they create Coworker conversations in your Adobe account)";

/** Refuses any change if Coworker reads it as consent. Every scripted live reply ends with it. */
export const NO_CHANGES = "Do not create or change anything in Adobe.";

export function pinnedOrg(): string {
  const orgId = loadConfig().orgId;
  assert.ok(orgId, "COWORKER_ORG_ID must pin the org: live tests never run unpinned");
  return orgId;
}

/** A raw MCP session with the live Coworker server (no Claude), after checking the org pin. */
export async function liveSession() {
  const orgId = pinnedOrg();
  const server = getServer("coworker");
  const { tokens } = await getAccessToken(server, { interactive: false, browser: "chrome" });
  const session = new McpHttpSession(server.mcpUrl, tokens.access_token);
  await session.initialize();
  return { session, orgId };
}

/** Run the terminal runner against live Coworker; return the run's events and exit code. */
export async function runLive(args: string[], timeoutMs = 12 * 60_000): Promise<{ code: number | null; events: RunEvent[]; output: string }> {
  pinnedOrg();
  const child = spawn(process.execPath, ["--import", "tsx", "src/server/cli.ts", "--coworker", "live", "--quiet", ...args], {
    cwd: APP_ROOT,
    env: { ...process.env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (d) => (output += String(d)));
  child.stderr.on("data", (d) => (output += String(d)));
  const timer = setTimeout(() => child.kill("SIGINT"), timeoutMs);
  const code = await new Promise<number | null>((resolve) => child.on("close", resolve));
  clearTimeout(timer);
  const file = /Run log: (\S+\.jsonl)/.exec(output)?.[1];
  assert.ok(file, `no run log in the runner's output:\n${output.slice(-1500)}`);
  const events = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l) as RunEvent);
  return { code, events, output };
}

const of = <T extends RunEvent["type"]>(events: RunEvent[], t: T) => events.filter((e) => e.type === t) as Array<EventOf<T>>;

/**
 * What every live run must show, whatever the model wrote: the rule checker is clean, Coworker
 * was really asked, every turn ran in the pinned org, episode ids stayed exact strings, every
 * reply matched Coworker's schema, and the run ended with an outcome.
 */
export function assertLiveInvariants(events: RunEvent[], orgId: string) {
  const r = checkRun(events);
  assert.equal(r.errors, 0, JSON.stringify(r.rules.flatMap((x) => x.findings.map((f) => `${x.id}: ${f.message}`))));
  assert.equal(of(events, "run.finished")[0]?.status, "completed");
  assert.ok(of(events, "outcome").length === 1, "one outcome");
  const turns = of(events, "coworker.turn");
  assert.ok(turns.length >= 1, "the agent asked live Coworker at least once");
  for (const t of turns) {
    assert.equal(t.mock, false);
    assert.equal(t.orgId, orgId, "the call carried the pinned org");
    assert.equal(t.resolvedAxes?.org_id?.value, orgId, "Coworker's gateway resolved the pinned org");
    assert.match(String(t.turn.episode_id), /^\d{10,}$/, "episode ids stay exact strings");
    if (t.turn.org_id !== undefined) assert.equal(t.turn.org_id, orgId, "the reply says it ran in the pinned org");
  }
  const returned = new Set(turns.map((t) => t.turn.episode_id));
  for (const c of of(events, "tool.call").filter((c) => c.tool === ASK_TOOL)) {
    const sent = (c.input as { episode_id?: unknown }).episode_id;
    const ran = of(events, "tool.result").some((x) => x.callId === c.callId && !x.denied);
    if (ran && sent !== undefined && sent !== null) assert.ok(returned.has(String(sent)), `continued episode ${String(sent).length} digits long was one Coworker returned`);
  }
  assert.equal(of(events, "log").filter((l) => /did not match/.test(l.message)).length, 0, "every reply matched Coworker's output schema");
  return { turns, of: <T extends RunEvent["type"]>(t: T) => of(events, t) };
}
