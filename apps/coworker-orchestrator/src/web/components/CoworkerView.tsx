import { useState } from "react";
import { isAskTool, SUSPEND_KIND_LABEL } from "../../shared/coworker";
import { coworkerCalls, coworkerTurns, execStartTs, type CallView, type RunView } from "../../shared/reduce";
import { fmtSecs, useMask } from "../hooks";
import { ActorTag, byLabel, Card, cx, Disclosure, Empty, JsonView, Markdown, Spinner } from "./common";
import { HostNotice, SuspendQuestions, SuspendRaw } from "./Suspend";

const shortId = (id?: string | null) => (id ? (id.length > 10 ? `…${id.slice(-6)}` : id) : "");

/** How the gateway resolved org / sub-org / sandbox / dataview for a call (observed in _meta). */
function Axes({ c }: { c: CallView }) {
  const mask = useMask();
  const axes = c.coworker?.resolvedAxes;
  if (!axes) return null;
  return (
    <div className="axes" title="How Coworker's gateway resolved the context for this turn (_meta gateway/resolved_axes)">
      {Object.entries(axes).map(([k, a]) => (
        <span key={k} className={cx("axis", a.source === "unresolved" && "unresolved")}>
          <b>{k.replace(/_id$|_name$/, "").replace("_", "-")}</b> {a.value ? mask.text(a.label && a.label !== a.value ? a.label : a.value) : "none"}
          <i>{a.source}</i>
        </span>
      ))}
    </div>
  );
}

function callState(c: CallView, now: number, ended: boolean): { label: string; tone: string; working: boolean } {
  if (c.permission?.decision === "deny" || c.result?.denied) return { label: "not sent", tone: "deny", working: false };
  if (!c.result && ended) return { label: "no reply (the run ended)", tone: "deny", working: false };
  if (!c.result) {
    if (c.permission?.requestId && !c.permission.decision) return { label: "waiting for your approval", tone: "wait", working: false };
    const secs = c.progressSec ?? Math.max(0, Math.round((now - Date.parse(execStartTs(c))) / 1000));
    return { label: `working ${secs}s`, tone: "work", working: true };
  }
  if (!c.result.ok) return { label: "error", tone: "deny", working: false };
  const st = c.coworker?.turn.status;
  if (st === "input_required") return { label: "waiting for the end user", tone: "wait", working: false };
  return { label: st ?? "ok", tone: "ok", working: false };
}

