import WorkspaceBenchmark from "./WorkspaceBenchmark";
import {isDemoMode} from "../demo/demoMode";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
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
  general: Arm;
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
function CaseRow({ row: r, expanded }: { row: Row; expanded: boolean }) {
  const x = r.result;
  return (
    <details className="cm-case" open={expanded}>
      <summary className="cm-grid">
        <span className="cm-title">
          <ChevronRight size={15} />
          <span>
            {r.task.slice(4, 6)} · {title(r)}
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
              General skill score {pct(x.general.score)}. Baseline → specialist
              passed {x.before.passed.length} → {x.after.passed.length}{" "}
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
const title = (r: Row) =>
  r.task
    .slice(7)
    .replaceAll("-", " ")
    .replace(/^(.)|\b(b2b|otc)\b/gi, (c) => c.toUpperCase());
const results = ["Improved", "Unchanged", "Declined"];
const views = ["Workspace", "Overview", "Skills", "Breakdown", "Case matrix"] as const;
type Group = "domain" | "channel" | "stage";
type View = (typeof views)[number];
const sorted = rows
  .filter((r) => r.result)
  .sort((a, b) => diff(a.result!) - diff(b.result!));
function exportCases(cases: Row[]) {
  const data = [
    [
      "Case",
      "Discipline",
      "Stage",
      "Channel",
      "Files",
      "Criteria",
      "Baseline %",
      "General %",
      "Specialist %",
      "Change (pp)",
      "Passed before",
      "Passed after",
    ],
    ...cases
      .filter((r) => r.result)
      .map((r) => [
        title(r),
        r.domain,
        r.stage,
        r.channel,
        r.files,
        r.total,
        ...[
          r.result!.before.score,
          r.result!.general.score,
          r.result!.after.score,
          diff(r.result!),
        ].map((v) => (v * 100).toFixed(2)),
        r.result!.before.passed.length,
        r.result!.after.passed.length,
      ]),
  ];
  const blob = new Blob(
    [
      data
        .map((line) =>
          line
            .map((v) => '"' + String(v).replaceAll('"', '""') + '"')
            .join(","),
        )
        .join("\r\n"),
    ],
    { type: "text/csv;charset=utf-8" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "pi-cmo-bench.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const activeSkills = diagnostic.skills.filter(
  (s) => s.active && !diagnostic.preview,
);
const skillNames: Record<string, string> = {
  "market-strategy": "Market positioning",
  "media-planning": "Budget allocation",
  "creator-partnerships": "Creator selection",
  "content-creation": "Campaign copy",
  "media-operations": "Spend and pacing",
  "measurement-review": "Incrementality analysis",
};
function SkillReview({ inspect }: { inspect: (domain: string) => void }) {
  return (
    <section className="cm-specialists">
      <h4>Skill decisions</h4>
      <p>
        Pi uses a specialist only when its average beats the baseline for its
        discipline. Each case counts equally. Select a row to review its cases.
      </p>
      <div className="cm-skill-head">
        <span>Discipline</span>
        <span>Baseline</span>
        <span>General</span>
        <span>Specialist</span>
        <span>Change</span>
        <span>Pi uses</span>
      </div>
      {diagnostic.skills.map((s) => {
        const ready = s.completed === s.count;
        const average = (sum: number) =>
          ready ? pct(sum / s.count / 1e6) : "—";
        const change = (s.after - s.before) / s.count / 1e6;
        const active = s.active && !diagnostic.preview;
        return (
          <button key={s.key} onClick={() => inspect(s.domain)}>
            <span>
              {s.domain}
              <small>
                {skillNames[s.key]} · {s.count}{" "}
                {s.count === 1 ? "case" : "cases"}
              </small>
            </span>
            <span data-label="Baseline">{average(s.before)}</span>
            <span data-label="General">{average(s.general)}</span>
            <span data-label="Specialist">{average(s.after)}</span>
            <strong
              data-label="Change"
              data-change={
                !ready || !change
                  ? "Unchanged"
                  : change > 0
                    ? "Improved"
                    : "Declined"
              }
            >
              {ready ? delta(change) : "—"}
            </strong>
            <span className="cm-used" data-active={active}>
              {diagnostic.preview
                ? "Preview"
                : active
                  ? "Specialist"
                  : "Baseline"}{" "}
              <ChevronRight size={14} />
            </span>
          </button>
        );
      })}
      <p>
        General is the earlier single marketing skill. Change compares the
        specialist with baseline. These small case counts give an initial
        signal, not a forecast of campaign performance.
      </p>
    </section>
  );
}

function Overview({
  onResult,
  onCase,
}: {
  onResult: (value: string) => void;
  onCase: (r: Row) => void;
}) {
  const counts = results.map(
    (label) => complete.filter((r) => direction(r) === label).length,
  );
  const changes = complete.flatMap((r) =>
    r.dimensions.flatMap((d) =>
      d.criteria.map((c) =>
        r.before.passed.includes(c.id)
          ? r.after.passed.includes(c.id)
            ? "Kept"
            : "Lost"
          : r.after.passed.includes(c.id)
            ? "Gained"
            : "Missed",
      ),
    ),
  );
  return (
    <>
      <div className="cm-pair">
        <article>
          <h4>Case outcomes</h4>
          <p>Choose an outcome to inspect the cases.</p>
          <div className="cm-strip" aria-hidden="true">
            {results.map((label, i) => (
              <i key={label} data-kind={label} style={{ flex: counts[i] }} />
            ))}
          </div>
          <div className="cm-outcomes">
            {results.map((label, i) => (
              <button
                key={label}
                disabled={!counts[i]}
                onClick={() => onResult(label)}
              >
                <strong data-change={label}>{counts[i]}</strong>
                {label} <ChevronRight size={13} />
              </button>
            ))}
          </div>
        </article>
        <article>
          <h4>Criteria across both runs</h4>
          <p>Each criterion counts once, regardless of weight.</p>
          <div className="cm-criteria">
            {["Kept", "Gained", "Lost", "Missed"].map((label) => {
              const count = changes.filter((k) => label === k).length;
              return (
                <div key={label}>
                  <span>{label}</span>
                  <i>
                    <b
                      data-kind={label}
                      style={{ width: pct(count / changes.length) }}
                    />
                  </i>
                  <strong>{count}</strong>
                </div>
              );
            })}
          </div>
        </article>
      </div>
      <div className="cm-movers">
        <h4>Largest changes</h4>
        <p>
          Change in weighted score, in percentage points. Select a case for its
          rubric.
        </p>
        {[
          ...sorted.filter((r) => diff(r.result!) < 0).slice(0, 3),
          ...sorted.filter((r) => diff(r.result!) > 0).slice(-3),
        ].map((r) => {
          const d = diff(r.result!);
          return (
            <button key={r.task} onClick={() => onCase(r)}>
              <span>{title(r)}</span>
              <i>
                <b
                  data-kind={direction(r.result!)}
                  style={{
                    left: pct(0.5 + Math.min(0, d) / 2),
                    width: pct(Math.abs(d) / 2),
                  }}
                />
              </i>
              <strong data-change={direction(r.result!)}>{delta(d)}</strong>
              <ChevronRight size={15} />
            </button>
          );
        })}
      </div>
    </>
  );
}
function Breakdown({
  group,
  setGroup,
  inspect,
}: {
  group: Group;
  setGroup: (g: Group) => void;
  inspect: (value: string) => void;
}) {
  const groups = [...new Set(sorted.map((r) => r[group]))]
    .map((label) => {
      const cases = sorted.filter((r) => r[group] === label);
      const average = (arm: "before" | "after") =>
        cases.reduce((n, r) => n + r.result![arm].score, 0) / cases.length;
      return {
        label,
        n: cases.length,
        a: average("before"),
        b: average("after"),
      };
    })
    .sort((a, b) => b.b - a.b);
  return (
    <div className="cm-break">
      <div className="cm-tools">
        <h4>Average case scores</h4>
        <select
          aria-label="Group by"
          value={group}
          onChange={(e) => setGroup(e.target.value as Group)}
        >
          <option value="domain">Discipline</option>
          <option value="stage">Campaign stage</option>
          <option value="channel">Channel</option>
        </select>
      </div>
      <p>Each case counts equally. Select a group to see its cases.</p>
      <div className="cm-legend">
        <span>Baseline</span>
        <span>Specialist</span>
      </div>
      {groups.map(({ label, n, a, b }) => (
        <button key={label} onClick={() => inspect(label)}>
          <span>
            {label}
            <small>
              {n} {n === 1 ? "case" : "cases"}
            </small>
          </span>
          <span className="cm-bars">
            <span>
              <i>
                <b style={{ width: pct(a) }} />
              </i>
              {pct(a)}
            </span>
            <span>
              <i>
                <b style={{ width: pct(b) }} />
              </i>
              {pct(b)}
            </span>
          </span>
          <strong
            data-change={a > b ? "Declined" : a < b ? "Improved" : "Unchanged"}
          >
            {delta(b - a)}
          </strong>
          <ChevronRight size={15} />
        </button>
      ))}
    </div>
  );
}

export function CmoBoard() {
  const [view, setView] = useState<View>(()=>isDemoMode()?"Overview":"Workspace");
  const [group, setGroup] = useState<Group>("domain");
  const [focus, setFocus] = useState("");
  const [focusCase, setFocusCase] = useState<Row | null>(null);
  function inspect(result = "All results", label = "", r: Row | null = null) {
    setFilter(result);
    setStage("All stages");
    setSort("Case order");
    setFocus(label);
    setFocusCase(r);
    setView("Case matrix");
  }

  const [stage, setStage] = useState("All stages"),
    [filter, setFilter] = useState("All results"),
    [sort, setSort] = useState("Case order");
  const change = mean("after") - mean("before");
  const visible = rows.filter(
    (r) =>
      (!focus || r[group] === focus) &&
      (!focusCase || r === focusCase) &&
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
          <h3>{view==="Workspace"?"Marketing benchmarks":"CMO-Bench"}</h3>
          <p>
            {view==="Workspace"?"Automatic reporting · Advisory only":`Offline Pi evaluation · ${complete.length} of ${rows.length} paired cases`}
          </p>
        </div>
        {view!=="Workspace" && <button className="cm-enabled" onClick={() => setView("Skills")}>
          {diagnostic.preview
            ? "Evaluation preview"
            : activeSkills.length +
              " of " +
              diagnostic.skills.length +
              " specialists active"}{" "}
          <ChevronRight size={15} />
        </button>}
      </header>
      {view !== "Workspace" && <div className="cm-kpis">
        {[
          ["Baseline", pct(mean("before"))],
          [
            "General",
            pct(
              complete.reduce((n, r) => n + r.general.score, 0) /
                complete.length,
            ),
          ],
          ["Specialist", pct(mean("after"))],
          ["vs. baseline", delta(change)],
          [
            "Passed · baseline → specialist",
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
      </div>}
      <nav aria-label="Benchmark views" className="cm-views">
        {views.filter(v=>v!=="Workspace"||!isDemoMode()).map((v) => (
          <button
            key={v}
            aria-pressed={view === v}
            onClick={() => (v === "Case matrix" ? inspect() : setView(v))}
          >
            {v==="Overview"&&!isDemoMode()?"CMO-Bench":v}
          </button>
        ))}
        {view!=="Workspace" && <button
          onClick={() => exportCases(view === "Case matrix" ? visible : rows)}
          disabled={view === "Case matrix" && !visible.length}
        >
          Export CSV
        </button>}
      </nav>
      {view === "Workspace" ? <WorkspaceBenchmark/> : view === "Overview" ? (
        <Overview
          onResult={(v) => inspect(v)}
          onCase={(r) => inspect("All results", "", r)}
        />
      ) : view === "Skills" ? (
        <SkillReview
          inspect={(label) => {
            setGroup("domain");
            inspect("All results", label);
          }}
        />
      ) : view === "Breakdown" ? (
        <Breakdown
          group={group}
          setGroup={setGroup}
          inspect={(label) => inspect("All results", label)}
        />
      ) : (
        <>
          {(focus ||
            focusCase ||
            stage !== "All stages" ||
            filter !== "All results") && (
            <div className="cm-tools">
              <h4>{focusCase ? title(focusCase) : focus || filter}</h4>
              <button onClick={() => inspect()}>Show all cases</button>
            </div>
          )}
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
            <span>Baseline</span>
            <span>Specialist</span>
            <span>Change</span>
          </div>
          {visible.map((r) => (
            <CaseRow key={r.task} row={r} expanded={focusCase === r} />
          ))}
          {!visible.length && (
            <p>
              No cases match.{" "}
              <button
                onClick={() => {
                  inspect();
                }}
              >
                Reset filters
              </button>
            </p>
          )}
        </>
      )}
      {view!=="Workspace" && <details className="cm-method">
        <summary>How Pi was evaluated</summary>
        <p>
          Pi ({diagnostic.model}) received the same brief and ranked excerpts
          from each file in a 124-file index for all three runs. The baseline
          used no added guidance. General used one shared guide. Specialist used
          one guide per discipline. The judge graded English deliverables. The
          tests used text extraction and OCR, so visual details can be missed.
        </p>
        <p>
          All three versions used shorter report fields for cases 14, 16 and 17
          and shorter judge responses for cases 07, 14, 16 and 17 after output
          limits interrupted those runs.
        </p>
        <p>
          A local {diagnostic.judge} judge used the published rubrics. Each
          score is the share of criterion weight passed. Cases count equally in
          the overall mean. Changes are percentage points (pp). Filters affect
          only the matrix. Kept means passed twice. Missed means failed twice. A
          single run can vary. The comparisons use all specialist scores,
          including those that stayed inactive. No live campaign data was used.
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
      </details>}
    </section>
  );
}
