// The campaign data: the schema data/campaigns.json must follow, the checks that keep an edit
// consistent, and the views the tools return. The file is read once, when the server loads, so a
// bad edit fails loudly (the Worker answers 500 and npm test fails) instead of returning odd data.
import * as z from "zod";
import raw from "../data/campaigns.json" with { type: "json" };

export const STATUSES = ["draft", "in_review", "changes_requested", "approved", "live"] as const;
export const Status = z.enum(STATUSES);
export type Status = z.infer<typeof Status>;
export const Channel = z.enum(["email", "web", "social", "app"]);
export const Market = z.enum(["US", "CA"]);
export const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a date as YYYY-MM-DD");
const DateTime = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "an ISO 8601 date and time");

const Person = z.object({ name: z.string().min(1), role: z.string().min(1) }).strict();
const Decision = z.enum(["approved", "pending", "changes_requested", "not_started"]);
const Approval = z
  .object({
    stage: z.string().min(1),
    approver: Person,
    decision: Decision,
    decidedAt: DateTime.optional(),
    comment: z.string().optional(),
  })
  .strict();
const Asset = z
  .object({
    name: z.string().min(1),
    type: z.enum(["image", "email", "copy", "landing_page", "video"]),
    status: z.enum(["draft", "in_review", "changes_requested", "approved", "missing"]),
  })
  .strict();
const Blocker = z.object({ summary: z.string().min(1), owner: z.string().min(1), since: Day, ref: z.string().optional() }).strict();
const HistoryEntry = z.object({ at: DateTime, event: z.string().min(1), by: z.string().min(1) }).strict();

export const Campaign = z
  .object({
    id: z.string().regex(/^TS-\d{3}$/, "an id like TS-123"),
    name: z.string().min(1),
    status: Status,
    objective: z.string().min(1),
    audience: z.string().min(1),
    channels: z.array(Channel).min(1),
    markets: z.array(Market).min(1),
    launchDate: Day,
    endDate: Day.optional(),
    owner: Person,
    budgetUsd: z.number().int().nonnegative(),
    approvals: z.array(Approval).min(1),
    assets: z.array(Asset),
    blockers: z.array(Blocker),
    history: z.array(HistoryEntry),
    updatedAt: DateTime,
  })
  .strict();
export type Campaign = z.infer<typeof Campaign>;

/** Rules an edit must keep, so the status and the approval stages never contradict each other. */
function checkCampaign(c: Campaign): string[] {
  const problems: string[] = [];
  const decisions = c.approvals.map((a) => a.decision);
  const all = (d: string) => decisions.every((x) => x === d);
  if ((c.status === "approved" || c.status === "live") && !all("approved")) problems.push(`is ${c.status}, so every approval stage must be approved`);
  if (c.status === "draft" && !all("not_started")) problems.push("is a draft, so no approval stage can have started");
  if (c.status === "in_review" && (!decisions.includes("pending") || decisions.includes("changes_requested"))) problems.push("is in review, so one stage must be pending and none can have requested changes");
  if (c.status === "changes_requested" && !decisions.includes("changes_requested")) problems.push("has changes requested, so one stage must have requested them");
  for (const a of c.approvals) {
    const decided = a.decision === "approved" || a.decision === "changes_requested";
    if (decided && !a.decidedAt) problems.push(`stage ${a.stage} is ${a.decision} but has no decidedAt`);
    if (!decided && a.decidedAt) problems.push(`stage ${a.stage} is ${a.decision} but has a decidedAt`);
  }
  if (c.endDate && c.endDate < c.launchDate) problems.push("ends before it launches");
  return problems.map((p) => `${c.id} ${p}`);
}

export const DataFile = z
  .object({ brand: z.string().min(1), note: z.string(), updatedAt: DateTime, campaigns: z.array(Campaign).min(1) })
  .strict()
  .superRefine((d, ctx) => {
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const c of d.campaigns) {
      if (ids.has(c.id)) ctx.addIssue({ code: "custom", message: `duplicate id ${c.id}` });
      if (names.has(c.name.toLowerCase())) ctx.addIssue({ code: "custom", message: `duplicate name ${c.name}` });
      ids.add(c.id);
      names.add(c.name.toLowerCase());
      for (const message of checkCampaign(c)) ctx.addIssue({ code: "custom", message });
    }
  });
export type DataFile = z.infer<typeof DataFile>;

export const DATA: DataFile = DataFile.parse(raw);

// ---------------------------------------------------------------------------------------------
// Views returned by the tools.

