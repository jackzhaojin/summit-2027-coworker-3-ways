// Integration tests: the real server, driven by real MCP clients over real transports, with a
// scripted stand-in for the model (test/fake-model.ts) so every way a model can behave is covered.
//
//   npm test                  starts the Worker locally with `wrangler dev` (Cloudflare's own runtime)
//   npm run test:deployed     checks the deployed Worker; it spends at most one model review
//   npm run test:model        asks a real free model on OpenRouter (test/model.ts); needs a key
//
// Expected values are computed from data/policies.json, and no check names a policy, so an edit to
// the policies never blocks a deploy.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client as ClientV2, StreamableHTTPClientTransport as HttpV2 } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { Client as ClientV1 } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport as HttpV1 } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import raw from "../data/policies.json" with { type: "json" };
import { SCENARIOS, startFakeModel, type Seen } from "./fake-model";

const PKG = join(dirname(fileURLToPath(import.meta.url)), "..");
const DEPLOYED = process.argv.includes("--deployed");
const DEPLOYED_BASE = process.env.LEGAL_MCP_BASE ?? "https://legal-mcp.jackzhaojin.com";
const INSPECTOR = "@modelcontextprotocol/inspector@2.18.0";
const CONFORMANCE = "@modelcontextprotocol/conformance@0.1.16";
const WIN = process.platform === "win32";
const TOOL_NAMES = ["list_legal_policies", "review_marketing_copy"];

// ---------------------------------------------------------------------------------------------
// A tiny runner: every check prints PASS or FAIL with what it saw; the exit code says if all passed.

const results: { name: string; ok: boolean; detail: string }[] = [];
async function check(name: string, fn: () => Promise<string | void>) {
  const started = Date.now();
  try {
    const detail = (await fn()) ?? "";
    results.push({ name, ok: true, detail });
    console.log(`PASS  ${name}${detail ? `: ${detail}` : ""} (${Date.now() - started} ms)`);
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    results.push({ name, ok: false, detail });
    console.log(`FAIL  ${name}: ${detail}`);
  }
}
function expect(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}
function same(actual: unknown, expected: unknown, what: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  expect(a === e, `${what}: expected ${e}, got ${a}`);
}

// ---------------------------------------------------------------------------------------------
// Expected values, computed from the data file itself.

const policies = raw.policies;
type Policy = (typeof policies)[number];
/** The words of a policy's bad example that its own patterns catch. */
function caught(p: Policy): string {
  for (const pattern of p.patterns) {
    const m = new RegExp(pattern, "im").exec(p.examples.breaks);
    if (m) return m[0].trim();
  }
  throw new Error(`${p.id}: its own patterns miss its "breaks" example`);
}
const decisionFor = (list: Policy[]) => (list.some((p) => p.severity === "counsel") ? "needs_counsel" : list.length ? "changes_needed" : "cleared");
const rulesHit = (copy: string) => policies.filter((p) => p.patterns.some((x) => new RegExp(x, "im").test(copy)));
/** The policy the stand-in model talks about, and copy that breaks it. */
const SUBJECT = policies.find((p) => p.severity === "blocker") ?? policies[0]!;
const QUOTE = caught(SUBJECT);
const BAD = SUBJECT.examples.breaks;
const GOOD = SUBJECT.examples.follows;

// ---------------------------------------------------------------------------------------------
// The server under test.

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolve(port));
    });
  });
}

function stopTree(child: ChildProcess) {
  if (!child.pid || child.exitCode !== null) return;
  if (WIN) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
  else {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
  }
}

/** The model the deployed configuration asks first. */
const FIRST_MODEL = /"OPENROUTER_MODELS":\s*"([^",]+)/.exec(readFileSync(join(PKG, "wrangler.jsonc"), "utf8"))![1]!;

