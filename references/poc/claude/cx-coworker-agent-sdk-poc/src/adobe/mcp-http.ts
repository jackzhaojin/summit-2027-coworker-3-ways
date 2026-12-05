/**
 * Minimal MCP Streamable HTTP client for diagnostics: initialize, tools/list,
 * tools/call. Used to see the server's own errors (status, WWW-Authenticate,
 * JSON-RPC error bodies) before handing the token to the Agent SDK, which only
 * reports "failed" / "needs-auth".
 */
export const PROTOCOL_VERSION = "2025-06-18";

export interface McpTool {
  name: string;
  title?: string;
  description?: string;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; title?: string };
  inputSchema?: unknown;
}

export class McpHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly wwwAuthenticate: string | null,
    readonly body: string,
  ) {
    super(message);
  }
}

export class McpHttpSession {
  private sessionId: string | undefined;
  private nextId = 1;
  serverInfo: unknown;
  protocolVersion: string | undefined;

  constructor(
    readonly url: string,
    private readonly accessToken: string,
  ) {}

  private async post(payload: unknown): Promise<{ status: number; json: any }> {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${this.accessToken}`,
      "mcp-protocol-version": this.protocolVersion ?? PROTOCOL_VERSION,
    };
    if (this.sessionId) headers["mcp-session-id"] = this.sessionId;
    const res = await fetch(this.url, { method: "POST", headers, body: JSON.stringify(payload) });
    const sid = res.headers.get("mcp-session-id");
    if (sid) this.sessionId = sid;
    const text = await res.text();
    if (!res.ok && res.status !== 202) {
      throw new McpHttpError(`HTTP ${res.status} from ${this.url}`, res.status, res.headers.get("www-authenticate"), text.slice(0, 2000));
    }
    if (res.status === 202 || !text.trim()) return { status: res.status, json: undefined };
    const ctype = res.headers.get("content-type") ?? "";
    if (ctype.includes("text/event-stream")) {
      // Take the last JSON-RPC message carried in the SSE stream.
      const datas = text
        .split(/\r?\n/)
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .filter(Boolean);
      const msgs = datas.map((d) => JSON.parse(d));
      return { status: res.status, json: msgs.reverse().find((m) => m.id !== undefined) ?? msgs[0] };
    }
    return { status: res.status, json: JSON.parse(text) };
  }

  private async rpc(method: string, params?: unknown): Promise<any> {
    const { json } = await this.post({ jsonrpc: "2.0", id: this.nextId++, method, params });
    if (json?.error) throw new McpHttpError(`JSON-RPC error from ${method}: ${JSON.stringify(json.error)}`, 200, null, JSON.stringify(json.error));
    return json?.result;
  }

  async initialize(): Promise<any> {
    const result = await this.rpc("initialize", {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: "cx-coworker-agent-sdk-poc", version: "0.1.0" },
    });
    this.serverInfo = result?.serverInfo;
    this.protocolVersion = result?.protocolVersion;
    await this.post({ jsonrpc: "2.0", method: "notifications/initialized" });
    return result;
  }

  async listTools(): Promise<McpTool[]> {
    const all: McpTool[] = [];
    let cursor: string | undefined;
    do {
      const r = await this.rpc("tools/list", cursor ? { cursor } : {});
      all.push(...((r?.tools as McpTool[]) ?? []));
      cursor = r?.nextCursor;
    } while (cursor);
    return all;
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<any> {
    return this.rpc("tools/call", { name, arguments: args });
  }

  get hasSession(): boolean {
    return !!this.sessionId;
  }
}
