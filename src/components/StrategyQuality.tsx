import React from "react";
import { CheckCircle2, CircleDashed } from "lucide-react";
import { buildWorkspaceHref } from "../demo/demoMode";
import { strategyChecks, studyChecks, type Evidence } from "./qualityChecks";
import type { PlaybookLiftStudy } from "../services/api";
import "./strategy-quality.css";

export function StrategyQuality(
  props: { evidence: Evidence } | { study: PlaybookLiftStudy },
) {
  const lift = "study" in props;
  const rows = lift ? studyChecks(props.study) : strategyChecks(props.evidence);
  const pending = rows.filter((c) => !c.verified).length;
  return (
    <details className="sq-review">
      <summary>
        {lift ? "Measurement review" : "Strategy quality"}{" "}
        <span>{pending ? pending + " to review" : "Checks complete"}</span>
      </summary>
      {rows.map((r) => (
        <div className="sq-item" key={r.label}>
          {r.verified ? (
            <CheckCircle2 aria-label="Checked" size={16} color="#047857" />
          ) : (
            <CircleDashed aria-label="Review" size={16} color="#a65a0a" />
          )}
          <div>
            <b>{r.label}</b>
            <div>{r.detail}</div>
          </div>
        </div>
      ))}
      {!lift && (
        <a
          href={buildWorkspaceHref({ hash: "lift" })}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open Playbook Lift in a new tab ↗
        </a>
      )}
      <small>
        Dual Motion checks adapted from{" "}
        <a
          href="https://github.com/Noumena-Marketing-AI/CMO-Bench/tree/78793cf44067ef9f223eac21c28006ee53eca3f6"
          target="_blank"
          rel="noreferrer"
        >
          CMO-Bench
        </a>{" "}
        by Noumena AI and contributors ·{" "}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noreferrer"
        >
          CC BY 4.0
        </a>
        . These checks do not predict revenue or provide an official benchmark
        score.
      </small>
    </details>
  );
}
