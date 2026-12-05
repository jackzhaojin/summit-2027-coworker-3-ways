/**
 * Which MCP tools the POC lets the agent call. A tool is read-only only when
 * its name has no write verb in any word AND either the server annotates it
 * readOnlyHint, or (no annotation) its first word is a read verb.
 * Everything else is blocked. Annotations are hints, so a name that says
 * "update" is blocked even if the server marks it read-only.
 */
import type { McpTool } from "../coworker/mcp-http.js";

const READ_VERBS = new Set([
  "get", "list", "search", "read", "find", "describe", "fetch", "query", "resolve",
  "lookup", "show", "view", "check", "count", "inspect", "whoami", "discover", "browse",
]);
const WRITE_VERBS = new Set([
  "create", "update", "patch", "put", "post", "delete", "remove", "publish", "unpublish",
  "replicate", "activate", "deactivate", "move", "copy", "rename", "upload", "write", "set",
  "add", "run", "start", "stop", "trigger", "execute", "import", "approve", "reject", "assign",
  "lock", "unlock", "save", "edit", "modify", "submit", "send", "restore", "rollback", "deploy",
  "invalidate", "purge", "generate", "apply", "enable", "disable", "insert", "append", "upsert",
]);

/** "get-aem-page_content", "listSites" -> ["get","aem","page","content"], ["list","sites"] */
export function nameWords(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

export function classify(t: McpTool): { readOnly: boolean; why: string } {
  const words = nameWords(t.name);
  const writeWord = words.find((w) => WRITE_VERBS.has(w));
  const a = t.annotations ?? {};
  if (writeWord) return { readOnly: false, why: `name has write verb "${writeWord}"` };
  if (a.destructiveHint === true) return { readOnly: false, why: "destructiveHint" };
  if (a.readOnlyHint === false) return { readOnly: false, why: "readOnlyHint=false" };
  if (a.readOnlyHint === true) return { readOnly: true, why: "readOnlyHint" };
  if (words[0] && READ_VERBS.has(words[0])) return { readOnly: true, why: `read verb "${words[0]}", no annotation` };
  return { readOnly: false, why: "not provably read-only" };
}
