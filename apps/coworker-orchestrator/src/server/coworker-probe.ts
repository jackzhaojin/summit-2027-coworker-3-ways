/**
 * Talk to the live Coworker MCP server directly, without Claude: the contract check behind the
 * mock and src/shared/coworker.ts.
 *
 *   npm run probe -- tools                     tools/list, compared with the mock
 *   npm run probe -- lookup core_list_sandboxes
 *   npm run probe -- ask "message" --allow ask_coworker [--name <capture>] [--continue <capture>] [--sandbox <name>]
 *   npm run probe -- show <capture>            print a saved reply again
 *
 * Guards (this bypasses the agent's canUseTool, so it applies the rules itself):
 *   - every call is pinned to COWORKER_ORG_ID; the probe refuses to start without it;
 *   - only the read-only core_list_* lookups and ask_coworker can be called, never
 *     get_suspend_resolution;
 *   - ask_coworker only with --allow ask_coworker: each call starts or continues a Coworker
 *     conversation in your Adobe account;
 *   - raw replies go to .debug/coworker-probe/ (gitignored, mode 0600); the terminal shows them
 *     masked, org names included. --no-mask prints raw values.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { APP_ROOT, loadConfig } from "./config.js";
import { getServer } from "./coworker/servers.js";
import { getAccessToken } from "./coworker/oauth.js";
import { McpHttpSession } from "./coworker/mcp-http.js";
import { writeSecretJson } from "./coworker/store.js";
import { MOCK_INPUTS, MOCK_TOOLS } from "./coworker/mock.js";
import { ASK_TOOL, isAskTool, isRecord, parseCoworkerTurn, resolvedAxesFrom, splitNotes, suspendKind, toolResultText } from "../shared/coworker.js";
import { redactClip, redactText } from "../shared/redact.js";
import "./quiet-warnings.js";

export const PROBE_DIR = join(APP_ROOT, ".debug", "coworker-probe");
const LOOKUPS = ["core_list_orgs", "core_list_sub_orgs", "core_list_sandboxes", "core_list_dataviews", "core_list_workfront_instances"];

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(name);

function fail(msg: string): never {
  console.error(`probe: ${msg}`);
  process.exit(1);
}

export interface Capture {
  name: string;
  ts: string;
  tool: string;
  args: Record<string, unknown>;
  ms: number;
  result: unknown;
}

let terms: string[] = [];
const mask = (s: string) => (flag("--no-mask") ? s : redactText(s, terms));
const clip = (s: string, max: number) => redactClip(s, max, terms, !flag("--no-mask"));

async function connect() {
  const cfg = loadConfig();
  if (!cfg.orgId) fail("set COWORKER_ORG_ID first: every probe call is pinned to one org.");
  terms = [...cfg.redactTerms];
  const server = getServer("coworker");
  const { tokens } = await getAccessToken(server, { interactive: false, browser: "chrome" }).catch((e: Error) =>
    fail(`${e.message} (run \`npm run adobe:login -- --server coworker\`)`),
  );
  const session = new McpHttpSession(server.mcpUrl, tokens.access_token);
  await session.initialize();
  // Mask every org name the user belongs to, so no org name reaches the terminal.
  const orgs = await session.callTool("core_list_orgs", {});
  try {
    const parsed = JSON.parse(toolResultText(orgs?.content)) as { orgs?: Array<{ orgName?: string; orgId?: string }> };
    const names = (parsed.orgs ?? []).map((o) => o.orgName).filter((n): n is string => !!n && n.length >= 3);
    terms.push(...names);
    // Kept (gitignored, names only) so `probe show` masks them too, without connecting.
    mkdirSync(PROBE_DIR, { recursive: true, mode: 0o700 });
    writeSecretJson(join(PROBE_DIR, "org-names.json"), names);
    if (!(parsed.orgs ?? []).some((o) => o.orgId === cfg.orgId)) fail("COWORKER_ORG_ID is not one of your orgs (core_list_orgs).");
  } catch (e) {
    if (e instanceof SyntaxError) fail("core_list_orgs did not return JSON; cannot check the org pin.");
    throw e;
  }
  return { cfg, session, orgId: cfg.orgId, expiresAt: tokens.expires_at };
}

function save(c: Capture) {
  mkdirSync(PROBE_DIR, { recursive: true, mode: 0o700 });
  writeSecretJson(join(PROBE_DIR, `${c.name}.json`), c);
}

export function loadCapture(name: string): Capture {
  const p = join(PROBE_DIR, `${name}.json`);
  if (!existsSync(p)) fail(`no capture "${name}" in .debug/coworker-probe/ (have: ${existsSync(PROBE_DIR) ? readdirSync(PROBE_DIR).join(", ") : "none"})`);
  return JSON.parse(readFileSync(p, "utf8")) as Capture;
}

function keysAndTypes(v: unknown): string {
  if (!isRecord(v)) return Array.isArray(v) ? `array(${v.length})` : typeof v;
  return Object.entries(v)
    .map(([k, x]) => `${k}:${x === null ? "null" : Array.isArray(x) ? `array(${x.length})` : typeof x}`)
    .join(", ");
}

/** Print what a reply of the ask tool holds, masked. Older captures carry its old name. */
export function describeAsk(c: Capture, orgId: string | undefined, full = false) {
  const r = c.result as Record<string, unknown> | undefined;
  const sc = r?.structuredContent;
  const turn = parseCoworkerTurn(sc, r?._meta);
  const axes = resolvedAxesFrom(r?._meta);
  console.log(`\n== ${c.name}: ${c.tool} in ${(c.ms / 1000).toFixed(1)} s${r?.isError ? "  (isError)" : ""}`);
  console.log(`  sent:      ${clip(JSON.stringify(c.args), 300)}`);
  console.log(`  content:   ${Array.isArray(r?.content) ? `${(r!.content as unknown[]).length} block(s), ${toolResultText(r!.content).length} chars` : String(r?.content)}`);
  console.log(`  structured keys: ${keysAndTypes(sc)}`);
  console.log(`  _meta keys: ${isRecord(r?._meta) ? Object.keys(r!._meta as object).join(", ") : "none"}`);
  if (!turn) {
    console.log("  !! structuredContent does not parse as a Coworker turn");
    console.log(`  text: ${clip(toolResultText(r?.content), 1200)}`);
    return;
  }
  const sentEp = c.args.episode_id;
  console.log(`  status:    ${turn.status}${turn.suspend ? `, suspend kind ${suspendKind(turn)}` : ""}`);
  console.log(`  episode:   ${mask(String(turn.episode_id))} (${typeof (sc as Record<string, unknown>).episode_id}, ${String(turn.episode_id).length} chars)${sentEp !== undefined ? `, same as sent: ${String(sentEp) === turn.episode_id}` : ""}`);
  console.log(`  turn_id:   ${turn.turn_id == null ? "null" : mask(turn.turn_id)}`);
  console.log(`  url:       ${turn.coworker_url ? mask(turn.coworker_url) : "none"}`);
  if (turn.suspend) console.log(`  suspend:   ${clip(JSON.stringify(turn.suspend), full ? 4000 : 800)}`);
  if (turn.artifacts) console.log(`  artifacts: ${turn.artifacts.length}: ${clip(JSON.stringify(turn.artifacts), full ? 4000 : 600)}`);
  if (axes) {
    const org = isRecord(axes.org_id) ? axes.org_id : undefined;
    console.log(`  axes:      ${clip(JSON.stringify(axes), 600)}`);
    console.log(`  org pinned: ${org ? String(org.value === orgId) : "no org axis"}`);
  }
  const { notes, answer, artifactSummaries } = splitNotes(turn.response);
  console.log(`  notes:     ${notes.length} (${clip(notes.join(" | "), 300)})`);
  console.log(`  answer (${answer.length} chars):\n${clip(answer, full ? 20000 : 1500)
    .split(/(?<=\S)(?= #{1,6} )/)
    .join("\n")}`);
  if (artifactSummaries) console.log(`  artifact summaries (${artifactSummaries.length} chars): ${clip(artifactSummaries, full ? 4000 : 600)}`);
}

