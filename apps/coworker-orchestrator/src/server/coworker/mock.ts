/**
 * Mock Adobe CX Coworker: an in-process MCP server with the same server key ("coworker"),
 * the same tool names, input fields and annotations as the live server's tools/list
 * (2026-12-30), and answers in the same shape as the live ask tool's structuredContent.
 * Everything it says is made up: a fictional brand and org.
 *
 * Use it to build and rehearse without Adobe access and without creating Coworker
 * conversations. Its answers read like real ones on purpose (so a rehearsal flows like the
 * real thing); the dashboard marks the run and every mock answer with a MOCK badge, and
 * `_meta["mock/coworker"]` marks each reply. Nothing it "creates" exists anywhere.
 *
 * Matches what the live server returned on 2026-12-05: the top-level keys of the core_list_*
 * replies (sandboxes, dataviews, workfrontInstances; orgs on 2026-12-04); a text block that holds
 * only {status, response, episode_id, turn_id}, so the model never sees `suspend`; suspended
 * turns that open with a line for the calling agent; and the user_question (context, questions)
 * and plan_approval (plan_content) suspend payloads. Item fields inside the lists, sub-org
 * replies and the entity_mutation, permission and needs_auth payloads were never observed live:
 * they are invented here and may differ from the real server. The mock never sends artifacts.
 */
import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { ASK_TOOL } from "../../shared/coworker.js";
import type { CoworkerTurn, ResolvedAxes } from "../../shared/events.js";
import type { McpTool } from "./mcp-http.js";
import { approvalsAnswer } from "./mock-approvals.js";

export const MOCK_ORG_ID = "00000000000000000000DEMO@AdobeOrg";
export const MOCK_ORG_NAME = "Kestrel & Fern Outfitters";

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const ASK = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };

/** Same names, titles and annotations as the live tools/list. Descriptions shortened. */
export const MOCK_TOOLS: McpTool[] = [
  { name: "core_list_orgs", title: "List Organisations", annotations: RO, description: "Lists the Adobe organisations the current user belongs to, with their name and ID. Read-only." },
  { name: "core_list_sub_orgs", title: "List Sub-orgs", annotations: RO, description: "Lists the sub-orgs of the current org (or org_id). Read-only." },
  { name: "core_list_sandboxes", title: "List Sandboxes", annotations: RO, description: "Lists the AEP sandboxes of the current org (or org_id). Read-only." },
  { name: "core_list_dataviews", title: "List Dataviews", annotations: RO, description: "Lists the CJA dataviews of the current org (or org_id). Read-only." },
  { name: "core_list_workfront_instances", title: "List Workfront Instances", annotations: RO, description: "Lists the Workfront instances of the current org (or org_id). Read-only." },
  {
    name: ASK_TOOL,
    title: "CX Enterprise Coworker",
    annotations: ASK,
    description:
      "Run a turn with Adobe CX Enterprise Coworker for a specific request involving the user's Adobe data or workflows, such as a campaign brief, a brand asset search, or performance insights. Pass the user's request as message in their own words. Pass episode_id from the previous response to continue a conversation. `response` is Coworker's answer; when there are artifacts, their short summaries follow it under a `**Coworker artifact summaries**` line. A status=\"input_required\" response means the turn is suspended awaiting the end user: relay its response verbatim, do not answer it yourself, then call again with the user's own reply and the same episode_id. Never call get_suspend_resolution.",
  },
  {
    name: "get_suspend_resolution",
    title: "Suspend widget internal",
    annotations: RO,
    description: "Widget-internal: you must not call this. To continue a suspended turn, call the CX Enterprise Coworker agent tool with the user's reply and the same episode_id.",
  },
];

const desc = (name: string) => MOCK_TOOLS.find((t) => t.name === name)!.description!;
const orgArg = z.string().optional().describe("Optional; defaults to your bearer's org.");
const forceArg = z.boolean().optional().describe("Optional; bypass the one-hour cache.");

