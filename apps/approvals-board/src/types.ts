// Shapes shared by the server and the page (the page reads them through JSDoc). No Node types here.

/** One MCP request as the Worker logged it. Only these fields are ever kept: the rest of a tail
 *  event (request headers, client address, location) is dropped when the event is parsed. */
export interface LoggedCall {
  /** When the board received the log line (ISO). Replay uses the gaps between these. */
  receivedAt: string;
  /** The Worker's own time for the request (ISO). */
  at?: string;
  /** HTTP method and status, like "POST 200". */
  http?: string;
  /** JSON-RPC method, like "tools/call". Absent for a GET or a body that is not JSON-RPC. */
  method?: string;
  tool?: string;
  args?: unknown;
  /** True when the arguments were shortened or cleaned for display, so they are not exact. */
  argsAltered?: boolean;
  protocol?: string;
  userAgent?: string;
  network?: string;
  colo?: string;
  ms?: number;
}

export interface Caller {
  key: string;
  /** A short name for the badge. */
  label: string;
  coworker: boolean;
}

export type CallKind = "tool" | "handshake" | "other";

/** Which campaign cards a tool call points at, worked out from the local data file. */
export interface Highlight {
  tool: string;
  /** Campaign ids to light. Empty when nothing matches or when exact is false. */
  ids: string[];
  /** Matches before the limit was applied. */
  total: number;
  /** False when the server's filter could not be reproduced, so nothing is lit. */
  exact: boolean;
  note: string;
}

export interface BoardCall extends LoggedCall {
  seq: number;
  caller: Caller;
  kind: CallKind;
  httpMethod: string | null;
  httpStatus: number | null;
  highlight: Highlight | null;
}

export interface Counts {
  total: number;
  coworker: number;
  toolCalls: number;
}

export type TailState = "off" | "starting" | "listening" | "restarting" | "missing" | "failed";
export type TailSource = "wrangler-tail" | "custom-command" | "none";

export interface TailStatus {
  state: TailState;
  source: TailSource;
  /** Fixed text written by the board. The tail's own error output goes to the terminal only. */
  title: string;
  message: string;
  steps: string[];
}

export interface SessionInfo {
  name: string;
  startedAt: string | null;
  source: string;
  calls: number;
}

export interface ReplayInfo {
  name: string;
  total: number;
  from: number;
  speed: number;
  source: string;
  startedAt: string | null;
  maxGapMs: number;
}

export interface Snapshot {
  mode: "live" | "replay";
  tail: TailStatus;
  counts: Counts;
  calls: BoardCall[];
  session: string | null;
  replay: ReplayInfo | null;
}

export interface BoardState {
  mode: "live" | "replay";
  /** The session given with --replay, when the board was started that way. */
  startupReplay: string | null;
  liveAvailable: boolean;
  /** Replay speed and longest gap to start with (--speed, --max-gap). */
  startupSpeed: number;
  maxGapMs: number;
  tail: TailStatus;
  counts: Counts;
  session: string | null;
  server: { hostname: string; worker: string };
}

export interface CampaignApproval {
  stage: string;
  decision: string;
}

export interface Campaign {
  id: string;
  name: string;
  status: string;
  objective: string;
  audience: string;
  channels: string[];
  markets: string[];
  launchDate: string;
  approvals: CampaignApproval[];
  assets: { status: string }[];
  blockers: unknown[];
  updatedAt: string;
}

export interface CampaignsFile {
  brand: string;
  updatedAt: string;
  campaigns: Campaign[];
}

/** One row of the board's data table: what the data file says, plus the server's own readiness rule. */
export interface BoardRow {
  id: string;
  name: string;
  launchDate: string;
  status: string;
  /** One decision per approval stage, in the order of BoardData.stages. */
  decisions: string[];
  /** The MCP server's readyToLaunch rule, worked out from the file. */
  ready: boolean;
  openBlockers: number;
}

export interface BoardData {
  brand: string;
  /** True when the data file says it is made up. */
  madeUp: boolean;
  /** The approval stages, in order, as the data file names them. */
  stages: string[];
  /** Sorted by launch date. */
  rows: BoardRow[];
}

/** What the plugin gives Coworker, read from the plugin's own files and the MCP server's source. */
export interface PluginInfo {
  name: string;
  displayName: string;
  version: string | null;
  /** The marketplace that lists it (this repo's .claude-plugin/marketplace.json), or null. */
  marketplace: string | null;
  skills: { name: string; title: string }[];
  servers: { name: string; url: string }[];
  /** The tools the MCP server registers. */
  tools: string[];
}
