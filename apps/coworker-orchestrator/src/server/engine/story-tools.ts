/**
 * The "story" MCP server: in-process tools the agent calls to say where it is. They drive
 * the dashboard's plan, the "now" line, the memory panel, the questions for a person and
 * the outcome, so the display never depends on parsing the agent's prose.
 *
 * The handlers are plain functions (storyHandlers) so they can be tested without MCP;
 * createStoryServer wraps them as SDK tools.
 */
import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { ASK_TOOL } from "../../shared/coworker.js";
import { episodeKey, type RunContext } from "./context.js";

const ok = (text: string) => ({ content: [{ type: "text" as const, text }] });
const STORY = { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false };

export const STORY_TOOL_NAMES = ["set_plan", "update_step", "note_learning", "ask_human", "finish"] as const;

export const storySchemas = {
  set_plan: {
    goal: z.string().describe("The goal in one sentence, in your words."),
    steps: z
      .array(
        z.object({
          id: z.string().describe("Short stable id, e.g. s1"),
          title: z.string().describe("What the step achieves, a few words"),
          owner: z.enum(["claude", "coworker", "human"]),
          why: z.string().describe("Why this step, and why this owner, one sentence"),
        }),
      )
      .min(1)
      .max(8),
  },
  update_step: {
    step_id: z.string(),
    status: z.enum(["in_progress", "done", "skipped", "blocked"]),
    doing: z.string().optional().describe("What you are trying to do at this point, one sentence"),
    coworker_use: z.string().optional().describe("How you are using Coworker at this point, one sentence"),
    result: z.string().optional().describe("When the step ends: the result in one sentence"),
  },
  note_learning: {
    kind: z.enum(["semantic", "procedural"]),
    fact: z.string(),
    source: z.enum(["coworker", "human", "work-item", "claude"]),
  },
  ask_human: {
    question: z.string().describe("For a question: what you need. For a relay: a one-line summary (Coworker's exact prompt is shown anyway)."),
    kind: z.enum(["question", "coworker_relay"]),
    context: z.string().optional().describe("Why you are asking, one or two sentences"),
    episode_id: z.string().optional().describe("Coworker episode_id, for coworker_relay"),
    coworker_kind: z.string().optional().describe("Coworker suspend.kind, for coworker_relay"),
    options: z.array(z.string()).optional().describe("Suggested answers, if any"),
  },
  finish: {
    status: z.enum(["done", "partial", "blocked"]),
    summary: z.string().describe("Two or three sentences"),
    deliverable_markdown: z.string().describe("The work product itself, in markdown"),
    next_actions: z.array(z.string()).default([]),
    open_questions: z.array(z.string()).default([]),
  },
};

/** Handler arguments, inferred from the schemas (optional fields stay optional). */
type Args<K extends keyof typeof storySchemas> = z.input<z.ZodObject<(typeof storySchemas)[K]>>;

