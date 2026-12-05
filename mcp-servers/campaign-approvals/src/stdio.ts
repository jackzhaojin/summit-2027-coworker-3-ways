// The same server over stdio, for local MCP clients that start it as a command:
//   npx tsx src/stdio.ts
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createServer } from "./server";

serveStdio(() => createServer());
