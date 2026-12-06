// @ts-check
// The board's page. It draws what the server sends and decides little itself: the caller name,
// the kind of call and the campaigns to light arrive with each call; the table, the readiness
// rule and the plugin card come from /api/board and /api/plugin. Text from the log is always set
// as text, never as HTML.
//
// Everything sits on a 1920 x 1080 canvas (the shared stage frame), scaled to the window.

/** @typedef {import("../src/types.ts").BoardCall} BoardCall */
/** @typedef {import("../src/types.ts").BoardState} BoardState */
/** @typedef {import("../src/types.ts").Snapshot} Snapshot */
/** @typedef {import("../src/types.ts").TailStatus} TailStatus */
/** @typedef {import("../src/types.ts").BoardData} BoardData */
/** @typedef {import("../src/types.ts").BoardRow} BoardRow */
/** @typedef {import("../src/types.ts").PluginInfo} PluginInfo */
/** @typedef {import("../src/types.ts").SessionInfo} SessionInfo */
/** @typedef {import("../src/types.ts").Counts} Counts */

const HOP_MS = 230;
const HOLD_MS = 4000;
/** Calls from one caller less than this far apart are one MCP exchange: the beats of the Now line. */
const EXCHANGE_GAP_MS = 30_000;
const MAX_BEATS = 7;
const KEEP_RECENT = 60;
const CONTROLS_IDLE_MS = 2500;
const SVG = "http://www.w3.org/2000/svg";
/** @type {Record<string, string>} */
const STATUS_LABEL = { draft: "draft", in_review: "in review", changes_requested: "changes requested", approved: "approved", live: "live" };
/** @type {Record<string, string>} */
const DECISION_LABEL = { approved: "approved", pending: "pending", changes_requested: "changes requested", not_started: "not started" };
/** @type {Record<string, string>} */
const LEGEND_LABEL = { approved: "approved", pending: "pending", changes_requested: "changes", not_started: "not started" };
/** @type {Record<string, string>} */
const BEAT_LABEL = { initialize: "Initialize", "notifications/initialized": "Initialized", "tools/list": "Tools list", "tools/call": "Tool call", ping: "Ping", "resources/list": "Resources", "prompts/list": "Prompts" };

/** @param {string} id */
function el(id) {
  const e = document.getElementById(id);
  if (!e) throw new Error(`missing #${id}`);
  return e;
}

/**
 * @param {string} tag
 * @param {string} [cls]
 * @param {...(Node | string | null | undefined)} kids
 */
function h(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) if (k !== null && k !== undefined) e.append(k);
  return e;
}

/** A small icon for an approval decision. @param {string} decision */
function decisionIcon(decision) {
  const known = /^[a-z_]+$/.test(decision) && decision in DECISION_LABEL ? decision : "not_started";
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("class", `ic ${known}`);
  svg.setAttribute("aria-hidden", "true");
  /** @param {string} name @param {Record<string, string>} attrs */
  const add = (name, attrs) => {
    const n = document.createElementNS(SVG, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    svg.append(n);
  };
  const stroke = { fill: "none", "stroke-width": "2.2", "stroke-linecap": "round", "stroke-linejoin": "round" };
  if (known === "approved") {
    add("circle", { cx: "10", cy: "10", r: "9", fill: "currentColor" });
    add("path", { d: "M5.8 10.4l2.8 2.8 5.6-6.2", class: "on-fill", ...stroke });
  } else if (known === "pending") {
    add("circle", { cx: "10", cy: "10", r: "8", stroke: "currentColor", ...stroke });
    add("path", { d: "M10 5.6V10l3 2", stroke: "currentColor", ...stroke });
  } else if (known === "changes_requested") {
    add("circle", { cx: "10", cy: "10", r: "9", fill: "currentColor" });
    add("path", { d: "M10 5.2v5.6M10 14.4v.2", class: "on-fill", ...stroke });
  } else {
    add("circle", { cx: "10", cy: "10", r: "7.5", stroke: "currentColor", "stroke-dasharray": "3.2 3.2", ...stroke });
  }
  return svg;
}

// ------------------------------------------------------------------ state
const ui = {
  viewport: el("viewport"),
  canvas: el("canvas"),
  controls: el("controls"),
  badge: el("badge"),
  badgeText: el("badge-text"),
  modeNote: el("mode-note"),
  host: el("host"),
  tag: el("tag"),
  sideAdobe: el("side-adobe"),
  nTotal: el("n-total"),
  nCoworker: el("n-coworker"),
  nTools: el("n-tools"),
  nToolsLabel: el("n-tools-label"),
  path: el("path"),
  gate: el("gate"),
  cwTile: el("cw-tile"),
  bridgeMethod: el("bridge-method"),
  bridgeTool: el("bridge-tool"),
  bridgeBottom: el("bridge-bottom"),
  feedWrap: el("feed-wrap"),
  feed: el("feed"),
  notice: el("notice"),
  who: el("who"),
  callsCount: el("calls-count"),
  matrixPanel: el("matrix-panel"),
  matrixTitle: el("matrix-title"),
  matrixHead: el("matrix-head"),
  matrix: el("matrix"),
  tableWrap: el("table-wrap"),
  legend: el("legend"),
  nowTime: el("now-time"),
  nowText: el("now-text"),
  beats: el("beats"),
  sessions: /** @type {HTMLSelectElement} */ (el("sessions")),
  speeds: el("speeds"),
  backLive: el("back-live"),
  maskBtn: el("mask-btn"),
  clearBtn: el("clear-btn"),
};

const state = {
  masked: true,
  /** @type {"live" | "replay"} */
  mode: "live",
  liveAvailable: true,
  /** @type {TailStatus | null} */
  tail: null,
  /** @type {Counts} */
  counts: { total: 0, coworker: 0, toolCalls: 0 },
  lastSeq: 0,
  shown: 0,
  /** @type {{ name: string, total: number, source: string, done: boolean } | null} */
  replay: null,
  speed: 1,
  maxGapMs: 3000,
  connected: false,
  /** @type {EventSource | null} */
  es: null,
  /** @type {BoardCall[]} */
  queue: [],
  draining: false,
  generation: 0,
  /** The latest calls, oldest first: the current exchange and the Now line come from these. */
  /** @type {BoardCall[]} */
  recent: [],
  /** @type {BoardData | null} */
  data: null,
  brand: "",
};

/** @type {Map<string, HTMLElement>} */
const rowById = new Map();
/** @type {Map<string, { until: number, strongUntil: number, timer: number, strongTimer: number }>} */
const nodeLit = new Map();
let cwTimer = 0;
let gateTimer = 0;

// ------------------------------------------------------------------ small helpers
/** "6:41:10", for a call row. @param {string | undefined} iso */
function rowTime(iso) {
  const d = new Date(iso ?? "");
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true }).replace(/\s?[AP]M$/i, "");
}

