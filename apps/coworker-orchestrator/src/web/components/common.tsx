import { useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Actor, RunStatus } from "../../shared/events";
import { useMask } from "../hooks";

export function cx(...c: Array<string | false | null | undefined>): string {
  return c.filter(Boolean).join(" ");
}

export const ACTOR_LABEL: Record<Actor, string> = { claude: "Claude", coworker: "Coworker", human: "You" };

export function ActorDot({ actor, size = 10 }: { actor: Actor; size?: number }) {
  return <span className={`actor-dot ${actor}`} style={{ width: size, height: size }} aria-hidden />;
}

export function ActorTag({ actor }: { actor: Actor }) {
  return (
    <span className={`actor-tag ${actor}`}>
      <ActorDot actor={actor} size={8} />
      {ACTOR_LABEL[actor]}
    </span>
  );
}

const STATUS_LABEL: Record<RunStatus, string> = {
  starting: "Starting",
  running: "Running",
  waiting: "Waiting for you",
  completed: "Completed",
  failed: "Failed",
  stopped: "Stopped",
  interrupted: "Interrupted",
};

export function StatusPill({ status, fixture }: { status: RunStatus; fixture?: boolean }) {
  return (
    <span className={cx("pill", `st-${status}`)}>
      {(status === "running" || status === "starting") && <span className="pulse" />}
      {STATUS_LABEL[status]}
      {fixture && " (recorded)"}
    </span>
  );
}

export function ModeBadge({ mode, replay }: { mode?: "mock" | "live"; replay?: boolean }) {
  return (
    <>
      {replay && (
        <span className="mode-badge replay" title="Replaying a recorded run: nothing is called">
          REPLAY
        </span>
      )}
      {mode && (
        <span className={`mode-badge ${mode}`} title={mode === "mock" ? "Coworker answers are made up by the local mock" : "Adobe's live CX Coworker MCP server"}>
          {mode === "mock" ? "MOCK COWORKER" : "LIVE COWORKER"}
        </span>
      )}
    </>
  );
}

/** Who answered or decided, in words. */
export function byLabel(by: string | undefined): string {
  if (by === "human" || by === "dashboard" || by === "cli") return "you";
  if (by === "script") return "a script (CLI)";
  if (by === "relay-rule") return "the relay rule";
  if (by === "policy") return "the run's policy";
  return by ?? "?";
}

export function Markdown({ text, className }: { text: string; className?: string }) {
  const mask = useMask();
  return (
    <div className={cx("md", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{ a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a> }}
      >
        {mask.text(text)}
      </ReactMarkdown>
    </div>
  );
}

export function JsonView({ value, maxHeight = 360 }: { value: unknown; maxHeight?: number }) {
  const mask = useMask();
  const text = typeof value === "string" ? value : JSON.stringify(mask.value(value), null, 2);
  return (
    <pre className="json" style={{ maxHeight }}>
      {typeof value === "string" ? mask.text(text) : text}
    </pre>
  );
}

export function Disclosure({ label, children, defaultOpen = false, className }: { label: ReactNode; children: ReactNode; defaultOpen?: boolean; className?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={cx("disclosure", open && "open", className)}>
      <button className="disclosure-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="chev">{open ? "▾" : "▸"}</span>
        {label}
      </button>
      {open && <div className="disclosure-body">{children}</div>}
    </div>
  );
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="btn ghost small"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}

export function Card({ title, right, children, className, tone }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; tone?: Actor | "warn" }) {
  return (
    <section className={cx("card", tone && `tone-${tone}`, className)}>
      {(title || right) && (
        <header className="card-head">
          <h3>{title}</h3>
          {right && <div className="card-right">{right}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Spinner() {
  return <span className="spinner" aria-label="working" />;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