/** wrangler.jsonc as deployed, with the stand-in model's address, a test key and the given cap. */
function testConfig(name: string, modelUrl: string, limit: number): string {
  const text = readFileSync(join(PKG, "wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, "");
  const config = JSON.parse(text) as Record<string, unknown> & { vars: Record<string, string>; ratelimits: { simple: { limit: number } }[] };
  config.$schema = undefined;
  config.main = join(PKG, "src", "worker.ts");
  config.vars = { ...config.vars, OPENROUTER_BASE_URL: modelUrl, OPENROUTER_API_KEY: "test-key", AGENT_BUDGET_MS: "4000" };
  config.ratelimits[0]!.simple.limit = limit;
  const dir = join(PKG, ".wrangler", "test", name);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "wrangler.json");
  writeFileSync(file, JSON.stringify(config, null, 2));
  return file;
}

async function startLocal(name: string, modelUrl: string, limit: number): Promise<{ base: string; stop: () => void }> {
  const port = await freePort();
  const wrangler = join(PKG, "node_modules", "wrangler", "bin", "wrangler.js");
  const child = spawn(process.execPath, [wrangler, "dev", "--config", testConfig(name, modelUrl, limit), "--port", String(port), "--inspector-port", String(await freePort()), "--ip", "127.0.0.1", "--log-level", "warn"], {
    cwd: PKG,
    detached: !WIN,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
  });
  let output = "";
  child.stdout?.on("data", (d) => (output += d));
  child.stderr?.on("data", (d) => (output += d));
  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`wrangler dev exited early:\n${output}`);
    try {
      if ((await fetch(`${base}/health`)).ok) return { base, stop: () => stopTree(child) };
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  stopTree(child);
  throw new Error(`wrangler dev did not answer on ${base} within 90 s:\n${output}`);
}

// ---------------------------------------------------------------------------------------------
// Helpers for the MCP clients.

type ToolResult = { content?: { type: string; text?: string }[]; structuredContent?: Record<string, unknown>; isError?: boolean };
interface McpClient {
  listTools(): Promise<{ tools: { name: string; annotations?: Record<string, unknown>; outputSchema?: unknown }[] }>;
  callTool(req: { name: string; arguments?: Record<string, unknown> }): Promise<unknown>;
  close(): Promise<void>;
}
interface ReviewOut {
  decision: string;
  summary: string;
  findings: { policyId: string; severity: string; quote: string | null; foundBy: string }[];
  revisedCopy: string | null;
  reviewer: { kind: string; model: string | null; modelCalls: number; policiesRead: string[]; note: string | null; ms: number };
}
async function call(client: McpClient, name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
  return (await client.callTool({ name, arguments: args })) as ToolResult;
}
async function reviewCopy(client: McpClient, copy: string, scenario?: string): Promise<ReviewOut> {
  const r = await call(client, "review_marketing_copy", { copy: scenario ? `${copy} [[scenario:${scenario}]]` : copy, contentType: "email", markets: ["US"] });
  expect(!r.isError, `tool error: ${r.content?.[0]?.text?.slice(0, 300)}`);
  same(JSON.parse(r.content?.[0]?.text ?? "null"), r.structuredContent, "text and structured content");
  return r.structuredContent as unknown as ReviewOut;
}
/** Every finding must stand on the data: a policy that exists, with that policy's own severity. */
function grounded(r: ReviewOut, copy: string) {
  for (const f of r.findings) {
    const p = policies.find((x) => x.id === f.policyId);
    expect(p, `${f.policyId} is not a policy`);
    same(f.severity, p.severity, `${f.policyId} severity`);
    if (f.quote) expect(copy.toLowerCase().includes(f.quote.toLowerCase()), `the quote "${f.quote}" is not in the copy`);
  }
  same(r.decision, decisionFor(r.findings.map((f) => policies.find((p) => p.id === f.policyId)!)), "decision");
}

// ---------------------------------------------------------------------------------------------
// Checks.

async function dataChecks() {
  await check("data: every policy catches its own bad example, and no rule flags a good one", async () => {
    for (const p of policies) {
      caught(p);
      const wrong = rulesHit(p.examples.follows);
      expect(!wrong.length, `${p.id}'s "follows" example trips ${wrong.map((x) => x.id).join(", ")}`);
    }
    return `${policies.length} policies`;
  });
}

async function clientChecks(label: string, client: McpClient) {
  await check(`${label}: tools/list has the two tools, both read-only, with output schemas`, async () => {
    const { tools } = await client.listTools();
    same(tools.map((t) => t.name).sort(), TOOL_NAMES, "tools");
    for (const t of tools) expect(t.annotations?.readOnlyHint === true && t.outputSchema, `${t.name}: annotations or output schema`);
  });
  await check(`${label}: list_legal_policies returns the policies in the data file`, async () => {
    const r = await call(client, "list_legal_policies");
    const got = (r.structuredContent as { policies: { id: string; text: string }[] }).policies;
    same(got.map((p) => [p.id, p.text]), policies.map((p) => [p.id, p.text]), "policies");
  });
  if (DEPLOYED) return;
  await check(`${label}: a review runs the agent, which reads a policy and files a grounded finding`, async () => {
    const r = await reviewCopy(client, BAD, "normal");
    same([r.reviewer.kind, r.reviewer.modelCalls, r.reviewer.policiesRead, r.reviewer.note], ["agent", 2, [SUBJECT.id], null], "reviewer");
    expect(r.findings.some((f) => f.policyId === SUBJECT.id && f.foundBy === "agent" && f.quote === QUOTE), "the agent's finding is missing");
    grounded(r, BAD);
    return `${r.decision}, ${r.findings.length} finding(s)`;
  });
}

async function agentChecks(client: McpClient, seen: Seen[]) {
  await check("agent: the first call must read policies, their text goes back to the model, and the key is sent", async () => {
    seen.length = 0;
    await reviewCopy(client, BAD, "normal");
    same(seen.map((s) => s.call), [1, 2], "calls");
    same(seen[0]!.toolChoice, { type: "function", function: { name: "read_policies" } }, "first tool choice");
    expect(seen[1]!.toolMessages[0]?.includes(SUBJECT.text), "the policy text did not reach the model");
    expect(seen.every((s) => s.auth === "Bearer test-key" && s.model === FIRST_MODEL), "key or model");
  });
  await check("agent: an invented policy and an invented quote are dropped, and the rule check still catches the copy", async () => {
    const r = await reviewCopy(client, BAD, "invented");
    grounded(r, BAD);
    same(r.reviewer.kind, "agent", "reviewer");
    expect(r.findings.length > 0 && r.findings.every((f) => f.foundBy === "rule"), "only rule findings should be left");
  });
  await check("agent: a model that calls bad copy clean does not clear it", async () => {
    const r = await reviewCopy(client, BAD, "allclear");
    expect(r.decision !== "cleared", "bad copy was cleared");
    grounded(r, BAD);
  });
  await check("agent: a date or number the rewrite makes up is marked, a blank it left is not", async () => {
    const r = await reviewCopy(client, BAD, "madeup");
    same(r.revisedCopy, `${QUOTE} Ends [confirm: July 31], [confirm: 45%] off, [end date], over [confirm: 7,300] members.`, "rewrite");
  });
  await check("agent: clean copy with no findings is cleared, with no rewrite", async () => {
    const r = await reviewCopy(client, GOOD, "allclear");
    same([r.decision, r.findings, r.revisedCopy], ["cleared", [], null], "review");
  });
  await check("agent: a model that chats first, or files broken JSON, gets another turn", async () => {
    for (const s of ["chatty", "garbled"]) {
      const r = await reviewCopy(client, BAD, s);
      same([r.reviewer.kind, r.reviewer.modelCalls], ["agent", 3], s);
    }
  });
  for (const s of ["never", "limited", "empty", "slow"]) {
    await check(`agent: when the model fails (${s}), the rule check answers and says so`, async () => {
      const r = await reviewCopy(client, BAD, s);
      same([r.reviewer.kind, r.reviewer.model], ["rules_only", null], "reviewer");
      expect(r.reviewer.note?.includes("only the fixed rule check ran"), `note: ${r.reviewer.note}`);
      expect(r.reviewer.ms < 10_000, `took ${r.reviewer.ms} ms`);
      same(r.findings.map((f) => f.policyId).sort(), rulesHit(BAD).map((p) => p.id).sort(), "findings");
      grounded(r, BAD);
      return r.reviewer.note ?? "";
    });
  }
  await check("agent: every severity in the data leads to its decision, through the rule check", async () => {
    for (const p of policies) grounded(await reviewCopy(client, p.examples.breaks, "allclear"), p.examples.breaks);
    return `${policies.length} bad examples`;
  });
  await check("input: copy over the limit, an unknown type and an unknown market are refused", async () => {
    const bad = [{ copy: "a".repeat(4001), contentType: "email" }, { copy: BAD, contentType: "billboard" }, { copy: BAD, contentType: "email", markets: ["FR"] }, { contentType: "email" }];
    for (const args of bad) {
      const refused = await call(client, "review_marketing_copy", args).then((r) => r.isError === true, () => true);
      expect(refused, `accepted ${JSON.stringify(args).slice(0, 80)}`);
    }
  });
}

async function httpChecks(base: string) {
  const mcp = `${base}/mcp`;
  const post = (headers: Record<string, string>, body: string) => fetch(mcp, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body });
  const init = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "raw", version: "1" } } });
  await check("http: / and /health describe the server and whether the agent has a key", async () => {
    const root = (await (await fetch(`${base}/`)).json()) as { tools: string[]; data: { policies: number } };
    same([[...root.tools].sort(), root.data.policies], [TOOL_NAMES, policies.length], "root");
    const health = (await (await fetch(`${base}/health`)).json()) as { ok: boolean; agent: string };
    expect(health.ok, "health");
    if (!DEPLOYED) same(health.agent, "ready", "agent");
    return `agent: ${health.agent}`;
  });
  await check("http: a 2025-era initialize negotiates 2025-11-25, as Coworker's client does", async () => {
    const r = await post({ "user-agent": "CXCoworker/1.0" }, init);
    same(r.status, 200, "status");
    expect((await r.text()).includes('"protocolVersion":"2025-11-25"'), "protocol version");
  });
  await check("http: a browser page from another origin gets 403, a body that is not JSON is refused, an unknown path is 404", async () => {
    same((await post({ origin: "https://example.com" }, init)).status, 403, "foreign origin");
    const broken = await post({}, "{nope");
    expect(broken.status >= 400 && broken.status < 500, `broken body: ${broken.status}`);
    same((await fetch(`${base}/nope`)).status, 404, "unknown path");
  });
}

