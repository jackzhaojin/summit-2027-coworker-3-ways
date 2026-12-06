// @ts-check
// The board's page. It draws what the server sends and decides nothing itself: the caller name,
// the kind of call and the campaigns to light all arrive with each call. Text from the log is
// always set as text, never as HTML.

/** @typedef {import("../src/types.ts").BoardCall} BoardCall */
/** @typedef {import("../src/types.ts").BoardState} BoardState */
/** @typedef {import("../src/types.ts").Snapshot} Snapshot */
/** @typedef {import("../src/types.ts").TailStatus} TailStatus */
/** @typedef {import("../src/types.ts").CampaignsFile} CampaignsFile */
/** @typedef {import("../src/types.ts").SessionInfo} SessionInfo */
/** @typedef {import("../src/types.ts").Counts} Counts */

const HOP_MS = 230;
const HOLD_MS = 4000;
const MAX_CARDS = 40;
const STATUS_ORDER = ["draft", "in_review", "changes_requested", "approved", "live"];
/** @type {Record<string, string>} */
const STATUS_LABEL = { draft: "Draft", in_review: "In review", changes_requested: "Changes requested", approved: "Approved", live: "Live" };
/** @type {Record<string, string>} */
const DECISION_LABEL = { approved: "approved", pending: "pending", changes_requested: "changes requested", not_started: "not started" };
const SVG = "http://www.w3.org/2000/svg";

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
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("class", `ic ${decision}`);
  svg.setAttribute("aria-hidden", "true");
  /** @param {string} name @param {Record<string, string>} attrs */
  const add = (name, attrs) => {
    const n = document.createElementNS(SVG, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    svg.append(n);
  };
  const stroke = { fill: "none", "stroke-width": "2.2", "stroke-linecap": "round", "stroke-linejoin": "round" };
  if (decision === "approved") {
    add("circle", { cx: "10", cy: "10", r: "9", fill: "currentColor" });
    add("path", { d: "M5.8 10.4l2.8 2.8 5.6-6.2", stroke: "#0a0f16", ...stroke });
  } else if (decision === "pending") {
    add("circle", { cx: "10", cy: "10", r: "8", stroke: "currentColor", ...stroke });
    add("path", { d: "M10 5.6V10l3 2", stroke: "currentColor", ...stroke });
  } else if (decision === "changes_requested") {
    add("circle", { cx: "10", cy: "10", r: "9", fill: "currentColor" });
    add("path", { d: "M10 5.2v5.6M10 14.4v.2", stroke: "#0a0f16", ...stroke });
  } else {
    add("circle", { cx: "10", cy: "10", r: "7.5", stroke: "currentColor", "stroke-dasharray": "3.2 3.2", ...stroke });
  }
  return svg;
}

// ------------------------------------------------------------------ state
const ui = {
  badge: el("badge"),
  badgeText: el("badge-text"),
  modeNote: el("mode-note"),
  nTotal: el("n-total"),
  nCoworker: el("n-coworker"),
  nTools: el("n-tools"),
  path: el("path"),
  caption: el("caption"),
  feed: el("feed"),
  notice: el("notice"),
  board: el("board"),
  campaigns: /** @type {HTMLElement} */ (el("board").parentElement),
  result: el("result"),
  campSub: el("camp-sub"),
  legend: el("legend"),
  sessions: /** @type {HTMLSelectElement} */ (el("sessions")),
  speeds: el("speeds"),
  backLive: el("back-live"),
  keys: el("keys"),
  callsSub: el("calls-sub"),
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
};

/** @type {WeakMap<Element, BoardCall>} */
const cardCall = new WeakMap();
/** @type {Map<string, HTMLElement>} */
const campCards = new Map();
/** @type {Map<string, { until: number, strongUntil: number, timer: number, strongTimer: number }>} */
const nodeLit = new Map();
let highlightTimer = 0;
let captionHeldUntil = 0;

// ------------------------------------------------------------------ small helpers
/** @param {string | undefined} iso */
function timeOfDay(iso) {
  const d = new Date(iso ?? "");
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", { hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

/** A launch date short enough for a card: "Mar 2 '27". @param {string} day YYYY-MM-DD */
function shortDate(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return day;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} '${m[1].slice(2)}`;
}

