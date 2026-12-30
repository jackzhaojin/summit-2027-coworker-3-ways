// The same server over stdio, for local MCP clients that start it as a command:
//   npx tsx src/stdio.ts
// The model key comes from the environment; without it the rule check answers alone.
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createServer } from "./server";

serveStdio(() => createServer({ apiKey: process.env.OPENROUTER_API_KEY, baseUrl: process.env.OPENROUTER_BASE_URL, models: process.env.OPENROUTER_MODELS, callMs: process.env.AGENT_CALL_MS ? Number(process.env.AGENT_CALL_MS) : undefined }));
