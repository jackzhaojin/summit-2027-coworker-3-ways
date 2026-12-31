/**
 * What the digital twin knows, for the stage (pattern 2): the firm's calendar, its people and
 * its playbooks. Semantic memory (what and who) comes from the made-up campaign data the
 * campaign approvals MCP server serves, read by path; procedural memory (how) from
 * fixtures/twin/playbooks.json.
 *
 * Approval status is left out on purpose: no status, decision, blocker or asset state leaves
 * this file. The twin does not know it. It lives in the approvals system outside Adobe, and the
 * stage colours a campaign only from what Coworker answers.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { APP_ROOT, FIXTURES_DIR } from "./config.js";

export interface TwinCampaign {
  id: string;
  name: string;
  launchDate: string;
}
export interface TwinPerson {
  name: string;
  role: string;
}
export interface TwinPlaybook {
  id: string;
  name: string;
  steps: string[];
  /** The step that needs approval status, which the twin gets from Coworker. */
  needsApprovalStatus?: number;
  /** Steps a run checks with a yes or no from Coworker: the work item's trigger source, and the step. */
  checks?: Record<string, number>;
}
export interface TwinMemory {
  firm: string;
  calendar: TwinCampaign[];
  people: TwinPerson[];
  playbooks: TwinPlaybook[];
}

export const CAMPAIGNS_FILE = process.env.ORCH_CAMPAIGNS_FILE
  ? resolve(process.env.ORCH_CAMPAIGNS_FILE)
  : join(APP_ROOT, "..", "..", "mcp-servers", "campaign-approvals", "data", "campaigns.json");
const PLAYBOOKS_FILE = join(FIXTURES_DIR, "twin", "playbooks.json");

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** "Chris Tan, Localization lead" -> a person; "Product team" (no role) is not one. */
function personFrom(v: unknown): TwinPerson | undefined {
  if (v && typeof v === "object") {
    const o = v as Raw;
    return str(o.name) && str(o.role) ? { name: str(o.name), role: str(o.role) } : undefined;
  }
  const m = /^([^,]+),\s*(.+)$/.exec(str(v));
  return m ? { name: m[1]!.trim(), role: m[2]!.trim() } : undefined;
}

/** Seniority first, so the list reads like an org chart; otherwise the order people appear. */
const RANK: Array<[RegExp, number]> = [
  [/\bVP\b|vice president|chief/i, 0],
  [/director/i, 1],
  [/manager|lead/i, 2],
];
const rank = (role: string) => RANK.find(([re]) => re.test(role))?.[1] ?? 3;

export function loadTwin(): TwinMemory {
  const data = JSON.parse(readFileSync(CAMPAIGNS_FILE, "utf8")) as Raw;
  const campaigns = (Array.isArray(data.campaigns) ? data.campaigns : []) as Raw[];
  const calendar = campaigns
    .map((c) => ({ id: str(c.id), name: str(c.name), launchDate: str(c.launchDate) }))
    .filter((c) => c.id && c.name && /^\d{4}-\d{2}-\d{2}$/.test(c.launchDate))
    .sort((a, b) => a.launchDate.localeCompare(b.launchDate) || a.id.localeCompare(b.id));

  const seen = new Map<string, TwinPerson & { order: number }>();
  const add = (p: TwinPerson | undefined) => {
    if (p && !seen.has(p.name)) seen.set(p.name, { ...p, order: seen.size });
  };
  for (const c of campaigns) {
    add(personFrom(c.owner));
    for (const a of (Array.isArray(c.approvals) ? c.approvals : []) as Raw[]) add(personFrom(a.approver));
    for (const b of (Array.isArray(c.blockers) ? c.blockers : []) as Raw[]) add(personFrom(b.owner));
  }
  const people = [...seen.values()].sort((a, b) => rank(a.role) - rank(b.role) || a.order - b.order).map(({ name, role }) => ({ name, role }));

  const playbooks = existsSync(PLAYBOOKS_FILE) ? ((JSON.parse(readFileSync(PLAYBOOKS_FILE, "utf8")) as { playbooks?: TwinPlaybook[] }).playbooks ?? []) : [];
  return { firm: str(data.brand) || "The firm", calendar, people, playbooks };
}
