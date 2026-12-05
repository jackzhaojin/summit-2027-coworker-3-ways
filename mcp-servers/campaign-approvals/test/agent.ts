// Agent test: a real Claude agent loads the plugin (plugins/campaign-approvals: its skill and its
// MCP server) and answers a campaign status question by calling the deployed server.
//
//   npm run test:agent
//
// It runs the Claude Agent SDK on CLAUDE_CODE_OAUTH_TOKEN (from `claude setup-token`), read from
// TOKEN_ENV_FILE (default: this folder's .env, which is gitignored). The child process gets an
// environment built from an allowlist, so no ANTHROPIC_* or CLAUDE* shell variable decides which
// credential runs, and a config folder with no login in it. One run costs one short agent session.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { query } from "@anthropic-ai/claude-agent-sdk";
import raw from "../data/campaigns.json" with { type: "json" };

const PKG = join(dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN_DIR = resolve(PKG, "..", "..", "plugins", "campaign-approvals");
const TOOL = (name: string) => `mcp__plugin_campaign-approvals_campaign-approvals__${name}`;
const LIST = TOOL("list_campaign_approvals");
const GET = TOOL("get_campaign_approval");

const QUESTION =
  "Which Trail Season campaigns are approved and ready to launch? The Ultralight Pack Launch shows as approved: " +
  "is it actually ready, and if not, what is missing and who owns it? Check the campaign approvals system rather than guessing.";

function readToken(): string {
  const file = resolve(PKG, process.env.TOKEN_ENV_FILE ?? ".env");
  if (!existsSync(file)) throw new Error(`No ${file}. Put CLAUDE_CODE_OAUTH_TOKEN from \`claude setup-token\` there, or set TOKEN_ENV_FILE.`);
  const line = readFileSync(file, "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith("CLAUDE_CODE_OAUTH_TOKEN="));
  const token = line?.slice("CLAUDE_CODE_OAUTH_TOKEN=".length).trim().replace(/^["']|["']$/g, "");
  if (!token) throw new Error(`${file} has no CLAUDE_CODE_OAUTH_TOKEN.`);
  if (token.startsWith("sk-ant-api")) throw new Error("CLAUDE_CODE_OAUTH_TOKEN holds an API key. Use a subscription token from `claude setup-token`.");
  return token;
}

const PASS_THROUGH = ["PATH", "HOME", "USER", "LOGNAME", "SHELL", "TMPDIR", "LANG", "LC_ALL", "TERM", "SystemRoot", "windir", "ComSpec", "PATHEXT", "TEMP", "TMP", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "NODE_EXTRA_CA_CERTS"];

function childEnv(token: string): Record<string, string> {
  const configDir = join(PKG, ".claude-config");
  mkdirSync(configDir, { recursive: true, mode: 0o700 });
  const env: Record<string, string> = {};
  for (const k of PASS_THROUGH) if (process.env[k] !== undefined) env[k] = process.env[k]!;
  return { ...env, CLAUDE_CONFIG_DIR: configDir, CLAUDE_CODE_OAUTH_TOKEN: token, DISABLE_AUTOUPDATER: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" };
}

async function main() {
  const token = readToken();
  const started = Date.now();
  const calls: { name: string; input: unknown }[] = [];
  let init: { mcp_servers?: { name: string; status: string }[]; tools?: string[] } | undefined;
  let answer = "";
  let resultInfo = "";

  const q = query({
    prompt: QUESTION,
    options: {
      cwd: tmpdir(),
      env: childEnv(token),
      plugins: [{ type: "local", path: PLUGIN_DIR }],
      settingSources: [],
      allowedTools: [LIST, GET, "Skill"],
      maxTurns: 12,
    },
  });
  for await (const m of q) {
    const msg = m as { type: string; subtype?: string; message?: { content?: { type: string; name?: string; input?: unknown }[] }; result?: string; total_cost_usd?: number; num_turns?: number };
    if (msg.type === "system" && msg.subtype === "init") init = m as typeof init;
    if (msg.type === "assistant") for (const c of msg.message?.content ?? []) if (c.type === "tool_use") calls.push({ name: c.name ?? "", input: c.input });
    if (msg.type === "result") {
      answer = msg.result ?? "";
      resultInfo = `${msg.subtype}, ${msg.num_turns} turns, $${(msg.total_cost_usd ?? 0).toFixed(3)} notional`;
    }
  }

  const failures: string[] = [];
  const server = init?.mcp_servers?.find((s) => s.name === "plugin:campaign-approvals:campaign-approvals");
  if (server?.status !== "connected") failures.push(`the plugin's MCP server is not connected: ${JSON.stringify(init?.mcp_servers)}`);
  for (const t of [LIST, GET]) if (!init?.tools?.includes(t)) failures.push(`tool ${t} is not offered to the agent`);
  if (!calls.some((c) => c.name === LIST)) failures.push("the agent never called list_campaign_approvals");
  if (!calls.some((c) => c.name === GET)) failures.push("the agent never called get_campaign_approval");
  // Facts that exist only in data/campaigns.json, so a right answer means the agent fetched them.
  const owner = raw.campaigns.find((c) => c.id === "TS-105")!.blockers[0]!.owner.split(",")[0]!;
  for (const fact of ["TS-108", owner]) if (!answer.includes(fact)) failures.push(`the answer does not mention ${fact}`);

  console.log(`Agent: ${resultInfo}, ${((Date.now() - started) / 1000).toFixed(1)} s`);
  console.log(`MCP server: ${server?.name} ${server?.status}`);
  for (const c of calls) console.log(`  called ${c.name.replace("mcp__plugin_campaign-approvals_campaign-approvals__", "")} ${JSON.stringify(c.input)}`);
  console.log(`\nAnswer:\n${answer}\n`);
  if (failures.length) {
    console.log(`FAIL\n- ${failures.join("\n- ")}`);
    process.exit(1);
  }
  console.log("PASS: the agent loaded the plugin, called both tools on the deployed server, and answered from the data.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
