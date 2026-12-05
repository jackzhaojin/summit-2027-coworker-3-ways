// Integration tests: the real server, driven by real MCP clients over real transports.
//
//   npm test                  starts the Worker locally with `wrangler dev` (Cloudflare's own runtime)
//   npm run test:deployed     runs the same checks against the deployed Worker
//
// Clients used: raw HTTP (the transport rules), the TypeScript SDK's 1.x client (the 2025-era
// protocol, the one Coworker spoke live: 2025-11-25), its 2.x client (by default the same 2025-era
// handshake, and pinned to the 2026-07-28 protocol), the official MCP Inspector CLI, the official
// MCP conformance suite, and stdio.
//
// Every expected value is computed from data/campaigns.json, and no check names a campaign, so a
// person or an agent can approve a stage or add a campaign and the tests still pass when the server
// serves the edit right. The expected values restate the tools' documented rules here, apart from
// src/data.ts, so the server is not graded against its own code.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client as ClientV2, StreamableHTTPClientTransport as HttpV2 } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { Client as ClientV1 } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport as HttpV1 } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import raw from "../data/campaigns.json" with { type: "json" };

const PKG = join(dirname(fileURLToPath(import.meta.url)), "..");
const DEPLOYED = process.argv.includes("--deployed");
const DEPLOYED_BASE = process.env.CAMPAIGN_MCP_BASE ?? "https://campaign-mcp.jackzhaojin.com";
const INSPECTOR = "@modelcontextprotocol/inspector@2.18.0";
const CONFORMANCE = "@modelcontextprotocol/conformance@0.1.16";
const WIN = process.platform === "win32";

// ---------------------------------------------------------------------------------------------
// A tiny runner: every check prints PASS or FAIL with what it saw; the exit code says if all passed.