export function CoworkerCard({ c, view, now, compact = false, turnNo }: { c: CallView; view: RunView; now: number; compact?: boolean; turnNo?: number }) {
  const mask = useMask();
  const [expanded, setExpanded] = useState(!compact);
  const t = c.coworker;
  const state = callState(c, now, !!view.finished);
  const input = c.input as { message?: string; episode_id?: string };
  const sentMessage = t?.message ?? input.message ?? "";
  const rewritten = t && input.message !== undefined && t.message !== input.message;
  const learned = view.memory.filter((m) => m.evidenceCallId === c.callId);
  const url = t?.turn.coworker_url;
  const suspend = t?.turn.suspend;
  return (
    <article className={cx("cw-card", compact && "compact", `st-${state.tone}`)}>
      <header className="cw-head">
        <ActorTag actor="coworker" />
        <span className="cw-tool">{c.tool}</span>
        <span className={cx("cw-state", state.tone)}>
          {state.working && <Spinner />} {state.label}
        </span>
        {(t?.durationMs ?? c.result?.durationMs) !== undefined && <span className="muted small">{fmtSecs(t?.durationMs ?? c.result?.durationMs)}</span>}
        {t?.turn.episode_id && (
          <span className="chip small" title="Coworker conversation (episode)">
            episode {mask.on ? "<episode-id>" : shortId(t.turn.episode_id)}
            {turnNo ? `, turn ${turnNo}` : ""}
          </span>
        )}
        {t?.mock && <span className="mode-badge mock small">MOCK</span>}
        {url && /^https:\/\//.test(url) && (
          <a className="small" href={url} target="_blank" rel="noreferrer noopener">
            Open in Coworker
          </a>
        )}
      </header>

      <div className="cw-ask">
        <span className="cw-label">
          <ActorTag actor="claude" /> asked {input.episode_id ? "(same conversation)" : "(new conversation)"}
        </span>
        <blockquote>{mask.text(sentMessage)}</blockquote>
        {t?.relayed && (
          <div className="relay-note small">
            <ActorTag actor="human" /> This is your reply to Coworker, sent word for word.
            {rewritten && <> Claude had drafted "{mask.text(input.message ?? "")}"; the app sent your words instead.</>}
          </div>
        )}
        {c.permission?.decision && c.permission.by !== "policy" && (
          <div className="muted small">
            {c.permission.decision === "allow" ? "Approved" : "Denied"} by {byLabel(c.permission.by)}
            {c.permission.note ? `: ${mask.text(c.permission.note)}` : ""}
          </div>
        )}
      </div>

      {t && (
        <div className="cw-reply">
          <span className="cw-label">
            <ActorTag actor="coworker" /> answered
          </span>
          <Axes c={c} />
          {t.notes.length > 0 && (
            <ol className="cw-notes" title="Coworker's own working notes, which arrive in front of its answer">
              {t.notes.map((n, i) => (
                <li key={i}>{mask.text(n)}</li>
              ))}
            </ol>
          )}
          <HostNotice notice={t.notice} />
          {suspend && (
            <div className="suspend">
              <b>{SUSPEND_KIND_LABEL[String(suspend.kind ?? "unknown")] ?? SUSPEND_KIND_LABEL.unknown}</b>
              <span className="muted small"> (suspend.kind {String(suspend.kind ?? "?")}): Claude relays this to a person and may not answer it.</span>
              <SuspendQuestions turn={t.turn} />
              <SuspendRaw suspend={suspend} />
            </div>
          )}
          <div className={cx("cw-answer", !expanded && "clamped")} data-clamp={!expanded ? "" : undefined}>
            <Markdown text={t.answer || (t.artifactSummaries ? "" : (t.turn.response ?? ""))} />
          </div>
          {compact && (
            <button className="btn ghost small" onClick={() => setExpanded((e) => !e)}>
              {expanded ? "Show less" : "Show the full answer"}
            </button>
          )}
          {t.artifactSummaries && (
            <Disclosure label="Coworker's summaries of its artifacts" defaultOpen={!compact}>
              <Markdown text={t.artifactSummaries} />
            </Disclosure>
          )}
          {t.turn.artifacts && t.turn.artifacts.length > 0 && (
            <Disclosure label={`${t.turn.artifacts.length} UI artifact(s) for widget hosts`}>
              <JsonView value={t.turn.artifacts} />
            </Disclosure>
          )}
        </div>
      )}
      {!t && c.result && !c.result.denied && <pre className="json small">{mask.text(c.result.text).slice(0, 1500)}</pre>}
      {(c.result?.denied || c.permission?.decision === "deny") && (
        <div className="muted small">Not sent to Coworker{c.permission?.note ? `: ${mask.text(c.permission.note)}` : "."}</div>
      )}

      {learned.length > 0 && (
        <div className="cw-learned">
          {learned.map((m) => (
            <span key={m.id} className={cx("mem-chip", m.kind)}>
              <b>{m.kind}</b> {mask.text(m.fact)}
            </span>
          ))}
        </div>
      )}
      {!compact && (
        <Disclosure label="Raw call and reply">
          <div className="raw-grid">
            <div>
              <h4>Input (as the model wrote it)</h4>
              <JsonView value={c.input} maxHeight={220} />
            </div>
            <div>
              <h4>structuredContent</h4>
              <JsonView value={c.result?.structured ?? null} maxHeight={220} />
            </div>
            <div>
              <h4>_meta</h4>
              <JsonView value={c.result?.meta ?? null} maxHeight={220} />
            </div>
          </div>
        </Disclosure>
      )}
    </article>
  );
}

