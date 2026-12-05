import { useMemo } from "react";
import type { RunView } from "../../shared/reduce";
import { runReport } from "../../shared/report";
import { api } from "../api";
import { useMask } from "../hooks";
import { Card, CopyButton, Markdown } from "./common";

/** The run as a markdown report: what to post back to the ticket that triggered it. */
export function ReportView({ view, runId }: { view: RunView; runId: string }) {
  const mask = useMask();
  const md = useMemo(() => mask.text(runReport(view)), [view, mask]);
  return (
    <Card
      title="Run report"
      right={
        <div className="row-actions">
          <CopyButton text={md} label="Copy markdown" />
          <a className="btn ghost small" href={api.reportUrl(runId, mask.on)} target="_blank" rel="noreferrer">
            Open .md
          </a>
          <a className="btn ghost small" href={api.exportUrl(runId, mask.on)}>
            Download events (.jsonl)
          </a>
        </div>
      }
    >
      <p className="muted small">
        Everything below is built from the run's events. {mask.on ? "Ids are masked, as on screen." : "Ids are not masked."} This is what would be posted back to the ticket that triggered the run.
      </p>
      <div className="report">
        <Markdown text={md} />
      </div>
    </Card>
  );
}