/** Input fields of each tool, as in the live tools/list (`npm run probe -- tools` compares them). */
export const MOCK_INPUTS = {
  core_list_orgs: { force: forceArg },
  core_list_sub_orgs: { org_id: orgArg, force: forceArg },
  core_list_sandboxes: { org_id: orgArg, force: forceArg },
  core_list_dataviews: { org_id: orgArg, force: forceArg },
  core_list_workfront_instances: { org_id: orgArg, force: forceArg },
  [ASK_TOOL]: {
    message: z.string().min(1).describe("The message to send to the agent"),
    bot_id: z.string().nullable().optional(),
    episode_id: z.string().nullable().optional().describe("Conversation thread id, as a string. Set it to continue a conversation."),
    org_id: orgArg,
    sandbox_name: z.string().optional(),
    dataview_id: z.string().optional(),
    sub_org_id: z.string().optional(),
    workfront_instance_url: z.string().optional(),
  },
  get_suspend_resolution: {
    episode_id: z.string(),
    turn_id: z.string(),
    bot_id: z.string().nullable().optional(),
    kind: z.string(),
    tool_call_ids: z.array(z.string()).optional(),
    org_id: orgArg,
    sandbox_name: z.string().optional(),
    dataview_id: z.string().optional(),
    sub_org_id: z.string().optional(),
    workfront_instance_url: z.string().optional(),
  },
} satisfies Record<string, Record<string, z.ZodType>>;

// ---------------------------------------------------------------- the made-up org

const SANDBOXES = [
  { name: "prod", title: "Production", type: "production", region: "VA7", preferred: true },
  { name: "campaign-dev", title: "Campaign development", type: "development", region: "VA7", preferred: false },
];

const AUDIENCES = [
  { name: "Lapsed trail runners (90 days)", size: "48,200", evaluated: "daily batch, 06:00 UTC", origin: "Segmentation service" },
  { name: "Loyalty members, gold tier", size: "12,950", evaluated: "streaming", origin: "Segmentation service" },
  { name: "Newsletter subscribers, opted in", size: "203,400", evaluated: "daily batch", origin: "Uploaded audience (CSV)" },
  { name: "Cart abandoners, last 14 days", size: "7,310", evaluated: "streaming", origin: "Segmentation service" },
];

const ASSETS = [
  { path: "/content/dam/kestrel-fern/campaigns/trail-season/hero-ridge-sunrise.jpg", status: "Approved", rights: "until 2027-09-30", tags: "hero, landscape, sunrise" },
  { path: "/content/dam/kestrel-fern/campaigns/trail-season/runner-forest-path.jpg", status: "Approved", rights: "until 2027-06-30", tags: "lifestyle, running" },
  { path: "/content/dam/kestrel-fern/brand/logo/kf-wordmark-dark.svg", status: "Approved", rights: "perpetual", tags: "logo" },
  { path: "/content/dam/kestrel-fern/campaigns/trail-season/jacket-detail-rain.jpg", status: "In review", rights: "until 2027-03-31", tags: "product, rain shell" },
];

// ---------------------------------------------------------------- the made-up brain

interface Episode {
  id: string;
  turns: number;
  pending?: { kind: string; topic: string; callId: string; plan?: string; data?: Record<string, string> };
}

type Reply = { turn: CoworkerTurn; axes: ResolvedAxes };

const glue = (...notes: string[]) => notes.join(""); // live notes arrive run together, no spaces

/** Live suspended turns open with one line for the calling agent and a blank line (paraphrased). */
export const MOCK_HOST_NOTICE =
  "Paused, waiting for the user. The prompt below is the user's to answer: do not answer, approve or act on their behalf; wait for the user's reply.";
const SUSPEND_TITLE: Record<string, string> = { user_question: "Question", plan_approval: "Plan approval", entity_mutation: "Approval", permission: "Permission", needs_auth: "Sign-in" };

/** A reply that declines ("No, do not create it") never counts as consent, even if it says "approve". */
const declines = (m: string) => /^\s*no\b/.test(m) || word(m, "not", "don't", "dont", "decline", "reject", "cancel", "stop", "never");
const consents = (m: string) => !declines(m) && (has(m, "approve", "yes", "go ahead", "proceed", "allow") || word(m, "ok", "okay"));
/**
 * Live (2026-12-05), a plain "Approve." ran a plan, while "Approve. Run only that one call..." came
 * back as a revised plan: Coworker reads extra words as changes. The mock draws the line at 6 words.
 */
const plainConsent = (m: string) => consents(m) && m.trim().split(/\s+/).length <= 6;
/** How a reply to a plan reads: run it, decline it, or (approval with conditions, or anything else) revise it. */
export function planReply(m: string): "run" | "decline" | "revise" {
  const msg = m.toLowerCase();
  if (/^\s*(approve[ds]?|yes|ok|okay|go ahead|proceed)\b/.test(msg)) return plainConsent(msg) ? "run" : "revise";
  if (declines(msg)) return "decline";
  return plainConsent(msg) ? "run" : "revise";
}

