import { useState } from "react";
import { isRecord, splitNotes, suspendQuestions, SUSPEND_KIND_LABEL } from "../../shared/coworker";
import type { CoworkerTurn } from "../../shared/events";
import { pendingHumans, pendingPermissions, type HumanView, type PermissionView, type RunView } from "../../shared/reduce";
import { api } from "../api";
import { useMask } from "../hooks";
import { ActorTag, Disclosure, JsonView, Markdown } from "./common";
import { HostNotice, QuestionForm, SuspendQuestions } from "./Suspend";

/**
 * One-click replies on a Coworker relay card, written by the app. Live, a plain approval runs a
 * plan and any other words make Coworker revise it (2026-12-05). Other kinds get none until their
 * replies have been seen live.
 */
export const RELAY_QUICK: Partial<Record<string, string[]>> = {
  plan_approval: ["Approve.", "No, do not run it."],
};

/** Everything waiting on a person, pinned above the tabs while the run waits. */
export function PeoplePanel({ runId, view, readOnly = false }: { runId: string; view: RunView; readOnly?: boolean }) {
  return (
    <div className={`people${readOnly ? " read-only" : ""}`}>
      {readOnly && <div className="muted small">This run was started in the terminal: answer there. Shown here read-only.</div>}
      {pendingPermissions(view).map((p) => (
        <Approval key={p.request.requestId} runId={runId} p={p} />
      ))}
      {pendingHumans(view).map((h) => (
        <Question key={h.request.requestId} runId={runId} h={h} turn={h.request.callId ? view.calls[h.request.callId]?.coworker?.turn : undefined} readOnly={readOnly} />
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

function Question({ runId, h, turn, readOnly = false }: { runId: string; h: HumanView; turn?: CoworkerTurn; readOnly?: boolean }) {
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const mask = useMask();
  const r = h.request;
  const relay = r.kind === "coworker_relay";
  const { notes, answer: prompt } = relay ? splitNotes(r.question) : { notes: [], answer: r.question };
  // Live, a user_question's questions arrive only in suspend.questions: answer them in a form.
  const questions = relay ? suspendQuestions(turn?.suspend) : [];
  const qContext = questions.length && isRecord(turn?.suspend) && typeof turn.suspend.context === "string" ? turn.suspend.context : "";
  // A question form for user_question; for any other kind, Coworker's own text comes first.
  const asForm = questions.length > 0 && r.coworkerKind === "user_question";
  const full = relay && turn?.response ? splitNotes(turn.response) : undefined;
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
  // On a relay the reply is the person's own: only the app's fixed replies, never options the agent wrote.
  const quick = relay ? (RELAY_QUICK[r.coworkerKind ?? ""] ?? []) : (r.options ?? []);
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
      {notes.length > 0 && <div className="notes muted small">{mask.text(notes.join(" "))}</div>}
      {!asForm && (
        <div className="ask-quote">
          <Markdown text={prompt} />
        </div>
      )}
      {r.context && <div className="muted small">Why: {mask.text(r.context)}</div>}
      {full && (
        <Disclosure label="Coworker's full message, as it arrived" className="small">
          <HostNotice notice={full.notice} />
          {full.notes.length > 0 && <div className="notes muted small">{mask.text(full.notes.join(" "))}</div>}
          <Markdown text={full.answer} />
        </Disclosure>
      )}
      {r.coworkerKind === "needs_auth" && <div className="warn small">Open the sign-in link above yourself, then reply "done".</div>}
      {relay && r.coworkerKind === "plan_approval" && !readOnly && (
        <div className="muted small">A plain "Approve." runs the plan. Anything else you write reads as a change to the plan, and Coworker sends a revised one.</div>
      )}
      {error && <div className="error">{error}</div>}
      {asForm && qContext && (
        <div className="ask-quote">
          <Markdown text={qContext} />
        </div>
      )}
      {asForm && readOnly && turn && <SuspendQuestions turn={{ suspend: turn.suspend ? { ...turn.suspend, context: undefined } : null }} />}
      {asForm && !readOnly && <QuestionForm questions={questions} busy={busy} onSend={(t) => void send(t)} />}
      {quick.length > 0 && (
        <div className="quick">
          {quick.map((o) => (
            <button key={o} className="btn small" disabled={busy} onClick={() => void send(o)}>
              {o}
            </button>
          ))}
        </div>
      )}
      {readOnly ? null : asForm ? (
        <Disclosure label="Or reply in your own words" className="small">
          <FreeReply relay={relay} busy={busy} value={answer} onChange={setAnswer} onSend={(t) => void send(t)} />
        </Disclosure>
      ) : (
        <FreeReply relay={relay} busy={busy} value={answer} onChange={setAnswer} onSend={(t) => void send(t)} autoFocus />
      )}
    </div>
  );
}

function FreeReply({ relay, busy, value, onChange, onSend, autoFocus }: { relay: boolean; busy: boolean; value: string; onChange: (v: string) => void; onSend: (t: string) => void; autoFocus?: boolean }) {
  return (
    <form
      className="ask-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSend(value);
      }}
    >
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={2} placeholder={relay ? "Your reply goes to Coworker exactly as written" : "Your answer"} autoFocus={autoFocus} />
      <button className="btn primary" disabled={busy || !value.trim()}>
        Send
      </button>
    </form>
  );
}
