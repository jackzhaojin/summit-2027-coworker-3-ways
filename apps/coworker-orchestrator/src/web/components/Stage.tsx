/**
 * The digital twin stage (pattern 2): one run, drawn full screen at 1920 x 1080 for a room and
 * a recording. The firm's twin (outside Adobe) on the left asks Coworker (inside Adobe) on the
 * right, over MCP. The firm is made up; the run is real (live, or a recording of one).
 *
 * Open it at #/stage/<run-id>. A finished run plays back with a hold on every beat; a run in
 * progress is followed live. ?beat=<signal|plan|ask|approve|answer|learn|done> stops at a beat,
 * ?speed=2 plays faster, ?controls=0 never shows the control strip.
 * Keys: space play or pause, r restart, left and right step a beat, Esc back to the run.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { askToolOf, reduceRun } from "../../shared/reduce";
import { BEATS, STATUS_WORDS, launchWhen, sentences, stageModel, type BeatKey, type ReadStatus, type SayPart, type StageModel, type TwinMemory } from "../../shared/stage";
import type { RunEvent, RunSummary } from "../../shared/events";
import { api } from "../api";
import { go, useMask, useRunEvents, useRuns } from "../hooks";

const W = 1920;
const H = 1080;
/** The firm's drawing: x from 0, y from 76 (under the bar). */
const CORE = { x: 640, y: 392, r: 92 };
const BRIDGE_Y = CORE.y + 76;
/** A beat is held at least this long in playback, so it can be read. */
const HOLD_MS = 3400;
/** A real wait longer than this plays as this long. */
const MAX_GAP_MS = 2200;

export interface StageOptions {
  beat?: BeatKey;
  speed?: number;
  controls?: boolean;
}

// ---------------------------------------------------------------- data

function useTwin(): { twin?: TwinMemory; error?: string } {
  const [state, setState] = useState<{ twin?: TwinMemory; error?: string }>({});
  useEffect(() => {
    let live = true;
    api
      .twin()
      .then((twin) => live && setState({ twin }))
      .catch((e: Error) => live && setState({ error: e.message }));
    return () => {
      live = false;
    };
  }, []);
  return state;
}

