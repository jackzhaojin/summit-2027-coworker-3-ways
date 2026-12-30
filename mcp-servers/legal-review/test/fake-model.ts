// A stand-in for OpenRouter's chat completions endpoint, so the agent's loop is tested against every
// way a model can behave. The copy under review names the behavior: [[scenario:<name>]].
import { createServer, type IncomingMessage, type Server } from "node:http";

export interface Seen {
  scenario: string;
  call: number;
  auth: string | undefined;
  model: unknown;
  toolChoice: unknown;
  /** Policy texts the server sent back after read_policies. */
  toolMessages: string[];
}

type Script = (call: number, ctx: { policyId: string; quote: string }) => { status?: number; delayMs?: number; message?: Record<string, unknown> };

const tool = (name: string, args: unknown, id = "call_1") => ({ content: null, tool_calls: [{ id, type: "function", function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args) } }] });
const filed = (findings: unknown[], revisedCopy: string | null = "A rewritten version.") => tool("file_review", { summary: "The stand-in model's summary.", findings, revisedCopy });
const finding = (policyId: string, quote: string | null) => ({ policyId, quote, problem: "The stand-in model's problem.", suggestedFix: "The stand-in model's fix." });

export const SCENARIOS: Record<string, Script> = {
  normal: (call, c) => ({ message: call === 1 ? tool("read_policies", { ids: [c.policyId] }) : filed([finding(c.policyId, c.quote)]) }),
  invented: (call, c) => ({ message: call === 1 ? tool("read_policies", { ids: [c.policyId] }) : filed([finding("LEG-99", c.quote), finding(c.policyId, "words that are not in the copy")]) }),
  allclear: (call, c) => ({ message: call === 1 ? tool("read_policies", { ids: [c.policyId] }) : filed([], null) }),
  chatty: (call, c) => ({ message: call === 1 ? { content: "Let me think about that." } : call === 2 ? tool("read_policies", { ids: [c.policyId] }) : filed([finding(c.policyId, c.quote)]) }),
  garbled: (call, c) => ({ message: call === 1 ? tool("read_policies", { ids: [c.policyId] }) : call === 2 ? tool("file_review", "{not json") : filed([finding(c.policyId, c.quote)]) }),
  madeup: (call, c) => ({ message: call === 1 ? tool("read_policies", { ids: [c.policyId] }) : filed([finding(c.policyId, c.quote)], `${c.quote} Ends July 31, 45% off, [end date], over 7,300 members.`) }),
  never: (_call, c) => ({ message: tool("read_policies", { ids: [c.policyId] }) }),
  limited: () => ({ status: 429 }),
  empty: () => ({ message: undefined }),
  slow: () => ({ delayMs: 15_000, message: { content: "too late" } }),
};

async function readBody(req: IncomingMessage): Promise<string> {
  let body = "";
  for await (const chunk of req) body += chunk;
  return body;
}

/** `ctx` gives the policy and quote each scenario talks about, taken from the data by the caller. */
export async function startFakeModel(ctx: { policyId: string; quote: string }): Promise<{ url: string; seen: Seen[]; stop: () => void }> {
  const seen: Seen[] = [];
  const server: Server = createServer(async (req, res) => {
    const body = JSON.parse(await readBody(req)) as { model?: unknown; tool_choice?: unknown; messages: { role: string; content?: string }[] };
    const scenario = /\[\[scenario:([\w-]+)\]\]/.exec(body.messages.map((m) => m.content ?? "").join("\n"))?.[1] ?? "normal";
    // Every reply adds one assistant message, so the count of them is the call number.
    const call = body.messages.filter((m) => m.role === "assistant").length + 1;
    seen.push({
      scenario,
      call,
      auth: req.headers.authorization,
      model: body.model,
      toolChoice: body.tool_choice,
      toolMessages: body.messages.filter((m) => m.role === "tool").map((m) => m.content ?? ""),
    });
    // A model id can misbehave whatever the copy says, to test the switch to the next model.
    const broken: Record<string, ReturnType<Script>> = { "lab/busy:free": { status: 429 }, "lab/slow:free": { delayMs: 15_000, message: { content: "too late" } }, "lab/no-credit:free": { status: 402 } };
    const step = broken[String(body.model)] ?? (SCENARIOS[scenario] ?? SCENARIOS.normal!)(call, ctx);
    if (step.delayMs) await new Promise((r) => setTimeout(r, step.delayMs));
    if (res.destroyed) return;
    res.writeHead(step.status ?? 200, { "content-type": "application/json" });
    res.end(JSON.stringify(step.status ? { error: { code: step.status, message: "stand-in error" } } : { id: "gen-test", model: "stand-in/model:free", choices: step.message ? [{ index: 0, finish_reason: "stop", message: { role: "assistant", ...step.message } }] : [] }));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${port}/api/v1`,
    seen,
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