const results: { name: string; ok: boolean; skipped?: boolean; detail: string }[] = [];
class Skip extends Error {}
/** Ends a check that the data gives nothing to test with. It is reported as SKIP, not PASS. */
function skip(reason: string): never {
  throw new Skip(reason);
}
async function check(name: string, fn: () => Promise<string | void>) {
  const started = Date.now();
  try {
    const detail = (await fn()) ?? "";
    results.push({ name, ok: true, detail });
    console.log(`PASS  ${name}${detail ? `: ${detail}` : ""} (${Date.now() - started} ms)`);
  } catch (e) {
    if (e instanceof Skip) {
      results.push({ name, ok: true, skipped: true, detail: e.message });
      console.log(`SKIP  ${name}: ${e.message}`);
      return;
    }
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

interface Raw {
  id: string;
  name: string;
  status: string;
  objective: string;
  audience: string;
  channels: string[];
  markets: string[];
  launchDate: string;
  endDate?: string;
  owner: { name: string; role: string };
  approvals: { stage: string; approver: { name: string; role: string }; decision: string; decidedAt?: string; comment?: string }[];
  assets: { name: string; type: string; status: string }[];
  blockers: { summary: string; owner: string; since: string; ref?: string }[];
  history: { at: string; event: string; by: string }[];
  updatedAt: string;
}
const campaigns = raw.campaigns as unknown as Raw[];
const PAGE = 25; // list_campaign_approvals' default limit
const byUpdate = [...campaigns].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
const ids = (list: Raw[]) => list.map((c) => c.id);
const currentStage = (c: Raw) => c.approvals.find((a) => a.decision !== "approved")?.stage ?? null;
const ready = (c: Raw) =>
  c.status === "approved" && c.approvals.every((a) => a.decision === "approved") && c.blockers.length === 0 && c.assets.every((a) => a.status === "approved");

/** The people a campaign's waitingOn must name, or null when it waits on no one. */
function waitsOn(c: Raw): string[] | null {
  switch (c.status) {
    case "draft":
    case "changes_requested":
      return [c.owner.name];
    case "in_review":
      return [c.approvals.find((a) => a.decision === "pending")!.approver.name];
    case "approved":
      return c.blockers.length ? c.blockers.map((b) => b.owner) : null;
    default:
      return null;
  }
}

/** A campaign's summary in list_campaign_approvals, all but waitingOn (whose wording is the server's). */
const summaryOf = (c: Raw) => ({
  id: c.id,
  name: c.name,
  status: c.status,
  currentStage: currentStage(c),
  readyToLaunch: ready(c),
  launchDate: c.launchDate,
  endDate: c.endDate ?? null,
  channels: c.channels,
  markets: c.markets,
  owner: c.owner.name,
  openBlockers: c.blockers.length,
  updatedAt: c.updatedAt,
});

/** What search must find: the text anywhere in the id, name, objective or audience, in any case. */
const searchHits = (q: string) =>
  byUpdate.filter((c) => [c.id, c.name, c.objective, c.audience].some((s) => s.toLowerCase().includes(q.toLowerCase())));

/** The longest run of whole words that two or more campaign names share and that is not itself a
 *  campaign's name or id: get_campaign_approval must refuse it as ambiguous. */
function sharedWords(): { fragment: string; matches: Raw[] } | undefined {
  const exact = new Set(campaigns.flatMap((c) => [c.name.toLowerCase(), c.id.toLowerCase()]));
  let best: { fragment: string; matches: Raw[] } | undefined;
  for (const c of campaigns) {
    const words = c.name.toLowerCase().split(/\s+/);
    for (let i = 0; i < words.length; i++)
      for (let j = i + 1; j <= words.length; j++) {
        const fragment = words.slice(i, j).join(" ");
        if (exact.has(fragment) || fragment.length <= (best?.fragment.length ?? 3)) continue;
        const matches = campaigns.filter((x) => x.name.toLowerCase().includes(fragment));
        if (matches.length >= 2) best = { fragment, matches };
      }
  }
  return best;
}
const AMBIGUOUS = sharedWords();
/** A campaign whose full name is part of another campaign's name, if there is one (the exact name
 *  must win over the partial match), else the first campaign. */
const NESTED = campaigns.find((c) => campaigns.some((o) => o !== c && o.name.toLowerCase().includes(c.name.toLowerCase()))) ?? campaigns[0]!;
/** The campaign the Inspector fetches: approved but not ready, if there is one (the case an agent
 *  most often gets wrong), else the first campaign. */
const TRICKY = campaigns.find((c) => c.status === "approved" && !ready(c)) ?? campaigns[0]!;
const UNKNOWN_ID = (() => {
  let n = 999;
  while (campaigns.some((c) => c.id === `TS-${n}`)) n--;
  return `TS-${n}`;
})();
const swapCase = (s: string) => [...s].map((ch) => (ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase())).join("");

/** The value with object keys sorted, so two records compare equal whatever order their keys are in. */
function canon(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.entries(v)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, x]) => [k, canon(x)]),
    );
  return v;
}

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