/** @param {string} s @param {number} max */
function clip(s, max) {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** An argument value as a person would read it. @param {string} key @param {unknown} v */
function argText(key, v) {
  if (typeof v === "string") return key === "search" || !/^[\w.:-]+$/.test(v) ? `"${clip(v, 40)}"` : clip(v, 40);
  if (v === null || typeof v === "number" || typeof v === "boolean") return String(v);
  return clip(JSON.stringify(v) ?? "", 40);
}

/** The arguments of a tool call as [key, text] pairs. @param {BoardCall} call @returns {[string, string][]} */
function argPairs(call) {
  const a = call.args;
  if (a === undefined || a === null) return [];
  if (typeof a !== "object" || Array.isArray(a)) return [["arguments", argText("arguments", a)]];
  return Object.entries(a).map(([k, v]) => [clip(k, 24), argText(k, v)]);
}

/** @param {string} s */
function dots(s) {
  return "•".repeat(Math.max(4, Math.min(8, s.length)));
}

// ------------------------------------------------------------------ campaigns board
/** @param {CampaignsFile} data */
function renderBoard(data) {
  ui.board.replaceChildren();
  campCards.clear();
  const statuses = [...STATUS_ORDER];
  for (const c of data.campaigns) if (!statuses.includes(c.status)) statuses.push(c.status);
  for (const status of statuses) {
    const cards = h("div", "col-cards");
    for (const c of data.campaigns.filter((x) => x.status === status)) {
      const stages = h("ul", "stages");
      for (const a of c.approvals) {
        const li = h("li", `st ${/^[a-z_]+$/.test(a.decision) ? a.decision : "not_started"}`, decisionIcon(a.decision), a.stage);
        li.title = `${a.stage}: ${DECISION_LABEL[a.decision] ?? a.decision}`;
        stages.append(li);
      }
      const card = h(
        "article",
        "camp",
        h("div", "camp-top", h("span", "camp-id", c.id), h("span", "camp-date", shortDate(c.launchDate))),
        h("div", "camp-name", c.name),
        stages,
      );
      card.dataset.id = c.id;
      card.title = `Launch date ${c.launchDate}`;
      campCards.set(c.id, card);
      cards.append(card);
    }
    const col = h("div", "col", h("div", "col-head", h("i"), STATUS_LABEL[status] ?? status.replace(/_/g, " ")), cards);
    col.dataset.status = status;
    ui.board.append(col);
  }
  ui.legend.replaceChildren(...Object.entries(DECISION_LABEL).map(([k, label]) => h("span", "", decisionIcon(k), label)));
  ui.campSub.textContent = `${data.brand}, made-up data`;
  el("data-sub").textContent = `${data.campaigns.length} campaigns, made up`;
  fitBoard();
}

/** If a column is taller than the panel, switch the stages to a row of icons. */
function fitBoard() {
  ui.board.classList.remove("dense");
  for (const col of ui.board.querySelectorAll(".col-cards")) {
    if (col.scrollHeight > col.clientHeight + 1) {
      ui.board.classList.add("dense");
      return;
    }
  }
}

/** @param {BoardCall} call */
function highlight(call) {
  const hl = call.highlight;
  if (!hl) return;
  window.clearTimeout(highlightTimer);
  const ids = new Set(hl.ids);
  ui.campaigns.dataset.by = call.caller.coworker ? "coworker" : "other";
  ui.board.classList.toggle("focus", ids.size > 0);
  for (const [id, card] of campCards) card.classList.toggle("hit", ids.has(id));
  ui.result.textContent = hl.note;
  ui.result.classList.toggle("server-side", !hl.exact);
  ui.result.hidden = false;
  ui.campSub.hidden = true;
  highlightTimer = window.setTimeout(clearHighlight, HOLD_MS);
}

function clearHighlight() {
  window.clearTimeout(highlightTimer);
  ui.board.classList.remove("focus");
  for (const card of campCards.values()) card.classList.remove("hit");
  ui.result.hidden = true;
  ui.campSub.hidden = false;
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
}

/** @param {string} from @param {number} delay @param {boolean} strong */
function travel(from, delay, strong) {
  const link = ui.path.querySelector(`[data-link="${from}"]`);
  if (!link) return;
  const dot = h("i", strong ? "pulse strong" : "pulse");
  link.append(dot);
  const anim = dot.animate(
    [
      { left: "0%", opacity: 0 },
      { left: "8%", opacity: 1, offset: 0.12 },
      { left: "100%", opacity: 1 },
    ],
    { duration: HOP_MS, delay, easing: "ease-in-out", fill: "backwards" },
  );
  anim.onfinish = () => dot.remove();
  anim.oncancel = () => dot.remove();
}

/** @param {BoardCall} call */
function pulse(call) {
  const coworker = call.caller.coworker;
  const tool = call.kind === "tool";
  ui.path.dataset.lead = coworker ? "coworker" : "other";
  ui.path.dataset.by = coworker ? "coworker" : "other";
  if (coworker && call.userAgent) {
    el("coworker-sub").textContent = call.userAgent;
    el("coworker-sub").classList.add("ua-shown");
  }
  else {
    el("other-label").textContent = call.caller.label;
    el("other-sub").textContent = call.userAgent ?? "no user agent sent";
  }
  // Only what the log supports: a tool call is the only request that reads campaign data, and a
  // person's question is assumed only behind a Coworker tool call (its text is never known here).
  const nodes = coworker ? (tool ? ["person", "coworker", "plugin", "server"] : ["coworker", "plugin", "server"]) : ["other", "server"];
  if (tool && call.httpStatus === 200) nodes.push("data");
  const hold = tool ? HOLD_MS : 1400;
  nodes.forEach((key, i) => {
    window.setTimeout(() => light(key, hold - i * HOP_MS, tool), i * HOP_MS);
    if (i < nodes.length - 1) travel(key, i * HOP_MS, tool);
  });

  // A tool call's line stays up while its campaigns are lit; the handshake around it does not replace it.
  if (!tool && Date.now() < captionHeldUntil) return;
  if (tool) captionHeldUntil = Date.now() + HOLD_MS;
  const parts = [h("span", "who", call.caller.label), h("span", "sep", "›"), h("code", "", call.method ?? call.http ?? "request")];
  if (tool) {
    const args = argPairs(call).map(([k, v]) => `${k}: ${v}`).join(", ");
    parts.push(h("span", "sep", "›"), h("code", "", `${call.tool ?? "?"}(${args})`));
    if (call.highlight) parts.push(h("span", "sep", "›"), h("span", "then", call.highlight.exact ? `${call.highlight.note} in the data file` : call.highlight.note));
  }
  parts.push(h("span", "sep", "·"), h("span", "", timeOfDay(call.at ?? call.receivedAt)));
  ui.caption.replaceChildren(...parts);
}

// ------------------------------------------------------------------ call cards
/** @param {HTMLElement} span @param {string} label @param {string} value */
function setNet(span, label, value) {
  span.replaceChildren(`${label} `, h("b", "", state.masked ? dots(value) : value));
}

/** @param {BoardCall} call */
function callCard(call) {
  const tool = call.kind === "tool";
  const li = h("li", `call ${tool ? "tool" : "quiet"}${call.caller.coworker ? " coworker" : ""}`);
  const top = h("div", "row", h("span", "who", call.caller.label), h("span", "rpc", call.method ?? "no JSON-RPC method"), h("span", "ua", call.userAgent ?? "no user agent sent"), h("time", "", timeOfDay(call.at ?? call.receivedAt)));
  const card = h("div", "call-card", top);
  if (tool) {
    card.append(h("div", "tool-name", call.tool ?? "?"));
    const pairs = argPairs(call);
    const chips = h("div", "chips");
    if (!pairs.length) chips.append(h("span", "chip none", "no arguments"));
    for (const [k, v] of pairs.slice(0, 6)) chips.append(h("span", "chip", h("i", "", `${k}: `), v));
    if (pairs.length > 6) chips.append(h("span", "chip none", `+${pairs.length - 6} more`));
    card.append(chips);
  }
  const meta = h("div", "row meta");
  if (call.protocol) meta.append(h("span", "", `MCP ${call.protocol}`));
  if (call.http) meta.append(h("span", call.httpStatus !== null && call.httpStatus < 400 ? "ok" : "bad", `HTTP ${call.httpStatus ?? call.http}`));
  if (call.ms !== undefined) meta.append(h("span", "", `${call.ms} ms`));
  if (call.network) meta.append(h("span", "net net-network"));
  if (call.colo) meta.append(h("span", "net net-colo"));
  card.append(meta);
  li.append(h("div", "call-in", card));
  cardCall.set(li, call);
  paintNet(li);
  return li;
}

/** @param {Element} li */
function paintNet(li) {
  const call = cardCall.get(li);
  if (!call) return;
  const n = /** @type {HTMLElement | null} */ (li.querySelector(".net-network"));
  const c = /** @type {HTMLElement | null} */ (li.querySelector(".net-colo"));
  if (n && call.network) setNet(n, "network", call.network);
  if (c && call.colo) setNet(c, "colo", call.colo);
}

function trimFeed() {
  while (ui.feed.children.length > MAX_CARDS) ui.feed.lastElementChild?.remove();
}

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
}

