// The company's marketing policies: the schema data/policies.json must follow, and the rule check
// that runs on every review. The file is read once, when the server loads, so a bad edit fails
// loudly instead of returning odd answers.
import * as z from "zod";
import raw from "../data/policies.json" with { type: "json" };

/** blocker: cannot run as written. counsel: a person in Legal must decide. fix: small edit first. */
export const Severity = z.enum(["blocker", "counsel", "fix"]);
export type Severity = z.infer<typeof Severity>;

const PolicySchema = z
  .object({
    id: z.string().regex(/^LEG-\d{2}$/, "an id like LEG-01"),
    title: z.string().min(1),
    appliesTo: z.string().min(1),
    text: z.string().min(1),
    severity: Severity,
    patterns: z.array(z.string().min(1)),
    problem: z.string().min(1),
    fix: z.string().min(1),
    examples: z.object({ breaks: z.string().min(1), follows: z.string().min(1) }).strict(),
  })
  .strict();
export type Policy = z.infer<typeof PolicySchema>;

const FileSchema = z
  .object({ company: z.string().min(1), note: z.string(), updatedAt: z.string(), policies: z.array(PolicySchema).min(1) })
  .strict()
  .superRefine((file, ctx) => {
    const seen = new Set<string>();
    for (const p of file.policies) {
      if (seen.has(p.id)) ctx.addIssue({ code: "custom", message: `${p.id} is used twice` });
      seen.add(p.id);
      for (const pattern of p.patterns) {
        try {
          new RegExp(pattern, "im");
        } catch {
          ctx.addIssue({ code: "custom", message: `${p.id}: "${pattern}" is not a valid pattern` });
        }
      }
    }
  });

export const POLICIES = FileSchema.parse(raw);
const byId = new Map(POLICIES.policies.map((p) => [p.id, p]));
export const policyById = (id: string): Policy | undefined => byId.get(id.trim().toUpperCase());

export interface Finding {
  policyId: string;
  policyTitle: string;
  severity: Severity;
  /** The words in the copy the finding is about, copied exactly; null when something is missing. */
  quote: string | null;
  problem: string;
  suggestedFix: string;
  /** agent: the model found it. rule: the fixed word check found it. */
  foundBy: "agent" | "rule";
}

/** The fixed check: every pattern of every policy, one finding per policy, on its first match. */
export function ruleCheck(copy: string): Finding[] {
  const findings: Finding[] = [];
  for (const p of POLICIES.policies) {
    for (const pattern of p.patterns) {
      const m = new RegExp(pattern, "im").exec(copy);
      if (!m) continue;
      findings.push({ policyId: p.id, policyTitle: p.title, severity: p.severity, quote: m[0].trim(), problem: p.problem, suggestedFix: p.fix, foundBy: "rule" });
      break;
    }
  }
  return findings;
}
