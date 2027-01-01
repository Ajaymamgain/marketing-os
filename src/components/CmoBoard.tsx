import { useState } from "react";
import { ChevronRight, ArrowUpRight } from "lucide-react";
import { diagnostic } from "./cmoSnapshot";
import "./cmo-board.css";

type Arm = {
  score: number;
  passed: string[];
  missing: number;
  rejected: number;
};
type Result = {
  before: Arm;
  after: Arm;
  dimensions: {
    name: string;
    criteria: { name: string; id: string; weight: number }[];
  }[];
};
type Row = {
  task: string;
  domain: string;
  stage: string;
  channel: string;
  files: number;
  total: number;
  result: Result | null;
};
const rows: Row[] = diagnostic.rows;
const complete = rows.flatMap((r) => (r.result ? [r.result] : []));
const mean = (key: "before" | "after") =>
  complete.reduce((sum, r) => sum + r[key].score, 0) / complete.length;
const pct = (v: number) =>
  Number.isFinite(v) ? (v * 100).toFixed(1) + "%" : "—";
const delta = (v: number) =>
  Number.isFinite(v) ? (v > 0 ? "+" : "") + (v * 100).toFixed(1) + " pp" : "—";
const diff = (r: Result) => r.after.score - r.before.score;
const direction = (r: Result) =>
  diff(r) > 0 ? "Improved" : diff(r) < 0 ? "Declined" : "Unchanged";
const source =
  "https://github.com/Noumena-Marketing-AI/CMO-Bench/tree/" +
  diagnostic.revision +
  "/cmo-bench";