function inspector(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const r = spawnSync(WIN ? "npx.cmd" : "npx", ["-y", INSPECTOR, "--cli", ...args], { encoding: "utf8", shell: WIN, timeout: 180_000 });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

async function inspectorChecks(mcp: string) {
  await check(`inspector CLI (${INSPECTOR}): tools/list`, async () => {
    const r = inspector([mcp, "--transport", "http", "--method", "tools/list"]);
    expect(r.status === 0, `exit ${r.status}: ${r.stderr.slice(-400)}`);
    same((JSON.parse(r.stdout) as { tools: { name: string }[] }).tools.map((t) => t.name).sort(), TOOL_NAMES, "tools");
  });
}

/** Conformance scenarios that call the suite's own fixtures (tools such as test_simple_text, and
 *  resources, prompts, logging, completion, sampling, elicitation), which this two-tool server does
 *  not have. */
const NEEDS_FIXTURES = [
  "logging-set-level",
  "completion-complete",
  "tools-call-simple-text",
  "tools-call-image",
  "tools-call-audio",
  "tools-call-embedded-resource",
  "tools-call-mixed-content",
  "tools-call-with-logging",
  "tools-call-error",
  "tools-call-with-progress",
  "tools-call-sampling",
  "tools-call-elicitation",
  "elicitation-sep1034-defaults",
  "elicitation-sep1330-enums",
  "resources-list",
  "resources-read-text",
  "resources-read-binary",
  "resources-templates-read",
  "resources-subscribe",
  "resources-unsubscribe",
  "prompts-list",
  "prompts-get-simple",
  "prompts-get-with-args",
  "prompts-get-embedded-resource",
  "prompts-get-with-image",
];
/** Scenarios that cannot run against this server as it is deployed and run here:
 *  - server-sse-multiple-streams needs a session id, and the server is stateless by design, so the
 *    suite only warns and runs no check (it still counts as a failure);
 *  - dns-rebinding-protection needs a localhost URL, so it cannot run against the deployed server,
 *    and under `wrangler dev` the Worker is handed the route's hostname in Host. The Origin rule it
 *    covers is checked in the http checks above. */
const CANNOT_RUN_HERE = ["server-sse-multiple-streams", "dns-rebinding-protection"];

async function conformanceChecks(mcp: string) {
  await check(`conformance suite (${CONFORMANCE}): every scenario that applies passes`, async () => {
    const expected = [...NEEDS_FIXTURES, ...CANNOT_RUN_HERE];
    const dir = mkdtempSync(join(tmpdir(), "mcp-conformance-"));
    try {
      // The suite exits 0 only when exactly the listed scenarios fail: a new failure fails this
      // check, and so does a listed scenario that starts to pass.
      const baseline = join(dir, "expected-failures.yml");
      writeFileSync(baseline, `server:\n${expected.map((s) => `  - ${s}\n`).join("")}`);
      const r = spawnSync(WIN ? "npx.cmd" : "npx", ["-y", CONFORMANCE, "server", "--url", mcp, "--expected-failures", baseline], {
        cwd: dir,
        encoding: "utf8",
        shell: WIN,
        timeout: 300_000,
      });
      const out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`.replace(/\x1b\[[0-9;]*m/g, "");
      expect(r.status === 0, `exit ${r.status}:\n${out.split("=== SUMMARY ===")[1] ?? out.slice(-2000)}`);
      const passed = [...out.matchAll(/\u2713 ([\w-]+): ([1-9]\d*) passed/g)].map((m) => m[1]);
      return `passed ${passed.join(", ")}; ${expected.length} expected failures (fixtures this server does not have, no sessions, or localhost only)`;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

// ---------------------------------------------------------------------------------------------

async function main() {
  console.log(DEPLOYED ? `Testing the deployed server at ${DEPLOYED_BASE}` : "Testing a local Worker under wrangler dev, with a stand-in model");
  const stops: (() => void)[] = [];
  try {
    await dataChecks();
    const fake = DEPLOYED ? undefined : await startFakeModel({ policyId: SUBJECT.id, quote: QUOTE });
    if (fake) stops.push(fake.stop);
    const local = fake ? await startLocal("open", fake.url, 10_000) : undefined;
    if (local) stops.push(local.stop);
    const base = local?.base ?? DEPLOYED_BASE;
    const mcp = `${base}/mcp`;
    await httpChecks(base);

    const v1 = new ClientV1({ name: "integration-test-v1", version: "1.0.0" });
    await v1.connect(new HttpV1(new URL(mcp)));
    await clientChecks("sdk 1.x client", v1 as unknown as McpClient);
    if (fake) await agentChecks(v1 as unknown as McpClient, fake.seen);
    else {
      await check("deployed: one real review of copy that breaks a policy is grounded and not cleared", async () => {
        const r = await reviewCopy(v1 as unknown as McpClient, BAD);
        grounded(r, BAD);
        expect(r.decision !== "cleared", "bad copy was cleared");
        return `${r.reviewer.kind}, ${r.reviewer.model ?? "no model"}, ${r.reviewer.ms} ms${r.reviewer.note ? `; ${r.reviewer.note}` : ""}`;
      });
    }
    await v1.close();

    const modern = new ClientV2({ name: "integration-test-modern", version: "1.0.0" }, { versionNegotiation: { mode: { pin: "2026-07-28" } } });
    await modern.connect(new HttpV2(new URL(mcp)));
    await check("sdk 2.x client pinned to 2026-07-28: negotiates the new protocol", async () => {
      same(modern.getNegotiatedProtocolVersion(), "2026-07-28", "protocol");
    });
    await clientChecks("sdk 2.x client on 2026-07-28", modern as unknown as McpClient);
    await modern.close();

    await inspectorChecks(mcp);
    await conformanceChecks(mcp);

    if (fake) {
      const capped = await startLocal("capped", fake.url, 1);
      stops.push(capped.stop);
      const client = new ClientV2({ name: "integration-test-cap", version: "1.0.0" });
      await client.connect(new HttpV2(new URL(`${capped.base}/mcp`)));
      await check("cap: over the per-minute cap, the rule check answers and the model is not called", async () => {
        await reviewCopy(client as unknown as McpClient, BAD, "normal");
        const before = fake.seen.length;
        const r = await reviewCopy(client as unknown as McpClient, BAD, "normal");
        same([r.reviewer.kind, fake.seen.length], ["rules_only", before], "second review");
        expect(r.reviewer.note?.includes("cap"), `note: ${r.reviewer.note}`);
      });
      await client.close();

      const stdio = async (env: Record<string, string>) => {
        const c = new ClientV2({ name: "integration-test-stdio", version: "1.0.0" });
        await c.connect(new StdioClientTransport({ command: process.execPath, args: ["--import", "tsx", join(PKG, "src", "stdio.ts")], cwd: PKG, env: { PATH: process.env.PATH ?? "", ...env } }));
        return c;
      };
      await check("stdio, no key: the rule check answers and says the model is not set up", async () => {
        const c = await stdio({});
        const r = await reviewCopy(c as unknown as McpClient, BAD);
        await c.close();
        same(r.reviewer.kind, "rules_only", "reviewer");
        expect(r.reviewer.note?.includes("not set up"), `note: ${r.reviewer.note}`);
      });
      await check("stdio, a busy model and then a slow one: the next model finishes the review", async () => {
        const c = await stdio({ OPENROUTER_API_KEY: "test-key", OPENROUTER_BASE_URL: fake.url, OPENROUTER_MODELS: "lab/busy:free,lab/slow:free,lab/works:free", AGENT_CALL_MS: "1000" });
        const from = fake.seen.length;
        const r = await reviewCopy(c as unknown as McpClient, BAD, "normal");
        await c.close();
        same(fake.seen.slice(from).map((s) => s.model), ["lab/busy:free", "lab/slow:free", "lab/works:free", "lab/works:free"], "models asked");
        same([r.reviewer.kind, r.reviewer.modelCalls, r.reviewer.policiesRead], ["agent", 4, [SUBJECT.id]], "reviewer");
        grounded(r, BAD);
        return `${r.reviewer.ms} ms`;
      });
      await check("stdio, a key without credit: no other model is tried", async () => {
        const c = await stdio({ OPENROUTER_API_KEY: "test-key", OPENROUTER_BASE_URL: fake.url, OPENROUTER_MODELS: "lab/no-credit:free,lab/works:free" });
        const from = fake.seen.length;
        const r = await reviewCopy(c as unknown as McpClient, BAD, "normal");
        await c.close();
        same([r.reviewer.kind, fake.seen.length - from], ["rules_only", 1], "review");
        expect(r.reviewer.note?.includes("refused the key"), `note: ${r.reviewer.note}`);
      });
      await check("stdio, a paid model configured: it is refused before any call", async () => {
        const before = fake.seen.length;
        const c = await stdio({ OPENROUTER_API_KEY: "test-key", OPENROUTER_BASE_URL: fake.url, OPENROUTER_MODELS: "openrouter/free,some-lab/paid-model" });
        const r = await reviewCopy(c as unknown as McpClient, BAD, "normal");
        await c.close();
        same([r.reviewer.kind, fake.seen.length], ["rules_only", before], "review");
        expect(r.reviewer.note?.includes("Only free models"), `note: ${r.reviewer.note}`);
      });
      const unused = Object.keys(SCENARIOS).filter((s) => !fake.seen.some((x) => x.scenario === s));
      await check("tests: every scenario of the stand-in model ran", async () => same(unused, [], "scenarios that never ran"));
    }
  } finally {
    for (const stop of stops) stop();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} of ${results.length} checks passed${failed.length ? `; failed: ${failed.map((f) => f.name).join(" | ")}` : ""}`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