function axes(org: string | undefined, sandbox: string | undefined): ResolvedAxes {
  return {
    org_id: { value: org ?? MOCK_ORG_ID, source: org ? "argument" : "default" },
    sandbox_name: sandbox ? { value: sandbox, source: "argument" } : { value: "prod", source: "default" },
    sub_org_id: { value: `AEP_${org ?? MOCK_ORG_ID}`, label: "Adobe Experience Platform", source: "default" },
    dataview_id: { source: "unresolved" },
  };
}

const has = (msg: string, ...words: string[]) => words.some((w) => msg.includes(w));
/** Whole-word match, so "creative" does not count as "create". */
const word = (msg: string, ...words: string[]) => words.some((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(msg));

export class MockCoworkerBrain {
  private episodes = new Map<string, Episode>();
  private nextEpisode = 1;
  private nextCall = 1;

  reply(input: { message: string; episode_id?: string | null; org_id?: string; sandbox_name?: string }): Reply {
    const msg = input.message.toLowerCase();
    let ep = input.episode_id ? this.episodes.get(String(input.episode_id)) : undefined;
    if (!ep) {
      ep = { id: `mock-ep-${String(this.nextEpisode++).padStart(4, "0")}`, turns: 0 };
      this.episodes.set(ep.id, ep);
    }
    ep.turns++;
    const base = { episode_id: ep.id, turn_id: null, org_id: input.org_id ?? MOCK_ORG_ID } as const;
    const ax = axes(input.org_id, input.sandbox_name);
    const done = (response: string): Reply => ({ turn: { status: "completed", response, ...base }, axes: ax });
    const suspend = (kind: string, topic: string, response: string, extra: Record<string, unknown>, data?: Record<string, string>): Reply => {
      const callId = `tooluse_mock${this.nextCall++}`;
      const turnId = `mock-turn-${ep!.id}-${ep!.turns}`;
      ep!.pending = { kind, topic, callId, plan: typeof extra.plan_content === "string" ? extra.plan_content : undefined, data };
      return {
        turn: {
          status: "input_required",
          response: `${MOCK_HOST_NOTICE}\n\n${response}`,
          ...base,
          turn_id: turnId,
          suspend: { kind, episode_id: ep!.id, turn_id: turnId, title: SUSPEND_TITLE[kind] ?? "Input needed", tool_call_id: callId, ...extra },
        },
        axes: ax,
      };
    };

    // A reply to a suspended turn.
    if (ep.pending) {
      const p = ep.pending;
      ep.pending = undefined;
      if (p.kind === "plan_approval") {
        const read = planReply(msg);
        if (read === "decline") return done(glue("The user did not approve the plan.") + "# Plan not run\n\nUnderstood. I did not create anything. Tell me what to change and I will draft a new plan.");
        if (read === "revise" && p.plan) {
          // Like live: anything but a plain approval reads as changes, and the plan comes back.
          return suspend(
            "plan_approval",
            p.topic,
            glue("I updated the plan with your reply.") + `Review the plan below and approve it, or describe the changes you want.\n\n${p.plan}\n\n**Your reply, taken as changes:** ${input.message.slice(0, 300)}`,
            { plan_content: p.plan, plan_file_path: `.agent/plans/mock-${p.topic}.md` },
            p.data,
          );
        }
        if (read !== "run") return done(glue("I could not tell whether you approved.") + "# Plan not run\n\nNothing was created. Reply with a plain approval to run the plan.");
        if (p.topic === "create-collection") {
          const name = p.data?.name ?? "Spring campaign review";
          return done(
            glue("Plan approved by the user.", "Creating the collection now.") +
              `# Collection created\n\n| Field | Value |\n|---|---|\n| Name | ${name} |\n| Items | none |\n| Visibility | private |\n\nOne create call ran. Nothing else changed.`,
          );
        }
        return done(glue("Plan approved by the user.", "Running the audience creation steps now.") + MOCK_CREATED_AUDIENCE);
      }
      if (p.topic === "brief") return done(briefAnswer(input.message));
      if (p.kind === "entity_mutation") {
        return consents(msg)
          ? done(glue("Change approved by the user.", "Applying it now.") + "# Audience renamed\n\n*Loyalty members, gold tier* is now **Gold loyalty members**. Its definition, size and destinations did not change.")
          : done(glue("The user did not approve the change.") + "# Nothing changed\n\nThe audience keeps its current name.");
      }
      if (p.kind === "permission") {
        return consents(msg)
          ? done(glue("Permission granted by the user.") + "# Export prepared\n\nAn export of 203,400 newsletter subscriber profiles is ready for the destination you named. It expires in 7 days.")
          : done(glue("The user did not grant permission.") + "# No export\n\nI did not export any profiles. Customer data stays in the platform.");
      }
      if (p.kind === "needs_auth") {
        return done(
          glue("The connector sign-in finished.", "Reading the pipeline report now.") +
            "# Pipeline, last quarter (from the CRM connector)\n\n| Stage | Opportunities | Value |\n|---|---|---|\n| Qualified | 42 | $1.9M |\n| Proposal | 17 | $0.8M |\n| Closed won | 9 | $0.4M |\n\nWin rate: 21%. Average deal: $44,000.",
        );
      }
      return done(glue("Thanks, continuing with your answer.") + "# Noted\n\nI used your answer and finished the request.");
    }

    // Is a page there, and is it published: a yes or no from AEM, opened with the no.
    if (/\bpage\b[^.]*\bpublished\b/.test(msg)) {
      return done(glue("I'll look through the site's pages.") + "No. Your site has no page for that campaign, as a draft or published. I searched all 24 pages of the site by title and name, and nothing matched.");
    }
    // Campaign approval status, as Coworker answers it through the campaign-approvals plugin.
    if (has(msg, "campaign approval", "approved and ready", "ready to launch", "approval status")) {
      return done(glue("I'll check the campaign approvals plugin.", "Reading the status of every campaign, read only.") + approvalsAnswer());
    }

    if (has(msg, "what can you", "what you can", "capabilit", "get started", "help me get")) {
      return done(
        "# What I can do\n\n- Explore AEP data: audiences, schemas, datasets, sandboxes.\n- Draft a campaign brief.\n- Review campaign performance.\n- Find brand assets in AEM.\n- Drive supported workflows, such as creating an audience, after you approve a plan.",
      );
    }

    if (has(msg, "brief") && word(msg, "draft", "write", "prepare", "create", "brief")) {
      // Only a named audience and a named channel count; "target audience" and "channels" do not.
      const specific = has(msg, "lapsed", "loyal", "subscriber", "abandon", "gold tier") && has(msg, "email", "social", "web ", "paid");
      if (!specific) {
        // Like live: the response holds working notes only; the questions are in suspend.questions.
        return suspend("user_question", "brief", glue("I can draft that brief.", "I need two choices from you first."), {
          context: "I can draft the brief once I know who it is for and where it runs.",
          questions: [
            {
              id: "1",
              question: "Which audience should the brief target? For example Lapsed trail runners (90 days) or Loyalty members, gold tier.",
              header: "Audience",
              options: AUDIENCES.map((a) => ({ label: a.name, description: `${a.size} profiles, ${a.evaluated}` })),
              multi_select: false,
              required: true,
              group: null,
            },
            {
              id: "2",
              question: "Which channels are in scope?",
              header: "Channels",
              options: [{ label: "email", description: "" }, { label: "web", description: "" }, { label: "paid social", description: "" }],
              multi_select: true,
              required: true,
              group: null,
            },
          ],
        });
      }
      return done(briefAnswer(input.message));
    }

    // A change to an existing object asks for an entity_mutation approval.
    if (word(msg, "rename", "update", "edit", "change") && word(msg, "audience", "segment")) {
      return suspend(
        "entity_mutation",
        "rename-audience",
        glue("I found the audience.") + "# Change to approve\n\nRename the audience *Loyalty members, gold tier* to **Gold loyalty members** in the **prod** sandbox. Nothing else changes.\n\n**Approve this change?**",
        { entity: { type: "audience", name: "Loyalty members, gold tier", sandbox: "prod" }, change: { field: "name", to: "Gold loyalty members" } },
      );
    }

    // Exporting profiles needs the user's permission.
    if (word(msg, "export", "download") && has(msg, "profile", "subscriber", "customer list", "customers")) {
      return suspend(
        "permission",
        "export-profiles",
        glue("Exporting profiles leaves the platform.") + "# Permission needed\n\nExporting **203,400 newsletter subscriber profiles** sends personal data outside Adobe. **Do you allow this export?**",
        { pending_calls: [{ id: "mock-call-export", tool: "export_profiles" }], parent_tool_call_id: "mock-parent-1" },
      );
    }

    // Data from an outside system needs a connector sign-in by the user.
    if (has(msg, "salesforce", "connector", "crm", "hubspot")) {
      return suspend(
        "needs_auth",
        "crm-connector",
        glue("That data lives in your CRM connector.") +
          "# Sign-in needed\n\nTo read it, sign in to the CRM connector here: https://example.com/mock-connector-sign-in (made-up link; it expires in 10 minutes). Tell me when you are done.",
        { connector: "crm", tool_call_id: "mock-auth-1" },
      );
    }

    // A new AEM Assets collection goes through a plan the user approves. Live, Coworker showed a
    // plan when the message asked for one and acted at once when it did not; the mock always plans.
    if (word(msg, "create", "make", "set up", "add", "new") && word(msg, "collection")) {
      const name = /named\s+["\u201c]([^"\u201d]{1,120})["\u201d]/i.exec(input.message)?.[1] ?? "Spring campaign review";
      const description = /description\s+["\u201c]([^"\u201d]{1,200})["\u201d]/i.exec(input.message)?.[1];
      const plan =
        `# Plan: create an empty collection in AEM Assets\n\n` +
        `1. Create one collection named **${name}**${description ? ` with the description "${description}"` : ""}, private to you, with no assets in it.\n` +
        `2. Change nothing else: no asset, folder or other collection is touched.\n\n` +
        `One create call. If it fails, I stop and tell you the error. Nothing is created until you approve.`;
      return suspend(
        "plan_approval",
        "create-collection",
        glue("I'll check how collections are created here before drafting a plan.") + `Review the plan below and approve it, or describe the changes you want.\n\n${plan}`,
        { plan_content: plan, plan_file_path: ".agent/plans/mock-create-collection.md" },
        { name },
      );
    }

    // Writes go through a plan the user must approve, like the live agent's plan_approval.
    if (word(msg, "create", "build", "set up", "make", "activate", "publish") && word(msg, "audience", "segment")) {
      // Like live: the plan is in the response and in suspend.plan_content.
      const plan =
        `# Plan: create the audience "Lapsed trail runners, spring re-engagement"\n\n` +
        `1. Start from profiles with at least one trail-running purchase in the last 24 months.\n` +
        `2. Keep profiles with no purchase and no site visit in the last 90 days.\n` +
        `3. Exclude profiles without email consent.\n` +
        `4. Evaluate in the **prod** sandbox as a daily batch audience.\n\n` +
        `Estimated size: about 41,000 profiles. Nothing is created until you approve.`;
      return suspend("plan_approval", "create-audience", `Review the plan below and approve it, or describe the changes you want.\n\n${plan}`, {
        plan_content: plan,
        plan_file_path: ".agent/plans/mock-create-audience.md",
      });
    }

    if (has(msg, "asset", "image", "imagery", "photo", "hero", "visual")) {
      return done(
        glue("I'll search AEM Assets for approved campaign imagery.", "Filtering to assets with current usage rights.") +
          "# Brand assets for the Trail Season campaign\n\n| Asset | Status | Usage rights | Tags |\n|---|---|---|---|\n" +
          ASSETS.map((a) => `| \`${a.path}\` | ${a.status} | ${a.rights} | ${a.tags} |`).join("\n") +
          "\n\n- Three assets are approved and cleared for use through the campaign window.\n- `jacket-detail-rain.jpg` is still in review: do not use it until brand approves it.\n- Brand guideline reminder: the wordmark sits on dark backgrounds only, with clear space equal to the K height.",
      );
    }

    if (has(msg, "performance", "results", "how did", "kpi", "conversion", "open rate")) {
      return done(
        glue("I'll pull last season's campaign results from the dataview.", "Comparing them to the program benchmarks.") +
          "# Last season: Autumn Trails campaign\n\n| Channel | Sent / reach | Open or view rate | Click rate | Conversion | Revenue |\n|---|---|---|---|---|---|\n" +
          "| Email | 180,400 | 38.2% | 4.1% | 1.9% | $214,000 |\n| Web personalization | 96,000 visits | n/a | 6.8% | 2.6% | $178,500 |\n| Paid social | 1.2M reach | 2.9% | 0.8% | 0.4% | $61,200 |\n\n" +
          "- Email to lapsed customers converted at **2.7%**, the best of any audience.\n- Paid social had the lowest return; creative fatigue set in after week two.\n- Recommendation: lead with email to lapsed runners, refresh social creative every 10 days.",
      );
    }

    if (has(msg, "audience", "segment")) {
      return done(
        glue("I'll list the audiences in the prod sandbox.", "Pulling sizes and evaluation methods now.") +
          "# Audiences in the prod sandbox\n\n| Audience | Profiles | Evaluation | Origin |\n|---|---|---|---|\n" +
          AUDIENCES.map((a) => `| ${a.name} | ${a.size} | ${a.evaluated} | ${a.origin} |`).join("\n") +
          "\n\nFor a re-engagement campaign, **Lapsed trail runners (90 days)** is the closest fit. It is evaluated daily, so changes show up the next morning.",
      );
    }

    if (has(msg, "how do", "how to", "how should", "steps", "process", "workflow", "procedure")) {
      return done(
        glue("I'll outline how this is usually done in this org.") +
          "# How a campaign moves through the content supply chain here\n\n" +
          "1. **Request:** the campaign request and brief are logged in Workfront as a project from the *Campaign launch* template.\n" +
          "2. **Audience:** the audience is defined in AEP (prod sandbox) and reviewed by the data team before activation.\n" +
          "3. **Content:** copy and imagery are produced in AEM; only assets with *Approved* status and current usage rights may be used.\n" +
          "4. **Brand check:** every asset and message goes through brand review before launch.\n" +
          "5. **Launch and measure:** journeys run in Journey Optimizer; results land in the *Web + app* dataview in CJA.\n\n" +
          "Writes in steps 2 and 5 need an approval from you before I run them.",
      );
    }

    if (has(msg, "org", "setup", "set up", "inventory", "overview", "provisioned", "what's in", "what is in")) {
      return done(
        glue("I'll gather the org inventory with read-only listing tools.", "Now summarizing what I found.") +
          `# Org overview: ${MOCK_ORG_NAME}\n\n` +
          "## Products\n- Adobe Experience Platform (one sub-org)\n- AEM Sites and Assets\n- Workfront (one instance)\n- Customer Journey Analytics (one dataview)\n\n" +
          "## Sandboxes\n| Name | Type | Preferred |\n|---|---|---|\n" +
          SANDBOXES.map((s) => `| ${s.name} | ${s.type} | ${s.preferred ? "yes" : "no"} |`).join("\n") +
          "\n\n## Audiences\n" +
          AUDIENCES.map((a) => `- ${a.name}: ${a.size} profiles`).join("\n") +
          "\n\nI changed nothing.",
      );
    }

    return done(
      glue("I'll look into that.") +
        "# What I found\n\nI can help with this through AEP data, AEM assets and Workfront. Tell me which part matters most: the audience, the content, or the launch plan.",
    );
  }
}

const MOCK_CREATED_AUDIENCE =
  "# Audience created\n\n| Field | Value |\n|---|---|\n| Name | Lapsed trail runners, spring re-engagement |\n| Sandbox | prod |\n| Evaluation | daily batch |\n| Estimated size | about 41,000 profiles |\n\nThe first evaluation runs tonight at 06:00 UTC; the size will be confirmed then.";

function briefAnswer(message: string): string {
  const m = message.toLowerCase();
  const audience = AUDIENCES.find((a) => m.includes(a.name.toLowerCase().split(" (")[0]!.split(",")[0]!.toLowerCase()))?.name ?? "Lapsed trail runners (90 days)";
  const channels = has(m, "all three", "all channels") ? "email, web and paid social" : [has(m, "email") && "email", has(m, "web") && "web", has(m, "social") && "paid social"].filter(Boolean).join(", ") || "email and web";
  return (
    glue("I'll draft the brief from the campaign request and last season's results.", "Checking brand guidelines and approved assets.") +
    "# Campaign brief: Trail Season spring re-engagement\n\n" +
    `**Objective:** bring lapsed trail runners back for the spring season and lift repeat purchases.\n\n` +
    `**Audience:** ${audience}.\n\n**Channels:** ${channels}.\n\n` +
    "**Key message:** *The trail is open again.* New-season gear, built for wet spring miles.\n\n" +
    "**Offer:** 15% off a first spring purchase, valid for 21 days.\n\n" +
    "**Deliverables**\n- 2 emails (launch, reminder at day 10)\n- 1 web hero banner and a personalized home page slot\n- 3 social variants, refreshed every 10 days\n\n" +
    "**Approved imagery:** `hero-ridge-sunrise.jpg`, `runner-forest-path.jpg`.\n\n" +
    "**KPIs:** conversion at or above 2.5% for email; 20% of lapsed runners re-engaged within 30 days.\n\n" +
    "**Timeline:** brief sign-off this week, content in two weeks, launch in three.\n\n" +
    "**Brand guardrails:** plain, outdoorsy voice; no discount language in subject lines; wordmark on dark backgrounds only."
  );
}

// ---------------------------------------------------------------- the MCP server

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      resolve();
    });
  });

