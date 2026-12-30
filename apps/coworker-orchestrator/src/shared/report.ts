/**
 * A markdown report of one run: what was asked, the plan, every Coworker exchange, what was
 * learned, who approved what, and the outcome. Meant to be posted back to the ticket that
 * triggered the run, or attached to a review.
 */
import { isAskTool } from "./coworker.js";
import type { RunView } from "./reduce.js";
import { askToolOf, coworkerCalls, elapsedMs } from "./reduce.js";

const fence = (s: string) => s.replace(/```/g, "'''");
const secs = (ms?: number) => (ms === undefined ? "?" : `${(ms / 1000).toFixed(1)} s`);

export function runReport(v: RunView): string {
  const r = v.request;
  const lines: string[] = [];
  lines.push(`# Run report: ${v.goal ?? v.runId}`, "");
  lines.push(`- Run: \`${v.runId}\``);
  if (r) {
    lines.push(`- Trigger: ${r.trigger.kind}${r.trigger.source ? ` (${r.trigger.source})` : ""}${r.trigger.ref ? `, ${r.trigger.ref}` : ""}${r.trigger.requester ? `, requested by ${r.trigger.requester}` : ""}`);
    lines.push(`- Coworker: ${r.coworker}${r.coworker === "mock" ? " (made-up answers)" : ""}; ${askToolOf(v)} policy: ${r.coworkerActions}`);
  }
  lines.push(`- Status: ${v.status}; duration ${secs(v.finished?.durationMs ?? elapsedMs(v))}; ${v.finished?.turns ?? "?"} turns; $${v.finished?.costUsd?.toFixed(4) ?? "?"} notional`);
  if (v.init) lines.push(`- Model: ${v.init.model}; Claude Code ${v.init.claudeCodeVersion ?? "?"}`);
  lines.push("");
  if (r?.context) lines.push("## Work item", "", r.context, "");

  if (v.steps.length) {
    lines.push("## Plan and steps", "");
    v.steps.forEach((s, i) => {
      lines.push(`${i + 1}. **${s.title}** (${s.owner}): ${s.status}${s.result ? `. ${s.result}` : ""}`);
      if (s.coworkerUse) lines.push(`   - Coworker: ${s.coworkerUse}`);
    });
    lines.push("");
  }

  const cw = coworkerCalls(v);
  if (cw.length) {
    lines.push("## Coworker", "");
    for (const c of cw) {
      const t = c.coworker;
      if (isAskTool(c.tool)) {
        lines.push(`### ${c.tool}: ${t?.turn.status ?? (c.result?.denied ? "denied" : c.result ? "error" : "no reply")} (${secs(t?.durationMs ?? c.result?.durationMs)})`, "");
        lines.push(`**Asked:** ${String((t?.message ?? (c.input as { message?: string })?.message) ?? "").trim()}`, "");
        if (t?.answer) lines.push("**Coworker answered:**", "", t.answer, "");
        else if (c.result?.text) lines.push("```", fence(c.result.text.slice(0, 2000)), "```", "");
        if (t?.artifactSummaries) lines.push("**Coworker's summaries of its artifacts:**", "", t.artifactSummaries, "");
      } else {
        lines.push(`- \`${c.tool}\` ${c.result ? (c.result.ok ? "ok" : "error") : "no reply"} (${secs(c.result?.durationMs)})`);
      }
    }
    lines.push("");
  }

  if (v.memory.length) {
    lines.push("## What the agent learned", "");
    for (const m of v.memory) lines.push(`- (${m.kind}, from ${m.source}) ${m.fact}`);
    lines.push("");
  }

  const humans = Object.values(v.humans);
  const perms = Object.values(v.permissions);
  if (humans.length || perms.length) {
    lines.push("## People in the loop", "");
    for (const h of humans) lines.push(`- Asked (${h.request.kind}${h.request.coworkerKind ? `, ${h.request.coworkerKind}` : ""}): ${h.request.question.replace(/\s+/g, " ").slice(0, 300)}`, `  - Answer: ${h.response?.answer || `(${h.response?.by ?? "none"})`}`);
    for (const p of perms) lines.push(`- Approval for ${p.request.tool}: ${p.decision?.decision ?? "pending"} by ${p.decision?.by ?? "?"}`);
    lines.push("");
  }

  if (v.outcome) {
    lines.push(`## Outcome: ${v.outcome.status}`, "", v.outcome.summary, "", v.outcome.deliverable, "");
    if (v.outcome.nextActions.length) lines.push("### Next actions", "", ...v.outcome.nextActions.map((a) => `- ${a}`), "");
    if (v.outcome.openQuestions.length) lines.push("### Open questions", "", ...v.outcome.openQuestions.map((a) => `- ${a}`), "");
  } else if (v.finished?.resultText) {
    lines.push("## Final message", "", v.finished.resultText, "");
  }
  if (v.finished?.error) lines.push(`## Error`, "", v.finished.error, "");
  return lines.join("\n");
}