/** The canvas scale for the window: the whole 1920 x 1080 frame always fits. */
function useScale(): number {
  const get = () => Math.min(window.innerWidth / W, window.innerHeight / H);
  const [scale, setScale] = useState(get);
  useEffect(() => {
    const on = () => setScale(get());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return scale;
}

/** A key per event prefix: what the Now line says. Playback holds each change. */
function sayKeys(runId: string, events: RunEvent[], twin: TwinMemory | undefined): { keys: string[]; beats: BeatKey[] } {
  const keys: string[] = [];
  const beats: BeatKey[] = [];
  for (let n = 1; n <= events.length; n++) {
    const m = stageModel(reduceRun(runId, events.slice(0, n)), twin);
    keys.push(m.say.map((p) => (typeof p === "string" ? p : p.em)).join(""));
    beats.push(m.current);
  }
  return { keys, beats };
}

interface Player {
  /** The stage followed this run live, and it has now finished. */
  wasLive: boolean;
  /** Events shown. */
  shown: number;
  playing: boolean;
  following: boolean;
  speed: number;
  toggle: () => void;
  restart: () => void;
  step: (dir: 1 | -1) => void;
  setSpeed: (s: number) => void;
}

/**
 * Plays a finished run with its own timing, long waits shortened and every change of the Now
 * line held for HOLD_MS; follows a run in progress as its events arrive.
 */
function usePlayer(events: RunEvent[], keys: string[], beats: BeatKey[], finished: boolean, opts: StageOptions): Player {
  const [speed, setSpeed] = useState(opts.speed ?? 1);
  const [playing, setPlaying] = useState(false);
  const [shown, setShown] = useState(0);
  const started = useRef(false);
  // A run followed live stays where it ended when it finishes; it is not replayed from the top.
  const wasLive = useRef(false);
  if (events.length && !finished) wasLive.current = true;

  // The time (ms from the start) at which each event appears.
  const times = useMemo(() => {
    const t: number[] = [];
    let lastChange = 0;
    for (let i = 0; i < events.length; i++) {
      if (i === 0) {
        t.push(0);
        continue;
      }
      const gap = Math.min(Math.max(0, Date.parse(events[i]!.ts) - Date.parse(events[i - 1]!.ts)), MAX_GAP_MS) / speed;
      let at = t[i - 1]! + gap;
      if (keys[i] !== keys[i - 1]) {
        at = Math.max(at, lastChange + HOLD_MS / speed);
        lastChange = at;
      }
      t.push(at);
    }
    return t;
  }, [events, keys, speed]);

  // Start once the events and their keys are in: stop at a beat, or play from the top.
  useEffect(() => {
    if (started.current || !finished || !events.length || keys.length !== events.length) return;
    started.current = true;
    if (wasLive.current) {
      setShown(events.length);
      setPlaying(false);
    } else if (opts.beat) {
      const last = beats.lastIndexOf(opts.beat);
      const first = beats.findIndex((b) => BEATS.findIndex((x) => x.key === b) >= BEATS.findIndex((x) => x.key === opts.beat));
      setShown((last >= 0 ? last : first >= 0 ? first : events.length - 1) + 1);
      setPlaying(false);
    } else {
      setShown(1);
      setPlaying(true);
    }
  }, [finished, events.length, keys.length, beats, opts.beat]);

  useEffect(() => {
    if (!finished || !playing) return;
    if (shown >= events.length) {
      setPlaying(false);
      return;
    }
    const wait = Math.max(0, times[shown]! - times[shown - 1]!);
    const t = setTimeout(() => setShown((n) => n + 1), wait);
    return () => clearTimeout(t);
  }, [finished, playing, shown, events.length, times]);

  const stepTo = useCallback(
    (dir: 1 | -1) => {
      setPlaying(false);
      setShown((n) => {
        let i = Math.max(1, Math.min(events.length, n)) - 1;
        const here = keys[i];
        if (dir > 0) {
          while (i < events.length - 1 && keys[i] === here) i++;
          return i + 1;
        }
        while (i > 0 && keys[i] === here) i--;
        const prev = keys[i];
        while (i > 0 && keys[i - 1] === prev) i--;
        return i + 1;
      });
    },
    [events.length, keys],
  );

  if (!finished) {
    return { wasLive: false, shown: events.length, playing: true, following: true, speed, toggle: () => undefined, restart: () => undefined, step: () => undefined, setSpeed };
  }
  return {
    wasLive: wasLive.current,
    shown,
    playing,
    following: false,
    speed,
    toggle: () => {
      if (shown >= events.length) setShown(1);
      setPlaying((p) => !p || shown >= events.length);
    },
    restart: () => {
      setShown(1);
      setPlaying(true);
    },
    step: stepTo,
    setSpeed,
  };
}

// ---------------------------------------------------------------- formatting

const ET: Intl.DateTimeFormatOptions = { timeZone: "America/New_York" };
const fmtWhen = (iso: string) =>
  `${new Date(iso).toLocaleDateString("en-US", { ...ET, month: "short", day: "numeric", year: "numeric" })} · ${new Date(iso).toLocaleTimeString("en-US", { ...ET, hour: "numeric", minute: "2-digit" })} ET`;
const fmtClock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { ...ET, hour: "numeric", minute: "2-digit", second: "2-digit" });
const fmtDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });

const TONE: Record<ReadStatus, string> = { ready: "ready", blocked: "warn", review: "warn", changes: "bad", draft: "draft", live: "live" };

// ---------------------------------------------------------------- the page

