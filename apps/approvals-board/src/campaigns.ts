// The campaign data file, and which campaigns a tool call points at.
//
// The filter and lookup logic below is a copy of listCampaigns, findCampaign and readyToLaunch in
// mcp-servers/campaign-approvals/src/data.ts, and the argument checks are a copy of the tools'
// input schemas in src/server.ts. It is copied, not imported, so keep it in step with them. The
// board never sees the server's answer: it works out the matches from the local file. When the
// arguments fall outside what this copy can reproduce exactly, nothing is lit.
import { readFileSync } from "node:fs";
import type { BoardData, Campaign, CampaignsFile, Highlight, LoggedCall } from "./types.js";

export type CampaignsLoad = { ok: true; data: CampaignsFile } | { ok: false; error: string };

const str = (v: unknown): v is string => typeof v === "string";

export function loadCampaigns(file: string): CampaignsLoad {
  try {
    const data = JSON.parse(readFileSync(file, "utf8")) as CampaignsFile;
    if (!data || !Array.isArray(data.campaigns)) return { ok: false, error: "the file has no campaigns list" };
    for (const c of data.campaigns) {
      const fine =
        c && str(c.id) && str(c.name) && str(c.status) && str(c.objective) && str(c.audience) && str(c.launchDate) && str(c.updatedAt) &&
        Array.isArray(c.channels) && Array.isArray(c.markets) && Array.isArray(c.approvals) && Array.isArray(c.assets) && Array.isArray(c.blockers);
      if (!fine) return { ok: false, error: `a campaign${c && str(c.id) ? ` (${c.id})` : ""} is missing fields the board needs` };
    }
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// ---- copied from mcp-servers/campaign-approvals/src/data.ts and src/server.ts ----

const STATUSES = ["draft", "in_review", "changes_requested", "approved", "live"];
const CHANNELS = ["email", "web", "social", "app"];
const MARKETS = ["US", "CA"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const LIST_KEYS = new Set(["status", "readyToLaunch", "channel", "market", "launchFrom", "launchTo", "search", "limit"]);

function readyToLaunch(c: Campaign): boolean {
  return c.status === "approved" && c.approvals.every((a) => a.decision === "approved") && c.blockers.length === 0 && c.assets.every((a) => a.status === "approved");
}

interface ListFilters {
  status?: string;
  readyToLaunch?: boolean;
  channel?: string;
  market?: string;
  launchFrom?: string;
  launchTo?: string;
  search?: string;
  limit?: number;
}

/** The arguments as the tool's input schema would accept them, or null when it would not (or when
 *  they carry a key the schema does not know, which this copy does not try to second-guess). */
function listFilters(args: unknown): ListFilters | null {
  if (args === undefined || args === null) return {};
  if (typeof args !== "object" || Array.isArray(args)) return null;
  const a = args as Record<string, unknown>;
  for (const k of Object.keys(a)) if (!LIST_KEYS.has(k)) return null;
  const has = (k: string) => a[k] !== undefined;
  if (has("status") && !(str(a.status) && STATUSES.includes(a.status))) return null;
  if (has("readyToLaunch") && typeof a.readyToLaunch !== "boolean") return null;
  if (has("channel") && !(str(a.channel) && CHANNELS.includes(a.channel))) return null;
  if (has("market") && !(str(a.market) && MARKETS.includes(a.market))) return null;
  if (has("launchFrom") && !(str(a.launchFrom) && DAY.test(a.launchFrom))) return null;
  if (has("launchTo") && !(str(a.launchTo) && DAY.test(a.launchTo))) return null;
  if (has("search") && !(str(a.search) && a.search.length >= 1 && a.search.length <= 100)) return null;
  if (has("limit") && !(typeof a.limit === "number" && Number.isInteger(a.limit) && a.limit >= 1 && a.limit <= 50)) return null;
  return a as ListFilters;
}

function listCampaigns(campaigns: Campaign[], f: ListFilters): { total: number; returned: Campaign[] } {
  const q = f.search?.trim().toLowerCase();
  const matches = campaigns
    .filter((c) => !f.status || c.status === f.status)
    .filter((c) => f.readyToLaunch === undefined || readyToLaunch(c) === f.readyToLaunch)
    .filter((c) => !f.channel || c.channels.includes(f.channel))
    .filter((c) => !f.market || c.markets.includes(f.market))
    .filter((c) => !f.launchFrom || c.launchDate >= f.launchFrom)
    .filter((c) => !f.launchTo || c.launchDate <= f.launchTo)
    .filter((c) => !q || [c.id, c.name, c.objective, c.audience].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return { total: matches.length, returned: matches.slice(0, f.limit ?? 25) };
}

/** One campaign by id, exact name, or a name fragment that matches only one; otherwise how many matched. */
function findCampaign(campaigns: Campaign[], query: string): { found: Campaign } | { matches: number } {
  const q = query.trim().toLowerCase();
  const byId = campaigns.find((c) => c.id.toLowerCase() === q);
  if (byId) return { found: byId };
  const byName = campaigns.find((c) => c.name.toLowerCase() === q);
  if (byName) return { found: byName };
  const partial = campaigns.filter((c) => c.name.toLowerCase().includes(q));
  if (partial.length === 1) return { found: partial[0]! };
  return { matches: partial.length };
}

// ---- end of the copy ----

export const SERVER_SIDE_NOTE = "all filters applied on the server";

export function highlightFor(call: LoggedCall, campaigns: Campaign[]): Highlight | null {
  if (call.method !== "tools/call" || !call.tool) return null;
  if (!/ 200$/.test(call.http ?? "")) return null;
  const notExact = (tool: string): Highlight => ({ tool, ids: [], total: 0, exact: false, note: SERVER_SIDE_NOTE });

  if (call.tool === "list_campaign_approvals") {
    if (call.argsAltered) return notExact(call.tool);
    const filters = listFilters(call.args);
    if (!filters) return notExact(call.tool);
    const { total, returned } = listCampaigns(campaigns, filters);
    const of = campaigns.length;
    const note = total === 0 ? "no campaign matches" : returned.length < total ? `${returned.length} of ${total} matches returned` : `${total} of ${of} ${of === 1 ? "campaign" : "campaigns"} match`;
    return { tool: call.tool, ids: returned.map((c) => c.id), total, exact: true, note };
  }

  if (call.tool === "get_campaign_approval") {
    if (call.argsAltered) return notExact(call.tool);
    const a = call.args;
    if (!a || typeof a !== "object" || Array.isArray(a)) return notExact(call.tool);
    const keys = Object.keys(a);
    const campaign = (a as Record<string, unknown>).campaign;
    if (keys.length !== 1 || !str(campaign) || campaign.length < 1 || campaign.length > 100) return notExact(call.tool);
    const r = findCampaign(campaigns, campaign);
    if ("found" in r) return { tool: call.tool, ids: [r.found.id], total: 1, exact: true, note: `${r.found.id} ${r.found.name}` };
    return { tool: call.tool, ids: [], total: r.matches, exact: true, note: r.matches === 0 ? "no campaign matches" : `${r.matches} campaigns match, so the server asks for one id` };
  }
  return null;
}

/** The table the page draws: rows by launch date, each stage's decision, and the readiness rule. */
export function boardData(data: CampaignsFile): BoardData {
  const stages: string[] = [];
  for (const c of data.campaigns) for (const a of c.approvals) if (!stages.includes(a.stage)) stages.push(a.stage);
  const rows = [...data.campaigns]
    .sort((a, b) => a.launchDate.localeCompare(b.launchDate) || a.id.localeCompare(b.id))
    .map((c) => ({
      id: c.id,
      name: c.name,
      launchDate: c.launchDate,
      status: c.status,
      decisions: stages.map((stage) => c.approvals.find((a) => a.stage === stage)?.decision ?? "not_started"),
      ready: readyToLaunch(c),
      openBlockers: c.blockers.length,
    }));
  const note = (data as { note?: unknown }).note;
  return { brand: data.brand, madeUp: typeof note === "string" && /made[- ]up/i.test(note), stages, rows };
}
