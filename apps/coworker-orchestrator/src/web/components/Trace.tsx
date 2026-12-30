import { useMemo, useState } from "react";
import { checkRun } from "../../shared/check";
import type { RunEvent } from "../../shared/events";
import { askToolOf, coworkerCalls, elapsedMs, type CallView, type RunView } from "../../shared/reduce";
import { fmtDuration, fmtSecs, fmtTokens, useMask } from "../hooks";
import { Card, cx, Disclosure, JsonView } from "./common";

export function TraceView({ view, events, now }: { view: RunView; events: RunEvent[]; now: number }) {
  const [selected, setSelected] = useState<string>();
  return (
    <div className="trace">
      <Metrics view={view} now={now} />
      <Checks events={events} />
      <Card title="Timeline" right={<span className="muted small">every tool call, model turn and wait on a person; click a bar for details</span>}>
        <Waterfall view={view} events={events} now={now} selected={selected} onSelect={setSelected} />
        {selected && view.calls[selected] && <CallDetail c={view.calls[selected]!} onClose={() => setSelected(undefined)} />}
      </Card>
      <div className="trace-grid">
        <Card title="Tool policy" right={<span className="muted small">decided before the run started</span>}>
          {view.policies.map((p) => (
            <div key={p.server} className="policy-block">
              <h4>
                {p.label} <span className="muted small">mcp__{p.server}__*</span>
              </h4>
              <table className="policy">
                <tbody>
                  {p.tools.map((t) => (
                    <tr key={t.name}>
                      <td>
                        <code>{t.name}</code>
                      </td>
                      <td>
                        <span className={cx("decision", t.decision)}>{t.decision}</span>
                      </td>
                      <td className="muted">{t.why}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          <p className="muted small">
            Story tools (<code>mcp__story__*</code>) are always allowed: they only report progress. No built-in tools (shell, files, web) are available to the agent.
          </p>
        </Card>
        <Session view={view} />
      </div>
      <EventLog events={events} view={view} />
    </div>
  );
}

// ---------------------------------------------------------------- rule checks

/** The run's rules, checked from the trace alone (src/shared/check.ts). */
function Checks({ events }: { events: RunEvent[] }) {
  const mask = useMask();
  const r = useMemo(() => checkRun(events), [events]);
  const applicable = r.rules.filter((x) => !x.notApplicable);
  const passed = applicable.filter((x) => !x.findings.some((f) => f.level === "error")).length;
  return (
    <Card
      title={
        <>
          Rule checks <span className={cx("pill", r.errors ? "st-failed" : r.warnings ? "st-stopped" : "st-completed")}>{r.errors ? `${r.errors} broken` : `${passed}/${applicable.length} hold`}</span>
        </>
      }
      right={<span className="muted small">checked from the event log alone; the same checks run in npm run check:runs</span>}
    >
      <ul className="checks">
        {r.rules.map((rule) => {
          const err = rule.findings.some((f) => f.level === "error");
          const warn = !err && rule.findings.length > 0;
          return (
            <li key={rule.id} className={cx(err ? "bad" : warn ? "warn" : rule.notApplicable ? "na" : "ok")}>
              <span className="check-mark">{err ? "✗" : warn ? "!" : rule.notApplicable ? "·" : "✓"}</span>
              <span>
                {rule.title}
                {rule.notApplicable && <span className="muted small"> (not exercised in this run)</span>}
                {rule.findings.map((f, i) => (
                  <span key={i} className="check-finding small">
                    {f.seq !== undefined ? `#${f.seq} ` : ""}
                    {mask.text(f.message)}
                  </span>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// ---------------------------------------------------------------- numbers

function Metrics({ view, now }: { view: RunView; now: number }) {
  const f = view.finished;
  const calls = view.callOrder.map((id) => view.calls[id]!);
  const byCat = (cat: string) => calls.filter((c) => c.category === cat).length;
  const cwMs = coworkerCalls(view).reduce((n, c) => n + (c.result?.durationMs ?? 0), 0);
  const peopleMs =
    Object.values(view.humans).reduce((n, h) => n + ((h.response ? Date.parse(h.response.ts) : now) - Date.parse(h.request.ts)), 0) +
    Object.values(view.permissions).reduce((n, p) => n + ((p.decision ? Date.parse(p.decision.ts) : now) - Date.parse(p.request.ts)), 0);
  const total = f?.durationMs ?? elapsedMs(view, now);
  const api = f?.apiDurationMs;
  const usage = f?.usage ?? view.usageSoFar;
  const inTokens = usage.inputTokens + usage.cacheReadTokens + usage.cacheCreationTokens;
  const denials = Object.values(view.permissions).filter((p) => p.decision?.decision === "deny").length + calls.filter((c) => c.permission?.decision === "deny" && !c.permission.requestId).length;
  const tiles: Array<[string, string, string?]> = [
    ["Wall time", fmtDuration(total)],
    ["Model time", api !== undefined ? fmtDuration(api) : "?", "API time reported by the SDK at the end"],
    ["Turns", String(f?.turns ?? view.assistantTurns)],
    ["Tokens in / out", `${fmtTokens(inTokens)} / ${fmtTokens(usage.outputTokens)}`, `cache read ${fmtTokens(usage.cacheReadTokens)}, cache write ${fmtTokens(usage.cacheCreationTokens)}`],
    ["Cost", f?.costUsd !== undefined ? `$${f.costUsd.toFixed(4)}` : "?", "Notional: list price. A subscription token is not billed per call."],
    ["Tool calls", `${calls.length - byCat("story")} + ${byCat("story")} story`, `Coworker ${byCat("coworker")}, AEM ${byCat("adobe")}`],
    ["Time in Coworker", fmtSecs(cwMs) || "0 s"],
    ["Waiting on people", fmtSecs(peopleMs) || "0 s"],
    ["Denied calls", String(denials)],
  ];
  const share = (ms: number) => `${Math.max(0, Math.min(100, (ms / Math.max(total, 1)) * 100)).toFixed(1)}%`;
  /** Wide enough to hold its word: a narrower segment shows only its colour, and its title. */
  const wide = (ms: number) => ms / Math.max(total, 1) >= 0.12;
  return (
    <Card title="Run metrics">
      <div className="tiles">
        {tiles.map(([k, v, hint]) => (
          <div key={k} className="tile" title={hint}>
            <span>{k}</span>
            <b>{v}</b>
          </div>
        ))}
      </div>
      <div className="share" title="Where the wall time went (overlaps are possible)">
        {api !== undefined && (
          <span className="seg claude" style={{ width: share(api) }} title={`Model ${share(api)}`}>
            {wide(api) ? "Model" : ""}
          </span>
        )}
        <span className="seg coworker" style={{ width: share(cwMs) }} title={`Coworker ${share(cwMs)}`}>
          {wide(cwMs) ? "Coworker" : ""}
        </span>
        <span className="seg human" style={{ width: share(peopleMs) }} title={`People ${share(peopleMs)}`}>
          {wide(peopleMs) ? "People" : ""}
        </span>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- the timeline

interface Lane {
  key: string;
  label: string;
  actor: string;
  bars: Array<{ id: string; start: number; end: number; kind: string; title: string; callId?: string }>;
}

function Waterfall({ view, events, now, selected, onSelect }: { view: RunView; events: RunEvent[]; now: number; selected?: string; onSelect: (id?: string) => void }) {
  const mask = useMask();
  const t0 = view.startedTs ? Date.parse(view.startedTs) : now;
  const t1 = view.finished ? Date.parse(view.finished.ts) : now;
  const span = Math.max(1000, t1 - t0);

  const lanes = useMemo(() => {
    const out: Lane[] = [];
    // Model turns: from the previous tool result (or start) to each assistant message.
    const model: Lane = { key: "model", label: "Claude (model)", actor: "claude", bars: [] };
    let mark = t0;
    for (const e of events) {
      const ts = Date.parse(e.ts);
      if (e.type === "sdk.init" || e.type === "tool.result" || e.type === "human.response" || e.type === "permission.decision") mark = Math.max(mark, ts);
      if (e.type === "usage.turn") {
        if (ts > mark) model.bars.push({ id: `m${e.seq}`, start: mark, end: ts, kind: "model", title: `model turn: ${fmtSecs(ts - mark)}, ${e.usage.outputTokens} output tokens` });
        mark = ts;
      }
    }
    out.push(model);
    // One lane per tool call, story tools on one lane.
    const story: Lane = { key: "story", label: "Story tools", actor: "story", bars: [] };
    for (const id of view.callOrder) {
      const c = view.calls[id]!;
      const start = Date.parse(c.ts);
      const end = c.result ? Date.parse(c.result.ts) : now;
      if (c.category === "story") {
        story.bars.push({ id, start, end: Math.max(end, start + span * 0.004), kind: "story", title: `${c.tool} ${fmtSecs(end - start)}`, callId: id });
        continue;
      }
      const lane: Lane = { key: id, label: `${c.server}.${c.tool}`, actor: c.category === "coworker" ? "coworker" : "other", bars: [] };
      const decided = c.permission?.decidedTs ? Date.parse(c.permission.decidedTs) : undefined;
      if (c.permission?.requestId) {
        lane.bars.push({ id: `${id}-wait`, start, end: decided ?? now, kind: "wait", title: "waiting for a person's approval", callId: id });
      }
      const execEnd = end;
      const execStart = c.result?.durationMs !== undefined ? Math.max(decided ?? start, execEnd - c.result.durationMs) : decided ?? start;
      if (c.permission?.decision !== "deny") {
        lane.bars.push({
          id,
          start: execStart,
          end: Math.max(execEnd, execStart + span * 0.004),
          kind: c.result ? (c.result.ok ? c.category : "error") : `${c.category} running`,
          title: `${c.tool}: ${c.result ? (c.result.ok ? "ok" : "error") : "running"} ${fmtSecs(c.result?.durationMs ?? execEnd - execStart)}`,
          callId: id,
        });
      } else {
        lane.bars.push({ id: `${id}-deny`, start, end: start + span * 0.006, kind: "deny", title: `denied by ${c.permission.by}`, callId: id });
      }
      out.push(lane);
    }
    out.push(story);
    // People.
    const people: Lane = { key: "people", label: "You", actor: "human", bars: [] };
    for (const h of Object.values(view.humans)) {
      people.bars.push({
        id: h.request.requestId,
        start: Date.parse(h.request.ts),
        end: h.response ? Date.parse(h.response.ts) : now,
        kind: "human",
        title: `${h.request.kind === "coworker_relay" ? "Coworker's question" : "question"}: ${h.response?.answer ?? "waiting"}`,
      });
    }
    for (const p of Object.values(view.permissions)) {
      people.bars.push({ id: p.request.requestId, start: Date.parse(p.request.ts), end: p.decision ? Date.parse(p.decision.ts) : now, kind: "human", title: `approval: ${p.decision?.decision ?? "waiting"}` });
    }
    if (people.bars.length) out.push(people);
    return out;
  }, [view, events, now, t0, span]);

  const step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => span / 1000 / s <= 10) ?? 1200;
  const ticks: number[] = [];
  for (let s = 0; s * 1000 <= span; s += step) ticks.push(s);
  const pct = (t: number) => `${(((t - t0) / span) * 100).toFixed(3)}%`;
  const width = (a: number, b: number) => `${Math.max(0.25, ((b - a) / span) * 100).toFixed(3)}%`;

  return (
    <div className="wf">
      <div className="wf-axis">
        <span className="wf-label" />
        <div className="wf-track">
          {ticks.map((s) => (
            <span key={s} className="wf-tick" style={{ left: pct(t0 + s * 1000) }}>
              {s < 60 ? `${s}s` : `${Math.floor(s / 60)}m${s % 60 ? `${s % 60}s` : ""}`}
            </span>
          ))}
        </div>
      </div>
      {lanes.map((l) => (
        <div key={l.key} className={cx("wf-row", l.actor)}>
          <span className="wf-label" title={l.label}>
            {mask.text(l.label)}
          </span>
          <div className="wf-track">
            {ticks.map((s) => (
              <span key={s} className="wf-grid" style={{ left: pct(t0 + s * 1000) }} />
            ))}
            {l.bars.map((b) => (
              <button
                key={b.id}
                className={cx("wf-bar", ...b.kind.split(" "), b.callId && b.callId === selected && "sel")}
                style={{ left: pct(b.start), width: width(b.start, b.end) }}
                title={mask.text(b.title)}
                onClick={() => onSelect(b.callId)}
              />
            ))}
          </div>
        </div>
      ))}
      <div className="wf-legend muted small">
        <span className="lg model" /> model turn <span className="lg coworker" /> Coworker call <span className="lg wait" /> waiting for approval <span className="lg human" /> waiting on you{" "}
        <span className="lg story" /> story tool <span className="lg deny" /> denied
      </div>
    </div>
  );
}

function CallDetail({ c, onClose }: { c: CallView; onClose: () => void }) {
  return (
    <div className="call-detail">
      <div className="call-detail-head">
        <code>{c.fq}</code>
        <span className="muted small">
          {c.result ? (c.result.ok ? "ok" : "error") : "running"} {fmtSecs(c.result?.durationMs)} {c.result && `· ${c.result.textChars} chars back`}
        </span>
        <button className="btn ghost small" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="raw-grid">
        <div>
          <h4>Input</h4>
          <JsonView value={c.input} maxHeight={260} />
        </div>
        <div>
          <h4>Result {c.result?.structured !== undefined ? "(structured)" : "(text)"}</h4>
          <JsonView value={c.result ? c.result.structured ?? c.result.text : null} maxHeight={260} />
        </div>
        {c.result?.meta !== undefined && (
          <div>
            <h4>_meta</h4>
            <JsonView value={c.result.meta} maxHeight={260} />
          </div>
        )}
        {c.permission && (
          <div>
            <h4>Permission</h4>
            <JsonView value={c.permission} maxHeight={260} />
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- session facts

function Session({ view }: { view: RunView }) {
  const i = view.init;
  const rows: Array<[string, string]> = [
    ["Model", i?.model ?? "?"],
    ["Claude Code (inside the SDK)", i?.claudeCodeVersion ?? "?"],
    ["Agent SDK", view.app?.sdkVersion ?? "?"],
    ["App", `${view.app?.name ?? "?"} ${view.app?.version ?? ""}`],
    ["Credential", i ? `CLAUDE_CODE_OAUTH_TOKEN (apiKeySource: ${i.apiKeySource ?? "?"})` : "?"],
    ["Permission mode", i?.permissionMode ?? "?"],
    ["MCP servers", i ? i.mcpServers.map((s) => `${s.name}: ${s.status}`).join(", ") : "?"],
    ["Coworker", view.request ? `${view.request.coworker}${view.environment?.coworkerUrl ? ` (${view.environment.coworkerUrl})` : ""}` : "?"],
    ["Org pinned", view.request?.coworker === "live" ? (view.environment?.orgPinned ? "yes (COWORKER_ORG_ID)" : "no") : "n/a (mock)"],
    [askToolOf(view), view.request?.coworkerActions ?? "?"],
  ];
  return (
    <Card title="Session">
      <table className="kv">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <th>{k}</th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {i && (
        <Disclosure label={`${i.tools.length} tools visible to the model`}>
          <ul className="toollist">
            {i.tools.map((t) => (
              <li key={t}>
                <code>{t}</code>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- the raw event log

const GROUPS: Record<string, (e: RunEvent) => boolean> = {
  all: () => true,
  agent: (e) => ["agent.text", "agent.thinking", "plan.set", "step.update", "memory.add", "outcome", "usage.turn"].includes(e.type),
  tools: (e) => e.type.startsWith("tool."),
  coworker: (e) => e.type === "coworker.turn" || (e.type === "tool.call" && e.category === "coworker"),
  people: (e) => e.type.startsWith("human.") || e.type.startsWith("permission."),
  run: (e) => e.type.startsWith("run.") || e.type === "sdk.init" || e.type === "policy.tools" || e.type === "log",
};

function summary(e: RunEvent, clip: (s: string, max: number) => string, text: (s: string) => string): string {
  switch (e.type) {
    case "run.started":
      return e.request.goal;
    case "run.status":
      return `${e.status}${e.detail ? `: ${e.detail}` : ""}`;
    case "sdk.init":
      return `${e.model}, ${e.tools.length} tools, MCP ${e.mcpServers.map((s) => `${s.name}:${s.status}`).join(" ")}`;
    case "policy.tools":
      return `${e.server}: ${e.tools.map((t) => `${t.name}=${t.decision}`).join(", ")}`;
    case "agent.text":
    case "agent.thinking":
      return clip(e.text, 160);
    case "plan.set":
      return `${e.steps.length} steps: ${e.steps.map((s) => s.title).join(" / ")}`;
    case "step.update":
      return `${e.stepId} ${e.status}${e.doing ? `: ${e.doing}` : ""}${e.result ? `: ${e.result}` : ""}`;
    case "memory.add":
      return `${e.kind}: ${e.fact}`;
    case "tool.call":
      return `${e.fq} ${clip(JSON.stringify(e.input ?? {}), 120)}`;
    case "tool.progress":
      return `${e.callId.slice(-8)} ${e.elapsedSec}s`;
    case "tool.result":
      return `${e.callId.slice(-8)} ${e.ok ? "ok" : "error"}${e.denied ? " (denied)" : ""} ${e.durationMs !== undefined ? fmtSecs(e.durationMs) : ""} ${e.textChars} chars`;
    case "coworker.turn":
      return `${e.turn.status} episode ${text(e.turn.episode_id ?? "?")}: ${clip(e.answer, 120)}`;
    case "permission.request":
      return `${e.tool}: ${e.reason}`;
    case "permission.decision":
      return `${e.tool} ${e.decision} by ${e.by}${e.note ? `: ${e.note}` : ""}`;
    case "human.request":
      return `${e.kind}${e.coworkerKind ? ` (${e.coworkerKind})` : ""}: ${clip(e.question, 120)}`;
    case "human.response":
      return `${e.by}: ${e.answer}`;
    case "usage.turn":
      return `in ${e.usage.inputTokens + e.usage.cacheReadTokens + e.usage.cacheCreationTokens}, out ${e.usage.outputTokens}`;
    case "outcome":
      return `${e.status}: ${e.summary}`;
    case "run.finished":
      return `${e.status} in ${fmtSecs(e.durationMs)}${e.costUsd !== undefined ? `, $${e.costUsd.toFixed(4)}` : ""}${e.error ? `: ${e.error}` : ""}`;
    case "log":
      return `${e.level}: ${e.message}`;
  }
}

function EventLog({ events, view }: { events: RunEvent[]; view: RunView }) {
  const mask = useMask();
  const [group, setGroup] = useState("all");
  const [open, setOpen] = useState<number>();
  const t0 = view.startedTs ? Date.parse(view.startedTs) : 0;
  const shown = events.filter(GROUPS[group]!);
  return (
    <Card title="Event log" right={<span className="muted small">{shown.length} of {events.length} events, schema v1</span>}>
      <div className="filters">
        {Object.keys(GROUPS).map((g) => (
          <button key={g} className={cx("chip-btn", group === g && "on")} onClick={() => setGroup(g)}>
            {g}
          </button>
        ))}
      </div>
      <div className="eventlog">
        {shown.map((e) => (
          <div key={e.seq} className={cx("ev", open === e.seq && "open")}>
            <button className="ev-row" onClick={() => setOpen(open === e.seq ? undefined : e.seq)}>
              <span className="ev-seq">{e.seq}</span>
              <span className="ev-t">+{((Date.parse(e.ts) - t0) / 1000).toFixed(1)}s</span>
              <span className={cx("ev-type", e.type.split(".")[0])}>{e.type}</span>
              <span className="ev-sum">{mask.text(summary(e, mask.clip, mask.text))}</span>
            </button>
            {open === e.seq && <JsonView value={e} maxHeight={420} />}
          </div>
        ))}
      </div>
    </Card>
  );
}
