/**
 * The mock Coworker's answer about campaign approvals, as live Coworker gave it on 2026-12-05
 * through the campaign-approvals plugin: computed from the same made-up data file the MCP server
 * serves, with the server's own rules (ready to launch, who each campaign waits on). Plain
 * hyphens only. Made up; a mock run's stage says so.
 */
import { readFileSync } from "node:fs";
import { CAMPAIGNS_FILE } from "../twin.js";

interface Person {
  name: string;
  role: string;
}
interface Campaign {
  id: string;
  name: string;
  status: "draft" | "in_review" | "changes_requested" | "approved" | "live";
  markets: string[];
  launchDate: string;
  owner: Person;
  approvals: Array<{ stage: string; approver: Person; decision: string }>;
  assets: Array<{ status: string }>;
  blockers: Array<{ owner: string; summary: string }>;
}

const who = (p: Person) => `${p.name} (${p.role})`;

/** Approved, every stage approved, no open blocker and every asset approved: the server's rule. */
function ready(c: Campaign): boolean {
  return c.status === "approved" && c.approvals.every((a) => a.decision === "approved") && c.blockers.length === 0 && c.assets.every((a) => a.status === "approved");
}

function statusText(c: Campaign): string {
  switch (c.status) {
    case "draft":
      return "Draft";
    case "in_review":
      return `In review - ${c.approvals.find((a) => a.decision === "pending")?.stage ?? "review"}`;
    case "changes_requested":
      return `Changes requested - ${c.approvals.find((a) => a.decision === "changes_requested")?.stage ?? "review"}`;
    case "approved":
      return c.blockers.length ? `Approved, not ready: ${c.blockers.length} open blocker${c.blockers.length === 1 ? "" : "s"}` : "Approved, assets pending";
    case "live":
      return `Live, launched ${c.launchDate}`;
  }
}

function waitingOn(c: Campaign): string {
  switch (c.status) {
    case "draft":
      return `${who(c.owner)}, to submit it for review`;
    case "in_review": {
      const s = c.approvals.find((a) => a.decision === "pending");
      return s ? `${who(s.approver)}, ${s.stage} review` : "-";
    }
    case "changes_requested": {
      const s = c.approvals.find((a) => a.decision === "changes_requested");
      return `${who(c.owner)}, to address the ${s?.stage ?? "review"} feedback`;
    }
    case "approved":
      return c.blockers.length ? c.blockers.map((b) => b.owner).join("; ") : "-";
    case "live":
      return "-";
  }
}

export function approvalsAnswer(): string {
  const data = JSON.parse(readFileSync(CAMPAIGNS_FILE, "utf8")) as { brand?: string; updatedAt?: string; campaigns: Campaign[] };
  const all = [...data.campaigns].sort((a, b) => a.launchDate.localeCompare(b.launchDate));
  const yes = all.filter(ready);
  const rest = all.filter((c) => !ready(c));
  const asOf = data.updatedAt ? new Date(data.updatedAt).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "now";
  return (
    `Data as of ${asOf} ET, from the campaign approvals plugin (${data.brand ?? "the brand"}, ${all.length} campaigns). Read only: I changed nothing.\n\n` +
    `# Approved and ready to launch (${yes.length})\n\n| Campaign | ID | Launch date | Markets |\n|---|---|---|---|\n` +
    yes.map((c) => `| ${c.name} | ${c.id} | ${c.launchDate} | ${c.markets.join(", ")} |`).join("\n") +
    `\n\n# Everything else: who each is waiting on\n\n| Campaign | ID | Status | Waiting on |\n|---|---|---|---|\n` +
    rest.map((c) => `| ${c.name} | ${c.id} | ${statusText(c)} | ${waitingOn(c)} |`).join("\n") +
    "\n\nWant the approver comments, assets or blocker details for any of these?"
  );
}