async function startLocal(): Promise<{ base: string; stop: () => void }> {
  const port = await freePort();
  const wrangler = join(PKG, "node_modules", "wrangler", "bin", "wrangler.js");
  const child = spawn(process.execPath, [wrangler, "dev", "--port", String(port), "--ip", "127.0.0.1", "--log-level", "warn"], {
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
    await new Promise((r) => setTimeout(r, 500));
  }
  stopTree(child);
  throw new Error(`wrangler dev did not answer on ${base} within 90 s:\n${output}`);
}

// ---------------------------------------------------------------------------------------------
// Helpers for the MCP clients.

type ToolResult = { content?: { type: string; text?: string }[]; structuredContent?: Record<string, unknown>; isError?: boolean };
interface McpClient {
  listTools(): Promise<{ tools: { name: string; title?: string; annotations?: Record<string, unknown>; outputSchema?: unknown; inputSchema?: unknown }[] }>;
  callTool(req: { name: string; arguments?: Record<string, unknown> }): Promise<unknown>;
  close(): Promise<void>;
}
async function call(client: McpClient, name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
  return (await client.callTool({ name, arguments: args })) as ToolResult;
}
function text(r: ToolResult) {
  return (r.content ?? []).map((c) => c.text ?? "").join("\n");
}
/** Checks a list_campaign_approvals answer against the campaigns it must hold, in order, up to the limit. */
function sameList(r: ToolResult, expected: Raw[], what: string, limit = PAGE): string {
  expect(!r.isError, `tool error: ${text(r)}`);
  const sc = r.structuredContent as { total: number; returned: number; campaigns: { id: string }[] };
  const page = expected.slice(0, limit);
  same(sc.campaigns.map((c) => c.id), ids(page), `${what}: ids`);
  same([sc.total, sc.returned], [expected.length, page.length], `${what}: total and returned`);
  return ids(page).join(", ") || "none";
}
function checkWaitingOn(c: Raw, waitingOn: string | null) {
  const who = waitsOn(c);
  if (who === null) same(waitingOn, null, `${c.id} waitingOn`);
  else for (const name of who) expect(waitingOn?.includes(name), `${c.id} waitingOn ${JSON.stringify(waitingOn)} does not name ${name}`);
}

/** The checks every MCP client must pass. `label` names the client in the output. */
async function clientChecks(label: string, client: McpClient) {
  await check(`${label}: tools/list has the two read-only tools`, async () => {
    const { tools } = await client.listTools();
    same(tools.map((t) => t.name).sort(), ["get_campaign_approval", "list_campaign_approvals"], "tool names");
    for (const t of tools) {
      expect(t.title, `${t.name} has no title`);
      expect(t.inputSchema && t.outputSchema, `${t.name} is missing an input or output schema`);
      same(t.annotations, { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, `${t.name} annotations`);
    }
    return "titles, input and output schemas, read-only annotations";
  });
  await check(`${label}: list with no filters: the first page, latest update first, each summary from the data`, async () => {
    const r = await call(client, "list_campaign_approvals");
    sameList(r, byUpdate, "no filters");
    const sc = r.structuredContent as { asOf: string; brand: string; campaigns: (Record<string, unknown> & { id: string; waitingOn: string | null })[] };
    same([sc.asOf, sc.brand], [raw.updatedAt, raw.brand], "asOf, brand");
    for (const { waitingOn, ...rest } of sc.campaigns) {
      const c = campaigns.find((x) => x.id === rest.id)!;
      same(canon(rest), canon(summaryOf(c)), `${c.id} summary`);
      checkWaitingOn(c, waitingOn);
    }
    same(JSON.parse(text(r)), r.structuredContent, "text content mirrors structuredContent");
    return `${sc.campaigns.length} of ${campaigns.length} campaigns`;
  });
  await check(`${label}: status approved`, async () =>
    sameList(await call(client, "list_campaign_approvals", { status: "approved" }), byUpdate.filter((c) => c.status === "approved"), "approved"),
  );
  await check(`${label}: market CA`, async () =>
    sameList(await call(client, "list_campaign_approvals", { market: "CA" }), byUpdate.filter((c) => c.markets.includes("CA")), "CA"),
  );
  await check(`${label}: ready to launch, and not ready (approved but blocked is not ready)`, async () => {
    const shown = sameList(await call(client, "list_campaign_approvals", { readyToLaunch: true }), byUpdate.filter(ready), "ready");
    sameList(await call(client, "list_campaign_approvals", { readyToLaunch: false }), byUpdate.filter((c) => !ready(c)), "not ready");
    return `ready: ${shown}`;
  });
  await check(`${label}: email campaigns launching in Q1 2027`, async () =>
    sameList(
      await call(client, "list_campaign_approvals", { channel: "email", launchFrom: "2027-01-01", launchTo: "2027-03-31" }),
      byUpdate.filter((c) => c.channels.includes("email") && c.launchDate >= "2027-01-01" && c.launchDate <= "2027-03-31"),
      "email, Q1 2027",
    ),
  );
  await check(`${label}: search in any case, and limit`, async () => {
    const term = AMBIGUOUS?.fragment ?? campaigns[0]!.name;
    const shown = sameList(await call(client, "list_campaign_approvals", { search: swapCase(term) }), searchHits(term), "search");
    sameList(await call(client, "list_campaign_approvals", { limit: 3 }), byUpdate, "limit 3", 3);
    return `"${swapCase(term)}": ${shown}`;
  });
  await check(`${label}: the detail of every campaign, by id, matches the data file`, async () => {
    let example = "";
    for (const c of campaigns) {
      const r = await call(client, "get_campaign_approval", { campaign: c.id });
      expect(!r.isError, `${c.id}: ${text(r)}`);
      const { currentStage: stage, waitingOn, readyToLaunch, ...record } = r.structuredContent as Record<string, unknown> & {
        currentStage: string | null;
        waitingOn: string | null;
        readyToLaunch: boolean;
      };
      same(canon(record), canon(c), `${c.id} record`);
      same([stage, readyToLaunch], [currentStage(c), ready(c)], `${c.id} currentStage, readyToLaunch`);
      checkWaitingOn(c, waitingOn);
      if (!example && c.status === "in_review") example = `${c.id} waits on ${waitingOn}`;
    }
    return `${campaigns.length} campaigns${example ? `; ${example}` : ""}`;
  });
  await check(`${label}: detail by exact name in any case, also when another name contains it`, async () => {
    const r = await call(client, "get_campaign_approval", { campaign: swapCase(NESTED.name) });
    expect(!r.isError, text(r));
    same((r.structuredContent as { id: string }).id, NESTED.id, "id");
    return `"${swapCase(NESTED.name)}" is ${NESTED.id}`;
  });
  await check(`${label}: words several names share are a tool error that lists the matches`, async () => {
    if (!AMBIGUOUS) skip("no two campaign names share a word");
    const r = await call(client, "get_campaign_approval", { campaign: AMBIGUOUS.fragment });
    expect(r.isError === true, `expected isError, got: ${text(r).slice(0, 200)}`);
    for (const id of ids(AMBIGUOUS.matches)) expect(text(r).includes(id), `${id} is missing from: ${text(r)}`);
    return `"${AMBIGUOUS.fragment}": ${ids(AMBIGUOUS.matches).join(", ")}`;
  });
  await check(`${label}: an unknown id is a tool error that points to the list`, async () => {
    const r = await call(client, "get_campaign_approval", { campaign: UNKNOWN_ID });
    expect(r.isError === true, "expected isError");
    expect(text(r).includes("list_campaign_approvals"), text(r));
    return UNKNOWN_ID;
  });
  await check(`${label}: an argument outside the schema is refused`, async () => {
    let refused = false;
    try {
      const r = await call(client, "list_campaign_approvals", { status: "bogus" });
      refused = r.isError === true;
    } catch {
      refused = true;
    }
    expect(refused, "status 'bogus' was accepted");
  });
}

// ---------------------------------------------------------------------------------------------

async function httpChecks(base: string) {
  const mcp = `${base}/mcp`;
  const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };
  await check("http: GET /health", async () => {
    const r = await fetch(`${base}/health`);
    const body = (await r.json()) as { ok: boolean; campaigns: number };
    same([r.status, body.ok, body.campaigns], [200, true, campaigns.length], "status, ok, campaigns");
  });
  await check("http: GET / describes the server and its endpoint", async () => {
    const body = (await (await fetch(`${base}/`)).json()) as { mcp: { endpoint: string }; tools: string[] };
    expect(body.mcp.endpoint.endsWith("/mcp"), `endpoint: ${body.mcp.endpoint}`);
    same(body.tools, ["list_campaign_approvals", "get_campaign_approval"], "tools");
  });
  await check("http: OPTIONS /mcp answers a CORS preflight", async () => {
    const r = await fetch(mcp, { method: "OPTIONS" });
    same([r.status, r.headers.get("access-control-allow-origin")], [204, "*"], "status, allow-origin");
  });
  await check("http: GET /mcp is 405 (stateless: no server-initiated stream)", async () => {
    same((await fetch(mcp, { headers: { accept: "text/event-stream" } })).status, 405, "status");
  });
  await check("http: a 2025-era initialize negotiates 2025-11-25, as Coworker's client did", async () => {
    const r = await fetch(mcp, {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "integration-test", version: "1" } } }),
    });
    const bodyText = await r.text();
    const json = JSON.parse(bodyText.startsWith("{") ? bodyText : (bodyText.split("\n").find((l) => l.startsWith("data: ")) ?? "").slice(6));
    same([r.status, json.result?.protocolVersion, json.result?.serverInfo?.name], [200, "2025-11-25", "campaign-approvals"], "status, protocol, server");
    expect(String(json.result?.instructions).includes("read-only"), "instructions missing");
  });
  await check("http: a browser page from another origin gets 403, a localhost page does not", async () => {
    const init = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "integration-test", version: "1" } } });
    const foreign = await fetch(mcp, { method: "POST", headers: { ...headers, origin: "https://evil.example" }, body: init });
    const local = await fetch(mcp, { method: "POST", headers: { ...headers, origin: "http://localhost:6274" }, body: init });
    same([foreign.status, local.status], [403, 200], "status for https://evil.example, then for http://localhost:6274");
  });
  await check("http: a body that is not JSON is refused", async () => {
    const r = await fetch(mcp, { method: "POST", headers, body: "{not json" });
    expect(r.status >= 400 && r.status < 500, `status ${r.status}`);
    return `status ${r.status}`;
  });
  await check("http: a POST that is not application/json is 415", async () => {
    same((await fetch(mcp, { method: "POST", headers: { "content-type": "text/plain", accept: headers.accept }, body: "{}" })).status, 415, "status");
  });
  await check("http: an unknown path is 404", async () => {
    same((await fetch(`${base}/nope`)).status, 404, "status");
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
    const out = JSON.parse(r.stdout) as { tools: { name: string }[] };
    same(out.tools.map((t) => t.name).sort(), ["get_campaign_approval", "list_campaign_approvals"], "tools");
  });
  await check(`inspector CLI (${INSPECTOR}): tools/call get_campaign_approval`, async () => {
    const r = inspector([mcp, "--transport", "http", "--method", "tools/call", "--tool-name", "get_campaign_approval", "--tool-arg", `campaign=${TRICKY.id}`]);
    expect(r.status === 0, `exit ${r.status}: ${r.stderr.slice(-400)}`);
    const out = JSON.parse(r.stdout) as { structuredContent?: { id: string; readyToLaunch: boolean; blockers: unknown[] } };
    const sc = out.structuredContent;
    same([sc?.id, sc?.readyToLaunch, canon(sc?.blockers)], [TRICKY.id, ready(TRICKY), canon(TRICKY.blockers)], "id, ready, blockers");
    return `${TRICKY.id}: ready ${ready(TRICKY)}, ${TRICKY.blockers.length} open blocker(s)`;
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

async function dataGuardChecks() {
  const { DataFile } = await import("../src/data");
  await check("data: data/campaigns.json passes the schema and the consistency rules", async () => {
    DataFile.parse(raw);
    return `${campaigns.length} campaigns`;
  });
  await check("data: an inconsistent edit is refused with a reason", async () => {
    const edited = structuredClone(raw) as unknown as { campaigns: Raw[] };
    const c = edited.campaigns[0]!;
    c.status = "approved"; // while a stage is still pending, so this must fail
    c.approvals[0]!.decision = "pending";
    delete c.approvals[0]!.decidedAt;
    const r = DataFile.safeParse(edited);
    expect(!r.success, "the edit was accepted");
    const message = r.error.issues.map((i) => i.message).join("; ");
    expect(message.includes(`${c.id} is approved, so every approval stage must be approved`), message);
    return message;
  });
  await check("data: a copied campaign that keeps its id is refused", async () => {
    const edited = structuredClone(raw) as unknown as { campaigns: Raw[] };
    const first = edited.campaigns[0]!;
    edited.campaigns.push({ ...structuredClone(first), name: `${first.name} (copy)` });
    const r = DataFile.safeParse(edited);
    expect(!r.success, "the duplicate id was accepted");
    const message = r.error.issues.map((i) => i.message).join("; ");
    expect(message.includes(`duplicate id ${first.id}`), message);
    return message;
  });
}

// ---------------------------------------------------------------------------------------------

async function main() {
  console.log(DEPLOYED ? `Testing the deployed server at ${DEPLOYED_BASE}` : "Testing a local Worker under wrangler dev");
  let stop = () => {};
  let base = DEPLOYED_BASE;
  if (!DEPLOYED) {
    const local = await startLocal();
    base = local.base;
    stop = local.stop;
  }
  const mcp = `${base}/mcp`;
  try {
    await dataGuardChecks();
    await httpChecks(base);

    const v1 = new ClientV1({ name: "integration-test-v1", version: "1.0.0" });
    await v1.connect(new HttpV1(new URL(mcp)));
    await check("sdk 1.x client: connects over Streamable HTTP", async () => {
      same(v1.getServerVersion()?.name, "campaign-approvals", "server name");
      return `server ${v1.getServerVersion()?.version}`;
    });
    await clientChecks("sdk 1.x client", v1 as unknown as McpClient);
    await v1.close();

    const v2 = new ClientV2({ name: "integration-test-v2", version: "1.0.0" });
    await v2.connect(new HttpV2(new URL(mcp)));
    await check("sdk 2.x client: connects and negotiates", async () => {
      same(v2.getServerVersion()?.name, "campaign-approvals", "server name");
      expect(v2.getInstructions()?.includes("read-only"), "instructions missing");
      return `protocol ${v2.getNegotiatedProtocolVersion()}`;
    });
    await clientChecks("sdk 2.x client", v2 as unknown as McpClient);
    await v2.close();

    // The 2.x client stays on the 2025-era handshake by default. Pinned, it must reach the
    // 2026-07-28 protocol (server/discover, per-request envelopes) on the same endpoint.
    const modern = new ClientV2({ name: "integration-test-modern", version: "1.0.0" }, { versionNegotiation: { mode: { pin: "2026-07-28" } } });
    await modern.connect(new HttpV2(new URL(mcp)));
    await check("sdk 2.x client pinned to 2026-07-28: negotiates the new protocol", async () => {
      same(modern.getNegotiatedProtocolVersion(), "2026-07-28", "protocol");
      same(modern.getServerVersion()?.name, "campaign-approvals", "server name");
    });
    await clientChecks("sdk 2.x client on 2026-07-28", modern as unknown as McpClient);
    await modern.close();

    await inspectorChecks(mcp);
    await conformanceChecks(mcp);

    if (!DEPLOYED) {
      const stdio = new ClientV2({ name: "integration-test-stdio", version: "1.0.0" });
      await stdio.connect(new StdioClientTransport({ command: process.execPath, args: ["--import", "tsx", join(PKG, "src", "stdio.ts")], cwd: PKG }));
      await check("stdio: the same server over stdio", async () => {
        const { tools } = await stdio.listTools();
        same(tools.length, 2, "tool count");
        const first = campaigns[0]!;
        const r = (await stdio.callTool({ name: "get_campaign_approval", arguments: { campaign: first.id } })) as ToolResult;
        same((r.structuredContent as { status: string }).status, first.status, `${first.id} status`);
        return `protocol ${stdio.getNegotiatedProtocolVersion()}`;
      });
      await stdio.close();
    }
  } finally {
    stop();
  }

  const failed = results.filter((r) => !r.ok);
  const skipped = results.filter((r) => r.skipped);
  const passed = results.length - failed.length - skipped.length;
  console.log(
    `\n${passed} of ${results.length} checks passed${skipped.length ? `, ${skipped.length} skipped` : ""}${failed.length ? `; failed: ${failed.map((f) => f.name).join(" | ")}` : ""}`,
  );
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
