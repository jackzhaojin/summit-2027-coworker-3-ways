// Integration tests: the real server, driven by real MCP clients over real transports.
//
//   npm test                  starts the Worker locally with `wrangler dev` (Cloudflare's own runtime)
//   npm run test:deployed     runs the same checks against the deployed Worker
//
// Clients used: raw HTTP (the transport rules), the TypeScript SDK's 1.x client (the 2025-era
// protocol, the one Coworker spoke live: 2025-11-25), its 2.x client (by default the same 2025-era
// handshake, and pinned to the 2026-07-28 protocol),
// the official MCP Inspector CLI, and stdio. Expected values come straight from data/campaigns.json.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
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
const WIN = process.platform === "win32";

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

type Raw = (typeof raw.campaigns)[number];
const campaigns = raw.campaigns as Raw[];
const byUpdate = [...campaigns].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
const ids = (list: Raw[]) => list.map((c) => c.id);
const ready = (c: Raw) =>
  c.status === "approved" && c.approvals.every((a) => a.decision === "approved") && c.blockers.length === 0 && c.assets.every((a) => a.status === "approved");
const EXPECT = {
  all: ids(byUpdate),
  approved: ids(byUpdate.filter((c) => c.status === "approved")),
  ready: ids(byUpdate.filter(ready)),
  emailQ1: ids(byUpdate.filter((c) => c.channels.includes("email") && c.launchDate >= "2027-01-01" && c.launchDate <= "2027-03-31")),
  reengagement: ids(byUpdate.filter((c) => c.name.toLowerCase().includes("re-engagement"))),
};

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
function listIds(r: ToolResult): string[] {
  expect(!r.isError, `tool error: ${text(r)}`);
  const sc = r.structuredContent as { campaigns: { id: string }[] };
  return sc.campaigns.map((c) => c.id);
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
  await check(`${label}: list with no filters returns every campaign, latest update first`, async () => {
    const r = await call(client, "list_campaign_approvals");
    same(listIds(r), EXPECT.all, "ids");
    const sc = r.structuredContent as { total: number; returned: number; asOf: string; brand: string };
    same([sc.total, sc.returned, sc.asOf, sc.brand], [campaigns.length, campaigns.length, raw.updatedAt, raw.brand], "total, returned, asOf, brand");
    same(JSON.parse(text(r)), r.structuredContent, "text content mirrors structuredContent");
    return `${campaigns.length} campaigns`;
  });
  await check(`${label}: status approved`, async () => {
    same(listIds(await call(client, "list_campaign_approvals", { status: "approved" })), EXPECT.approved, "ids");
    return EXPECT.approved.join(", ");
  });
  await check(`${label}: ready to launch (approved but blocked is excluded)`, async () => {
    same(listIds(await call(client, "list_campaign_approvals", { readyToLaunch: true })), EXPECT.ready, "ids");
    return EXPECT.ready.join(", ");
  });
  await check(`${label}: email campaigns launching in Q1 2027`, async () => {
    const r = await call(client, "list_campaign_approvals", { channel: "email", launchFrom: "2027-01-01", launchTo: "2027-03-31" });
    same(listIds(r), EXPECT.emailQ1, "ids");
    return EXPECT.emailQ1.join(", ");
  });
  await check(`${label}: search and limit`, async () => {
    same(listIds(await call(client, "list_campaign_approvals", { search: "re-engagement" })), EXPECT.reengagement, "search ids");
    const r = await call(client, "list_campaign_approvals", { limit: 3 });
    const sc = r.structuredContent as { total: number; returned: number };
    same([sc.total, sc.returned], [campaigns.length, 3], "total and returned with limit 3");
  });
  await check(`${label}: detail of TS-103 names who it waits on and the blocker`, async () => {
    const r = await call(client, "get_campaign_approval", { campaign: "TS-103" });
    expect(!r.isError, text(r));
    const d = r.structuredContent as { status: string; currentStage: string; waitingOn: string; readyToLaunch: boolean; blockers: { ref?: string }[] };
    same([d.status, d.currentStage, d.readyToLaunch, d.blockers[0]?.ref], ["in_review", "Legal", false, "LGL-4417"], "status, stage, ready, blocker ref");
    expect(d.waitingOn.includes("Sam Whitfield"), `waitingOn: ${d.waitingOn}`);
    return d.waitingOn;
  });
  await check(`${label}: detail by name, any case`, async () => {
    const r = await call(client, "get_campaign_approval", { campaign: "winter layering SALE" });
    same((r.structuredContent as { id: string }).id, "TS-102", "id");
  });
  await check(`${label}: an ambiguous name is a tool error that lists the matches`, async () => {
    const r = await call(client, "get_campaign_approval", { campaign: "Spring Trail" });
    expect(r.isError === true, "expected isError");
    expect(text(r).includes("TS-103") && text(r).includes("TS-110"), text(r));
  });
  await check(`${label}: an unknown id is a tool error that points to the list`, async () => {
    const r = await call(client, "get_campaign_approval", { campaign: "TS-999" });
    expect(r.isError === true, "expected isError");
    expect(text(r).includes("list_campaign_approvals"), text(r));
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
    const r = inspector([mcp, "--transport", "http", "--method", "tools/call", "--tool-name", "get_campaign_approval", "--tool-arg", "campaign=TS-105"]);
    expect(r.status === 0, `exit ${r.status}: ${r.stderr.slice(-400)}`);
    const out = JSON.parse(r.stdout) as { structuredContent?: { readyToLaunch: boolean; blockers: { owner: string }[] } };
    same([out.structuredContent?.readyToLaunch, out.structuredContent?.blockers[0]?.owner], [false, "Chris Tan, Localization lead"], "ready, blocker owner");
  });
}

async function dataGuardChecks() {
  const { DataFile } = await import("../src/data");
  await check("data: data/campaigns.json passes the schema and the consistency rules", async () => {
    DataFile.parse(raw);
    return `${campaigns.length} campaigns`;
  });
  await check("data: an inconsistent edit is refused with a reason", async () => {
    const edited = structuredClone(raw);
    const c = edited.campaigns.find((x) => x.id === "TS-103")!;
    c.status = "approved"; // Legal is still pending, so this must fail
    const r = DataFile.safeParse(edited);
    expect(!r.success, "the edit was accepted");
    const message = r.error.issues.map((i) => i.message).join("; ");
    expect(message.includes("TS-103"), message);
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

    if (!DEPLOYED) {
      const stdio = new ClientV2({ name: "integration-test-stdio", version: "1.0.0" });
      await stdio.connect(new StdioClientTransport({ command: process.execPath, args: ["--import", "tsx", join(PKG, "src", "stdio.ts")], cwd: PKG }));
      await check("stdio: the same server over stdio", async () => {
        const { tools } = await stdio.listTools();
        same(tools.length, 2, "tool count");
        const r = (await stdio.callTool({ name: "get_campaign_approval", arguments: { campaign: "TS-102" } })) as ToolResult;
        same((r.structuredContent as { status: string }).status, "approved", "TS-102 status");
        return `protocol ${stdio.getNegotiatedProtocolVersion()}`;
      });
      await stdio.close();
    }
  } finally {
    stop();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} of ${results.length} checks passed${failed.length ? `; failed: ${failed.map((f) => f.name).join(" | ")}` : ""}`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
