// The MCP server: one tool with an agent behind it, and one plain lookup. One factory serves both
// transports: the Worker (src/worker.ts) and stdio (src/stdio.ts).
import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
import { POLICIES, Severity } from "./policies";
import { review, type Review, type ReviewDeps } from "./review";

export const SERVER_INFO = {
  name: "legal-review",
  title: `${POLICIES.company} marketing legal review`,
  version: "0.1.0",
  websiteUrl: "https://github.com/jackzhaojin/summit-2027-coworker-3-ways/tree/main/mcp-servers/legal-review",
};

export const INSTRUCTIONS = [
  `${POLICIES.company}'s marketing legal review (made-up demo company).`,
  "review_marketing_copy sends copy to the company's own review agent, which reads the company's policies and returns a decision, findings with the policy behind each, and a rewrite.",
  "list_legal_policies returns those policies.",
  "Neither tool changes or approves a campaign: a person in Legal still signs off.",
].join(" ");

export const MAX_COPY = 4000;

const FindingSchema = z.object({
  policyId: z.string(),
  policyTitle: z.string(),
  severity: Severity.describe("blocker: cannot run as written; counsel: a person in Legal must decide; fix: edit first"),
  quote: z.string().nullable().describe("The words in the copy it is about; null when something required is missing"),
  problem: z.string(),
  suggestedFix: z.string(),
  foundBy: z.enum(["agent", "rule"]),
});

function result<T extends Record<string, unknown>>(structured: T) {
  return { content: [{ type: "text" as const, text: JSON.stringify(structured, null, 2) }], structuredContent: structured };
}

export function createServer(deps: ReviewDeps, onReview: (r: Review) => void = () => {}): McpServer {
  const server = new McpServer(SERVER_INFO, { instructions: INSTRUCTIONS });

  server.registerTool(
    "review_marketing_copy",
    {
      title: "Ask Legal's review agent about marketing copy",
      description:
        `Send marketing copy to ${POLICIES.company}'s legal review agent before it runs. The agent picks the company policies that apply, reads them, and returns a decision ` +
        "(cleared, changes_needed or needs_counsel), each finding with its policy and the exact words, and a rewritten version. " +
        "Use it for emails, landing pages, app prompts, social posts and terms. It usually takes 5 to 45 seconds. It reads only: it does not approve or change a campaign.",
      inputSchema: z.object({
        copy: z.string().trim().min(1).max(MAX_COPY).describe("The full copy, word for word, including the subject line of an email"),
        contentType: z.enum(["email", "landing_page", "app_prompt", "social", "terms", "other"]).describe("What the copy is"),
        markets: z.array(z.enum(["US", "CA"])).min(1).max(2).default(["US"]).describe("Where it will run"),
        context: z.string().max(500).optional().describe("Anything the reviewer should know, such as the campaign's name or an open blocker"),
      }),
      outputSchema: z.object({
        company: z.string(),
        decision: z.enum(["cleared", "changes_needed", "needs_counsel"]),
        decisionMeaning: z.string(),
        summary: z.string(),
        findings: z.array(FindingSchema),
        revisedCopy: z.string().nullable(),
        reviewer: z.object({
          kind: z.enum(["agent", "rules_only"]).describe("rules_only: the agent's model did not answer, so only the fixed word check ran"),
          model: z.string().nullable(),
          modelCalls: z.number().int(),
          policiesRead: z.array(z.string()),
          note: z.string().nullable(),
          ms: z.number(),
        }),
        policiesUpdatedAt: z.string(),
        disclaimer: z.string(),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (args) => {
      const r = await review(args, deps);
      onReview(r);
      return result(r);
    },
  );

  server.registerTool(
    "list_legal_policies",
    {
      title: "List the marketing legal policies",
      description: `${POLICIES.company}'s marketing policies: what each covers, the full text, and an example that breaks it and one that follows it. Use it to answer what a policy says; use review_marketing_copy to judge copy.`,
      inputSchema: z.object({ search: z.string().trim().min(1).max(100).optional().describe("Text to find in a policy's id, title or text") }),
      outputSchema: z.object({
        company: z.string(),
        updatedAt: z.string(),
        policies: z.array(
          z.object({ id: z.string(), title: z.string(), appliesTo: z.string(), text: z.string(), severity: Severity, examples: z.object({ breaks: z.string(), follows: z.string() }) }),
        ),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ search }) => {
      const q = search?.toLowerCase();
      const hit = POLICIES.policies.filter((p) => !q || `${p.id} ${p.title} ${p.appliesTo} ${p.text}`.toLowerCase().includes(q));
      return result({
        company: POLICIES.company,
        updatedAt: POLICIES.updatedAt,
        policies: hit.map(({ id, title, appliesTo, text, severity, examples }) => ({ id, title, appliesTo, text, severity, examples })),
      });
    },
  );

  return server;
}
