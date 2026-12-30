// For the person who holds the OpenRouter key: copy it in the browser, then run `npm run key`.
// It checks the clipboard with OpenRouter, saves the key to .dev.vars (gitignored, for local tests)
// and to the Worker's secret, then empties the clipboard. The key is never printed.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PKG = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const WIN = process.platform === "win32";
const read = () => (WIN ? spawnSync("powershell", ["-NoProfile", "-Command", "Get-Clipboard"], { encoding: "utf8" }) : spawnSync("pbpaste", { encoding: "utf8" })).stdout?.trim() ?? "";
const clear = () => (WIN ? spawnSync("powershell", ["-NoProfile", "-Command", "Set-Clipboard -Value ' '"]) : spawnSync("pbcopy", { input: "" }));

const [major, minor] = process.versions.node.split(".").map(Number) as [number, number];
if (major < 22 || (major === 22 && minor < 19)) {
  console.error(`This needs Node 22.19 or newer for Cloudflare's tool, and this terminal has ${process.versions.node}. Run \`nvm use\` first. Nothing was saved.`);
  process.exit(1);
}

const key = read();
if (!/^sk-or-[\w-]{20,}$/.test(key)) {
  console.error("The clipboard does not hold an OpenRouter key (sk-or-...). Copy it first, then run this again.");
  process.exit(1);
}
const r = await fetch("https://openrouter.ai/api/v1/key", { headers: { authorization: `Bearer ${key}` } });
if (!r.ok) {
  console.error(`OpenRouter does not accept this key (${r.status}). Nothing was saved.`);
  process.exit(1);
}
const info = ((await r.json()) as { data?: { limit?: number | null; free_model_daily_requests?: unknown; expires_at?: string } }).data;
console.log(`OpenRouter accepts the key. Credit limit: ${info?.limit ?? "none"} USD. Expires: ${info?.expires_at ?? "never"}. Free requests a day: ${JSON.stringify(info?.free_model_daily_requests ?? "not reported")}.`);

writeFileSync(join(PKG, ".dev.vars"), `OPENROUTER_API_KEY=${key}\n`, { mode: 0o600 });
console.log("Saved to .dev.vars for local tests.");
const wrangler = join(PKG, "node_modules", "wrangler", "bin", "wrangler.js");
const put = spawnSync(process.execPath, [wrangler, "secret", "put", "OPENROUTER_API_KEY"], { cwd: PKG, input: key, encoding: "utf8" });
if (put.status !== 0) {
  console.error(`Cloudflare did not take the secret:\n${(put.stderr || put.stdout || "").replaceAll(key, "<key>").slice(-600)}`);
  process.exit(1);
}
clear();
console.log("Saved as the Worker's secret, and the clipboard is empty. Done.");
