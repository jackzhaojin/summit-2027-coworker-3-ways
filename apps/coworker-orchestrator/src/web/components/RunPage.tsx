import { useEffect, useMemo } from "react";
import { coworkerCalls, elapsedMs, isTerminal, pendingHumans, pendingPermissions, phaseOf, reduceRun } from "../../shared/reduce";
import { api, type Health } from "../api";
import { fmtDuration, go, useMask, useNow, useReplay, useRunEvents } from "../hooks";
import { cx, ModeBadge, StatusPill } from "./common";
import { CoworkerView } from "./CoworkerView";
import { PeoplePanel } from "./People";
import { ReportView } from "./Report";
import { StoryView } from "./Story";
import { TraceView } from "./Trace";

const TABS = [
  ["story", "Story"],
  ["coworker", "Coworker"],
  ["trace", "Trace"],
  ["report", "Report"],
] as const;

export function RunPage({ runId, tab }: { runId: string; tab: string; health?: Health }) {
  const { events, loaded, error, fixture, external } = useRunEvents(runId);
  const replay = useReplay(events);
  const shown = replay.active ? events.slice(0, replay.cursor) : events;
  const view = useMemo(() => reduceRun(runId, shown), [runId, shown]);
  const running = !replay.active && !isTerminal(view.status) && loaded && !error;
  const wallNow = useNow(running || replay.active, 500);
  const now = replay.active ? replay.clock : wallNow;
  const mask = useMask();
  const phase = phaseOf(view);
  const waiting = !replay.active && pendingHumans(view).length + pendingPermissions(view).length > 0;

  useEffect(() => {
    const base = "Agent + Coworker";
    document.title = waiting ? `(!) Needs you · ${base}` : view.goal ? `${view.goal} · ${base}` : base;
    return () => {
      document.title = base;
    };
  }, [waiting, view.goal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === " " && replay.active) {
        e.preventDefault();
        replay.toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [replay]);

  if (error) return <div className="page-error">Could not load {runId}: {error}</div>;
  if (!loaded) return <div className="page-loading">Loading run...</div>;

  const req = view.request;
  const cwCount = coworkerCalls(view).length;

  return (
    <div className={cx("run", waiting && "is-waiting")}>
      <div className="run-head">
        <div className="run-head-main">
          <div className="run-meta">
            <a href="#/" className="back operator-only" onClick={() => go("#/")}>
              Runs
            </a>
            {req && (
              <span className="chip">
                {req.trigger.kind === "webhook" ? "Webhook" : req.trigger.kind === "sample" ? "Ticket" : req.trigger.kind === "cli" ? "CLI" : "Manual"}
                {req.trigger.ref ? ` ${mask.text(req.trigger.ref)}` : ""}
                {req.trigger.requester ? ` · ${mask.text(req.trigger.requester)}` : ""}
              </span>
            )}
            <ModeBadge mode={req?.coworker} replay={replay.active} />
            {fixture && <span className="chip">recorded</span>}
            {external && running && <span className="chip" title="Started from the terminal; followed read-only here">running in the terminal</span>}
          </div>
          <h1 className="run-goal">{mask.text(view.goal ?? runId)}</h1>
          <div className="run-status">
            <StatusPill status={replay.active && !view.finished ? "running" : waiting ? "waiting" : view.status} />
            <span className={cx("phase", phase.actor)}>{phase.label}</span>
            <span className="muted">{fmtDuration(elapsedMs(view, now))}</span>
            <span className="muted operator-only">
              {cwCount} Coworker call{cwCount === 1 ? "" : "s"}
              {view.finished?.costUsd !== undefined && ` · $${view.finished.costUsd.toFixed(3)} notional`}
            </span>
          </div>
        </div>
        <div className="run-actions">
          {running && !external && (
            <button className="btn danger small" onClick={() => void api.stop(runId)}>
              Stop
            </button>
          )}
          {!running && !replay.active && events.length > 0 && (
            <button className="btn small" onClick={replay.start} title="Play this run back with its original timing">
              Replay
            </button>
          )}
          {events.length > 0 && (
            <a className="btn primary small" href={`#/stage/${runId}`} title="The digital twin stage: this run, full screen, for a room or a recording">
              Open on the stage
            </a>
          )}
        </div>
      </div>

      {replay.active && <ReplayBar replay={replay} total={events.length} />}
      {waiting && <PeoplePanel runId={runId} view={view} readOnly={external} />}

      <nav className="tabs">
        {TABS.map(([key, label]) => (
          <a key={key} href={`#/runs/${runId}/${key}`} className={cx("tab", tab === key && "on")}>
            {label}
            {key === "coworker" && cwCount > 0 && <span className="count">{cwCount}</span>}
            {key === "trace" && <span className="count">{shown.length}</span>}
          </a>
        ))}
      </nav>

      {tab === "coworker" ? (
        <CoworkerView view={view} now={now} />
      ) : tab === "trace" ? (
        <TraceView view={view} events={shown} now={now} />
      ) : tab === "report" ? (
        <ReportView view={view} runId={runId} />
      ) : (
        <StoryView view={view} now={now} />
      )}
    </div>
  );
}

function ReplayBar({ replay, total }: { replay: ReturnType<typeof useReplay>; total: number }) {
  return (
    <div className="replay-bar">
      <button className="btn small" onClick={replay.toggle}>
        {replay.playing ? "Pause" : replay.cursor >= total ? "Done" : "Play"}
      </button>
      <input type="range" min={0} max={total} value={replay.cursor} onChange={(e) => replay.seek(Number(e.target.value))} aria-label="Replay position" />
      <span className="muted small">
        {replay.cursor}/{total}
      </span>
      <select value={replay.speed} onChange={(e) => replay.setSpeed(Number(e.target.value))} aria-label="Replay speed">
        {[1, 2, 4, 8, 16].map((s) => (
          <option key={s} value={s}>
            {s}x
          </option>
        ))}
      </select>
      <button className="btn ghost small" onClick={() => replay.seek(total)}>
        End
      </button>
      <button className="btn ghost small" onClick={replay.exit}>
        Exit replay
      </button>
      <span className="muted small">Long waits are shortened. Space plays and pauses.</span>
    </div>
  );
}