/** A call that just arrived: card, counters, path and campaigns. @param {BoardCall} call */
function showCall(call) {
  state.counts.total++;
  if (call.caller.coworker) state.counts.coworker++;
  if (call.kind === "tool") state.counts.toolCalls++;
  state.shown++;
  renderCounters();

  const li = callCard(call);
  li.classList.add("enter", "fresh");
  ui.feed.prepend(li);
  void li.offsetHeight; // start from the collapsed state, then let the transition run
  li.classList.remove("enter");
  window.setTimeout(() => li.classList.remove("fresh"), call.kind === "tool" ? HOLD_MS : 900);
  trimFeed();

  pulse(call);
  highlight(call);
  renderMode();
  renderNotice();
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
    // A burst arrives in the same instant: show it one card at a time so each can be read.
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
  } else {
    ui.badgeText.textContent = "LIVE";
    const running = state.connected && tail?.state === "listening";
    ui.badge.classList.add(running ? "live" : "idle");
    if (!state.connected) ui.modeNote.textContent = "board server not reachable";
    else if (tail?.source === "custom-command") {
      ui.badge.classList.add("custom");
      ui.modeNote.textContent = running ? "custom tail command, not the Worker's log" : tail.title;
    } else ui.modeNote.textContent = running ? "from the Worker's log" : (tail?.title ?? "");
  }
  const replaying = state.mode === "replay";
  ui.speeds.hidden = !replaying;
  ui.backLive.hidden = !(replaying && state.liveAvailable);
  ui.keys.hidden = replaying;
  ui.callsSub.hidden = replaying;
  for (const b of ui.speeds.querySelectorAll("button")) b.classList.toggle("on", Number(b.dataset.speed) === state.speed);
}