/** Who or what the campaign waits on now, in words, or null when nothing is waiting. */
export function waitingOn(c: Campaign): string | null {
  switch (c.status) {
    case "draft":
      return `${c.owner.name} (${c.owner.role}), to submit it for review`;
    case "in_review": {
      const s = c.approvals.find((a) => a.decision === "pending");
      return s ? `${s.approver.name} (${s.approver.role}), ${s.stage} review` : null;
    }
    case "changes_requested": {
      const s = c.approvals.find((a) => a.decision === "changes_requested");
      return `${c.owner.name} (${c.owner.role}), to address the ${s?.stage ?? "review"} feedback`;
    }
    case "approved":
      return c.blockers.length ? c.blockers.map((b) => b.owner).join("; ") : null;
    case "live":
      return null;
  }
}

/** Approved, every stage approved, no open blocker and every asset approved. */
export function readyToLaunch(c: Campaign): boolean {
  return c.status === "approved" && c.approvals.every((a) => a.decision === "approved") && c.blockers.length === 0 && c.assets.every((a) => a.status === "approved");
}

const Derived = {
  currentStage: z.string().nullable().describe("The first approval stage that is not approved yet, or null when all are"),
  waitingOn: z.string().nullable().describe("Who the campaign waits on now, or null"),
  readyToLaunch: z.boolean().describe("Approved, with every stage approved, no open blocker and every asset approved"),
};

export const CampaignSummary = z
  .object({
    id: z.string(),
    name: z.string(),
    status: Status,
    ...Derived,
    launchDate: Day,
    endDate: Day.nullable(),
    channels: z.array(Channel),
    markets: z.array(Market),
    owner: z.string(),
    openBlockers: z.number().int(),
    updatedAt: z.string(),
  })
  .strict();
export type CampaignSummary = z.infer<typeof CampaignSummary>;

export const CampaignDetail = Campaign.extend(Derived).strict();
export type CampaignDetail = z.infer<typeof CampaignDetail>;

function currentStage(c: Campaign): string | null {
  return c.approvals.find((a) => a.decision !== "approved")?.stage ?? null;
}

export function summary(c: Campaign): CampaignSummary {
  return {
    id: c.id,
    name: c.name,
    status: c.status,
    currentStage: currentStage(c),
    waitingOn: waitingOn(c),
    readyToLaunch: readyToLaunch(c),
    launchDate: c.launchDate,
    endDate: c.endDate ?? null,
    channels: c.channels,
    markets: c.markets,
    owner: c.owner.name,
    openBlockers: c.blockers.length,
    updatedAt: c.updatedAt,
  };
}

export function detail(c: Campaign): CampaignDetail {
  return { ...c, currentStage: currentStage(c), waitingOn: waitingOn(c), readyToLaunch: readyToLaunch(c) };
}

export interface ListFilters {
  status?: Status;
  readyToLaunch?: boolean;
  channel?: z.infer<typeof Channel>;
  market?: z.infer<typeof Market>;
  launchFrom?: string;
  launchTo?: string;
  search?: string;
  limit?: number;
}

/** Campaigns matching the filters, latest update first. */
export function listCampaigns(f: ListFilters) {
  const q = f.search?.trim().toLowerCase();
  const matches = DATA.campaigns
    .filter((c) => !f.status || c.status === f.status)
    .filter((c) => f.readyToLaunch === undefined || readyToLaunch(c) === f.readyToLaunch)
    .filter((c) => !f.channel || c.channels.includes(f.channel))
    .filter((c) => !f.market || c.markets.includes(f.market))
    .filter((c) => !f.launchFrom || c.launchDate >= f.launchFrom)
    .filter((c) => !f.launchTo || c.launchDate <= f.launchTo)
    .filter((c) => !q || [c.id, c.name, c.objective, c.audience].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const campaigns = matches.slice(0, f.limit ?? 25).map(summary);
  return { brand: DATA.brand, asOf: DATA.updatedAt, total: matches.length, returned: campaigns.length, campaigns };
}

/** One campaign by id, exact name, or a name fragment that matches only one. Throws otherwise. */
export function findCampaign(query: string): Campaign {
  const q = query.trim().toLowerCase();
  const byId = DATA.campaigns.find((c) => c.id.toLowerCase() === q);
  if (byId) return byId;
  const byName = DATA.campaigns.find((c) => c.name.toLowerCase() === q);
  if (byName) return byName;
  const partial = DATA.campaigns.filter((c) => c.name.toLowerCase().includes(q));
  if (partial.length === 1) return partial[0]!;
  if (partial.length > 1) {
    throw new Error(`"${query}" matches ${partial.length} campaigns: ${partial.map((c) => `${c.id} (${c.name})`).join(", ")}. Ask again with one id.`);
  }
  throw new Error(`No campaign matches "${query}". Call list_campaign_approvals to see the campaigns and their ids.`);
}
