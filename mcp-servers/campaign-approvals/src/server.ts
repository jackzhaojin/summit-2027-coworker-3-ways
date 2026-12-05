// The MCP server: two read-only tools over the campaign data. One factory serves every transport:
// the Worker (src/worker.ts) builds a fresh instance per HTTP request, and stdio (src/stdio.ts)
// one per connection.
import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
import { CampaignDetail, CampaignSummary, Channel, DATA, Day, Market, Status, detail, findCampaign, listCampaigns } from "./data";

export const SERVER_INFO = {
  name: "campaign-approvals",
  title: "Trail Season campaign approvals",
  version: "0.3.0",
  websiteUrl: "https://github.com/jackzhaojin/summit-2027-coworker-3-ways/tree/main/mcp-servers/campaign-approvals",
};

export const INSTRUCTIONS = [
  `Campaign approval status for the ${DATA.brand} brand, from its campaign approvals system (made-up demo data).`,
  "Use list_campaign_approvals to see which campaigns are approved and ready to launch, in review and with whom, sent back with requested changes, live, or still in draft.",
  "Then use get_campaign_approval for one campaign's approvers, comments, assets, blockers and history.",
  "Both tools are read-only: nothing here changes a campaign.",
].join(" ");

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

function result<T extends Record<string, unknown>>(structured: T) {
  return { content: [{ type: "text" as const, text: JSON.stringify(structured, null, 2) }], structuredContent: structured };
}

export function createServer(): McpServer {
  const server = new McpServer(SERVER_INFO, { instructions: INSTRUCTIONS });

  server.registerTool(
    "list_campaign_approvals",
    {
      title: "List campaign approvals",
      description:
        `List ${DATA.brand} marketing campaigns with their latest approval status: approved (and whether ready to launch), in review and waiting on whom, changes requested, live, or draft. ` +
        "Filter by status, readiness, channel, market, launch window or text. Returns one summary per campaign, most recently updated first. " +
        "Call get_campaign_approval for a campaign's approvers, comments, assets, blockers and history.",
      inputSchema: z.object({
        status: Status.optional().describe("Only campaigns in this status"),
        readyToLaunch: z.boolean().optional().describe("true: only approved campaigns with nothing left blocking launch; false: everything else"),
        channel: Channel.optional().describe("Only campaigns that use this channel"),
        market: Market.optional().describe("Only campaigns that run in this market"),
        launchFrom: Day.optional().describe("Only campaigns launching on or after this date (YYYY-MM-DD)"),
        launchTo: Day.optional().describe("Only campaigns launching on or before this date (YYYY-MM-DD)"),
        search: z.string().min(1).max(100).optional().describe("Text to find in the id, name, objective or audience"),
        limit: z.number().int().min(1).max(50).optional().describe("Most campaigns to return (default 25)"),
      }),
      outputSchema: z.object({
        brand: z.string(),
        asOf: z.string().describe("When the approval data was last updated"),
        total: z.number().int().describe("Campaigns matching the filters"),
        returned: z.number().int().describe("Campaigns in this answer, at most limit"),
        campaigns: z.array(CampaignSummary),
      }),
      annotations: READ_ONLY,
    },
    async (args) => result(listCampaigns(args)),
  );

  server.registerTool(
    "get_campaign_approval",
    {
      title: "Get one campaign's approval detail",
      description:
        `Get one ${DATA.brand} campaign's full approval record: each approval stage with its approver, decision, date and comment, ` +
        "the assets and their review status, open blockers, and the status history. Look it up by id (for example TS-103) or name.",
      inputSchema: z.object({
        campaign: z.string().min(1).max(100).describe("The campaign id, like TS-103, or its name"),
      }),
      outputSchema: CampaignDetail,
      annotations: READ_ONLY,
    },
    async ({ campaign }) => result(detail(findCampaign(campaign))),
  );

  return server;
}
