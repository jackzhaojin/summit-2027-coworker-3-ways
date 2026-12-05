/**
 * Gate 1: Agent SDK hello world on your Claude subscription OAuth token.
 *
 *   npm run hello                 # positive run: only CLAUDE_CODE_OAUTH_TOKEN from .env
 *   npm run hello -- --no-token   # negative control: same isolated env, token withheld
 *
 * Pass criteria:
 *   - positive run returns a reply, init reports apiKeySource "none" (no API key),
 *     and the only auth variable in the child env is CLAUDE_CODE_OAUTH_TOKEN;
 *   - negative control fails to authenticate ("Not logged in"), which proves the
 *     isolated env has no other way in (no keychain login, no API key, no proxy).
 */
import { query, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { POC_ROOT } from "./lib/paths.js";
import {
  CLAUDE_CONFIG_DIR,
  ENV_FILE,
  assertOAuthToken,
  authVarNames,
  buildClaudeChildEnv,
  describeClaudeToken,
  readPocEnv,
  shellClaudeVarNames,
} from "./lib/claude-env.js";

const negative = process.argv.includes("--no-token");

function line(label: string, value: unknown) {
  console.log(`  ${label.padEnd(26)} ${value}`);
}

function maskEmail(email: string | undefined) {
  if (!email) return "(none)";
  const [user, domain] = email.split("@");
  return `${user?.slice(0, 1)}***@${domain ?? "?"}`;
}

async function main() {
  const pocEnv = readPocEnv();
  console.log(`\n=== Gate 1: Agent SDK hello world (${negative ? "NEGATIVE CONTROL: token withheld" : "positive run"}) ===`);
  line("POC .env", ENV_FILE);
  line("CLAUDE_CODE_OAUTH_TOKEN", describeClaudeToken(pocEnv.oauthToken));
  if (!negative) assertOAuthToken(pocEnv.oauthToken);

  const dropped = shellClaudeVarNames();
  line("shell vars dropped", dropped.length ? dropped.join(", ") : "(none)");

  const env = buildClaudeChildEnv({ oauthToken: negative ? undefined : pocEnv.oauthToken });
  line("child auth vars", authVarNames(env).join(", ") || "(none)");
  line("CLAUDE_CONFIG_DIR", CLAUDE_CONFIG_DIR);
  line("settingSources", "[] (no user/project/local settings)");

  const stderr: string[] = [];
  const q = query({
    prompt: "Reply with exactly this sentence and nothing else: Hello from the Claude Agent SDK.",
    options: {
      cwd: POC_ROOT,
      env,
      settingSources: [],
      tools: [],
      maxTurns: 1,
      persistSession: false,
      model: pocEnv.values.CLAUDE_MODEL || undefined,
      stderr: (d) => stderr.push(d),
    },
  });

  let ok = false;
  let failure = "";
  let apiKeySource = "";
  let tokenSource = "";
  try {
    for await (const m of q as AsyncIterable<SDKMessage>) {
      if (m.type === "system" && m.subtype === "init") {
        console.log("\n  -- SDK init --");
        apiKeySource = String(m.apiKeySource);
        line("apiKeySource", m.apiKeySource);
        line("model", m.model);
        line("claude_code_version", (m as { claude_code_version?: string }).claude_code_version ?? "?");
        try {
          const acct = await Promise.race([
            q.accountInfo(),
            new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 10_000)),
          ]);
          tokenSource = acct.tokenSource ?? "";
          line("account.tokenSource", acct.tokenSource ?? "(not reported)");
          line("account.apiKeySource", acct.apiKeySource ?? "(not reported)");
          line("account.subscriptionType", acct.subscriptionType ?? "(not reported)");
          line("account.apiProvider", acct.apiProvider ?? "(not reported)");
          line("account.email", maskEmail(acct.email));
        } catch (e) {
          line("accountInfo()", `unavailable (${(e as Error).message})`);
        }
      }
      if (m.type === "assistant") {
        const text = m.message.content
          .map((b) => (b.type === "text" ? b.text : ""))
          .join("")
          .trim();
        if (text) {
          console.log("\n  -- assistant --");
          console.log(`  ${text}`);
        }
      }
      if (m.type === "result") {
        console.log("\n  -- result --");
        line("subtype", m.subtype);
        line("is_error", m.is_error);
        line("duration_ms", m.duration_ms);
        line("total_cost_usd (notional)", m.total_cost_usd);
        if (m.subtype === "success" && !m.is_error) ok = true;
        else failure = m.subtype === "success" ? m.result : (m.errors ?? []).join("; ");
        if (m.subtype === "success" && m.is_error) line("result", m.result);
      }
    }
  } catch (e) {
    failure = (e as Error).message;
  }

  const errText = `${failure}\n${stderr.join("")}`;
  console.log("\n  -- verdict --");
  if (negative) {
    const notLoggedIn = /not logged in|\/login|invalid api key|authentication|401/i.test(errText);
    if (!ok && notLoggedIn) {
      line("NEGATIVE CONTROL", "PASS: without the token the isolated SDK cannot authenticate");
      line("error (first line)", firstLine(errText));
      return;
    }
    line("NEGATIVE CONTROL", ok ? "FAIL: the run succeeded with no token, so another credential leaked in" : "UNCLEAR");
    if (!ok) line("error", firstLine(errText));
    process.exitCode = 1;
    return;
  }
  if (ok && apiKeySource !== "none") {
    line("GATE 1", `FAIL: the SDK reports apiKeySource=${apiKeySource}, so an API key was used`);
    process.exitCode = 1;
  } else if (ok) {
    line("RAN ON", `CLAUDE_CODE_OAUTH_TOKEN (only credential in the child env; apiKeySource=none, tokenSource=${tokenSource || "?"})`);
    line("GATE 1", "PASS");
  } else {
    line("GATE 1", "FAIL");
    line("error", firstLine(errText));
    process.exitCode = 1;
  }
}

function firstLine(s: string) {
  return s.trim().split("\n").find((l) => l.trim()) ?? "(no message)";
}

main().catch((e) => {
  console.error(`\nERROR: ${(e as Error).message}`);
  process.exit(1);
});
