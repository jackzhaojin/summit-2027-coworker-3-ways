import { useEffect, useState } from "react";
import { ASK_TOOL } from "../../shared/coworker";
import type { CoworkerActions, CoworkerMode, RunSummary } from "../../shared/events";
import { api, type Health, type Sample } from "../api";
import { fmtAgo, fmtDuration, go, useMask, useRuns } from "../hooks";
import { Card, cx, ModeBadge, StatusPill } from "./common";

const ACTIONS_LABEL: Record<CoworkerActions, string> = {
  off: "Off: read-only lookups only",
  ask: "Ask me before each Coworker turn",
  allow: "Allow for this run",
};

export function Home({ health }: { health?: Health }) {
  const runs = useRuns();
  const [samples, setSamples] = useState<Sample[]>([]);
  const [picked, setPicked] = useState<string | "custom">();
  const [goal, setGoal] = useState("");
  const [context, setContext] = useState("");
  const [mode, setMode] = useState<CoworkerMode>("mock");
  const [actions, setActions] = useState<CoworkerActions>("allow");
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    void api.samples().then((s) => {
      setSamples(s);
      if (s[0]) pick(s[0]);
    });
  }, []);
  useEffect(() => {
    if (health) setMode(health.coworker.defaultMode);
  }, [health?.coworker.defaultMode]);
  useEffect(() => setActions(mode === "mock" ? "allow" : "off"), [mode]);

  const pick = (s: Sample) => {
    setPicked(s.name);
    setGoal(s.goal);
    setContext(s.context ?? "");
  };
  const sample = samples.find((s) => s.name === picked);
  const liveReady = !!health?.coworker.live.signedIn && !(health.coworker.live.expired && !health.coworker.live.canRefresh);
  // Only this server's own run blocks a new one. A run followed from a terminal, or a log left
  // unfinished by a crash, runs (or ran) in another process and blocks nothing here.
  const active = runs.find((r) => !r.external && (r.status === "running" || r.status === "starting" || r.status === "waiting"));

  const start = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const { runId } = await api.start({
        goal,
        context,
        trigger: sample ? { ...sample.trigger, kind: "sample", source: `sample:${sample.name}` } : { kind: "manual", source: "dashboard" },
        coworker: mode,
        coworkerActions: actions,
        model: model || undefined,
      });
      go(`#/runs/${runId}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="home">
      <section className="hero operator-only">
        <h1>An AI agent that owns the goal, with Adobe CX Coworker as its coworker</h1>
        <p>
          Claude knows a lot, but not your Adobe org (<b>semantic memory</b>) or how the content supply chain is run there (<b>procedural memory</b>). Coworker has
          both. Pick a work item, start a run, and watch who does what, what Coworker returns, and every call in the trace.
        </p>
      </section>

      <div className="home-grid">
        <div className="home-col">
          <Card title="1. Pick a work item" right={<span className="muted small">a trigger: ticket, webhook or form</span>}>
            <div className="inbox">
              {samples.map((s) => (
                <button key={s.name} className={cx("ticket", picked === s.name && "selected", !!s.trigger.source?.startsWith("twin:") && "twin")} onClick={() => pick(s)}>
                  <span className="ticket-ref">
                    {s.trigger.ref ?? s.name}
                    {!!s.trigger.source?.startsWith("twin:") && <span className="ticket-tag">digital twin</span>}
                  </span>
                  <span className="ticket-title">{s.goal}</span>
                  <span className="ticket-meta">{s.trigger.requester ?? "sample"}</span>
                </button>
              ))}
              <button
                className={cx("ticket", "custom", picked === "custom" && "selected")}
                onClick={() => {
                  setPicked("custom");
                  setGoal("");
                  setContext("");
                }}
              >
                <span className="ticket-ref">NEW</span>
                <span className="ticket-title">Write your own work item</span>
                <span className="ticket-meta">manual</span>
              </button>
            </div>
          </Card>

          <Card title="2. Review and start">
            <div className="form">
              <label>
                <span>Goal</span>
                <input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="What should the agent achieve?" maxLength={500} />
              </label>
              <label>
                <span>Details</span>
                <textarea value={context} onChange={(e) => setContext(e.target.value)} rows={4} placeholder="Description, acceptance criteria, constraints" />
              </label>
              <div className="form-row">
                <fieldset>
                  <legend>Coworker</legend>
                  <div className="seg">
                    <button className={cx(mode === "mock" && "on")} onClick={() => setMode("mock")}>
                      Mock
                    </button>
                    <button className={cx(mode === "live" && "on")} onClick={() => setMode("live")} disabled={!liveReady} title={liveReady ? "" : "Sign in first: npm run adobe:login -- --server coworker"}>
                      Live
                    </button>
                  </div>
                  <small className="muted">{mode === "mock" ? "Made-up answers from a local mock. Nothing reaches Adobe." : "Adobe's CX Coworker MCP server, as you."}</small>
                </fieldset>
                <fieldset>
                  <legend>{ASK_TOOL}</legend>
                  <select value={actions} onChange={(e) => setActions(e.target.value as CoworkerActions)}>
                    {(["off", "ask", "allow"] as const).map((a) => (
                      <option key={a} value={a}>
                        {ACTIONS_LABEL[a]}
                      </option>
                    ))}
                  </select>
                  <small className="muted">
                    {mode !== "live"
                      ? "In mock mode nothing is created anywhere."
                      : actions === "allow"
                        ? "Each Coworker turn starts a conversation in your Adobe account. With Allow, nobody reads the agent's message first, and Coworker can act on it without a plan: choose Ask for work that changes Adobe."
                        : "Each Coworker turn starts a conversation in your Adobe account."}
                  </small>
                </fieldset>
                <fieldset>
                  <legend>Model</legend>
                  <select value={model} onChange={(e) => setModel(e.target.value)}>
                    <option value="">Default{health?.model ? ` (${health.model})` : ""}</option>
                    <option value="sonnet">Sonnet</option>
                    <option value="opus">Opus</option>
                    <option value="haiku">Haiku</option>
                  </select>
                </fieldset>
              </div>
              {error && <div className="error">{error}</div>}
              <div className="form-actions">
                {active && (
                  <span className="muted small">
                    A run is active.{" "}
                    <a href={`#/runs/${active.runId}`} onClick={() => go(`#/runs/${active.runId}`)}>
                      Open it
                    </a>
                  </span>
                )}
                <button className="btn primary" disabled={busy || !goal.trim() || !health?.claudeToken.set || !!active} onClick={start}>
                  {busy ? "Starting..." : "Start the run"}
                </button>
              </div>
            </div>
          </Card>
        </div>

        <div className="home-col">
          <Readiness health={health} />
          <Card title="Runs" right={<span className="muted small">{runs.length}</span>}>
            <RunList runs={runs} />
          </Card>
          <Card title="Trigger from anything" className="operator-only">
            <p className="muted small">Any system that can POST JSON can start a run. Map Jira, Workfront or Notion fields to title and description:</p>
            <pre className="json">{`curl -X POST http://127.0.0.1:4280/api/webhooks/tracker \\
  -H 'content-type: application/json' \\${health?.webhookSecret ? "\n  -H 'x-webhook-secret: $WEBHOOK_SECRET' \\" : ""}
  -d @fixtures/webhooks/generic-ticket.json`}</pre>
            <p className="muted small">In live mode a webhook run asks you in this dashboard before each Coworker turn.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Readiness({ health }: { health?: Health }) {
  if (!health) return <Card title="Setup">Loading...</Card>;
  const live = health.coworker.live;
  const rows: Array<[boolean, string, string]> = [
    [health.claudeToken.set, "Claude", health.claudeToken.set ? "Subscription token from claude setup-token" : "Paste CLAUDE_CODE_OAUTH_TOKEN into .env"],
    [true, "Mock Coworker", "Always available, made-up data"],
    [
      live.signedIn && !(live.expired && !live.canRefresh),
      "Live Coworker",
      live.signedIn ? `Signed in${live.expiresAt ? `, token until ${new Date(live.expiresAt).toLocaleString()}` : ""}${live.orgPinned ? ", org pinned" : ", no org pinned"}` : "npm run adobe:login -- --server coworker",
    ],
  ];
  return (
    <Card title="Setup" right={<span className="muted small">v{health.version}, Agent SDK {health.sdkVersion}</span>}>
      <ul className="readiness">
        {rows.map(([ok, name, detail]) => (
          <li key={name}>
            <span className={cx("check", ok ? "ok" : "todo")}>{ok ? "✓" : "!"}</span>
            <b>{name}</b>
            <span className="muted">{detail}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function RunList({ runs }: { runs: RunSummary[] }) {
  const mask = useMask();
  if (!runs.length) return <div className="empty">No runs yet. Start one on the left.</div>;
  return (
    <ul className="runlist">
      {runs.map((r) => (
        <li key={r.runId}>
          <a href={`#/stage/${r.runId}`} className="runrow-stage" title="Open this run on the stage">
            Stage
          </a>
          <a href={`#/runs/${r.runId}`} className="runrow">
            <div className="runrow-top">
              <StatusPill status={r.waitingOnHuman ? "waiting" : r.status} fixture={r.fixture} />
              <ModeBadge mode={r.coworker} />
              <span className="muted small">{fmtAgo(r.startedAt)}</span>
            </div>
            <div className="runrow-goal">{mask.text(r.goal)}</div>
            <div className="muted small">
              {mask.text(r.trigger.ref ?? r.trigger.source ?? r.trigger.kind)} · {r.coworkerCalls} Coworker calls
              {r.durationMs !== undefined && ` · ${fmtDuration(r.durationMs)}`}
              {r.outcome && ` · outcome: ${r.outcome}`}
            </div>
          </a>
        </li>
      ))}
    </ul>
  );
}
