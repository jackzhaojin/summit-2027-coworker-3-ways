/**
 * Local state for the Adobe side, under the auth dir (default <app>/.adobe-auth/<server>/,
 * gitignored, 0700/0600). Copied from the POC.
 *   discovery.json  public OAuth metadata (no secrets)
 *   client.json     dynamic client registration result (may hold a client_secret)
 *   tokens.json     access / refresh tokens
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AUTH_DIR, BROWSER_PROFILE_DIR as PROFILE_DIR } from "../config.js";

export const BROWSER_PROFILE_DIR = PROFILE_DIR;

export function serverDir(server: string): string {
  const d = join(AUTH_DIR, server);
  mkdirSync(d, { recursive: true, mode: 0o700 });
  try {
    chmodSync(AUTH_DIR, 0o700);
    chmodSync(d, 0o700);
  } catch {
    /* Windows: file modes do not apply */
  }
  return d;
}

export function readJson<T>(path: string): T | undefined {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T) : undefined;
}

export function writeSecretJson(path: string, data: unknown) {
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  try {
    chmodSync(path, 0o600);
  } catch {
    /* Windows */
  }
}
