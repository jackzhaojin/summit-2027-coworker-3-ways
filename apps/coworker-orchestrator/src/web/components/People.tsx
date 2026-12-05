import { useState } from "react";
import { splitNotes, SUSPEND_KIND_LABEL } from "../../shared/coworker";
import { pendingHumans, pendingPermissions, type HumanView, type PermissionView, type RunView } from "../../shared/reduce";
import { api } from "../api";
import { useMask } from "../hooks";
import { ActorTag, JsonView, Markdown } from "./common";

/** Everything waiting on a person, pinned above the tabs while the run waits. */
export function PeoplePanel({ runId, view, readOnly = false }: { runId: string; view: RunView; readOnly?: boolean }) {
  return (
    <div className={`people${readOnly ? " read-only" : ""}`}>
      {readOnly && <div className="muted small">This run was started in the terminal: answer there. Shown here read-only.</div>}
      {pendingPermissions(view).map((p) => (
        <Approval key={p.request.requestId} runId={runId} p={p} />
      ))}
      {pendingHumans(view).map((h) => (
        <Question key={h.request.requestId} runId={runId} h={h} />
      ))}
    </div>
  );
}

function Approval({ runId, p }: { runId: string; p: PermissionView }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const mask = useMask();
  const input = p.request.input as { message?: string; episode_id?: string };
  const decide = async (d: "allow" | "deny") => {
    setBusy(true);
    try {
      await api.decide(runId, p.request.requestId, d);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="ask-card">
      <div className="ask-head">
        <ActorTag actor="claude" />
        <span>wants to ask Coworker</span>
        <span className="muted small">{input.episode_id ? "(continuing a conversation)" : "(starts a new Coworker conversation in Adobe)"}</span>
      </div>
      <blockquote className="ask-quote">{mask.text(input.message ?? "")}</blockquote>
      <details className="muted small">
        <summary>Full call</summary>
        <JsonView value={p.request.input} maxHeight={200} />
      </details>
      {error && <div className="error">{error}</div>}
      <div className="ask-actions">
        <button className="btn primary" disabled={busy} onClick={() => void decide("allow")}>
          Approve this call
        </button>
        <button className="btn" disabled={busy} onClick={() => void decide("deny")}>
          Deny
        </button>
      </div>
    </div>
  );
}

function Question({ runId, h }: { runId: string; h: HumanView }) {
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const r = h.request;
  const relay = r.kind === "coworker_relay";
  const { notes, answer: prompt } = relay ? splitNotes(r.question) : { notes: [], answer: r.question };
  const send = async (text: string) => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await api.answer(runId, r.requestId, text.trim());
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  const quick = relay && r.coworkerKind === "plan_approval" ? ["approve", "Do not run it"] : r.options ?? [];
  return (
    <div className={`ask-card ${relay ? "relay" : ""}`}>
      <div className="ask-head">
        {relay ? (
          <>
            <ActorTag actor="coworker" />
            <span>{SUSPEND_KIND_LABEL[r.coworkerKind ?? "unknown"] ?? SUSPEND_KIND_LABEL.unknown}</span>
            <span className="muted small">relayed by Claude, word for word; Claude may not answer for you</span>
          </>
        ) : (
          <>
            <ActorTag actor="claude" />
            <span>has a question for you</span>
          </>
        )}
      </div>
      {notes.length > 0 && <div className="notes muted small">{notes.join(" ")}</div>}
      <div className="ask-quote">
        <Markdown text={prompt} />
      </div>
      {r.context && <div className="muted small">Why: {r.context}</div>}
      {r.coworkerKind === "needs_auth" && <div className="warn small">Open the sign-in link above yourself, then reply "done".</div>}
      {error && <div className="error">{error}</div>}
      {quick.length > 0 && (
        <div className="quick">
          {quick.map((o) => (
            <button key={o} className="btn small" disabled={busy} onClick={() => void send(o)}>
              {o}
            </button>
          ))}
        </div>
      )}
      <form
        className="ask-form"
        onSubmit={(e) => {
          e.preventDefault();
          void send(answer);
        }}
      >
        <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={2} placeholder={relay ? "Your reply goes to Coworker exactly as written" : "Your answer"} autoFocus />
        <button className="btn primary" disabled={busy || !answer.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