export function StagePage({ runId, options }: { runId: string; options: StageOptions }) {
  const { events, loaded, error } = useRunEvents(runId);
  const { twin, error: twinError } = useTwin();
  const runs = useRuns();
  const scale = useScale();
  const mask = useMask();
  const finished = events.some((e) => e.type === "run.finished");
  // Playback timing needs the twin (what the Now line says depends on it), so it waits for it.
  const { keys, beats } = useMemo(() => (finished && twin ? sayKeys(runId, events, twin) : { keys: [], beats: [] }), [finished, runId, events, twin]);
  const player = usePlayer(events, keys, beats, finished, options);
  const shown = useMemo(() => events.slice(0, Math.max(1, player.shown)), [events, player.shown]);
  const view = useMemo(() => reduceRun(runId, shown), [runId, shown]);
  const model = useMemo(() => stageModel(view, twin), [view, twin]);
  // From the whole log, not the part shown so far: a recording's label never changes as it plays.
  const askTool = useMemo(() => askToolOf(reduceRun(runId, events)), [runId, events]);
  const [controls, setControls] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    document.title = `Stage · ${twin?.firm ?? "Digital twin"}`;
    return () => {
      document.title = "Agent + Coworker";
    };
  }, [twin?.firm]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === " ") {
        e.preventDefault();
        player.toggle();
      } else if (e.key === "r") player.restart();
      else if (e.key === "ArrowRight") player.step(1);
      else if (e.key === "ArrowLeft") player.step(-1);
      else if (e.key === "Escape") go(`#/runs/${runId}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [player, runId]);

  const onMove = () => {
    if (options.controls === false) return;
    setControls(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControls(false), 2200);
  };

  const ready = loaded && !!twin && (!finished || keys.length === events.length);
  const started = events.find((e) => e.type === "run.started");
  const mock = view.request?.coworker === "mock";
  const working = !!model.last?.working;
  const style = { "--st-scale": scale } as CSSProperties;
  const canvasStyle = { "--st-glow": working ? "26%" : model.current === "answer" ? "20%" : "13%", "--st-glow-y": `${BRIDGE_Y}px` } as CSSProperties;

  return (
    <div className={`st-viewport stage-twin${controls ? " show-controls" : ""}`} data-theme="dark" style={style} onMouseMove={onMove} data-ready={ready ? "1" : "0"} data-beat={model.current} data-shown={player.shown} data-total={events.length}>
      <div className="st-canvas" style={canvasStyle}>
        <div className="st-backdrop" />
        <div className="st-dots" />
        <header className="st-bar">
          <div className="st-mark" aria-hidden>
            <i />
            <i />
          </div>
          <div className="st-title">
            {twin?.firm ?? "The firm"} <span>digital twin</span>
          </div>
          <div className="st-tag">made-up firm</div>
          <div className="st-pattern">
            <b>PATTERN 02</b>
            <strong>Inbound</strong> an outside intelligence uses Coworker, over MCP
          </div>
          <div className="st-spacer" />
          {started && <div className="st-clock">{finished && !player.wasLive ? fmtWhen(started.ts) : `started ${fmtClock(started.ts)} ET`}</div>}
          {mock && (
            <div className="st-badge mock" title="Coworker's answers are made up">
              Mock Coworker
            </div>
          )}
          <div className={`st-badge ${!finished ? "live" : player.wasLive ? "idle" : "replay"}`} data-testid="badge">
            <i />
            {!finished ? "Live" : player.wasLive ? "Finished" : "Replay"}
          </div>
        </header>

        <div className="st-side firm st-label">
          The firm <b>· outside Adobe</b>
        </div>
        <div className="st-side adobe st-label">Adobe</div>
        <div className="st-boundary" />

        {error || twinError ? (
          <div className="tw-problem">{error ? `Could not load ${runId}: ${error}` : `Could not load the twin: ${twinError}`}</div>
        ) : !ready ? (
          <div className="tw-problem">Loading the run...</div>
        ) : (
          <>
            <Firm twin={twin!} model={model} askTool={askTool} runId={runId} runs={runs} startedTs={view.startedTs} />
            <AdobeSide model={model} mock={mock} twin={twin!} />
          </>
        )}

        <footer className="st-now">
          <div className="st-say">
            <div className="st-label">
              <span>Now</span>
              <b>{model.sayLabel}</b>
            </div>
            <p data-testid="say">
              {model.say.map((p, i) => (typeof p === "string" ? <span key={i}>{mask.text(p)}</span> : <Em key={i} part={p} />))}
            </p>
          </div>
          <div className="st-beats" style={{ "--st-beats": BEATS.length, "--st-progress": model.progress } as CSSProperties}>
            {model.beats.map((b) => (
              <div key={b.key} className={`st-beat ${b.state === "todo" ? "" : b.state}${b.current ? " on" : ""}${b.waiting ? " wait" : ""}`} data-beat={b.key}>
                <i />
                <span>{b.label}</span>
              </div>
            ))}
          </div>
        </footer>

        <div className="st-controls" aria-label="Playback">
          {finished && (
            <>
              <button type="button" onClick={player.toggle}>
                {player.playing ? "Pause" : "Play"}
              </button>
              <button type="button" onClick={() => player.step(-1)} title="Previous beat (left arrow)">
                Back
              </button>
              <button type="button" onClick={() => player.step(1)} title="Next beat (right arrow)">
                Next
              </button>
              <button type="button" onClick={player.restart} title="Restart (r)">
                Restart
              </button>
              {[1, 2].map((s) => (
                <button key={s} type="button" className={player.speed === s ? "on" : ""} onClick={() => player.setSpeed(s)}>
                  {s}x
                </button>
              ))}
            </>
          )}
          <a href={`#/runs/${runId}`}>Run page</a>
        </div>
      </div>
    </div>
  );
}