const json = (v: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(v) }] });

/** The MCP result for one mock ask_coworker turn, shaped like the live server's. */
export function askResult({ turn, axes: ax }: Reply) {
  const structured = Object.fromEntries(Object.entries(turn).filter(([, v]) => v !== undefined));
  // Like live: the text the model sees holds only these four keys, never `suspend`.
  const text = JSON.stringify({ status: turn.status, response: turn.response, episode_id: turn.episode_id, turn_id: turn.turn_id }, null, 2);
  return {
    content: [{ type: "text" as const, text }],
    structuredContent: structured,
    _meta: { "gateway/resolved_axes": ax, "mock/coworker": true },
  };
}

export function createMockCoworker(opts: { latency: number }) {
  const brain = new MockCoworkerBrain();
  const wait = (minMs: number, spreadMs: number, extra: unknown) =>
    sleep((minMs + Math.random() * spreadMs) * opts.latency, (extra as { signal?: AbortSignal } | undefined)?.signal);

  return createSdkMcpServer({
    name: "coworker",
    version: "0.1.0-mock",
    alwaysLoad: true,
    tools: [
      tool("core_list_orgs", desc("core_list_orgs"), MOCK_INPUTS.core_list_orgs, async (_a, extra) => {
        await wait(300, 600, extra);
        return json({ orgs: [{ orgName: MOCK_ORG_NAME, orgId: MOCK_ORG_ID, userId: "MOCKUSER0000000000000000@mock.e", user_type: "eoa" }] });
      }, { annotations: RO }),
      tool("core_list_sub_orgs", desc("core_list_sub_orgs"), MOCK_INPUTS.core_list_sub_orgs, async (a, extra) => {
        await wait(300, 600, extra);
        const org = a.org_id ?? MOCK_ORG_ID;
        return json({ sub_orgs: [{ name: `AEP_${org}`, product: "Adobe Experience Platform", id: `AEP_${org}` }] });
      }, { annotations: RO }),
      tool("core_list_sandboxes", desc("core_list_sandboxes"), MOCK_INPUTS.core_list_sandboxes, async (_a, extra) => {
        await wait(300, 600, extra);
        return json({ sandboxes: SANDBOXES });
      }, { annotations: RO }),
      tool("core_list_dataviews", desc("core_list_dataviews"), MOCK_INPUTS.core_list_dataviews, async (_a, extra) => {
        await wait(300, 600, extra);
        return json({ dataviews: [{ id: "dv_kf_web_app", name: "Web + app", reportSuite: "kf-global" }] });
      }, { annotations: RO }),
      tool("core_list_workfront_instances", desc("core_list_workfront_instances"), MOCK_INPUTS.core_list_workfront_instances, async (_a, extra) => {
        await wait(300, 600, extra);
        return json({ workfrontInstances: [{ name: "Kestrel & Fern", url: "https://kestrel-fern-demo.my.workfront.com" }] });
      }, { annotations: RO }),
      tool(
        ASK_TOOL,
        desc(ASK_TOOL),
        MOCK_INPUTS[ASK_TOOL],
        async (a, extra) => {
          await wait(2500, 3500, extra);
          return askResult(brain.reply(a));
        },
        { annotations: ASK },
      ),
      tool(
        "get_suspend_resolution",
        desc("get_suspend_resolution"),
        MOCK_INPUTS.get_suspend_resolution,
        async () => json({ resolved: false }),
        { annotations: RO },
      ),
    ],
  });
}