/** "6:41:10 PM". @param {string | undefined} iso */
function clockTime(iso) {
  const d = new Date(iso ?? "");
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true });
}

/** "Mar 2", from YYYY-MM-DD. @param {string} day */
function shortDay(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return day;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** @param {string} s @param {number} max */
function clip(s, max) {
  return s.length > max ? `${s.slice(0, max - 3)}...` : s;
}

/** An argument value as a person would read it. @param {string} key @param {unknown} v */
function argText(key, v) {
  if (typeof v === "string") return key === "search" || !/^[\w.:-]+$/.test(v) ? `"${clip(v, 30)}"` : clip(v, 30);
  if (v === null || typeof v === "number" || typeof v === "boolean") return String(v);
  return clip(JSON.stringify(v) ?? "", 30);
}

/** The arguments of a tool call as [key, text] pairs. @param {BoardCall} call @returns {[string, string][]} */
function argPairs(call) {
  const a = call.args;
  if (a === undefined || a === null) return [];
  if (typeof a !== "object" || Array.isArray(a)) return [["arguments", argText("arguments", a)]];
  return Object.entries(a).map(([k, v]) => [clip(k, 20), argText(k, v)]);
}

/** @param {string} s */
function dots(s) {
  return "•".repeat(Math.max(4, Math.min(8, s.length)));
}

/** @param {BoardCall} call */
function callTime(call) {
  return call.at ?? call.receivedAt;
}

/** Who made the call, in a sentence. @param {BoardCall} call */
function who(call) {
  return call.caller.coworker ? "Coworker" : call.caller.label;
}

// ------------------------------------------------------------------ scale and controls
function fit() {
  const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  ui.viewport.style.setProperty("--st-scale", String(s));
}

let controlsTimer = 0;
function showControls() {
  ui.viewport.classList.add("show-controls");
  window.clearTimeout(controlsTimer);
  controlsTimer = window.setTimeout(hideControls, CONTROLS_IDLE_MS);
}
function hideControls() {
  // Stay up while the operator is in the strip (an open session menu, a hovered button).
  if (ui.controls.matches(":hover") || ui.controls.contains(document.activeElement)) {
    controlsTimer = window.setTimeout(hideControls, CONTROLS_IDLE_MS);
    return;
  }
  ui.viewport.classList.remove("show-controls");
}

// ------------------------------------------------------------------ the data table
/** @param {BoardRow} row */
function statusText(row) {
  if (row.status === "approved") {
    if (row.ready) return "ready to launch";
    if (row.openBlockers > 0) return `approved, ${row.openBlockers} blocker${row.openBlockers === 1 ? "" : "s"}`;
    return "approved, not ready";
  }
  return STATUS_LABEL[row.status] ?? row.status.replace(/_/g, " ");
}

/** @param {BoardData} data */
function renderData(data) {
  state.data = data;
  state.brand = data.brand;
  ui.tag.hidden = !data.madeUp;
  el("data-sub").textContent = `${data.rows.length} campaign${data.rows.length === 1 ? "" : "s"}, one JSON file`;
  ui.matrixTitle.textContent = `The data · ${data.rows.length} campaign${data.rows.length === 1 ? "" : "s"}`;
  ui.legend.replaceChildren(...Object.entries(LEGEND_LABEL).map(([k, label]) => h("span", "", decisionIcon(k), label)));

  const th = (/** @type {string} */ cls, /** @type {string} */ text, /** @type {string} */ title = "") => {
    const e = h("th", cls, text);
    if (title) e.title = title;
    return e;
  };
  ui.matrixHead.replaceChildren(
    th("id", "Id"),
    th("", "Campaign"),
    th("when", "Launch"),
    ...data.stages.map((s) => th("c", s.slice(0, 2), s)),
    th("st", "Status"),
  );

  rowById.clear();
  ui.matrix.replaceChildren();
  for (const row of data.rows) {
    const tr = h("tr", "");
    tr.dataset.id = row.id;
    const stCls = row.status === "approved" ? (row.ready ? "ready" : "blocked") : "";
    tr.append(
      h("td", "id", row.id),
      h("td", "name", row.name),
      h("td", "when", shortDay(row.launchDate)),
      ...row.decisions.map((d, i) => {
        const td = h("td", "c", decisionIcon(d));
        td.title = `${data.stages[i]}: ${DECISION_LABEL[d] ?? d}`;
        return td;
      }),
      h("td", `st ${stCls}`.trim(), statusText(row)),
    );
    tr.title = `Launch date ${row.launchDate}`;
    rowById.set(row.id, tr);
    ui.matrix.append(tr);
  }
  fitTable();
}

/** Every row that is shown is whole: tighter rows first, then the rest folded into one line. */
function fitTable() {
  const data = state.data;
  if (!data) return;
  ui.matrixPanel.classList.remove("dense");
  ui.matrix.querySelector(".more-row")?.remove();
  for (const tr of rowById.values()) tr.hidden = false;
  const over = () => ui.tableWrap.scrollHeight > ui.tableWrap.clientHeight + 1;
  if (!over()) return;
  ui.matrixPanel.classList.add("dense");
  if (!over()) return;
  const rows = [...rowById.values()];
  const more = h("tr", "more-row", h("td", "", ""));
  /** @type {HTMLElement} */ (more.firstChild).setAttribute("colspan", String(4 + data.stages.length));
  ui.matrix.append(more);
  let hidden = 0;
  for (let i = rows.length - 1; i > 0 && over(); i--) {
    rows[i]?.setAttribute("hidden", "");
    hidden++;
    /** @type {HTMLElement} */ (more.firstChild).textContent = `+${hidden} more campaign${hidden === 1 ? "" : "s"}, launching later`;
  }
}

/** Light the rows a tool call asked about. It stays until the next tool call or a clear. @param {BoardCall | null} call */
function applyHighlight(call) {
  const hl = call?.highlight;
  if (!call || !hl) return;
  const ids = new Set(hl.ids);
  ui.matrixPanel.classList.toggle("focus", ids.size > 0);
  for (const [id, tr] of rowById) tr.classList.toggle("hit", ids.has(id));
}

function clearHighlight() {
  ui.matrixPanel.classList.remove("focus");
  for (const tr of rowById.values()) tr.classList.remove("hit");
}

// ------------------------------------------------------------------ the plugin card
/** @param {PluginInfo} p */
function renderPlugin(p) {
  el("plugin-name").textContent = p.displayName;
  el("plugin-from").textContent = [p.version ? `plugin v${p.version}` : "plugin", p.marketplace ? `in the ${p.marketplace} marketplace` : ""].filter(Boolean).join(", ");
  el("plugin-skill").replaceChildren(...p.skills.flatMap((s) => [h("span", "", s.title), h("span", "sub", s.name)]));
  el("plugin-server").replaceChildren(...p.servers.map((s) => h("code", "", s.url.replace(/^https?:\/\//, ""))));
  el("plugin-tools").replaceChildren(...p.tools.map((t) => h("code", "", t)));
  el("server-sub").textContent = p.tools.length ? `Cloudflare Worker · ${p.tools.length} tool${p.tools.length === 1 ? "" : "s"}` : "Cloudflare Worker";
}

// ------------------------------------------------------------------ the path
/** Light a node for a while. A later, quieter call never dims or shortens a tool call's glow.
 *  @param {string} key @param {number} holdMs @param {boolean} strong */
function light(key, holdMs, strong) {
  const node = ui.path.querySelector(`[data-node="${key}"]`);
  if (!node) return;
  const now = Date.now();
  const was = nodeLit.get(key);
  const until = Math.max(now + holdMs, was && was.until > now ? was.until : 0);
  const strongUntil = Math.max(strong ? now + holdMs : 0, was && was.strongUntil > now ? was.strongUntil : 0);
  window.clearTimeout(was?.timer);
  window.clearTimeout(was?.strongTimer);
  node.classList.add("lit");
  node.classList.toggle("strong", strongUntil > now);
  nodeLit.set(key, {
    until,
    strongUntil,
    timer: window.setTimeout(() => node.classList.remove("lit", "strong"), until - now),
    strongTimer: strongUntil > now ? window.setTimeout(() => node.classList.remove("strong"), strongUntil - now) : 0,
  });
  if (key === "coworker") {
    ui.cwTile.classList.remove("idle");
    ui.cwTile.classList.add("working");
    window.clearTimeout(cwTimer);
    cwTimer = window.setTimeout(() => ui.cwTile.classList.remove("working"), until - now);
  }
}

/** A dot travels along a link, right to left: the direction a request goes. @param {string} link @param {number} delay @param {boolean} cw */
function travel(link, delay, cw) {
  const line = ui.path.querySelector(`[data-link="${link}"]`);
  if (!line) return;
  const dot = h("i", cw ? "pulse cw" : "pulse");
  line.append(dot);
  const anim = dot.animate(
    [
      { left: "100%", opacity: 0 },
      { left: "90%", opacity: 1, offset: 0.12 },
      { left: "0%", opacity: 1 },
    ],
    { duration: HOP_MS * 2, delay, easing: "ease-in-out", fill: "backwards" },
  );
  anim.onfinish = () => dot.remove();
  anim.oncancel = () => dot.remove();
}

/** Which caller leads the path, and what the nodes say about it. @param {BoardCall} call */
function setLead(call) {
  const coworker = call.caller.coworker;
  ui.path.dataset.lead = coworker ? "coworker" : "other";
  ui.canvas.classList.toggle("lead-other", !coworker);
  ui.sideAdobe.textContent = coworker ? "Adobe" : "Another client · not Coworker";
  if (coworker) {
    ui.cwTile.classList.remove("idle");
    if (call.userAgent) el("coworker-sub").textContent = clip(call.userAgent, 28);
  } else {
    el("other-label").textContent = clip(call.caller.label, 22);
    el("other-sub").textContent = clip(call.userAgent ?? "no user agent sent", 28);
  }
}

/** @param {BoardCall} call */
function pulse(call) {
  setLead(call);
  const coworker = call.caller.coworker;
  const tool = call.kind === "tool";
  // Only what the log supports: a tool call is the only request that reads campaign data, and a
  // person's question is assumed only behind a Coworker tool call (its text is never known here).
  const nodes = coworker ? (tool ? ["person", "coworker", "server"] : ["coworker", "server"]) : ["other", "server"];
  if (tool && call.httpStatus === 200) nodes.push("data");
  /** @type {Record<string, string>} */
  const linkFrom = { person: "person", coworker: "coworker", other: "other", server: "server" };
  const hold = tool ? HOLD_MS : 1400;
  nodes.forEach((key, i) => {
    window.setTimeout(() => light(key, hold - i * HOP_MS, tool), i * HOP_MS);
    if (i < nodes.length - 1) travel(linkFrom[key] ?? key, i * HOP_MS, coworker && key !== "server");
  });
  ui.gate.classList.add("hot");
  window.clearTimeout(gateTimer);
  gateTimer = window.setTimeout(() => ui.gate.classList.remove("hot"), tool ? HOLD_MS : 1400);
}

// ------------------------------------------------------------------ the exchange: bridge text, Now line, beats
/** The calls of the latest exchange (one caller, close together), oldest first. */
function currentExchange() {
  const calls = state.recent;
  if (!calls.length) return [];
  const last = /** @type {BoardCall} */ (calls[calls.length - 1]);
  const out = [last];
  for (let i = calls.length - 2; i >= 0; i--) {
    const c = /** @type {BoardCall} */ (calls[i]);
    const next = /** @type {BoardCall} */ (out[0]);
    const gap = Date.parse(callTime(next)) - Date.parse(callTime(c));
    if (c.caller.key !== last.caller.key || !(gap >= 0 && gap < EXCHANGE_GAP_MS)) break;
    out.unshift(c);
  }
  return out;
}

/** The call the screen talks about: the exchange's latest tool call, or its latest call. @param {BoardCall[]} exchange */
function featuredOf(exchange) {
  for (let i = exchange.length - 1; i >= 0; i--) if (exchange[i]?.kind === "tool") return exchange[i] ?? null;
  return exchange[exchange.length - 1] ?? null;
}

/** What a list or get call asked for, in words, or null when it would not read well. @param {BoardCall} call */
function askPhrase(call) {
  const a = call.args;
  const args = a && typeof a === "object" && !Array.isArray(a) ? /** @type {Record<string, unknown>} */ (a) : a === undefined || a === null ? {} : null;
  if (call.tool === "get_campaign_approval" && args && typeof args.campaign === "string") return `for one campaign: "${clip(args.campaign, 30)}"`;
  if (call.tool !== "list_campaign_approvals" || !args) return null;
  /** @type {string[]} */
  const parts = [];
  for (const [k, v] of Object.entries(args)) {
    if (k === "readyToLaunch" && typeof v === "boolean") parts.push(v ? "that are ready to launch" : "that are not ready to launch");
    else if (k === "status" && typeof v === "string") parts.push(`that are ${STATUS_LABEL[v] ?? clip(v, 20)}`);
    else if (k === "channel" && typeof v === "string") parts.push(`on ${clip(v, 12)}`);
    else if (k === "market" && typeof v === "string") parts.push(`in ${clip(v, 12)}`);
    else if (k === "launchFrom" && typeof v === "string") parts.push(`launching from ${clip(v, 12)}`);
    else if (k === "launchTo" && typeof v === "string") parts.push(`launching by ${clip(v, 12)}`);
    else if (k === "search" && typeof v === "string") parts.push(`matching "${clip(v.trim(), 24)}"`);
    else if (k === "limit" && typeof v === "number") parts.push(`(at most ${v})`);
    else return null;
  }
  const phrase = parts.length ? `for campaigns ${parts.join(", ")}` : "for every campaign";
  return phrase.length > 80 ? null : phrase;
}

/** One or two sentences for a call, as [text, emphasised] parts. @param {BoardCall} call @returns {[string, boolean][]} */
function sentence(call) {
  const name = who(call);
  const status = call.httpStatus;
  if (status !== null && status >= 400) return [[`${name} sent ${call.method ?? "a request"}. `, false], [`Our server answered HTTP ${status}.`, false]];
  if (call.kind === "tool") {
    const phrase = askPhrase(call);
    /** @type {[string, boolean][]} */
    const out = [[phrase ? `${name} asked our server ${phrase}. ` : `${name} called ${clip(call.tool ?? "a tool", 32)} on our server. `, false]];
    const hl = call.highlight;
    if (hl && !hl.exact) out.push(["Our server applied the filters itself; the board cannot repeat them.", false]);
    else if (hl && hl.tool === "get_campaign_approval" && hl.ids.length === 1) out.push([hl.note, true], [", from the data file.", false]);
    else if (hl && hl.ids.length === 0) out.push([`${hl.note.charAt(0).toUpperCase()}${hl.note.slice(1)}.`, false]);
    else if (hl) out.push([hl.note, true], [" in the data file.", false]);
    return out;
  }
  switch (call.method) {
    case "initialize":
      return [[`${name} opened an MCP session with our server.`, false]];
    case "notifications/initialized":
      return [[`${name} confirmed the session.`, false]];
    case "tools/list":
      return [[`${name} listed our server's tools.`, false]];
    case "ping":
      return [[`${name} checked that our server is up.`, false]];
    default:
      return [[call.method ? `${name} sent ${clip(call.method, 40)}.` : `${name} sent ${call.http ?? "a request"}.`, false]];
  }
}

function waitingSentence() {
  if (state.mode === "replay") return state.replay?.done ? "The replay has finished." : "The replay is starting.";
  if (!state.connected) return "The board server is not reachable.";
  if (state.tail?.state === "listening") return `Waiting for MCP requests. Ask Coworker about a ${state.brand || "Trail Season"} campaign.`;
  return state.tail?.title ?? "Waiting for MCP requests.";
}

function renderExchange() {
  const exchange = currentExchange();
  const featured = featuredOf(exchange);

  // the bridge: what crossed the boundary, and how the server answered
  if (featured) {
    ui.bridgeMethod.textContent = featured.method ?? featured.http ?? "request";
    ui.bridgeTool.textContent = featured.kind === "tool" ? clip(featured.tool ?? "", 32) : "";
    ui.bridgeTool.hidden = featured.kind !== "tool";
    const bits = [featured.httpStatus !== null ? `HTTP ${featured.httpStatus}` : featured.http ?? "", clockTime(callTime(featured))].filter(Boolean);
    ui.bridgeBottom.textContent = bits.join(" · ");
  } else {
    ui.bridgeMethod.textContent = "";
    ui.bridgeTool.textContent = "";
    ui.bridgeBottom.textContent = "";
  }

  // the Now line
  ui.nowTime.textContent = featured ? clockTime(callTime(featured)) : "";
  if (featured) ui.nowText.replaceChildren(...sentence(featured).map(([text, em]) => (em ? h("em", "", text) : document.createTextNode(text))));
  else ui.nowText.textContent = waitingSentence();

  // the beats: the calls of this exchange
  const shown = exchange.slice(-MAX_BEATS);
  const coworker = !!featured?.caller.coworker;
  ui.beats.classList.toggle("cw", coworker);
  ui.beats.style.setProperty("--st-beats", String(Math.max(1, shown.length)));
  ui.beats.style.setProperty("--st-progress", "1");
  ui.beats.replaceChildren(
    ...shown.map((c) => {
      const label = c.method ? BEAT_LABEL[c.method] ?? clip(c.method, 14) : c.httpMethod ?? "Request";
      const bad = c.httpStatus !== null && c.httpStatus >= 400;
      const beat = h("div", `st-beat ${coworker ? "cw" : "plain"}${c === featured ? " on" : ""}${bad ? " bad" : ""}`, h("i"), h("span", "", label));
      beat.dataset.seq = String(c.seq);
      return beat;
    }),
  );

  // who: the caller of the featured call, network and location masked by default
  if (featured) {
    const chips = [h("span", featured.caller.coworker ? "st-chip red" : "st-chip", clip(featured.userAgent ?? "no user agent sent", 40))];
    if (featured.protocol) chips.push(h("span", "st-chip", `MCP ${featured.protocol}`));
    if (featured.network) chips.push(netChip("network", featured.network));
    if (featured.colo) chips.push(netChip("colo", featured.colo));
    ui.who.replaceChildren(...chips);
    ui.who.hidden = false;
  } else {
    ui.who.replaceChildren();
    ui.who.hidden = true;
  }
}

/** @param {string} label @param {string} value */
function netChip(label, value) {
  const chip = h("span", "st-chip net", `${label} `, h("b", "", state.masked ? dots(value) : clip(value, 30)));
  chip.dataset.kind = label;
  return chip;
}

// ------------------------------------------------------------------ call rows
/** @param {BoardCall} call */
function callRow(call) {
  const tool = call.kind === "tool";
  const bad = call.httpStatus !== null && call.httpStatus >= 400;
  const li = h("li", `call ${tool ? "tool" : "quiet"}${call.caller.coworker ? " coworker" : ""}`);
  li.dataset.seq = String(call.seq);
  li.append(h("span", "time", rowTime(callTime(call))), methodText(call.method ?? "no JSON-RPC method"), h("span", `http${bad ? " bad" : ""}`, call.httpStatus !== null ? String(call.httpStatus) : call.http ?? ""));
  if (!call.caller.coworker) li.append(h("span", "caller", clip(`${call.caller.label} · ${call.userAgent ?? "no user agent sent"}`, 44)));
  if (tool) {
    li.append(h("span", "tool-name", clip(call.tool ?? "?", 32)));
    const pairs = argPairs(call);
    const args = h("span", "args");
    if (!pairs.length) args.append(h("span", "arg none", "no arguments"));
    for (const [k, v] of pairs.slice(0, 4)) args.append(h("span", "arg", `${k}: ${v}`));
    if (pairs.length > 4) args.append(h("span", "arg none", `+${pairs.length - 4} more`));
    li.append(args);
    if (call.highlight) li.append(h("span", `hit${call.highlight.exact ? "" : " server-side"}`, call.highlight.exact ? `${call.highlight.note} in the data file` : call.highlight.note));
  }
  return li;
}

/** A JSON-RPC method that may wrap after each slash, never inside a word. @param {string} method */
function methodText(method) {
  const span = h("span", "rpc");
  clip(method, 40)
    .split("/")
    .forEach((part, i, all) => {
      span.append(i < all.length - 1 ? `${part}/` : part);
      if (i < all.length - 1) span.append(document.createElement("wbr"));
    });
  return span;
}

/** Keep only rows that fit whole: the oldest drop off the bottom. */
function trimFeed() {
  while (ui.feed.children.length > 1 && ui.feedWrap.scrollHeight > ui.feedWrap.clientHeight + 1) ui.feed.lastElementChild?.remove();
}
// A row can grow after it is placed (a font arriving, the notice above it going away), so trim
// whenever the list or its box changes size, not only when a call arrives.
new ResizeObserver(() => trimFeed()).observe(ui.feedWrap);
new ResizeObserver(() => trimFeed()).observe(ui.feed);

/** @param {HTMLElement} b @param {number} n */
function setCounter(b, n) {
  const text = String(n);
  if (b.textContent === text) return;
  b.textContent = text;
  b.classList.add("pop");
  window.setTimeout(() => b.classList.remove("pop"), 260);
}

function renderCounters() {
  setCounter(ui.nTotal, state.counts.total);
  setCounter(ui.nCoworker, state.counts.coworker);
  setCounter(ui.nTools, state.counts.toolCalls);
  ui.nToolsLabel.textContent = state.counts.toolCalls === 1 ? "tool call" : "tool calls";
  ui.callsCount.textContent = String(state.counts.total);
}

/** A call that just arrived: row, counters, path, table, Now line. @param {BoardCall} call */
function showCall(call) {
  state.counts.total++;
  if (call.caller.coworker) state.counts.coworker++;
  if (call.kind === "tool") state.counts.toolCalls++;
  state.shown++;
  state.recent.push(call);
  if (state.recent.length > KEEP_RECENT) state.recent = state.recent.slice(-KEEP_RECENT);
  renderCounters();

  const li = callRow(call);
  li.classList.add("enter");
  ui.feed.prepend(li);
  void li.offsetHeight; // start from the hidden state, then let the transition run
  li.classList.remove("enter");
  renderNotice();
  trimFeed();

  pulse(call);
  if (call.kind === "tool") applyHighlight(call);
  renderExchange();
  renderMode();
  if (state.mode === "live") loadSessionsSoon();
}

function drain() {
  if (state.draining) return;
  const generation = state.generation;
  const step = () => {
    if (generation !== state.generation) return;
    const call = state.queue.shift();
    if (!call) {
      state.draining = false;
      return;
    }
    showCall(call);
    // A burst arrives in the same instant: show it one row at a time so each can be read.
    window.setTimeout(step, state.queue.length > 6 ? 50 : 170);
  };
  state.draining = true;
  step();
}

// ------------------------------------------------------------------ mode, notice, controls
function renderMode() {
  const tail = state.tail;
  ui.badge.classList.remove("live", "replay", "idle", "custom");
  if (state.mode === "replay") {
    const r = state.replay;
    ui.badge.classList.add("replay");
    ui.badgeText.textContent = "REPLAY";
    const name = r ? r.name.replace(/\.jsonl$/, "") : "";
    const bits = [`recording ${name}`, r ? `${Math.min(state.shown, r.total)} of ${r.total}` : ""];
    if (r?.done) bits.push("finished");
    if (r?.source === "custom-command") bits.push("custom feed");
    ui.modeNote.textContent = bits.filter(Boolean).join(" · ");
    ui.badge.title = ui.modeNote.textContent;
  } else {
    ui.badgeText.textContent = "LIVE";
    const running = state.connected && tail?.state === "listening";
    ui.badge.classList.add(running ? "live" : "idle");
    if (!state.connected) ui.modeNote.textContent = "board server not reachable";
    else if (tail?.source === "custom-command") {
      ui.badge.classList.add("custom");
      ui.modeNote.textContent = running ? "custom tail command, not the Worker's log" : tail.title;
    } else ui.modeNote.textContent = running ? "from the Worker's log" : (tail?.title ?? "");
    ui.badge.title = ui.modeNote.textContent;
  }
  const replaying = state.mode === "replay";
  ui.speeds.hidden = !replaying;
  ui.backLive.hidden = !(replaying && state.liveAvailable);
  for (const b of ui.speeds.querySelectorAll("button")) b.classList.toggle("on", Number(/** @type {HTMLElement} */ (b).dataset.speed) === state.speed);
  ui.maskBtn.textContent = state.masked ? "m show network" : "m hide network";
  if (!state.recent.length) renderExchange();
}

function renderNotice() {
  const tail = state.tail;
  /** @type {{ problem: boolean, title: string, message: string, steps: string[] } | null} */
  let n = null;
  if (!state.connected) n = { problem: true, title: "The board server is not reachable", message: "Start it again with npm start in apps/approvals-board. This page reconnects by itself.", steps: [] };
  else if (state.mode === "live" && tail && (tail.state === "missing" || tail.state === "failed")) n = { problem: true, title: tail.title, message: tail.message, steps: tail.steps };
  else if (state.mode === "live" && tail && tail.state === "restarting") n = { problem: false, title: tail.title, message: tail.message, steps: [] };
  else if (ui.feed.children.length === 0 && state.queue.length === 0) {
    if (state.mode === "replay") n = state.replay?.done ? { problem: false, title: "Replay finished", message: "Move the mouse and pick a session to play it again.", steps: [] } : { problem: false, title: "Replay starting", message: "Calls appear with the gaps they had when they were recorded.", steps: [] };
    else if (tail?.state === "listening") n = { problem: false, title: "Waiting for MCP requests", message: `The tail is running. Ask Coworker about a ${state.brand || "Trail Season"} campaign, and its calls to our server appear here.`, steps: [] };
    else if (tail) n = { problem: false, title: tail.title, message: tail.message, steps: tail.steps };
  }
  if (!n) {
    ui.notice.hidden = true;
    return;
  }
  ui.notice.className = n.problem ? "notice problem" : "notice";
  ui.notice.replaceChildren(h("b", "", n.title), h("span", "", n.message), ...n.steps.map((s) => h("code", "", s)));
  ui.notice.hidden = false;
  trimFeed();
}

let sessionsShown = "";
let sessionsTimer = 0;

/** Fill the session picker. It is left alone when nothing changed, so an open menu is not disturbed. */
async function loadSessions() {
  try {
    const r = await fetch("/api/sessions");
    /** @type {{ sessions: SessionInfo[] }} */
    const body = await r.json();
    const current = state.mode === "replay" ? state.replay?.name ?? "" : "";
    const first = state.mode === "replay" ? "Pick a session" : "Replay a session";
    const rows = body.sessions.map((s) => ({ value: s.name, text: `${s.name.replace(/\.jsonl$/, "")} (${s.calls} ${s.calls === 1 ? "call" : "calls"}${s.source === "custom-command" ? ", custom feed" : ""})` }));
    const signature = JSON.stringify([first, rows]);
    if (signature !== sessionsShown) {
      sessionsShown = signature;
      const options = [{ value: "", text: first }, ...rows].map((row) => {
        const o = /** @type {HTMLOptionElement} */ (h("option", "", row.text));
        o.value = row.value;
        return o;
      });
      ui.sessions.replaceChildren(...options);
    }
    ui.sessions.value = current;
  } catch {
    // The list stays as it was.
  }
}

/** The live session's file appears with its first call and grows: refresh the picker now and then. */
function loadSessionsSoon() {
  if (sessionsTimer) return;
  sessionsTimer = window.setTimeout(() => {
    sessionsTimer = 0;
    void loadSessions();
  }, 1500);
}

// ------------------------------------------------------------------ the stream
function resetView() {
  state.generation++;
  state.queue = [];
  state.draining = false;
  state.recent = [];
  ui.feed.replaceChildren();
  clearHighlight();
}

/** @param {Snapshot} snap */
function onSnapshot(snap) {
  resetView();
  state.mode = snap.mode;
  state.tail = snap.tail;
  state.counts = { ...snap.counts };
  state.lastSeq = snap.calls.reduce((m, c) => Math.max(m, c.seq), 0);
  state.shown = snap.replay ? snap.replay.from : snap.counts.total;
  state.replay = snap.replay ? { name: snap.replay.name, total: snap.replay.total, source: snap.replay.source, done: snap.replay.from >= snap.replay.total && snap.replay.total === 0 } : null;
  if (snap.replay) state.speed = snap.replay.speed;
  state.recent = snap.calls.slice(-KEEP_RECENT);
  for (const call of snap.calls.slice(-40)) ui.feed.prepend(callRow(call));
  const lastTool = [...snap.calls].reverse().find((c) => c.kind === "tool") ?? null;
  applyHighlight(lastTool);
  const last = snap.calls[snap.calls.length - 1];
  if (last) setLead(last);
  else {
    ui.path.dataset.lead = "coworker";
    ui.canvas.classList.remove("lead-other");
    ui.sideAdobe.textContent = "Adobe";
    ui.cwTile.classList.add("idle");
  }
  renderCounters();
  renderMode();
  renderNotice();
  trimFeed();
  renderExchange();
  void loadSessions();
}

/** @param {string} url */
function connect(url) {
  state.es?.close();
  const es = new EventSource(url);
  state.es = es;
  /** @param {Event} e */
  const data = (e) => JSON.parse(/** @type {MessageEvent} */ (e).data);
  es.addEventListener("open", () => {
    state.connected = true;
    renderMode();
    renderNotice();
  });
  es.addEventListener("snapshot", (e) => {
    state.connected = true;
    onSnapshot(data(e));
  });
  es.addEventListener("call", (e) => {
    /** @type {BoardCall} */
    const call = data(e);
    if (call.seq <= state.lastSeq) return;
    state.lastSeq = call.seq;
    state.queue.push(call);
    drain();
  });
  es.addEventListener("tail", (e) => {
    state.tail = data(e);
    renderMode();
    renderNotice();
  });
  es.addEventListener("replay-end", () => {
    es.close(); // or the browser would reconnect and play it again
    const finish = () => {
      if (state.es !== es) return;
      if (state.queue.length || state.draining) return void window.setTimeout(finish, 200);
      if (state.replay) state.replay.done = true;
      ui.canvas.dataset.replay = "done";
      renderMode();
      renderNotice();
    };
    finish();
  });
  es.addEventListener("replay-missing", () => {
    es.close();
    if (state.liveAvailable) connectLive();
  });
  es.onerror = () => {
    if (state.es !== es || es.readyState === EventSource.OPEN) return;
    state.connected = false;
    renderMode();
    renderNotice();
  };
}

function connectLive() {
  delete ui.canvas.dataset.replay;
  connect("/api/events");
}

/** @param {string} name @param {number} from */
function connectReplay(name, from) {
  delete ui.canvas.dataset.replay;
  const q = new URLSearchParams({ replay: name, speed: String(state.speed), from: String(from), maxGap: String(state.maxGapMs) });
  connect(`/api/events?${q}`);
}

// ------------------------------------------------------------------ controls and keys
ui.sessions.addEventListener("pointerenter", () => void loadSessions());
ui.sessions.addEventListener("change", () => {
  const name = ui.sessions.value;
  ui.sessions.blur();
  if (name) connectReplay(name, 0);
});
ui.backLive.addEventListener("click", () => connectLive());
ui.speeds.addEventListener("click", (e) => {
  const b = /** @type {HTMLElement} */ (e.target).closest("button");
  if (!b || !state.replay) return;
  state.speed = Number(b.dataset.speed) || 1;
  // Carry on from the call the page is at, at the new speed.
  if (state.replay.done) renderMode();
  else connectReplay(state.replay.name, state.lastSeq);
});
ui.maskBtn.addEventListener("click", () => toggleMask());
ui.clearBtn.addEventListener("click", () => void clearFeed());

function toggleMask() {
  state.masked = !state.masked;
  document.body.classList.toggle("masked", state.masked);
  renderExchange();
  renderMode();
}

async function clearFeed() {
  if (state.mode === "live") {
    await fetch("/api/clear", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => undefined);
    return; // the server answers every open page with an empty snapshot
  }
  resetView();
  state.counts = { total: 0, coworker: 0, toolCalls: 0 };
  renderCounters();
  renderNotice();
  renderExchange();
}

window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const t = /** @type {HTMLElement | null} */ (e.target);
  if (t && (t.tagName === "SELECT" || t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
  if (e.key === "m" || e.key === "M") toggleMask();
  else if (e.key === "c" || e.key === "C") void clearFeed();
});
window.addEventListener("resize", () => {
  fit();
  fitTable();
});
window.addEventListener("mousemove", showControls);
window.addEventListener("pointerdown", showControls);

// ------------------------------------------------------------------ start
async function start() {
  fit();
  /** @type {BoardState | null} */
  let boot = null;
  try {
    boot = await (await fetch("/api/state")).json();
  } catch {
    // Shown as "not reachable" below.
  }
  try {
    const r = await fetch("/api/board");
    const body = await r.json();
    if (!r.ok) throw new Error(body.error ?? "no data");
    renderData(body);
  } catch (e) {
    ui.matrix.replaceChildren(h("tr", "", h("td", "", h("div", "notice problem", h("b", "", "The campaign data could not be read"), e instanceof Error ? e.message : String(e)))));
  }
  try {
    const r = await fetch("/api/plugin");
    const body = await r.json();
    if (!r.ok) throw new Error(body.error ?? "no plugin");
    renderPlugin(body);
  } catch (e) {
    el("plugin-name").textContent = "The plugin could not be read";
    el("plugin-from").textContent = e instanceof Error ? e.message : String(e);
  }
  if (boot) {
    state.liveAvailable = boot.liveAvailable;
    state.tail = boot.tail;
    state.speed = boot.startupSpeed;
    state.maxGapMs = boot.maxGapMs;
    ui.host.textContent = boot.server.hostname;
  }
  renderMode();
  if (boot && boot.mode === "replay" && boot.startupReplay) connectReplay(boot.startupReplay, 0);
  else connectLive();
  await document.fonts.ready;
  fitTable();
  trimFeed();
}

void start();