/** A quick read-only lookup (core_list_*): one row with a count and the JSON. */
export function LookupRow({ c, view }: { c: CallView; view: RunView }) {
  const title = view.policies.find((p) => p.server === c.server)?.tools.find((t) => t.name === c.tool)?.title ?? c.tool;
  const s = c.result?.structured as Record<string, unknown> | undefined;
  const arr = s && typeof s === "object" ? Object.entries(s).find(([, v]) => Array.isArray(v)) : undefined;
  const label = arr ? arr[0].replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase() : "";
  const summary = !c.result ? (view.finished ? "no reply (the run ended)" : "working...") : !c.result.ok ? "error" : arr ? `${(arr[1] as unknown[]).length} ${label}` : "ok";
  const notice = s && typeof s.notice === "string" ? s.notice : undefined;
  const mask = useMask();
  return (
    <div className="lookup">
      <Disclosure
        label={
          <span className="lookup-label">
            <ActorTag actor="coworker" />
            <span>{title}</span>
            <code className="muted small">{c.tool}</code>
            <span className="lookup-sum">{summary}</span>
            {c.result?.durationMs !== undefined && <span className="muted small">{fmtSecs(c.result.durationMs)}</span>}
            {notice && <span className="lookup-notice small">{mask.text(notice)}</span>}
            {view.request?.coworker === "mock" && <span className="mode-badge mock small">MOCK</span>}
          </span>
        }
      >
        <JsonView value={c.result?.structured ?? c.result?.text ?? null} maxHeight={260} />
      </Disclosure>
    </div>
  );
}

export function CoworkerView({ view, now }: { view: RunView; now: number }) {
  const all = coworkerCalls(view);
  const turns = coworkerTurns(view);
  const lookups = all.filter((c) => !isAskTool(c.tool));
  const episodes = new Map<string, CallView[]>();
  const loose: CallView[] = [];
  for (const c of turns) {
    const ep = c.coworker?.turn.episode_id ?? (c.input as { episode_id?: string }).episode_id;
    if (ep) episodes.set(ep, [...(episodes.get(ep) ?? []), c]);
    else loose.push(c);
  }
  const totalMs = all.reduce((n, c) => n + (c.result?.durationMs ?? 0), 0);
  const policy = view.policies.find((p) => p.server === "coworker");

  return (
    <div className="cw-view">
      <div className="cw-intro">
        <div>
          <h2>What Coworker brought to this run</h2>
          <p className="muted">
            Every exchange between Claude and Adobe CX Coworker: what Claude asked, how Coworker's gateway resolved the org and sandbox, Coworker's working notes, its answer, and what Claude
            learned from it.
          </p>
        </div>
        <div className="stats">
          <div>
            <b>{turns.length}</b>
            <span>Coworker turn{turns.length === 1 ? "" : "s"}</span>
          </div>
          <div>
            <b>{episodes.size}</b>
            <span>conversation{episodes.size === 1 ? "" : "s"}</span>
          </div>
          <div>
            <b>{lookups.length}</b>
            <span>lookup{lookups.length === 1 ? "" : "s"}</span>
          </div>
          <div>
            <b>{fmtSecs(totalMs) || "0 s"}</b>
            <span>time in Coworker</span>
          </div>
        </div>
      </div>

      {!all.length && <Empty>No Coworker calls yet.</Empty>}

      {[...episodes.entries()].map(([ep, calls], i) => (
        <Card key={ep} title={`Conversation ${i + 1}`} right={<span className="muted small">{calls.length} turn(s)</span>} tone="coworker">
          <div className="cw-thread">
            {calls.map((c, j) => (
              <CoworkerCard key={c.callId} c={c} view={view} now={now} turnNo={j + 1} />
            ))}
          </div>
        </Card>
      ))}
      {loose.map((c) => (
        <CoworkerCard key={c.callId} c={c} view={view} now={now} />
      ))}

      {lookups.length > 0 && (
        <Card title="Read-only lookups" right={<span className="muted small">core_list_* tools: org, sandboxes, data views, Workfront</span>}>
          {lookups.map((c) => (
            <LookupRow key={c.callId} c={c} view={view} />
          ))}
        </Card>
      )}

      {policy && (
        <Card title="Coworker tools in this run" right={<span className="muted small">{policy.label}</span>}>
          <table className="policy">
            <tbody>
              {policy.tools.map((t) => (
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
        </Card>
      )}
    </div>
  );
}
