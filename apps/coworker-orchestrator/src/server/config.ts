/**
 * App settings, read from this app's .env (gitignored) without loading it into process.env,
 * so no setting leaks into the Claude Code child process by accident.
 *
 * Paths can be pointed elsewhere with plain environment variables (none starts with CLAUDE
 * or ANTHROPIC, which the child-env builder strips):
 *   ORCH_ENV_FILE        the .env to read (default: <app>/.env)
 *   ORCH_TOKEN_ENV_FILE  another .env to take CLAUDE_CODE_OAUTH_TOKEN from when ours has none,
 *                        e.g. the POC's, so a token pasted once serves both
 *   ORCH_ADOBE_AUTH_DIR  Adobe OAuth cache (default: <app>/.adobe-auth), e.g. the POC's cache
 *   ORCH_RUNS_DIR        run logs (default: <app>/.runs)
 *   ORCH_CAMPAIGNS_FILE  the campaign data the twin's stage and the mock read
 *                        (default: the campaign approvals MCP server's data file)
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "dotenv";
import type { CoworkerMode } from "../shared/events.js";

export const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const APP_NAME = "coworker-orchestrator";
export const APP_VERSION: string = JSON.parse(readFileSync(join(APP_ROOT, "package.json"), "utf8")).version;
export const SDK_VERSION: string | undefined = (() => {
  try {
    return JSON.parse(readFileSync(join(APP_ROOT, "node_modules/@anthropic-ai/claude-agent-sdk/package.json"), "utf8")).version;
  } catch {
    return undefined;
  }
})();

const abs = (p: string) => (isAbsolute(p) ? p : resolve(process.cwd(), p));

export const ENV_FILE = process.env.ORCH_ENV_FILE ? abs(process.env.ORCH_ENV_FILE) : join(APP_ROOT, ".env");
export const TOKEN_ENV_FILE = process.env.ORCH_TOKEN_ENV_FILE ? abs(process.env.ORCH_TOKEN_ENV_FILE) : undefined;
export const AUTH_DIR = process.env.ORCH_ADOBE_AUTH_DIR ? abs(process.env.ORCH_ADOBE_AUTH_DIR) : join(APP_ROOT, ".adobe-auth");
export const RUNS_DIR = process.env.ORCH_RUNS_DIR ? abs(process.env.ORCH_RUNS_DIR) : join(APP_ROOT, ".runs");
export const BROWSER_PROFILE_DIR = join(APP_ROOT, ".browser-profile");
export const CLAUDE_CONFIG_DIR = join(APP_ROOT, ".claude-config");
export const FIXTURES_DIR = join(APP_ROOT, "fixtures");
export const WEB_DIST = join(APP_ROOT, "dist", "web");

/** Credentials this app refuses to accept from its .env. */
const FORBIDDEN = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"] as const;

export interface AppConfig {
  /** Values parsed from .env. May hold secrets: never print. */
  values: Record<string, string>;
  oauthToken?: string;
  /** Which file the token came from (path only). */
  tokenFile?: string;
  model?: string;
  coworkerMode: CoworkerMode;
  orgId?: string;
  aem: boolean;
  webhookSecret?: string;
  /** Needed for API calls from any host but loopback (DASHBOARD_TOKEN). */
  dashboardToken?: string;
  port: number;
  host: string;
  /** Extra Host values (host:port) the API answers, beyond loopback. ALLOWED_HOSTS, comma-separated. */
  allowedHosts: string[];
  /** Extra strings the dashboard masks (org names and the like), comma-separated in REDACT_TERMS. */
  redactTerms: string[];
  /** Mock Coworker latency multiplier (1 = 2.5 to 6 seconds per ask_aep_agent turn). */
  mockLatency: number;
}

function readEnvFile(path: string): Record<string, string> {
  return existsSync(path) ? parse(readFileSync(path)) : {};
}

export function loadConfig(): AppConfig {
  const values = readEnvFile(ENV_FILE);
  for (const key of FORBIDDEN) {
    if (values[key]?.trim()) throw new Error(`${ENV_FILE} sets ${key}. This app runs on CLAUDE_CODE_OAUTH_TOKEN only; remove ${key}.`);
  }
  let oauthToken = values.CLAUDE_CODE_OAUTH_TOKEN?.trim() || undefined;
  let tokenFile = oauthToken ? ENV_FILE : undefined;
  if (!oauthToken && TOKEN_ENV_FILE) {
    const other = readEnvFile(TOKEN_ENV_FILE);
    oauthToken = other.CLAUDE_CODE_OAUTH_TOKEN?.trim() || undefined;
    if (oauthToken) tokenFile = TOKEN_ENV_FILE;
  }
  const get = (k: string) => (process.env[k] ?? values[k] ?? "").trim();
  const mode = get("COWORKER_MODE").toLowerCase();
  return {
    values,
    oauthToken,
    tokenFile,
    model: values.CLAUDE_MODEL?.trim() || undefined,
    coworkerMode: mode === "live" ? "live" : "mock",
    orgId: get("COWORKER_ORG_ID") || undefined,
    aem: /^(on|true|1|yes)$/i.test(get("AEM_MCP")),
    webhookSecret: get("WEBHOOK_SECRET") || undefined,
    dashboardToken: get("DASHBOARD_TOKEN") || undefined,
    port: Number(get("PORT") || 4280),
    host: get("HOST") || "127.0.0.1",
    allowedHosts: get("ALLOWED_HOSTS")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    redactTerms: get("REDACT_TERMS")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    mockLatency: Number(get("MOCK_LATENCY") || 1),
  };
}

/** Describe a Claude token by family only: never the value. */
export function describeClaudeToken(token: string | undefined): string {
  if (!token) return "not set";
  const family = /^sk-ant-oat\d\d-/.test(token)
    ? "OAuth token from `claude setup-token` (sk-ant-oat…)"
    : /^sk-ant-api\d\d-/.test(token)
      ? "API KEY (sk-ant-api…), not an OAuth token"
      : "unknown format";
  return `${family}, ${token.length} chars`;
}

export function assertOAuthToken(token: string | undefined): asserts token is string {
  if (!token) {
    throw new Error(
      `CLAUDE_CODE_OAUTH_TOKEN is not set in ${ENV_FILE}. Run \`claude setup-token\` and paste the token there yourself.`,
    );
  }
  if (/^sk-ant-api\d\d-/.test(token)) {
    throw new Error("CLAUDE_CODE_OAUTH_TOKEN holds an API key (sk-ant-api…). Use a subscription token from `claude setup-token`.");
  }
}