async function main() {
  const cmd = process.argv[2];
  if (cmd === "show") {
    const name = process.argv[3] ?? fail("usage: probe show <capture>");
    const cfg = loadConfig();
    const cached = join(PROBE_DIR, "org-names.json");
    terms = [...cfg.redactTerms, ...(existsSync(cached) ? (JSON.parse(readFileSync(cached, "utf8")) as string[]) : [])];
    const c = loadCapture(name);
    if (isAskTool(c.tool)) describeAsk(c, cfg.orgId, true);
    else console.log(clip(JSON.stringify(c.result), 4000));
    return;
  }
  if (cmd !== "tools" && cmd !== "lookup" && cmd !== "ask") {
    fail("usage: probe tools | lookup <core_list_*> | ask \"message\" --allow ask_coworker [--name n] [--continue n] [--sandbox s] | show <capture>");
  }
  const { session, orgId, expiresAt } = await connect();
  console.log(`Coworker: connected (${String((session.serverInfo as { name?: string } | undefined)?.name ?? "?")}, protocol ${session.protocolVersion}), org pinned, Adobe token until ${expiresAt ?? "?"}`);

  if (cmd === "tools") {
    const tools = (await session.listTools()) as unknown as Array<Record<string, unknown>>;
    save({ name: "tools", ts: new Date().toISOString(), tool: "tools/list", args: {}, ms: 0, result: tools });
    const mockNames = new Set(MOCK_TOOLS.map((t) => t.name));
    const liveNames = new Set(tools.map((t) => String(t.name)));
    console.log(`\nlive tools (${tools.length}): ${[...liveNames].join(", ")}`);
    console.log(`only live: ${[...liveNames].filter((n) => !mockNames.has(n)).join(", ") || "none"}`);
    console.log(`only mock: ${[...mockNames].filter((n) => !liveNames.has(n)).join(", ") || "none"}`);
    for (const t of tools) {
      const m = MOCK_TOOLS.find((x) => x.name === t.name);
      const schema = isRecord(t.inputSchema) ? t.inputSchema : {};
      const props = isRecord(schema.properties) ? Object.keys(schema.properties) : [];
      const required = Array.isArray(schema.required) ? (schema.required as string[]) : [];
      const mockShape = (MOCK_INPUTS as Record<string, Record<string, unknown> | undefined>)[String(t.name)];
      const mockProps = mockShape ? Object.keys(mockShape) : [];
      const out = isRecord(t.outputSchema) && isRecord(t.outputSchema.properties) ? Object.keys(t.outputSchema.properties) : [];
      console.log(`\n${String(t.name)}  title "${String(t.title ?? (isRecord(t.annotations) ? t.annotations.title : "") ?? "")}"`);
      console.log(`  annotations live ${JSON.stringify(t.annotations ?? {})}`);
      console.log(`  annotations mock ${JSON.stringify(m?.annotations ?? {})}${JSON.stringify(t.annotations ?? {}) === JSON.stringify(m?.annotations ?? {}) ? "  (same)" : "  (DIFFERENT)"}`);
      console.log(`  inputs live [${props.join(", ")}] required [${required.join(", ")}]`);
      const same = [...props].sort().join() === [...mockProps].sort().join();
      console.log(`  inputs mock [${mockProps.join(", ")}]${same ? "  (same fields)" : "  (DIFFERENT)"}`);
      if (out.length) console.log(`  output schema: [${out.join(", ")}]`);
      if (isRecord(t._meta)) console.log(`  _meta: ${clip(JSON.stringify(t._meta), 300)}`);
      console.log(`  description (${String(t.description ?? "").length} chars): ${clip(String(t.description ?? ""), flag("--full") ? 6000 : 400)}`);
    }
    return;
  }

  if (cmd === "lookup") {
    const name = process.argv[3] ?? fail("usage: probe lookup <core_list_*>");
    if (!LOOKUPS.includes(name)) fail(`only the read-only lookups: ${LOOKUPS.join(", ")}`);
    const args = name === "core_list_orgs" ? {} : { org_id: orgId };
    const t0 = Date.now();
    const result = await session.callTool(name, args);
    const c: Capture = { name: arg("--name") ?? `${name}-${Date.now()}`, ts: new Date().toISOString(), tool: name, args, ms: Date.now() - t0, result };
    save(c);
    console.log(`\n== ${c.name}: ${name} in ${c.ms} ms\n${clip(toolResultText((result as { content?: unknown })?.content), 3000)}`);
    return;
  }

  // ask
  if (!isAskTool(arg("--allow"))) fail(`${ASK_TOOL} starts a Coworker conversation in your account: name it with --allow ${ASK_TOOL}.`);
  const message = process.argv[3];
  if (!message || message.startsWith("--")) fail(`usage: probe ask "message" --allow ${ASK_TOOL}`);
  const args: Record<string, unknown> = { message, org_id: orgId };
  const cont = arg("--continue");
  if (cont) {
    const prev = loadCapture(cont);
    const ep = parseCoworkerTurn((prev.result as Record<string, unknown> | undefined)?.structuredContent)?.episode_id;
    if (!ep) fail(`capture "${cont}" has no episode_id to continue`);
    args.episode_id = ep;
  }
  const sandbox = arg("--sandbox");
  if (sandbox) args.sandbox_name = sandbox;
  const t0 = Date.now();
  const result = await session.callTool(ASK_TOOL, args);
  const c: Capture = { name: arg("--name") ?? `ask-${Date.now()}`, ts: new Date().toISOString(), tool: ASK_TOOL, args, ms: Date.now() - t0, result };
  save(c);
  describeAsk(c, orgId, flag("--full"));
}

main().catch((e: unknown) => {
  console.error(`probe failed: ${mask(e instanceof Error ? e.message : String(e))}`);
  process.exit(1);
});