function renderNotice() {
  const tail = state.tail;
  /** @type {{ problem: boolean, title: string, message: string, steps: string[] } | null} */
  let n = null;
  if (!state.connected) n = { problem: true, title: "The board server is not reachable", message: "Start it again with npm start in apps/approvals-board. This page reconnects by itself.", steps: [] };
  else if (state.mode === "live" && tail && (tail.state === "missing" || tail.state === "failed")) n = { problem: true, title: tail.title, message: tail.message, steps: tail.steps };
  else if (state.mode === "live" && tail && tail.state === "restarting") n = { problem: false, title: tail.title, message: tail.message, steps: [] };
  else if (ui.feed.children.length === 0 && state.queue.length === 0) {
    if (state.mode === "replay") n = state.replay?.done ? { problem: false, title: "Replay finished", message: "Pick a session to play it again.", steps: [] } : { problem: false, title: "Replay starting", message: "Calls appear with the gaps they had when they were recorded.", steps: [] };
    else if (tail?.state === "listening") n = { problem: false, title: "Waiting for MCP requests", message: "The tail is running. Ask Coworker about a Trail Season campaign, and its calls to the server appear here.", steps: [] };
    else if (tail) n = { problem: false, title: tail.title, message: tail.message, steps: tail.steps };
  }
  if (!n) {
    ui.notice.hidden = true;
    return;
  }
  ui.notice.className = n.problem ? "notice problem" : "notice";
  ui.notice.replaceChildren(h("b", "", n.title), n.message, ...n.steps.map((s) => h("code", "", s)));
  ui.notice.hidden = false;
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
  ui.feed.replaceChildren();
  clearHighlight();
  captionHeldUntil = 0;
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
  for (const call of snap.calls.slice(-MAX_CARDS)) ui.feed.prepend(callCard(call));
  renderCounters();
  renderMode();
  renderNotice();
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
  connect("/api/events");
}

/** @param {string} name @param {number} from */
function connectReplay(name, from) {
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

function toggleMask() {
  state.masked = !state.masked;
  document.body.classList.toggle("masked", state.masked);
  for (const li of ui.feed.children) paintNet(li);
}

async function clearFeed() {
  if (state.mode === "live") {
    await fetch("/api/clear", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => undefined);
    return; // the server answers every open page with an empty snapshot
  }
  ui.feed.replaceChildren();
  state.queue = [];
  state.counts = { total: 0, coworker: 0, toolCalls: 0 };
  clearHighlight();
  renderCounters();
  renderNotice();
}

window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const t = /** @type {HTMLElement | null} */ (e.target);
  if (t && (t.tagName === "SELECT" || t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
  if (e.key === "m" || e.key === "M") toggleMask();
  else if (e.key === "c" || e.key === "C") void clearFeed();
});
window.addEventListener("resize", fitBoard);

// ------------------------------------------------------------------ start
async function start() {
  /** @type {BoardState | null} */
  let boot = null;
  try {
    boot = await (await fetch("/api/state")).json();
  } catch {
    // Shown as "not reachable" below.
  }
  try {
    const r = await fetch("/api/campaigns");
    const body = await r.json();
    if (!r.ok) throw new Error(body.error ?? "no data");
    renderBoard(body);
  } catch (e) {
    ui.board.replaceChildren(h("div", "notice problem", h("b", "", "The campaign data could not be read"), e instanceof Error ? e.message : String(e)));
  }
  if (boot) {
    state.liveAvailable = boot.liveAvailable;
    state.tail = boot.tail;
    state.speed = boot.startupSpeed;
    state.maxGapMs = boot.maxGapMs;
    el("host").textContent = boot.server.hostname;
  }
  renderMode();
  if (boot && boot.mode === "replay" && boot.startupReplay) connectReplay(boot.startupReplay, 0);
  else connectLive();
}

void start();
