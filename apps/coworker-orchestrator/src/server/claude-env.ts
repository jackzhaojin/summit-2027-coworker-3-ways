/**
 * Which Claude credential the Agent SDK runs on, decided here and nowhere else.
 * Copied from the POC (references/poc/claude/cx-coworker-agent-sdk-poc/src/lib/claude-env.ts).
 *
 * The SDK spawns the bundled Claude Code binary, which authenticates with whatever it finds:
 * ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, a proxy in ANTHROPIC_BASE_URL,
 * CLAUDE_CODE_OAUTH_TOKEN, or the interactive `claude /login` in the OS keychain. A shell
 * started from Claude Code carries ANTHROPIC_BASE_URL and many CLAUDE_CODE_* variables.
 * So the child env is built from an ALLOWLIST:
 *   - only plain OS variables pass through (PATH, HOME, locale, temp dir, Windows system vars,
 *     proxy and CA vars);
 *   - every ANTHROPIC_* and CLAUDE* shell variable is dropped;
 *   - CLAUDE_CONFIG_DIR points at an app-local folder with no login in it;
 *   - CLAUDE_CODE_OAUTH_TOKEN comes from this app's .env only.
 */
import { mkdirSync } from "node:fs";
import { APP_NAME, APP_VERSION, CLAUDE_CONFIG_DIR } from "./config.js";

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

export function buildClaudeChildEnv(opts: { oauthToken?: string; extra?: Record<string, string> }): Record<string, string> {
  mkdirSync(CLAUDE_CONFIG_DIR, { recursive: true, mode: 0o700 });
  const env: Record<string, string> = {};
  for (const key of PASS_THROUGH) {
    const v = process.env[key];
    if (v !== undefined) env[key] = v;
  }
  env.CLAUDE_CONFIG_DIR = CLAUDE_CONFIG_DIR;
  env.CLAUDE_AGENT_SDK_CLIENT_APP = `${APP_NAME}/${APP_VERSION}`;
  env.DISABLE_AUTOUPDATER = "1";
  env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = "1";
  if (opts.oauthToken) env.CLAUDE_CODE_OAUTH_TOKEN = opts.oauthToken;
  Object.assign(env, opts.extra ?? {});
  return env;
}

/** Names of shell variables the child env drops (for diagnostics). */
export function shellClaudeVarNames(): string[] {
  return Object.keys(process.env)
    .filter((k) => k.startsWith("ANTHROPIC_") || k.startsWith("CLAUDE") || k === "AWS_BEARER_TOKEN_BEDROCK")
    .sort();
}
