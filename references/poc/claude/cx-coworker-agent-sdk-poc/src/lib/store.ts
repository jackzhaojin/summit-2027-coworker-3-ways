/**
 * Local state for the Adobe side, under .adobe-auth/<server>/ (gitignored, 0700/0600).
 *   discovery.json  public OAuth metadata (no secrets)
 *   client.json     dynamic client registration result (may hold a client_secret)
 *   tokens.json     access / refresh / id tokens
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { POC_ROOT } from "./paths.js";

export const AUTH_DIR = join(POC_ROOT, ".adobe-auth");
export const BROWSER_PROFILE_DIR = join(POC_ROOT, ".browser-profile");
export const DEBUG_DIR = join(POC_ROOT, ".debug");

export function serverDir(server: string): string {
  const d = join(AUTH_DIR, server);
  mkdirSync(d, { recursive: true, mode: 0o700 });
  chmodSync(AUTH_DIR, 0o700);
  chmodSync(d, 0o700);
  return d;
}

export function readJson<T>(path: string): T | undefined {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T) : undefined;
}

export function writeSecretJson(path: string, data: unknown) {
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  chmodSync(path, 0o600);
}

export function writeDebugJson(name: string, data: unknown): string {
  mkdirSync(DEBUG_DIR, { recursive: true, mode: 0o700 });
  const p = join(DEBUG_DIR, name);
  writeFileSync(p, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  return p;
}