export function storyHandlers(ctx: RunContext) {
  return {
    async set_plan(a: Args<"set_plan">) {
      ctx.emit({ type: "plan.set", goal: a.goal, steps: a.steps });
      return ok(`Plan recorded with ${a.steps.length} steps. Start step ${a.steps[0]!.id} with update_step.`);
    },

    async update_step(a: Args<"update_step">) {
      ctx.emit({ type: "step.update", stepId: a.step_id, status: a.status, doing: a.doing, coworkerUse: a.coworker_use, result: a.result });
      return ok("ok");
    },

    async note_learning(a: Args<"note_learning">) {
      ctx.emit({
        type: "memory.add",
        id: ctx.newId("mem"),
        kind: a.kind,
        fact: a.fact,
        source: a.source,
        evidenceCallId: a.source === "coworker" ? ctx.lastCoworkerCallId : undefined,
      });
      return ok("noted");
    },

    async ask_human(a: Args<"ask_human">) {
      const requestId = ctx.newId("ask");
      const episode = episodeKey(a.episode_id);
      const suspended = episode ? ctx.suspended.get(episode) : undefined;
      const relay = a.kind === "coworker_relay";
      if (relay && episode && ctx.relayInFlight.has(episode)) {
        return ok(`The person's reply to Coworker episode ${episode} is already on its way. Wait for Coworker's answer.`);
      }
      if (relay && !suspended) {
        return ok(
          a.episode_id
            ? `Coworker episode ${a.episode_id} is not waiting for the user, so there is nothing to relay. Continue the work.`
            : "A coworker_relay needs the episode_id from Coworker's input_required response.",
        );
      }
      // Relays show Coworker's prompt verbatim, never the agent's paraphrase.
      const question = relay ? suspended!.prompt : a.question;
      ctx.emit({
        type: "human.request",
        requestId,
        callId: suspended?.callId,
        question,
        context: relay ? a.context ?? a.question : a.context,
        kind: a.kind,
        coworkerKind: relay ? a.coworker_kind ?? suspended!.kind : undefined,
        episodeId: episode,
        options: a.options,
      });
      const res = await ctx.waitOnPerson(relay ? "Coworker is waiting for your answer" : "The agent has a question for you", () =>
        ctx.people.ask({ runId: ctx.runId, requestId, question }, ctx.signal),
      );
      ctx.emit({ type: "human.response", requestId, answer: res.answer, by: res.by });
      if (res.by === "timeout" || res.by === "stopped" || !res.answer.trim()) {
        return ok(`No answer from the person (${res.by}). Do not guess their answer. Finish with what you have and list this as an open question.`);
      }
      if (relay && episode) {
        ctx.relayReplies.set(episode, res.answer);
        // The model never sees suspend.questions (they are not in the tool's text), so say what was asked.
        const asked = suspended!.prompt.trim();
        const shown = asked ? `Coworker asked the person:\n${asked.length > 2500 ? `${asked.slice(0, 2500)} [...]` : asked}\n\n` : "";
        if (suspended!.kind === "needs_auth") {
          return ok(`${shown}The person replied: "${res.answer}". If they finished signing in, call ${ASK_TOOL} again with episode_id ${episode} and their reply as message.`);
        }
        return ok(`${shown}The person replied: "${res.answer}". Send exactly that text as the message to ${ASK_TOOL} with episode_id ${episode}.`);
      }
      return ok(`The person answered: "${res.answer}"`);
    },

    async finish(a: Args<"finish">) {
      ctx.emit({
        type: "outcome",
        status: a.status,
        summary: a.summary,
        deliverable: a.deliverable_markdown,
        nextActions: a.next_actions ?? [],
        openQuestions: a.open_questions ?? [],
      });
      return ok("Outcome recorded. End your turn now with one short closing sentence.");
    },
  };
}

export function createStoryServer(ctx: RunContext) {
  const h = storyHandlers(ctx);
  const server = createSdkMcpServer({
    name: "story",
    version: "0.1.0",
    alwaysLoad: true,
    tools: [
      tool(
        "set_plan",
        "Record your plan for the work item: 3 to 6 steps, each with who does it (claude = you, coworker = Adobe CX Coworker, human = a person) and why. Call it first, and again only if the plan really changes (keep step ids stable).",
        storySchemas.set_plan,
        (a) => h.set_plan(a),
        { annotations: STORY },
      ),
      tool(
        "update_step",
        "Say what you are doing now. Call with status in_progress when you start a step, and done, skipped or blocked when it ends. Keep `doing` to one plain sentence. Fill `coworker_use` whenever Coworker is part of the step: what you are asking it for and why it is the one who knows.",
        storySchemas.update_step,
        (a) => h.update_step(a),
        { annotations: STORY },
      ),
      tool(
        "note_learning",
        "Record one thing you learned that you did not know before: kind semantic for a fact about this company's Adobe setup or data, procedural for how something is done here. Source says where it came from. One short fact per call, in your own words.",
        storySchemas.note_learning,
        (a) => h.note_learning(a),
        { annotations: STORY },
      ),
      tool(
        "ask_human",
        "Ask the person who owns this work item and wait for the answer. Use kind coworker_relay when Coworker returned status input_required: pass its episode_id and suspend kind, and the app shows Coworker's own prompt verbatim. Use kind question only when you are blocked on a decision only a person can make. The answer comes back as this tool's result.",
        storySchemas.ask_human,
        (a) => h.ask_human(a),
        { annotations: STORY },
      ),
      tool(
        "finish",
        "Record the outcome when the work is done or cannot go further: status, a short summary, the deliverable in markdown (the actual work product, complete), next actions and open questions. Call it once, at the end.",
        storySchemas.finish,
        (a) => h.finish(a),
        { annotations: STORY },
      ),
    ],
  });
  // A person may take a while to answer: give the story tools a long call timeout.
  return { ...server, timeout: 2 * 60 * 60_000 };
}
