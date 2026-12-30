// One review: the agent's findings joined with the fixed rule check, and a decision computed from
// them. If the model is not set up, over its cap, slow or wrong, the rule check answers alone and
// the reply says so.
import { freeModels, runAgent, type AgentRequest, type AgentResult } from "./agent";
import { POLICIES, ruleCheck, type Finding } from "./policies";

export type Decision = "cleared" | "changes_needed" | "needs_counsel";

export interface ReviewDeps {
  apiKey?: string;
  baseUrl?: string;
  models?: string;
  budgetMs?: number;
  /** Asks the per-minute cap for one model review. */
  allowModel?: () => Promise<boolean>;
}

export interface Review extends Record<string, unknown> {
  company: string;
  decision: Decision;
  decisionMeaning: string;
  summary: string;
  findings: Finding[];
  revisedCopy: string | null;
  reviewer: { kind: "agent" | "rules_only"; model: string | null; modelCalls: number; policiesRead: string[]; note: string | null; ms: number };
  policiesUpdatedAt: string;
  disclaimer: string;
}

const MEANING: Record<Decision, string> = {
  cleared: "No policy problem was found. The campaign's Legal approver still signs off.",
  changes_needed: "It cannot run as written. Make the changes, then ask for another review.",
  needs_counsel: "A person in Legal must decide before this runs. This review does not clear it.",
};

function decide(findings: Finding[]): Decision {
  if (findings.some((f) => f.severity === "counsel")) return "needs_counsel";
  return findings.length ? "changes_needed" : "cleared";
}

const ORDER = { counsel: 0, blocker: 1, fix: 2 } as const;

export async function review(req: AgentRequest, deps: ReviewDeps): Promise<Review> {
  const started = Date.now();
  const rules = ruleCheck(req.copy);
  let agent: AgentResult | undefined;
  let note: string | null = null;
  if (!deps.apiKey) note = "The review agent's model is not set up, so only the fixed rule check ran.";
  else if (deps.allowModel && !(await deps.allowModel())) note = "The review agent is over its per-minute cap, so only the fixed rule check ran. Try again in a minute.";
  else {
    try {
      agent = await runAgent(req, {
        apiKey: deps.apiKey,
        baseUrl: deps.baseUrl ?? "https://openrouter.ai/api/v1",
        models: freeModels(deps.models),
        budgetMs: deps.budgetMs ?? 45_000,
      });
    } catch (e) {
      const why = e instanceof Error && e.name === "TimeoutError" ? "the model took too long" : e instanceof Error ? e.message : String(e);
      note = `The review agent could not finish (${why}), so only the fixed rule check ran.`;
    }
  }

  // The agent's wording wins; a rule adds only what the agent did not report under that policy.
  const byAgent = new Set(agent?.findings.map((f) => f.policyId));
  const findings = [...(agent?.findings ?? []), ...rules.filter((f) => !byAgent.has(f.policyId))].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  const decision = decide(findings);
  const count = `${findings.length} finding${findings.length === 1 ? "" : "s"}`;
  return {
    company: POLICIES.company,
    decision,
    decisionMeaning: MEANING[decision],
    summary: agent?.summary ?? (findings.length ? `The rule check has ${count}: ${findings.map((f) => f.policyTitle.toLowerCase()).join(", ")}.` : "The rule check found no known problem phrase. It cannot judge meaning, so treat this as a first pass."),
    findings,
    revisedCopy: agent?.revisedCopy ?? null,
    reviewer: {
      kind: agent ? "agent" : "rules_only",
      model: agent?.model ?? null,
      modelCalls: agent?.modelCalls ?? 0,
      policiesRead: agent?.policiesRead ?? [],
      note,
      ms: Date.now() - started,
    },
    policiesUpdatedAt: POLICIES.updatedAt,
    disclaimer: "Made-up company and policies for a demo. Not legal advice.",
  };
}
