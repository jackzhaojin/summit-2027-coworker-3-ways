import { useState } from "react";
import { composeReply, isRecord, suspendQuestions, type SuspendQuestion } from "../../shared/coworker";
import type { CoworkerTurn } from "../../shared/events";
import { useMask } from "../hooks";
import { cx, Disclosure, JsonView, Markdown } from "./common";

/** The line Coworker writes for the calling agent at the top of a suspended turn, shown as such. */
export function HostNotice({ notice }: { notice?: string }) {
  const mask = useMask();
  if (!notice) return null;
  return (
    <div className="host-notice small" title="Coworker addresses this line to the AI that called it, not to the person">
      <b>To the calling agent:</b> {mask.text(notice)}
    </div>
  );
}

/** Coworker's questions (suspend.context and suspend.questions), read-only, as Coworker wrote them. */
export function SuspendQuestions({ turn }: { turn: Pick<CoworkerTurn, "suspend"> }) {
  const mask = useMask();
  const qs = suspendQuestions(turn.suspend);
  if (!qs.length) return null;
  const context = isRecord(turn.suspend) && typeof turn.suspend.context === "string" ? turn.suspend.context : "";
  return (
    <div className="suspend-qs">
      {context && <Markdown text={context} />}
      <ol>
        {qs.map((q, i) => (
          <li key={q.id ?? i}>
            {q.header && <b>{mask.text(q.header)}: </b>}
            {mask.text(q.question)}
            {!q.required && <span className="chip small">optional</span>}
            {q.options && q.options.length > 0 && (
              <div className="muted small">
                Options{q.multiSelect ? " (one or more)" : ""}: {q.options.map((o) => mask.text(o.description ? `${o.label} (${o.description})` : o.label)).join("; ")}
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Other suspend fields (plan file, tool call ids, invented kinds), for the curious. */
export function SuspendRaw({ suspend }: { suspend?: Record<string, unknown> | null }) {
  if (!suspend) return null;
  return (
    <Disclosure label={`suspend payload (${Object.keys(suspend).join(", ")})`}>
      <JsonView value={suspend} maxHeight={240} />
    </Disclosure>
  );
}

/**
 * A form for Coworker's questions. The reply is composed from the answers ("Header: answer"
 * lines) and shown before it is sent: that exact text goes to Coworker.
 */
export function QuestionForm({ questions, busy, onSend }: { questions: SuspendQuestion[]; busy: boolean; onSend: (text: string) => void }) {
  const mask = useMask();
  const [picked, setPicked] = useState<string[][]>(() => questions.map(() => []));
  const [texts, setTexts] = useState<string[]>(() => questions.map(() => ""));
  const pick = (i: number, q: SuspendQuestion, o: string) =>
    setPicked((all) =>
      all.map((cur, j) => (j !== i ? cur : cur.includes(o) ? cur.filter((c) => c !== o) : q.multiSelect ? [...cur, o] : [o])),
    );
  const answers = questions.map((_, i) => [...picked[i]!, texts[i]!.trim()].filter(Boolean).join(", "));
  const missing = questions.some((q, i) => q.required && !answers[i]);
  const reply = composeReply(questions, answers);
  return (
    <form
      className="q-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!missing && reply) onSend(reply);
      }}
    >
      {questions.map((q, i) => (
        <div key={q.id ?? i} className="q-field">
          <span className="q-label">
            {q.header && <b>{mask.text(q.header)}</b>} {mask.text(q.question)}
            {!q.required && <span className="chip small">optional</span>}
          </span>
          {q.options && q.options.length > 0 && (
            <span className="quick">
              {q.options.map((o) => (
                <button
                  type="button"
                  key={o.label}
                  className={cx("btn small", picked[i]!.includes(o.label) && "on")}
                  aria-pressed={picked[i]!.includes(o.label)}
                  title={o.description}
                  disabled={busy}
                  onClick={() => pick(i, q, o.label)}
                >
                  {mask.text(o.label)}
                </button>
              ))}
            </span>
          )}
          <textarea
            value={texts[i]}
            rows={1}
            onChange={(e) => setTexts((all) => all.map((x, j) => (j === i ? e.target.value : x)))}
            placeholder={q.options?.length ? "Or in your own words" : q.required ? "Your answer" : "Optional"}
            aria-label={q.header ?? q.question}
          />
        </div>
      ))}
      <div className="q-preview">
        <span className="muted small">Sent to Coworker word for word:</span>
        <pre>{reply || " "}</pre>
      </div>
      <button className="btn primary" disabled={busy || missing || !reply}>
        Send to Coworker
      </button>
    </form>
  );
}