function Score({ arm }: { arm: Arm }) {
  return (
    <span className="cm-score">
      {pct(arm.score)}
      <i>
        <b style={{ width: pct(arm.score) }} />
      </i>
    </span>
  );
}
function CaseRow({ row: r }: { row: Row }) {
  const x = r.result;
  return (
    <details className="cm-case">
      <summary className="cm-grid">
        <span className="cm-title">
          <ChevronRight size={15} />
          <span>
            {r.task.slice(4, 6)} · {r.task.slice(7).replaceAll("-", " ")}
            <small>
              {r.channel} · {r.stage}
            </small>
          </span>
        </span>
        <span className="cm-domain">{r.domain}</span>
        {x ? (
          <>
            <Score arm={x.before} />
            <Score arm={x.after} />
            <strong data-change={direction(x)}>{delta(diff(x))}</strong>
          </>
        ) : (
          <span style={{ gridColumn: "span 3" }}>Awaiting a verified pair</span>
        )}
      </summary>
      <div className="cm-info">
        <p>
          {r.domain} · {r.files} source files · {r.total} criteria ·{" "}
          <a
            href={source + "/tasks/" + r.task}
            target="_blank"
            rel="noreferrer"
          >
            Brief and rubric ↗
          </a>
        </p>
        {x && (
          <>
            <p>
              Passed {x.before.passed.length} → {x.after.passed.length}{" "}
              criteria. Unsupported passes rejected by the verifier{" "}
              {x.before.rejected} → {x.after.rejected}. Missing verdicts{" "}
              {x.before.missing} → {x.after.missing}.
            </p>
            {x.dimensions.map((d) => (
              <section key={d.name}>
                <h4>{d.name}</h4>
                {d.criteria.map((c) => {
                  const a = x.before.passed.includes(c.id),
                    b = x.after.passed.includes(c.id);
                  return (
                    <div key={c.id} className="cm-check">
                      <strong
                        data-change={
                          a === b ? "Unchanged" : b ? "Improved" : "Declined"
                        }
                      >
                        {a ? (b ? "Kept" : "Lost") : b ? "Gained" : "Missed"}
                      </strong>
                      <span>
                        {c.name} <small> · Weight {c.weight}</small>
                      </span>
                    </div>
                  );
                })}
              </section>
            ))}
          </>
        )}
      </div>
    </details>
  );
}
export function CmoBoard() {
  const [stage, setStage] = useState("All stages"),
    [filter, setFilter] = useState("All results"),
    [sort, setSort] = useState("Case order");
  const change = mean("after") - mean("before");
  const visible = rows.filter(
    (r) =>
      (stage === "All stages" || r.stage === stage) &&
      (filter === "All results" ||
        (r.result && direction(r.result) === filter)),
  );
  if (sort !== "Case order")
    visible.sort((a, b) =>
      a.result && b.result
        ? (diff(b.result) - diff(a.result)) * (sort === "Largest gain" ? 1 : -1)
        : Number(!!b.result) - Number(!!a.result),
    );
  return (
    <section className="cm-board" aria-label="CMO-Bench comparison">
      <header>
        <div>
          <h3>Pi marketing evaluation</h3>
          <p>
            Baseline vs. candidate skill · {complete.length} of {rows.length}{" "}
            paired cases
          </p>
        </div>
        <a
          href="https://marketinglastexam.ai/#leaderboard"
          target="_blank"
          rel="noreferrer"
        >
          Public leaderboard <ArrowUpRight size={14} />
        </a>
      </header>
      <div className="cm-kpis">
        {[
          ["Before", pct(mean("before"))],
          ["After", pct(mean("after"))],
          ["Change", delta(change)],
          [
            "Criteria passed",
            (["before", "after"] as const)
              .map((k) => complete.reduce((s, r) => s + r[k].passed.length, 0))
              .join(" → "),
          ],
        ].map(([k, v]) => (
          <div key={k}>
            {k}
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <p>
        All paired cases ·{" "}
        {["Improved", "Unchanged", "Declined"]
          .map(
            (k) =>
              complete.filter((r) => direction(r) === k).length +
              " " +
              k.toLowerCase(),
          )
          .join("  /  ")}
      </p>
      <aside className="cm-outcome">
        <strong>Offline evaluation · Candidate inactive</strong>
        <p>
          {change < 0
            ? "The candidate scored below baseline overall. Review the largest losses before changing Pi’s guidance."
            : "Review individual cases before changing Pi’s guidance."}{" "}
          These runs used public briefs and had no access to campaign tools.
        </p>
      </aside>
      <details className="cm-method">
        <summary>How Pi was evaluated</summary>
        <p>
          Both versions of Pi ({diagnostic.model}) received the same brief and
          ranked excerpts from each file in a 124-file local index. Only the
          second version received additional guidance on evidence, audience,
          trade-offs, budget and holdouts. The judge graded English
          deliverables. The tests used text extraction and OCR, so visual
          details can be missed.
        </p>
        <p>
          Both versions used shorter report fields for cases 14, 16 and 17 and
          shorter judge responses for cases 07, 14, 16 and 17 after output
          limits interrupted those runs.
        </p>
        <p>
          A local {diagnostic.judge} judge used the published rubrics. Each
          score is the share of criterion weight passed. Cases count equally in
          the overall mean. Changes are percentage points (pp). Filters affect
          only the matrix. A single run can vary. This offline evaluation is
          separate from the official leaderboard and live campaign results.
        </p>
        <p>
          Adapted from{" "}
          <a href={source} target="_blank" rel="noreferrer">
            CMO-Bench · {diagnostic.revision.slice(0, 7)}
          </a>{" "}
          by Noumena AI and contributors under{" "}
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank"
            rel="noreferrer"
          >
            CC BY 4.0
          </a>
          .
        </p>
      </details>
      <div className="cm-tools">
        <h4>Case matrix · {visible.length}</h4>
        <select
          aria-label="Stage"
          value={stage}
          onChange={(e) => setStage(e.target.value)}
        >
          {["All stages", ...new Set(rows.map((r) => r.stage))].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select
          aria-label="Result"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          {["All results", "Improved", "Unchanged", "Declined"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <select
          aria-label="Sort cases"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          {["Case order", "Largest gain", "Largest loss"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <div className="cm-grid cm-head">
        <span>Case</span>
        <span className="cm-domain">Discipline</span>
        <span>Before</span>
        <span>After</span>
        <span>Change</span>
      </div>
      {visible.map((r) => (
        <CaseRow key={r.task} row={r} />
      ))}
      {!visible.length && (
        <p>
          No cases match.{" "}
          <button
            onClick={() => {
              setStage("All stages");
              setFilter("All results");
            }}
          >
            Reset filters
          </button>
        </p>
      )}
    </section>
  );
}
