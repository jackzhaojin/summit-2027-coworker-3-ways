/**
 * Which tools a run may call, decided before the run starts and shown in the dashboard.
 *
 *   allow  pre-approved by exact name (read-only tools, story tools)
 *   ask    a person approves each call in the dashboard (ask_coworker with coworkerActions=ask)
 *   deny   never called: write tools, destructive tools, widget-internal tools, the ask tool's
 *          old name, and ask_coworker unless the run names it
 *
 * ask_coworker always goes through canUseTool, even when allowed, so the Coworker relay rule
 * (an input_required turn is answered by a person, verbatim) and the org pin are enforced in
 * code for every call.
 */
import { ASK_TOOL, LEGACY_ASK_TOOL } from "../../shared/coworker.js";
import type { CoworkerActions, ToolPolicyEntry } from "../../shared/events.js";
import type { Connection } from "../coworker/connect.js";
import { classify } from "./readonly.js";

/** Tools that start work inside Adobe and run only when the run names them. */
export const COWORKER_ACTION_TOOLS = new Set([ASK_TOOL]);
/** Tools the model must never call. */
const NEVER = new Map([
  ["get_suspend_resolution", "widget-internal: Coworker says only its own UI widget calls it"],
  // Named here so that no annotation could ever get it classified as a read-only tool.
  [LEGACY_ASK_TOOL, `the old name of ${ASK_TOOL}; new runs never call it`],
]);

/**
 * Why a run may not start on this connection: Coworker does not offer the ask tool under the
 * name this app's policy, relay rule and org pin are written for. Adobe renamed it once, and a
 * run that went on would lose Coworker, or its guards, without saying so.
 */
export function askToolProblem(conn: Pick<Connection, "key" | "label" | "tools">): string | undefined {
  if (conn.key !== "coworker") return undefined;
  const names = conn.tools.map((t) => t.name);
  if (names.includes(ASK_TOOL)) return undefined;
  const offers = names.includes(LEGACY_ASK_TOOL) ? `It offers ${LEGACY_ASK_TOOL}, the old name of that tool.` : `It offers: ${names.join(", ") || "no tools"}.`;
  return `${conn.label} does not offer ${ASK_TOOL}, the tool this app asks Coworker with. ${offers} The run did not start and nothing was asked. Check the server with \`npm run probe -- tools\`, then update ASK_TOOL in src/shared/coworker.ts.`;
}

export function decideTools(conn: Connection, actions: CoworkerActions): ToolPolicyEntry[] {
  return conn.tools.map((t) => {
    const base = {
      name: t.name,
      title: t.title,
      readOnlyHint: t.annotations?.readOnlyHint,
      destructiveHint: t.annotations?.destructiveHint,
    };
    const never = NEVER.get(t.name);
    if (never) return { ...base, decision: "deny", why: never };
    if (t.annotations?.destructiveHint) return { ...base, decision: "deny", why: "destructiveHint: never allowed" };
    if (conn.key === "coworker" && COWORKER_ACTION_TOOLS.has(t.name)) {
      if (actions === "allow") return { ...base, decision: "allow", why: "named for this run: each call starts a Coworker conversation" };
      if (actions === "ask") return { ...base, decision: "ask", why: "a person approves each call in the dashboard" };
      return { ...base, decision: "deny", why: "starts a Coworker conversation in Adobe; not named for this run" };
    }
    const c = classify(t);
    return { ...base, decision: c.readOnly ? "allow" : "deny", why: c.why };
  });
}

export const fqName = (server: string, tool: string) => `mcp__${server}__${tool}`;

export function parseFq(fq: string): { server: string | null; tool: string } {
  const m = /^mcp__([^_]+(?:_[^_]+)*?)__(.+)$/.exec(fq);
  return m ? { server: m[1]!, tool: m[2]! } : { server: null, tool: fq };
}
