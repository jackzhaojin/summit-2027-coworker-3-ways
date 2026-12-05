/**
 * Which Claude credential the Agent SDK runs on, decided here and nowhere else.
 *
 * The SDK spawns the bundled Claude Code binary. That binary authenticates with
 * whatever it finds: ANTHROPIC_API_KEY first, then ANTHROPIC_AUTH_TOKEN, a proxy
 * named by ANTHROPIC_BASE_URL, CLAUDE_CODE_OAUTH_TOKEN, or the interactive
 * `claude /login` stored in the OS keychain. The shell that launches the POC
 * may itself be a Claude Code session, which exports
 * ANTHROPIC_BASE_URL and a set of CLAUDE_CODE_* variables. Any of those could
 * make a run pass on a credential other than the one we meant.
 *
 * So the child env is built from an ALLOWLIST, not from process.env:
 *   - only plain OS variables (PATH, HOME, locale, temp dir) pass through,
 *   - every ANTHROPIC_* and CLAUDE* variable from the shell is dropped (names are reported),
 *   - CLAUDE_CONFIG_DIR points at a POC-local folder with no login in it,
 *   - CLAUDE_CODE_OAUTH_TOKEN comes from this POC's .env only (parsed, never loaded into process.env).
 *
 * Token values are never printed. Only names, lengths and the token family prefix.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "dotenv";
import { POC_ROOT } from "./paths.js";

export const ENV_FILE = join(POC_ROOT, ".env");
/** Isolated Claude Code config dir: no keychain login, no settings, no MCP config. */
export const CLAUDE_CONFIG_DIR = join(POC_ROOT, ".claude-config");

/** OS variables the child process may inherit. Everything else is dropped. */
const PASS_THROUGH = [
  "PATH",
  "HOME",
  "USER",
  "LOGNAME",
  "SHELL",
  "TMPDIR",
  "LANG",
  "LC_ALL",
  "LC_CTYPE",
  "TERM",
  // Windows needs these for the CLI binary to start and reach the network.
  "SystemRoot",
  "windir",
  "ComSpec",
  "PATHEXT",
  "TEMP",
  "TMP",
  "USERPROFILE",
  "APPDATA",
  "LOCALAPPDATA",
  "HOMEDRIVE",
  "HOMEPATH",
  "ProgramData",
  "ProgramFiles",
  // Corporate proxies / custom CAs.
  "HTTPS_PROXY",
  "HTTP_PROXY",
  "NO_PROXY",
  "https_proxy",
  "http_proxy",
  "no_proxy",
  "NODE_EXTRA_CA_CERTS",
] as const;

/** Credentials this POC refuses to accept from its own .env. */
const FORBIDDEN_IN_DOTENV = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"] as const;

export interface PocEnv {
  /** Parsed .env of this POC (values are secrets: do not print). */
  values: Record<string, string>;
  oauthToken?: string;
}

export function readPocEnv(): PocEnv {
  const values = existsSync(ENV_FILE) ? parse(readFileSync(ENV_FILE)) : {};
  for (const key of FORBIDDEN_IN_DOTENV) {
    if (values[key]?.trim()) {
      throw new Error(
        `${ENV_FILE} sets ${key}. This POC runs on CLAUDE_CODE_OAUTH_TOKEN only; remove ${key} from the file.`,
      );
    }
  }
  const oauthToken = values.CLAUDE_CODE_OAUTH_TOKEN?.trim() || undefined;
  return { values, oauthToken };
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
    throw new Error(
      "CLAUDE_CODE_OAUTH_TOKEN holds an API key (sk-ant-api…). Use a subscription token from `claude setup-token`.",
    );
  }
}

/** Names of shell variables that could authenticate or redirect the CLI. */
export function shellClaudeVarNames(): string[] {
  return Object.keys(process.env)
    .filter((k) => k.startsWith("ANTHROPIC_") || k.startsWith("CLAUDE") || k === "AWS_BEARER_TOKEN_BEDROCK")
    .sort();
}

export interface ChildEnvOptions {
  /** The one credential to hand the CLI. Omit for the negative control. */
  oauthToken?: string;
  /** Extra non-secret variables. */
  extra?: Record<string, string>;
}

export function buildClaudeChildEnv(opts: ChildEnvOptions): Record<string, string> {
  mkdirSync(CLAUDE_CONFIG_DIR, { recursive: true, mode: 0o700 });
  const env: Record<string, string> = {};
  for (const key of PASS_THROUGH) {
    const v = process.env[key];
    if (v !== undefined) env[key] = v;
  }
  env.CLAUDE_CONFIG_DIR = CLAUDE_CONFIG_DIR;
  env.CLAUDE_AGENT_SDK_CLIENT_APP = "cx-coworker-agent-sdk-poc/0.1.0";
  // Keep the isolated CLI quiet and local.
  env.DISABLE_AUTOUPDATER = "1";
  env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = "1";
  if (opts.oauthToken) env.CLAUDE_CODE_OAUTH_TOKEN = opts.oauthToken;
  Object.assign(env, opts.extra ?? {});
  return env;
}

/** Names of the auth-relevant variables in a child env, for the run report. */
export function authVarNames(env: Record<string, string>): string[] {
  return Object.keys(env)
    .filter((k) => k.startsWith("ANTHROPIC_") || k === "CLAUDE_CODE_OAUTH_TOKEN" || k === "AWS_BEARER_TOKEN_BEDROCK")
    .sort();
}
