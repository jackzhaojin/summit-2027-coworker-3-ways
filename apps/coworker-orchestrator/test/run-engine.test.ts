/**
 * The start of a live run, against a stand-in for Adobe's server on this machine: what the
 * server offers decides whether the run may start. Nothing here reaches Adobe or Claude: every
 * request but the stand-in's is refused, and the runs end before the Agent SDK starts.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AppConfig } from "../src/server/config.js";
import type { RunRequest } from "../src/shared/events.js";
import { makeCtx, tempDir } from "./helpers.js";

const auth = tempDir();
process.env.ORCH_ADOBE_AUTH_DIR = auth;
const { runAgent } = await import("../src/server/engine/run-engine.js");
const { SERVERS } = await import("../src/server/coworker/servers.js");
const { APP_ROOT } = await import("../src/server/config.js");

let offered: string[] = [];
const called: string[] = [];
let server: Server;
const realUrl = SERVERS.coworker!.mcpUrl;
const realFetch = globalThis.fetch;

before(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += String(d)));
    req.on("end", () => {
      const m = JSON.parse(body) as { id?: number; method: string };
      called.push(m.method);
      if (m.id === undefined) return void res.writeHead(202).end();
      const result = m.method === "initialize" ? { protocolVersion: "2025-06-18", serverInfo: { name: "stand-in" }, capabilities: { tools: {} } } : { tools: offered.map((name) => ({ name, annotations: { readOnlyHint: true } })) };
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: m.id, result }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  SERVERS.coworker!.mcpUrl = url;
  globalThis.fetch = (input, init) => {
    assert.equal(String(input), url, "only the stand-in is ever called");
    return realFetch(input, init);
  };
  mkdirSync(join(auth, "coworker"), { recursive: true });
  writeFileSync(join(auth, "coworker", "tokens.json"), JSON.stringify({ access_token: "made-up-test-token" }));
});
after(() => {
  SERVERS.coworker!.mcpUrl = realUrl;
  globalThis.fetch = realFetch;
  server.close();
});

const config: AppConfig = { values: {}, oauthToken: "made-up-claude-token", coworkerMode: "live", orgId: "ORG-A", aem: false, port: 4280, host: "127.0.0.1", redactTerms: [], mockLatency: 1, allowedHosts: [] };

for (const actions of ["off", "ask", "allow"] as const) {
  test(`a live server that offers only the old ask tool stops the run before it starts (${actions})`, async () => {
    offered = ["core_list_orgs", "ask_aep_agent", "get_suspend_resolution"];
    called.length = 0;
    const t = makeCtx();
    const request: RunRequest = { goal: "g", trigger: { kind: "manual" }, coworker: "live", coworkerActions: actions };
    assert.equal(await runAgent({ request, config, ctx: t.ctx, abort: t.abort }), "failed");
    const end = t.of("run.finished")[0]!;
    assert.match(end.error ?? "", /does not offer ask_coworker.*offers ask_aep_agent, the old name/s);
    assert.equal(t.of("policy.tools").length, 0, "no tool policy was built for it");
    assert.equal(t.of("sdk.init").length, 0, "Claude was not started");
    assert.ok(called.includes("tools/list") && !called.includes("tools/call"), "nothing was asked");
  });
}

test("the terminal runner: --allow takes the new name, and the old one as an alias; anything else is refused", () => {
  // No Claude token is set, so each run stops at the credential check, before Adobe is contacted.
  const empty = join(tempDir(), ".env");
  writeFileSync(empty, "");
  const env = { ...process.env, ORCH_ENV_FILE: empty, ORCH_TOKEN_ENV_FILE: "", ORCH_RUNS_DIR: tempDir(), ORCH_ADOBE_AUTH_DIR: tempDir() };
  const cli = (...args: string[]) => {
    const r = spawnSync(process.execPath, ["--import", "tsx", "src/server/cli.ts", "--goal", "g", "--coworker", "live", ...args], { cwd: APP_ROOT, env, encoding: "utf8" });
    return `${r.stdout}${r.stderr}`;
  };
  assert.match(cli(), /coworker live, ask_coworker off/);
  for (const name of ["ask_coworker", "ask_aep_agent"]) {
    const out = cli("--allow", name);
    assert.match(out, /coworker live, ask_coworker allow/);
    assert.match(out, /CLAUDE_CODE_OAUTH_TOKEN is not set/);
  }
  assert.match(cli("--allow", "get_suspend_resolution"), /only ask_coworker can be allowed for a run/);
});
