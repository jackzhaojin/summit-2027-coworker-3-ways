import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "./helpers.js";

const dir = tempDir();
const envFile = join(dir, ".env");
const tokenFile = join(dir, "other.env");
process.env.ORCH_ENV_FILE = envFile;
process.env.ORCH_TOKEN_ENV_FILE = tokenFile;
for (const k of ["COWORKER_MODE", "COWORKER_ORG_ID", "AEM_MCP", "WEBHOOK_SECRET", "PORT", "HOST", "ALLOWED_HOSTS", "REDACT_TERMS", "MOCK_LATENCY"]) delete process.env[k];
// Shell variables the child env must drop.
process.env.ANTHROPIC_BASE_URL = "https://proxy.example";
process.env.ANTHROPIC_API_KEY = "sk-ant-api03-shell";
process.env.CLAUDE_CODE_ENTRYPOINT = "cli";
process.env.CLAUDE_CODE_OAUTH_TOKEN = "sk-ant-oat01-from-the-shell";
const cfgMod = await import("../src/server/config.js");
const envMod = await import("../src/server/claude-env.js");

const FAKE_TOKEN = "sk-ant-oat01-" + "x".repeat(95);

test("settings come from the .env file, with defaults", () => {
  writeFileSync(envFile, "COWORKER_MODE=live\nCOWORKER_ORG_ID=ORG\nAEM_MCP=on\nREDACT_TERMS=Acme, Example Co ,\nALLOWED_HOSTS=Demo.Local:4280\nMOCK_LATENCY=0.2\n");
  writeFileSync(tokenFile, "");
  const c = cfgMod.loadConfig();
  assert.equal(c.coworkerMode, "live");
  assert.equal(c.orgId, "ORG");
  assert.equal(c.aem, true);
  assert.deepEqual(c.redactTerms, ["Acme", "Example Co"]);
  assert.deepEqual(c.allowedHosts, ["demo.local:4280"]);
  assert.equal(c.mockLatency, 0.2);
  assert.equal(c.port, 4280);
  assert.equal(c.host, "127.0.0.1");
  assert.equal(c.oauthToken, undefined, "the shell's CLAUDE_CODE_OAUTH_TOKEN is never used");
});

test("the token comes from the app's .env, else from ORCH_TOKEN_ENV_FILE", () => {
  writeFileSync(envFile, "");
  writeFileSync(tokenFile, `CLAUDE_CODE_OAUTH_TOKEN=${FAKE_TOKEN}\n`);
  let c = cfgMod.loadConfig();
  assert.equal(c.oauthToken, FAKE_TOKEN);
  assert.equal(c.tokenFile, tokenFile);
  writeFileSync(envFile, `CLAUDE_CODE_OAUTH_TOKEN=${FAKE_TOKEN}y\n`);
  c = cfgMod.loadConfig();
  assert.equal(c.oauthToken, `${FAKE_TOKEN}y`);
  assert.equal(c.tokenFile, envFile);
  assert.equal(c.coworkerMode, "mock");
});

test("API keys are refused, in the file and in the token slot", () => {
  writeFileSync(envFile, "ANTHROPIC_API_KEY=sk-ant-api03-zzz\n");
  assert.throws(() => cfgMod.loadConfig(), /ANTHROPIC_API_KEY/);
  writeFileSync(envFile, "ANTHROPIC_AUTH_TOKEN=x\n");
  assert.throws(() => cfgMod.loadConfig(), /ANTHROPIC_AUTH_TOKEN/);
  assert.throws(() => cfgMod.assertOAuthToken("sk-ant-api03-abc"), /API key/);
  assert.throws(() => cfgMod.assertOAuthToken(undefined), /not set/);
  assert.doesNotThrow(() => cfgMod.assertOAuthToken(FAKE_TOKEN));
});

test("tokens are described by family and length only", () => {
  const d = cfgMod.describeClaudeToken(FAKE_TOKEN);
  assert.match(d, /setup-token/);
  assert.ok(!d.includes(FAKE_TOKEN.slice(12, 30)));
  assert.match(cfgMod.describeClaudeToken("sk-ant-api03-x"), /API KEY/);
  assert.equal(cfgMod.describeClaudeToken(undefined), "not set");
});

test("the child env is an allowlist: no shell ANTHROPIC or CLAUDE variables get through", () => {
  const env = envMod.buildClaudeChildEnv({ oauthToken: FAKE_TOKEN, extra: { MCP_PROTOCOL_NEGOTIATION: "legacy" } });
  assert.equal(env.CLAUDE_CODE_OAUTH_TOKEN, FAKE_TOKEN);
  assert.equal(env.ANTHROPIC_BASE_URL, undefined);
  assert.equal(env.ANTHROPIC_API_KEY, undefined);
  assert.equal(env.CLAUDE_CODE_ENTRYPOINT, undefined);
  assert.equal(env.CLAUDE_CONFIG_DIR, cfgMod.CLAUDE_CONFIG_DIR);
  assert.equal(env.MCP_PROTOCOL_NEGOTIATION, "legacy");
  assert.equal(env.PATH, process.env.PATH);
  const none = envMod.buildClaudeChildEnv({});
  assert.equal(none.CLAUDE_CODE_OAUTH_TOKEN, undefined, "the negative-control shape: no credential at all");
  assert.ok(envMod.shellClaudeVarNames().includes("ANTHROPIC_BASE_URL"));
});
