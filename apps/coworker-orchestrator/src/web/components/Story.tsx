import { useEffect, useRef } from "react";
import { isAskTool } from "../../shared/coworker";
import type { Actor, EventOf } from "../../shared/events";
import { coworkerTurns, execStartTs, phaseOf, runningCalls, type CallView, type FeedItem, type RunView, type StepView } from "../../shared/reduce";
import { fmtDuration, fmtSecs, fmtTime, useMask } from "../hooks";
import { ACTOR_LABEL, ActorDot, ActorTag, byLabel, Card, CopyButton, cx, Empty, Markdown, Spinner } from "./common";
import { CoworkerCard, LookupRow } from "./CoworkerView";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function StoryView({ view, now }: { view: RunView; now: number }) {
  return (
    <div className="story">
      <ActorsBar view={view} now={now} />
      <NowCard view={view} now={now} />
      {view.outcome && <OutcomeCard outcome={view.outcome} />}
      {!view.outcome && view.finished?.resultText && (
        <Card title="Final message">
          <Markdown text={view.finished.resultText} />
        </Card>
      )}
      <div className="story-grid">
        <div className="story-main">
          <Feed view={view} now={now} />
        </div>
        <aside className="story-side">
          <PlanCard view={view} now={now} />
          <MemoryCard view={view} />
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- who holds the work

function ActorsBar({ view, now }: { view: RunView; now: number }) {
  const phase = phaseOf(view);
  const turns = coworkerTurns(view);
  const cwMs = turns.reduce((n, c) => n + (c.result?.durationMs ?? 0), 0);
  const asks = Object.values(view.humans).length + Object.values(view.permissions).length;
  const done = view.steps.filter((s) => s.status === "done").length;
  const live = !view.finished;
  const cards: Array<{ actor: Actor; role: string; stat: string }> = [
    { actor: "claude", role: "Owns the goal. Knows a lot in general. Plans, decides, writes the deliverable.", stat: `${done}/${view.steps.length || "?"} steps done` },
    {
      actor: "coworker",
      role: "Adobe's agent. Knows this org (semantic memory) and how the work is done in Adobe (procedural memory).",
      stat: `${plural(turns.length, "turn")} · ${(cwMs / 1000).toFixed(1)} s in Coworker`,
    },
    { actor: "human", role: "Approves what changes Adobe. Answers what only a person can.", stat: plural(asks, "ask") },
  ];
  return (
    <div className="actors">
      {cards.map((c, i) => (
        <div key={c.actor} className={cx("actor-card", c.actor, live && phase.actor === c.actor && "active")}>
          <div className="actor-name">
            <ActorDot actor={c.actor} size={12} />
            {ACTOR_LABEL[c.actor]}
            {c.actor === "claude" && <span className="muted small">orchestrator</span>}
            {c.actor === "coworker" && <span className="muted small">Adobe CX Coworker</span>}
          </div>
          <div className="actor-role">{c.role}</div>
          <div className="actor-stat">{c.stat}</div>
          {i < cards.length - 1 && <span className="actor-link" aria-hidden />}
        </div>
      ))}
      <span className="sr-only">Elapsed {fmtDuration(Math.max(0, now - Date.parse(view.startedTs ?? new Date(now).toISOString())))}</span>
    </div>
  );
}

// ---------------------------------------------------------------- what is happening now

function NowCard({ view, now }: { view: RunView; now: number }) {
  const mask = useMask();
  const active = view.steps.find((s) => s.id === view.activeStepId);
  const running = runningCalls(view).filter((c) => c.category !== "story");
  const cw = running.find((c) => c.category === "coworker");
  const phase = phaseOf(view);
  const lastText = view.texts[view.texts.length - 1];

  if (view.finished) {
    const ok = view.finished.status === "completed";
    return (
      <div className={cx("now", "finished", ok ? "ok" : "bad")}>
        <div className="now-label">{ok ? "Done" : view.finished.status}</div>
        <div className="now-doing">
          {view.outcome ? mask.text(view.outcome.summary) : ok ? "The agent finished the work item." : mask.text(view.finished.error ?? "The run ended early.")}
        </div>
        <div className="now-meta muted">
          {fmtDuration(view.finished.durationMs)} · {plural(view.finished.turns ?? 0, "turn")} · {plural(coworkerTurns(view).length, "Coworker turn")} · {plural(view.memory.length, "thing")} learned
          {view.finished.costUsd !== undefined && ` · $${view.finished.costUsd.toFixed(3)} notional`}
        </div>
      </div>
    );
  }
  return (
    <div className={cx("now", phase.actor)}>
      <div className="now-label">
        <span className="pulse" /> Now: {phase.label}
      </div>
      <div className="now-doing">{active?.doing ? mask.text(active.doing) : !view.steps.length ? "Reading the work item and making a plan." : lastText ? mask.text(lastText.text.split("\n")[0]!) : "Thinking about the next step."}</div>
      {active?.coworkerUse && (
        <div className="now-coworker">
          <ActorTag actor="coworker" /> {mask.text(active.coworkerUse)}
        </div>
      )}
      {cw && (
        <div className="now-activity">
          <Spinner /> Coworker is working on: <i>{mask.clip(String((cw.input as { message?: string }).message ?? cw.tool), 160)}</i>{" "}
          <b>{cw.progressSec ?? Math.max(0, Math.round((now - Date.parse(execStartTs(cw))) / 1000))}s</b>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the plan

const STEP_ICON: Record<string, string> = { pending: "", in_progress: "", done: "✓", skipped: "-", blocked: "!" };

function PlanCard({ view, now }: { view: RunView; now: number }) {
  const mask = useMask();
  if (!view.steps.length) {
    return (
      <Card title="Plan">
        <Empty>{view.init ? "Claude is making a plan..." : "Waiting for the agent to start..."}</Empty>
      </Card>
    );
  }
  return (
    <Card title="Plan" right={<span className="muted small">{view.steps.filter((s) => s.status === "done").length}/{view.steps.length} done</span>}>
      {view.planGoal && <p className="plan-goal">{mask.text(view.planGoal)}</p>}
      <ol className="plan">
        {view.steps.map((s0, i) => {
          // A step still open when the run ended did not finish.
          const s = view.finished && s0.status === "in_progress" ? { ...s0, status: "blocked" as const, result: s0.result ?? `not finished (run ${view.finished.status})` } : s0;
          return (
          <li key={s.id} className={cx("step", `s-${s.status}`, s.id === view.activeStepId && "current")}>
            <span className={cx("step-dot", s.owner)}>{s.status === "in_progress" ? <Spinner /> : STEP_ICON[s.status] || i + 1}</span>
            <div className="step-body">
              <div className="step-title">
                {mask.text(s.title)} <ActorTag actor={s.owner} />
              </div>
              {s.why && s.status === "pending" && <div className="step-why muted small">{mask.text(s.why)}</div>}
              {s.status === "in_progress" && s.doing && <div className="step-doing">{mask.text(s.doing)}</div>}
              {s.result && s.status !== "in_progress" && <div className="step-result small">{mask.text(s.result)}</div>}
              <StepTiming s={s} now={view.finished ? Date.parse(view.finished.ts) : now} />
            </div>
          </li>
          );
        })}
      </ol>
    </Card>
  );
}

function StepTiming({ s, now }: { s: StepView; now: number }) {
  if (!s.startedTs) return null;
  const end = s.endedTs ? Date.parse(s.endedTs) : now;
  return (
    <div className="step-time muted small">
      {fmtDuration(end - Date.parse(s.startedTs))}
      {s.callIds.length > 0 && ` · ${s.callIds.length} tool call${s.callIds.length === 1 ? "" : "s"}`}
    </div>
  );
}

// ---------------------------------------------------------------- memory

function MemoryCard({ view }: { view: RunView }) {
  const mask = useMask();
  const sem = view.memory.filter((m) => m.kind === "semantic");
  const proc = view.memory.filter((m) => m.kind !== "semantic");
  const item = (m: EventOf<"memory.add">) => (
    <li key={m.id}>
      <span>{mask.text(m.fact)}</span>
      <span className={cx("src", m.source)}>{m.source === "coworker" ? "from Coworker" : m.source === "human" ? "from you" : m.source === "work-item" ? "from the ticket" : "Claude"}</span>
    </li>
  );
  return (
    <Card title="What Claude learned" right={<span className="muted small">{view.memory.length}</span>}>
      <div className="memory">
        <div>
          <h4>
            Semantic memory <span className="muted">facts about this org</span>
          </h4>
          {sem.length ? <ul>{sem.map(item)}</ul> : <p className="muted small">Nothing yet.</p>}
        </div>
        <div>
          <h4>
            Procedural memory <span className="muted">how it is done here</span>
          </h4>
          {proc.length ? <ul>{proc.map(item)}</ul> : <p className="muted small">Nothing yet.</p>}
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- outcome

function OutcomeCard({ outcome }: { outcome: EventOf<"outcome"> }) {
  const mask = useMask();
  return (
    <Card
      className="outcome"
      title={
        <>
          Outcome <span className={cx("pill", `oc-${outcome.status}`)}>{outcome.status}</span>
        </>
      }
      right={<CopyButton text={mask.text(outcome.deliverable)} label="Copy deliverable" />}
    >
      <p className="outcome-summary">{mask.text(outcome.summary)}</p>
      <div className="deliverable">
        <Markdown text={outcome.deliverable} />
      </div>
      {(outcome.nextActions.length > 0 || outcome.openQuestions.length > 0) && (
        <div className="outcome-lists">
          {outcome.nextActions.length > 0 && (
            <div>
              <h4>Next actions</h4>
              <ul>
                {outcome.nextActions.map((a, i) => (
                  <li key={i}>{mask.text(a)}</li>
                ))}
              </ul>
            </div>
          )}
          {outcome.openQuestions.length > 0 && (
            <div>
              <h4>Open questions</h4>
              <ul>
                {outcome.openQuestions.map((a, i) => (
                  <li key={i}>{mask.text(a)}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- the activity feed

function Feed({ view, now }: { view: RunView; now: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    const el = ref.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [view.feed.length, view.lastSeq]);
  return (
    <Card title="Activity" right={<span className="muted small">newest at the bottom</span>} className="feed-card">
      <div
        className="feed"
        ref={ref}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        {view.feed.map((f) => (
          <FeedRow key={f.seq} f={f} view={view} now={now} />
        ))}
        {!view.finished && (
          <div className="feed-tail muted small">
            <Spinner /> {phaseOf(view).label}
          </div>
        )}
      </div>
    </Card>
  );
}

function FeedRow({ f, view, now }: { f: FeedItem; view: RunView; now: number }) {
  const mask = useMask();
  const time = <span className="feed-time">{fmtTime(f.ts)}</span>;
  switch (f.kind) {
    case "started": {
      const r = view.request;
      return (
        <div className="feed-row sys">
          {time}
          <div>
            <b>Work item received</b>
            {r && (
              <span className="muted">
                {" "}
                from {r.trigger.kind}
                {r.trigger.ref ? ` ${mask.text(r.trigger.ref)}` : ""}
                {r.trigger.requester ? `, ${mask.text(r.trigger.requester)}` : ""}
              </span>
            )}
            {r?.context && <div className="muted small">{mask.text(r.context)}</div>}
          </div>
        </div>
      );
    }
    case "plan":
      return (
        <div className="feed-row claude">
          {time}
          <div>
            <ActorTag actor="claude" /> made a plan with {view.steps.length} steps, and decided who does what.
          </div>
        </div>
      );
    case "step": {
      const s = view.steps.find((x) => x.id === f.stepId);
      const n = s ? view.steps.indexOf(s) + 1 : "?";
      if (f.status === "in_progress") {
        return (
          <div className="feed-row step">
            {time}
            <div>
              <div className="feed-step-title">
                Step {n}: {mask.text(s?.title ?? f.stepId)}
              </div>
              {f.doing && <div>{mask.text(f.doing)}</div>}
              {f.coworkerUse && (
                <div className="feed-cw">
                  <ActorTag actor="coworker" /> {mask.text(f.coworkerUse)}
                </div>
              )}
            </div>
          </div>
        );
      }
      return (
        <div className={cx("feed-row", "step-end", f.status)}>
          {time}
          <div>
            <b>{f.status === "done" ? "✓" : f.status} Step {n}</b> {f.result ? mask.text(f.result) : ""}
          </div>
        </div>
      );
    }
    case "text":
      return (
        <div className="feed-row claude">
          {time}
          <div className="bubble claude">
            <Markdown text={f.text} />
          </div>
        </div>
      );
    case "call": {
      const c: CallView | undefined = view.calls[f.callId];
      if (!c) return null;
      if (c.category === "coworker" && isAskTool(c.tool)) {
        return (
          <div className="feed-row">
            {time}
            <CoworkerCard c={c} view={view} now={now} compact />
          </div>
        );
      }
      if (c.category === "coworker") {
        return (
          <div className="feed-row">
            {time}
            <LookupRow c={c} view={view} />
          </div>
        );
      }
      return (
        <div className="feed-row sys">
          {time}
          <div>
            <code>{c.fq}</code> {c.result ? (c.result.ok ? "ok" : "error") : "..."} {fmtSecs(c.result?.durationMs)}
          </div>
        </div>
      );
    }
    case "memory": {
      const m = view.memory.find((x) => x.id === f.id);
      if (!m) return null;
      return (
        <div className="feed-row">
          {time}
          <div className={cx("mem-chip", m.kind)}>
            <b>Learned ({m.kind})</b> {mask.text(m.fact)} <span className="muted small">{m.source === "coworker" ? "from Coworker" : `from ${m.source}`}</span>
          </div>
        </div>
      );
    }
    case "human": {
      const h = view.humans[f.requestId];
      if (!h) return null;
      const relay = h.request.kind === "coworker_relay";
      return (
        <div className="feed-row human">
          {time}
          <div>
            <div>
              {relay ? (
                <>
                  <ActorTag actor="coworker" /> asked for a person, relayed by <ActorTag actor="claude" />
                </>
              ) : (
                <>
                  <ActorTag actor="claude" /> asked you
                </>
              )}
              : <i>{mask.clip(h.request.question, 220)}</i>
            </div>
            <div>
              <ActorTag actor="human" />{" "}
              {h.response ? (
                h.response.answer ? (
                  <>
                    <b>{mask.text(h.response.answer)}</b>
                    {h.response.by === "script" && <span className="muted small"> (scripted)</span>}
                  </>
                ) : (
                  <span className="muted">no answer ({h.response.by})</span>
                )
              ) : view.finished ? (
                <span className="muted">no answer (the run ended)</span>
              ) : (
                <span className="muted">waiting for your answer</span>
              )}
            </div>
          </div>
        </div>
      );
    }
    case "permission": {
      const p = view.permissions[f.requestId];
      if (!p) return null;
      return (
        <div className="feed-row human">
          {time}
          <div>
            Approval for <code>{p.request.tool}</code>:{" "}
            {p.decision ? (
              <>
                <b className={p.decision.decision === "allow" ? "ok" : "bad"}>{p.decision.decision === "allow" ? "approved" : "denied"}</b>
                <span className="muted small"> by {byLabel(p.decision.by)}</span>
              </>
            ) : view.finished ? (
              <span className="muted">not decided (the run ended)</span>
            ) : (
              <span className="muted">waiting for you</span>
            )}
          </div>
        </div>
      );
    }
    case "outcome":
      return (
        <div className="feed-row claude">
          {time}
          <div>
            <ActorTag actor="claude" /> recorded the outcome: <b>{view.outcome?.status}</b>
          </div>
        </div>
      );
    case "finished":
      return (
        <div className={cx("feed-row", "sys", view.finished?.ok ? "ok" : "bad")}>
          {time}
          <div>
            <b>Run {view.finished?.status}</b> after {fmtDuration(view.finished?.durationMs ?? 0)}
            {view.finished?.error && <div className="error small">{mask.text(view.finished.error)}</div>}
          </div>
        </div>
      );
    case "log":
      return (
        <div className={cx("feed-row", "sys", f.level)}>
          {time}
          <div>{mask.text(f.message)}</div>
        </div>
      );
    default:
      return null;
  }
}