function Em({ part }: { part: Exclude<SayPart, string> }) {
  const mask = useMask();
  return <em className={part.tone === "red" ? "red" : undefined}>{mask.text(part.em)}</em>;
}

// ---------------------------------------------------------------- the firm (outside Adobe)

function Firm({ twin, model, askTool, runId, runs, startedTs }: { twin: TwinMemory; model: StageModel; askTool: string; runId: string; runs: RunSummary[]; startedTs?: string }) {
  const mask = useMask();
  const answered = model.calls.some((c) => c.answer !== undefined && !c.suspended);
  const asking = !!model.last && !answered;
  const crossed = model.last?.decision?.decision === "allow";
  const lit = new Set(model.litPeople);

  // ---- the calendar, an arc along the top
  const cal = twin.calendar.map((c, i, all) => {
    const t = all.length > 1 ? i / (all.length - 1) : 0.5;
    return { ...c, x: 170 + t * 960, y: 226 - 44 * Math.sin(Math.PI * t), status: model.statuses[c.id] };
  });
  const focusId = model.focus?.campaign.id;
  const focusPoint = cal.find((c) => c.id === focusId);
  const pillText = model.focus
    ? `${model.focus.signal ? "Signal" : "Next launch"} · ${launchWhen(model.focus.days)}`
    : "";
  const { names, pill } = placeCalendarLabels(cal, focusPoint, answered ? cal.filter((c) => c.status === "ready").map((c) => c.id) : [], pillText);

  // ---- people, a column on the left (name over role)
  const people = twin.people.slice(0, 8).map((p, i) => ({ ...p, y: 366 + i * 44 }));

  // ---- playbooks, lower middle
  const pb = twin.playbooks[0];
  const gate = model.check?.step ?? -1;
  const focusStatus = focusId ? model.statuses[focusId] : undefined;
  // The playbook runs only for a work item that names its campaign (a signal); for any other run
  // it is drawn as the twin's knowledge and nothing on it moves.
  const signalled = !!model.focus?.signal;
  const gateState: "todo" | "on" | "done" | "blocked" | "unknown" = !model.last || !signalled
    ? "todo"
    : !answered
      ? "on"
      : model.check?.yesNo
        ? model.check.read === "yes" ? "done" : model.check.read === "no" ? "blocked" : "unknown"
      : focusStatus === "ready" || focusStatus === "live"
        ? "done"
        : focusStatus
          ? "blocked"
          : "unknown";

  // ---- past episodes: this app's other finished runs
  const before = runs
    .filter((r) => r.runId !== runId && r.endedAt && (!startedTs || r.startedAt < startedTs))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .slice(0, 3);

  return (
    <>
      <svg className="tw-svg" width={1296} height={832} viewBox="0 0 1296 832" aria-hidden>
        <defs>
          <filter id="tw-soft" x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="16" />
          </filter>
          <radialGradient id="tw-core" cx="50%" cy="42%" r="60%">
            <stop offset="0" stopColor="#3a3835" />
            <stop offset="1" stopColor="#151515" />
          </radialGradient>
          <linearGradient id="tw-bridge" gradientUnits="userSpaceOnUse" x1={CORE.x + CORE.r} y1="0" x2="1352" y2="0">
            <stop offset="0" stopColor="#f4f1ec" stopOpacity="0.9" />
            <stop offset="0.72" stopColor="#ff5a48" />
            <stop offset="1" stopColor="#eb1000" />
          </linearGradient>
        </defs>

        {/* links from the twin to what it knows */}
        <path className={`tw-link${answered ? " hot" : ""}`} d={`M${CORE.x},${CORE.y - CORE.r} C${CORE.x},${CORE.y - 150} 602,${236} 602,186`} />
        <circle cx={602} cy={186} r={3} className="tw-node-dot" />
        {people.map((p) => (
          <path key={p.name} className={`tw-link${lit.has(p.name) ? " hot" : ""}`} d={`M${CORE.x - CORE.r},${CORE.y} C${CORE.x - 160},${CORE.y} ${460},${p.y - 6} 372,${p.y - 6}`} />
        ))}
        {pb && <path className={`tw-link${model.last && signalled ? " hot" : ""}`} d={`M${CORE.x},${CORE.y + CORE.r} C${CORE.x},${560} 500,${540} 500,${592}`} />}
        {pb && <circle cx={500} cy={596} r={3} className="tw-node-dot" />}

        {/* the calendar */}
        <text x={1250} y={52} className="tw-label" textAnchor="end">
          What · the calendar · {cal.length} campaigns
        </text>
        <path className="tw-arc" d={`M${cal.map((c) => `${c.x},${c.y}`).join(" L")}`} />
        {cal.map((c) => {
          const tone = c.status ? TONE[c.status] : "none";
          const big = answered && c.status === "ready";
          return (
            <g key={c.id} className={`tw-camp ${tone}${c.id === focusId ? " focus" : ""}`} data-id={c.id} data-status={c.status ?? ""}>
              {big && <circle cx={c.x} cy={c.y} r={24} className="tw-halo" filter="url(#tw-soft)" />}
              {big && <circle cx={c.x} cy={c.y} r={18} className="tw-ring" />}
              <circle cx={c.x} cy={c.y} r={big ? 10 : 8} className="tw-dot" />
              <text x={c.x} y={c.y + 36} textAnchor="middle" className="tw-id">
                {c.id}
              </text>
              <text x={c.x} y={c.y + 56} textAnchor="middle" className="tw-date">
                {fmtDay(c.launchDate)}
              </text>
              {names.has(c.id) && (
                <>
                  <line x1={c.x} y1={names.get(c.id)!.y + 9} x2={c.x} y2={c.y - (big ? 22 : 13)} className="tw-stem" />
                  <text x={names.get(c.id)!.x} y={names.get(c.id)!.y} textAnchor="middle" className="tw-name">
                    {c.name}
                  </text>
                </>
              )}
            </g>
          );
        })}
        {pill && (
          <g className="tw-signal">
            <rect x={pill.x0} y={pill.y0} width={pill.x1 - pill.x0} height={pill.y1 - pill.y0} rx={16} />
            <text x={(pill.x0 + pill.x1) / 2} y={pill.y0 + 21} textAnchor="middle">
              {pillText}
            </text>
          </g>
        )}

        {/* people */}
        <text x={48} y={322} className="tw-label">
          Who · {twin.people.length} people
        </text>
        {people.map((p) => (
          <g key={p.name} className={`tw-person${lit.has(p.name) ? " lit" : ""}`}>
            <circle cx={64} cy={p.y - 6} r={5.5} />
            <text x={82} y={p.y} className="tw-pname">
              {p.name}
            </text>
            <text x={82} y={p.y + 20} className="tw-prole">
              {p.role}
            </text>
          </g>
        ))}

        {/* episodes */}
        {before.length > 0 && (
          <>
            <text x={48} y={726} className="tw-label">
              Before · episodes
            </text>
            {before.map((r, i) => (
              <g key={r.runId} className="tw-episode">
                <circle cx={64} cy={754 + i * 28 - 5} r={4} className={r.outcome === "done" ? "ok" : "partial"} />
                <text x={82} y={754 + i * 28}>
                  {mask.clip(r.goal, 38)}
                </text>
              </g>
            ))}
          </>
        )}

        {/* playbooks */}
        <text x={1250} y={600} className="tw-label" textAnchor="end">
          How · playbooks
        </text>
        {twin.playbooks.slice(0, 2).map((p, pi) => {
          const y = pi === 0 ? 650 : 768;
          const x0 = 520;
          const dx = 162;
          return (
            <g key={p.id} className={`tw-playbook${pi === 0 && model.last && signalled ? " active" : ""}`}>
              <text x={x0 - 6} y={y - 36} className="tw-pbname">
                {p.name}
                {pi === 0 && signalled && focusId ? ` · ${focusId}` : ""}
              </text>
              {p.steps.slice(0, 5).map((s, i) => {
                const st = pi === 0 && i === gate ? gateState : pi === 0 && i === gate + 1 && gateState === "done" ? "next" : "todo";
                const x = x0 + i * dx;
                return (
                  <g key={s} className={`tw-step ${st}`} data-step={pi === 0 && i === gate ? "gate" : undefined}>
                    {i > 0 && <line x1={x - dx + 16} y1={y} x2={x - 16} y2={y} />}
                    {st === "on" && <circle cx={x} cy={y} r={22} className="tw-step-halo" filter="url(#tw-soft)" />}
                    <circle cx={x} cy={y} r={14} className="tw-step-dot" />
                    <text x={x} y={y + 5} textAnchor="middle" className="tw-step-mark">
                      {st === "done" ? "✓" : st === "blocked" ? "!" : st === "unknown" ? "?" : String(i + 1)}
                    </text>
                    <text x={x} y={y + 40} textAnchor="middle" className="tw-step-name">
                      {s}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })}

        {/* the bridge to Coworker */}
        <line x1={CORE.x + CORE.r + 2} y1={CORE.y} x2={1352} y2={CORE.y} className="tw-bridge" stroke="url(#tw-bridge)" />
        {model.last && <line x1={CORE.x + CORE.r + 2} y1={CORE.y} x2={crossed ? 1352 : 1252} y2={CORE.y} className="tw-bridge on" stroke="url(#tw-bridge)" />}
        {crossed && <line x1={CORE.x + CORE.r + 2} y1={CORE.y} x2={1352} y2={CORE.y} className="tw-bridge-glow" stroke="url(#tw-bridge)" filter="url(#tw-soft)" />}
        <text x={880} y={CORE.y - 24} className="tw-tool">
          {askTool}
        </text>
        <text x={880} y={CORE.y + 40} className="tw-label">
          {model.calls.length === 0 ? "not asked yet" : model.calls.length === 1 ? "one question" : `${model.calls.length} questions`}
        </text>

        {/* the twin */}
        <circle cx={CORE.x} cy={CORE.y} r={150} className="tw-core-glow" filter="url(#tw-soft)" />
        <circle cx={CORE.x} cy={CORE.y} r={128} className="tw-core-ring" />
        <circle cx={CORE.x} cy={CORE.y} r={104} className="tw-core-ring dashed" />
        <circle cx={CORE.x} cy={CORE.y} r={CORE.r} className={`tw-core${asking ? " thinking" : ""}`} />
        <text x={CORE.x} y={CORE.y - 2} textAnchor="middle" className="tw-core-name">
          The twin
        </text>
        <text x={CORE.x} y={CORE.y + 24} textAnchor="middle" className="tw-core-sub">
          THE FIRM&apos;S MEMORY
        </text>
      </svg>

      {/* calls travelling across the bridge */}
      <div className={`tw-flow ${model.last?.working ? "dir-out" : model.current === "answer" && answered ? "dir-back" : ""}`} style={{ top: BRIDGE_Y - 6 }} aria-hidden>
        <i />
        <i />
        <i />
      </div>
      <div className={`st-gate${model.last?.working ? " hot" : ""}`} style={{ top: BRIDGE_Y - 19 }}>
        MCP
      </div>
    </>
  );
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
const hits = (a: Box, b: Box, pad = 6) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;
/** Estimated widths at the stage's sizes: Inter 19 px semibold, JetBrains Mono 14 px with tracking. */
const nameWidth = (s: string) => s.length * 10.4;
const pillWidth = (s: string) => s.length * 10.2 + 34;

/** Label lanes above the calendar arc (baselines, svg y), lowest first. */
const LANES = [150, 118, 86, 54];
const NUDGES = [0, 24, -24, 48, -48, 72, -72, 96, -96, 128, -128, 160, -160];

/**
 * Where the calendar's labels go. Names sit in lanes above the arc, each on a thin stem down to
 * its campaign, nudged sideways when two would touch: the focus campaign's name first, the launch
 * pill above it, then the names of ready campaigns. Nothing may touch a dot, the firm's side
 * label, the calendar's own label or another label.
 */
function placeCalendarLabels(
  cal: Array<{ id: string; name: string; x: number; y: number }>,
  focus: { id: string; name: string; x: number; y: number } | undefined,
  readyIds: string[],
  pillText: string,
): { names: Map<string, { x: number; y: number }>; pill?: Box } {
  const placed: Box[] = [
    { x0: 40, y0: 24, x1: 300, y1: 46 }, // "The firm · outside Adobe"
    { x0: 860, y0: 36, x1: 1256, y1: 58 }, // "What · the calendar"
    ...cal.map((c) => ({ x0: c.x - 14, y0: c.y - 14, x1: c.x + 14, y1: c.y + 14 })),
  ];
  const names = new Map<string, { x: number; y: number }>();
  const placeName = (c: { id: string; name: string; x: number; y: number }) => {
    const w = nameWidth(c.name);
    for (const base of LANES) {
      for (const dx of NUDGES) {
        const cx = Math.max(24 + w / 2, Math.min(1266 - w / 2, c.x + dx));
        const box = { x0: cx - w / 2, y0: base - 19, x1: cx + w / 2, y1: base + 5 };
        // The stem runs from the label down to the dot; it must stay under the label.
        if (c.x < box.x0 + 8 || c.x > box.x1 - 8) continue;
        if (!placed.some((b) => hits(box, b))) {
          placed.push(box);
          names.set(c.id, { x: cx, y: base });
          return box;
        }
      }
    }
    return undefined;
  };
  let pill: Box | undefined;
  if (focus) {
    const nameBox = placeName(focus);
    if (pillText && nameBox) {
      const w = pillWidth(pillText);
      for (const dx of NUDGES) {
        const cx = Math.max(24 + w / 2, Math.min(1266 - w / 2, focus.x + dx));
        const box = { x0: cx - w / 2, y0: nameBox.y0 - 40, x1: cx + w / 2, y1: nameBox.y0 - 8 };
        if (!placed.some((b) => hits(box, b, 4))) {
          placed.push(box);
          pill = box;
          break;
        }
      }
    }
  }
  for (const c of cal) if (readyIds.includes(c.id) && c.id !== focus?.id) placeName(c);
  return { names, pill };
}

// ---------------------------------------------------------------- Adobe's side

function AdobeSide({ model, mock, twin }: { model: StageModel; mock: boolean; twin: TwinMemory }) {
  const mask = useMask();
  const last = model.last;
  const answered = last && last.answer !== undefined && !last.suspended;
  const counts = useMemo(() => {
    const c: Partial<Record<ReadStatus, number>> = {};
    for (const s of Object.values(model.statuses)) c[s] = (c[s] ?? 0) + 1;
    return c;
  }, [model.statuses]);
  const waitingN = (counts.review ?? 0) + (counts.blocked ?? 0);
  const answerLines = (last?.answer ?? "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*|\*\*|^\s*[-*]\s+/g, "").trim())
    .filter((l) => l && !/^\|/.test(l));

  return (
    <>
      {last && (
        <section className="st-card tw-ask" data-testid="ask">
          <div className="st-label">
            <span>{last.relayed ? "A person's reply, passed on" : "The twin asked"}</span>
            <span>{fmtClock(last.askedTs)}</span>
          </div>
          <p>{mask.text(last.message)}</p>
          {last.permissionPending ? (
            <div className="tw-approval wait">Waiting for a person to approve the call</div>
          ) : last.decision?.decision === "deny" ? (
            <div className="tw-approval bad">A person denied the call. It never left the firm.</div>
          ) : last.decision?.by === "human" ? (
            <div className="tw-approval ok">
              <i>{"✓"}</i>A person approved this call before it left
            </div>
          ) : last.decision ? (
            <div className="tw-approval">Allowed by this run&apos;s policy</div>
          ) : null}
        </section>
      )}

      <div className="tw-cw">
        <div className={`st-cw-tile${!last || last.permissionPending || last.decision?.decision === "deny" || !last.decision ? " idle" : last.working ? " working" : ""}`} />
        <div>
          <h2>Coworker</h2>
          <div className="tw-cw-sub">
            <span className="st-chip">Adobe CX Enterprise</span>
            {mock ? <span className="st-chip gold" title="A mock Coworker: made-up answers">mock</span> : <span className="st-chip">live</span>}
            {last?.working && <span className="st-chip red">working</span>}
          </div>
        </div>
      </div>

      {last?.suspended && (
        <section className="st-card tw-answer" data-testid="answer">
          <div className="st-label">
            <span>Coworker asks a person</span>
            <span>{last.suspended.kind.replace(/_/g, " ")}</span>
          </div>
          <ol className="tw-questions">
            {(last.suspended.questions.length ? last.suspended.questions : answerLines.slice(0, 3)).slice(0, 4).map((q, i) => (
              <li key={i}>{mask.clip(q, 140)}</li>
            ))}
          </ol>
          <div className="tw-foot">The twin relays it word for word and waits for the person&apos;s own reply.</div>
        </section>
      )}

      {answered && (
        <section className="st-card tw-answer" data-testid="answer">
          <div className="st-label">
            <span>Coworker answered</span>
            <span>{last.durationMs !== undefined ? `${(last.durationMs / 1000).toFixed(1)} s` : ""}</span>
          </div>
          <h3>{mask.text(model.headline ?? "")}</h3>
          {model.allRead ? (
            <>
              <div className="tw-rows">
                {model.readyIds.slice(0, 3).map((id) => {
                  const c = twin.calendar.find((x) => x.id === id);
                  return (
                    <div key={id} className="tw-row" data-id={id}>
                      <i />
                      <span className="tw-row-id">{id}</span>
                      <span className="tw-row-name">{c?.name ?? ""}</span>
                      <span className="tw-row-when">{c ? fmtDay(c.launchDate) : ""}</span>
                    </div>
                  );
                })}
                {model.readyIds.length > 3 && <div className="tw-more">and {model.readyIds.length - 3} more</div>}
              </div>
              <div className="tw-rest">
                {waitingN > 0 && (
                  <span>
                    <i className="warn" />
                    {waitingN} waiting on a review or a blocker
                  </span>
                )}
                {counts.changes ? (
                  <span>
                    <i className="bad" />
                    {counts.changes} with changes requested
                  </span>
                ) : null}
                {counts.draft ? (
                  <span>
                    <i className="draft" />
                    {counts.draft} draft{counts.draft === 1 ? "" : "s"}
                  </span>
                ) : null}
                {counts.live ? (
                  <span>
                    <i className="live" />
                    {counts.live} already {STATUS_WORDS.live}
                  </span>
                ) : null}
              </div>
            </>
          ) : (
            <div className="tw-text">
              {(model.check?.yesNo ? sentences(last.answer ?? "").slice(1, 4) : answerLines.slice(1, 5)).map((l, i) => (
                <p key={i}>{mask.clip(l, model.check?.yesNo ? 170 : 120)}</p>
              ))}
            </div>
          )}
          {last.url ? (
            <a className="tw-open" href={last.url} target="_blank" rel="noreferrer noopener">
              Open the same chat in Coworker <span>{"↗"}</span>
            </a>
          ) : mock ? (
            <div className="tw-foot">A mock Coworker answered: there is no chat to open.</div>
          ) : null}
        </section>
      )}
    </>
  );
}

/** Options from the stage route's query: #/stage/<id>?beat=answer&speed=2&controls=0. */
export function parseStageOptions(query: string): StageOptions {
  const q = new URLSearchParams(query);
  const beat = q.get("beat") as BeatKey | null;
  const speed = Number(q.get("speed"));
  return {
    beat: beat && BEATS.some((b) => b.key === beat) ? beat : undefined,
    speed: speed >= 0.5 && speed <= 4 ? speed : undefined,
    controls: q.get("controls") === "0" ? false : undefined,
  };
}

