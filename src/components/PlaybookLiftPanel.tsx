import {StrategyQuality} from './StrategyQuality';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, RefreshCw, Upload } from 'lucide-react';
import {
  explainPlaybookLift,
  fetchPlaybookLift,
  importPlaybookLiftStudy,
  PlaybookLiftArm,
  PlaybookLiftExplanation,
  PlaybookLiftResponse,
  PlaybookLiftScenario,
  PlaybookLiftStatus,
  PlaybookLiftStudy,
  PlaybookLiftStudyMode,
} from '../services/api';
import { buildWorkspaceHref } from '../demo/demoMode';
import './playbook-lift.css';

type SourceTab = 'imported' | 'simulated';

const EXPECTED_CSV_HEADINGS =
  'account_id,arm,assigned_on,observed_through,qualified_opportunity_on,opt_out_on';
const MAX_STUDY_LABEL_LENGTH = 120;
const MAX_CSV_BYTES = 850_000;

const readDesignNote = (study: PlaybookLiftStudy): string | null => {
  const raw = (study as PlaybookLiftStudy & { design_note?: unknown })
    .design_note;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
};

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const formatDate = (value?: string | null): string => {
  if (!value) return 'Not recorded';
  const parsed = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
};

const formatSyncTimestamp = (value?: string | null): string => {
  if (!value) return 'Awaiting Marketo activity sync';
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value;
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(parsed));
};

const formatRatePct = (rate: number | null): string =>
  isFiniteNumber(rate) ? `${(rate * 100).toFixed(2)}%` : 'Awaiting maturity';

const formatSignedPp = (value: number | null): string => {
  if (!isFiniteNumber(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)} pp`;
};

const formatSignedNumber = (value: number): string => {
  if (!isFiniteNumber(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}`;
};

const formatNumber = (value: number): string =>
  isFiniteNumber(value) ? value.toFixed(2) : '—';

const studyModeKicker = (mode: PlaybookLiftStudyMode): string => {
  if (mode === 'pilot') return 'Live pilot';
  if (mode === 'simulated') return 'Simulated study';
  return 'Imported study';
};

const studyModeMetaLabel = (mode: PlaybookLiftStudyMode): string => {
  if (mode === 'pilot') return 'Live pilot';
  if (mode === 'simulated') return 'Simulated benchmark';
  return 'Imported CSV study';
};

const statusLabel = (
  status: PlaybookLiftStatus,
  mode: PlaybookLiftStudyMode
): string => {
  if (status === 'increase') {
    return mode === 'simulated'
      ? 'Simulated positive lift'
      : 'Qualified opportunity lift';
  }
  if (status === 'decrease') {
    return mode === 'simulated'
      ? 'Simulated lower rate'
      : 'Lower opportunity rate';
  }
  if (status === 'awaiting_outcomes') return 'Awaiting mature outcomes';
  return 'Insufficient evidence';
};

const todayIsoDate = (): string => new Date().toISOString().slice(0, 10);

function armCountSummary(arm: PlaybookLiftArm): string {
  const opps = isFiniteNumber(arm.opportunities)
    ? arm.opportunities.toLocaleString()
    : '0';
  const mature = isFiniteNumber(arm.mature) ? arm.mature.toLocaleString() : '0';
  const assigned = isFiniteNumber(arm.assigned)
    ? arm.assigned.toLocaleString()
    : '0';
  const optOuts = isFiniteNumber(arm.opt_outs)
    ? arm.opt_outs.toLocaleString()
    : '0';
  return `${opps} qualified opps / ${mature} mature · ${assigned} assigned · ${optOuts} opt-outs`;
}

export const PlaybookLiftPanel: React.FC = () => {
  const [data, setData] = useState<PlaybookLiftResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [sourceTab, setSourceTab] = useState<SourceTab>('simulated');
  const [scenarioId, setScenarioId] = useState('');
  const [budgetPct, setBudgetPct] = useState<number | null>(null);
  const [studyId, setStudyId] = useState('');

  // Explanation state (on-demand only via Explain button)
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<{
    key: string;
    result: PlaybookLiftExplanation;
  } | null>(null);

  // Owner CSV import state
  const [importLabel, setImportLabel] = useState('');
  const [importAsOf, setImportAsOf] = useState(todayIsoDate);
  const [importCsv, setImportCsv] = useState('');
  const [importFileName, setImportFileName] = useState('');
  const [importRowCount, setImportRowCount] = useState<number | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileReadSeqRef = useRef(0);

  const loadLift = useCallback(
    async (options?: {
      preferImported?: boolean;
      preferredStudyId?: string;
      signal?: AbortSignal;
    }) => {
      setLoading(true);
      setError(null);
      try {
        const next = await fetchPlaybookLift(undefined, options?.signal);
        if (options?.signal?.aborted) return;
        setData(next);

        const scenarios = next.simulation?.scenarios || [];
        const savedStudies = next.studies || [];
        const hasImported = savedStudies.length > 0;
        const hasSim = scenarios.length > 0;

        setSourceTab((prev) => {
          if (options?.preferImported && hasImported) return 'imported';
          if (prev === 'imported' && !hasImported && hasSim) return 'simulated';
          if (prev === 'simulated' && !hasSim && hasImported) return 'imported';
          if (!prev) return hasImported ? 'imported' : 'simulated';
          return prev;
        });

        setScenarioId((prev) => {
          if (scenarios.some((s) => s.id === prev)) return prev;
          return scenarios[0]?.id || '';
        });

        setStudyId((prev) => {
          if (
            options?.preferredStudyId &&
            savedStudies.some((s) => s.id === options.preferredStudyId)
          ) {
            return options.preferredStudyId;
          }
          if (savedStudies.some((s) => s.id === prev)) return prev;
          return savedStudies[0]?.id || '';
        });
      } catch (cause) {
        if (options?.signal?.aborted) return;
        setError(
          cause instanceof Error
            ? cause.message
            : 'Playbook Lift could not load.'
        );
      } finally {
        if (!options?.signal?.aborted) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    loadLift({ signal: controller.signal });
    return () => controller.abort();
  }, [loadLift]);

  const scenarios = useMemo(
    () => data?.simulation?.scenarios || [],
    [data]
  );
  const savedStudies = useMemo(() => data?.studies || [], [data]);
  const hasSimulation = scenarios.length > 0;
  const hasSavedStudies = savedStudies.length > 0;

  const effectiveSource: SourceTab =
    sourceTab === 'imported' && hasSavedStudies
      ? 'imported'
      : hasSimulation
        ? 'simulated'
        : 'imported';

  const activeScenario: PlaybookLiftScenario | null = useMemo(() => {
    if (effectiveSource !== 'simulated' || !scenarios.length) return null;
    return scenarios.find((s) => s.id === scenarioId) || scenarios[0] || null;
  }, [effectiveSource, scenarios, scenarioId]);

  const availablePolicies = useMemo(() => {
    const list = activeScenario?.policies || [];
    return [...list]
      .filter((p) => isFiniteNumber(p.budget_pct) && Array.isArray(p.rows))
      .sort((a, b) => a.budget_pct - b.budget_pct);
  }, [activeScenario]);

  useEffect(() => {
    if (!availablePolicies.length) {
      setBudgetPct(null);
      return;
    }
    setBudgetPct((prev) => {
      if (prev !== null && availablePolicies.some((p) => p.budget_pct === prev)) {
        return prev;
      }
      const preferred = availablePolicies.find((p) => p.budget_pct === 25);
      return preferred ? preferred.budget_pct : availablePolicies[0].budget_pct;
    });
  }, [availablePolicies]);

  const activePolicy = useMemo(() => {
    if (!availablePolicies.length) return null;
    return (
      availablePolicies.find((p) => p.budget_pct === budgetPct) ||
      availablePolicies[0] ||
      null
    );
  }, [availablePolicies, budgetPct]);

  const activeStudy: PlaybookLiftStudy | null = useMemo(() => {
    if (effectiveSource === 'simulated') {
      return activeScenario?.study || null;
    }
    return savedStudies.find((s) => s.id === studyId) || savedStudies[0] || null;
  }, [effectiveSource, activeScenario, savedStudies, studyId]);

  const activeExplainKey = activeStudy
    ? `${activeStudy.id}::${effectiveSource === 'simulated' ? activeScenario?.id || '' : 'imported'}`
    : '';

  const currentExplanation =
    explanation && explanation.key === activeExplainKey
      ? explanation.result
      : null;

  useEffect(() => {
    setExplainError(null);
  }, [activeExplainKey]);

  const handleExplain = async () => {
    if (!data?.can_explain || !activeStudy || explainLoading) return;
    setExplainLoading(true);
    setExplainError(null);
    const key = activeExplainKey;
    try {
      const result = await explainPlaybookLift({
        study_id: activeStudy.id,
        scenario_id:
          effectiveSource === 'simulated' && activeScenario
            ? activeScenario.id
            : undefined,
      });
      setExplanation({ key, result });
    } catch (cause) {
      setExplainError(
        cause instanceof Error
          ? cause.message
          : 'Could not generate an explanation for this study.'
      );
    } finally {
      setExplainLoading(false);
    }
  };

  const handleCsvFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const seq = ++fileReadSeqRef.current;
    setImportError(null);
    setImportSuccess(null);
    const file = event.target.files?.[0];
    if (!file) {
      setImportCsv('');
      setImportFileName('');
      setImportRowCount(null);
      return;
    }
    if (file.size > MAX_CSV_BYTES) {
      setImportError(
        `The selected CSV exceeds the ${MAX_CSV_BYTES.toLocaleString()}-byte limit.`
      );
      setImportCsv('');
      setImportFileName(file.name);
      setImportRowCount(null);
      return;
    }
    try {
      const text = await file.text();
      if (seq !== fileReadSeqRef.current) return;
      const byteLength = new TextEncoder().encode(text).length;
      if (byteLength > MAX_CSV_BYTES) {
        setImportError(
          `The selected CSV exceeds the ${MAX_CSV_BYTES.toLocaleString()}-byte limit.`
        );
        setImportCsv('');
        setImportFileName(file.name);
        setImportRowCount(null);
        return;
      }
      const nonEmptyLines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      if (nonEmptyLines.length < 2) {
        setImportError(
          'The selected CSV needs a header row and at least one account assignment row.'
        );
        setImportCsv('');
        setImportFileName(file.name);
        setImportRowCount(0);
        return;
      }
      setImportCsv(text);
      setImportFileName(file.name);
      setImportRowCount(nonEmptyLines.length - 1);
      const fallbackLabel = file.name
        .replace(/\.csv$/i, '')
        .slice(0, MAX_STUDY_LABEL_LENGTH);
      setImportLabel((existing) =>
        existing.trim() ? existing : fallbackLabel
      );
    } catch {
      if (seq !== fileReadSeqRef.current) return;
      setImportError('Could not read the selected CSV file.');
      setImportCsv('');
      setImportFileName('');
      setImportRowCount(null);
    }
  };

  const handleImportSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!data?.can_import || importBusy) return;

    const trimmedLabel = importLabel.trim();
    if (!trimmedLabel) {
      setImportError('Enter a study label before importing.');
      return;
    }
    if (trimmedLabel.length > MAX_STUDY_LABEL_LENGTH) {
      setImportError(
        `Study label must be ${MAX_STUDY_LABEL_LENGTH} characters or fewer.`
      );
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(importAsOf)) {
      setImportError('Enter a valid ISO as-of date (YYYY-MM-DD).');
      return;
    }
    if (!importCsv.trim()) {
      setImportError('Choose a CSV file containing account assignment records.');
      return;
    }
    if (new TextEncoder().encode(importCsv).length > MAX_CSV_BYTES) {
      setImportError(
        `CSV content exceeds the ${MAX_CSV_BYTES.toLocaleString()}-byte limit.`
      );
      return;
    }

    setImportBusy(true);
    setImportError(null);
    setImportSuccess(null);
    try {
      const response = await importPlaybookLiftStudy({
        label: trimmedLabel,
        as_of: importAsOf,
        csv: importCsv,
      });
      const createdId =
        typeof response?.id === 'string'
          ? response.id
          : typeof (response?.study as { id?: unknown } | undefined)?.id ===
              'string'
            ? String((response.study as { id: string }).id)
            : undefined;
      setImportLabel('');
      setImportCsv('');
      setImportFileName('');
      setImportRowCount(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setImportSuccess(`Imported study “${trimmedLabel}”.`);
      await loadLift({ preferImported: true, preferredStudyId: createdId });
    } catch (cause) {
      setImportError(
        cause instanceof Error
          ? cause.message
          : 'Could not import the CSV study.'
      );
    } finally {
      setImportBusy(false);
    }
  };

  // Same-scale ceiling for Control vs Treatment opportunity-rate bars
  const rateScaleMax = useMemo(() => {
    if (!activeStudy) return 0.1;
    const controlRate = isFiniteNumber(activeStudy.arms.control.rate)
      ? Math.max(0, activeStudy.arms.control.rate)
      : 0;
    const treatmentRate = isFiniteNumber(activeStudy.arms.treatment.rate)
      ? Math.max(0, activeStudy.arms.treatment.rate)
      : 0;
    const rawMax = Math.max(controlRate, treatmentRate);
    if (rawMax <= 0) return 0.1;
    const padded = rawMax * 1.25;
    if (padded >= 1) return 1;
    const step = padded <= 0.05 ? 0.01 : padded <= 0.2 ? 0.02 : 0.05;
    return Math.min(1, Math.ceil(padded / step) * step);
  }, [activeStudy]);

  // Interval dot plot geometry (always includes 0 pp reference)
  const intervalGeometry = useMemo(() => {
    if (!activeStudy) return null;
    const { lift_pp, ci_low_pp, ci_high_pp } = activeStudy;
    if (
      !isFiniteNumber(lift_pp) ||
      !isFiniteNumber(ci_low_pp) ||
      !isFiniteNumber(ci_high_pp)
    ) {
      return null;
    }
    const low = Math.min(ci_low_pp, lift_pp);
    const high = Math.max(ci_high_pp, lift_pp);
    const rawMin = Math.min(0, low);
    const rawMax = Math.max(0, high);
    const span = Math.max(rawMax - rawMin, 2);
    const pad = span * 0.18;
    const axisMin = rawMin - pad;
    const axisMax = rawMax + pad;
    const toX = (val: number) => ((val - axisMin) / (axisMax - axisMin)) * 100;
    return {
      axisMin,
      axisMax,
      zeroX: toX(0),
      lowX: toX(low),
      highX: toX(high),
      liftX: toX(lift_pp),
      lift: lift_pp,
      low,
      high,
    };
  }, [activeStudy]);

  const showPolicyBenchmark =
    effectiveSource === 'simulated' &&
    activeStudy?.mode === 'simulated' &&
    Boolean(activeScenario) &&
    Boolean(activePolicy) &&
    (activePolicy?.rows.length || 0) > 0;

  const pilotStudyCount = useMemo(
    () => savedStudies.filter((study) => study.mode === 'pilot').length,
    [savedStudies]
  );

  const recordedTabLabel =
    pilotStudyCount === 0
      ? `Imported (${savedStudies.length})`
      : pilotStudyCount === savedStudies.length
        ? `Live pilot (${savedStudies.length})`
        : `Live & imported (${savedStudies.length})`;

  const [expanded, setExpanded] = useState(false);
  const board = data?.strategy_lift;
  const pilotSetupHref = buildWorkspaceHref({ hash: 'email-test' });

  const handleOpenPilotSetup = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    window.history.pushState(null, '', pilotSetupHref);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div className="pl-root" aria-label="Playbook Lift">
      {loading && !data && (
        <section className="pl-panel pl-state" role="status">
          <h2>Playbook Lift</h2>
          <p>Loading lift studies and scenario benchmarks…</p>
        </section>
      )}

      {error && !data && (
        <section className="pl-panel pl-state" role="alert">
          <h2>Playbook Lift unavailable</h2>
          <p>{error}</p>
          <div>
            <button
              type="button"
              className="pl-btn"
              onClick={() => loadLift()}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Retry
            </button>
          </div>
        </section>
      )}

      {data && (
        <>
          {error && (
            <div className="pl-notice is-error" role="alert">
              <span>{error}</span>
              <button
                type="button"
                className="pl-btn"
                onClick={() => loadLift()}
              >
                Retry
              </button>
            </div>
          )}

          {board?.updated && <section className="pl-panel lift-board" aria-label="Strategy experiments">
            <header>
              <div><h2>Strategy lift</h2><p>Randomized account holdouts · Qualified opportunities within 30 days</p></div>
              <div className="lift-tools">
                <button type="button" className="pl-btn" disabled={loading} onClick={()=>loadLift()}><RefreshCw size={14}/> Refresh</button>
                <a className="pl-btn" href={pilotSetupHref} onClick={handleOpenPilotSetup}>Marketo email test <ArrowUpRight size={14}/></a>
              </div>
            </header>
            <div className="lift-banner"><strong>Paused</strong> Planning only. No ads, emails or conversion events sent by Lift.</div>
            {board.plans.map(plan=><article key={plan.id}>
              <div><small>{plan.channel} · {plan.status.replaceAll('_',' ')}</small>
                <h3>{plan.label}</h3>
                {plan.issues?.map(issue=><p key={issue}>{issue}</p>)}
                {!plan.eligible&&!plan.issues?.length&&<p>No eligible accounts yet.</p>}
              </div>
              <div>
                {plan.design&&<small>{plan.design==='paired'?'Randomized pairs':'Balanced randomization'}</small>}<div className="lift-arms"><span>Holdout <b>{plan.control}</b></span><span>Treatment <b>{plan.treatment}</b></span></div>
                <div className="lift-track">{plan.eligible>0&&<><i style={{flex:plan.control}}/><i style={{flex:plan.treatment}}/></>}</div>
                <p>{plan.control+plan.treatment} of {plan.eligible} assigned · {plan.control<100||plan.treatment<100?'Below reporting minimum':'Review outcome evidence'}</p>
              </div>
              <div><small>{plan.advisor} recommendation</small><p>{plan.recommendation}</p>
                {plan.forest&&<p>Local forest · {plan.forest.accounts} accounts · {plan.forest.folds} folds · Median predicted effect {plan.forest.median_predicted_pp} pp</p>}
                {plan.model_error&&<p>Local model unavailable for this cohort.</p>}
              </div>
            </article>)}
            {!board.plans.length&&<p>Create a strategy to start planning a holdout.</p>}
            <p>Updated {new Date(board.updated).toLocaleString()}. Reporting requires at least 100 fully observed accounts per group and 10 qualified opportunities in total.</p>
            <footer>
              <div><strong>{board.benchmark?.version?'Local CausalML '+board.benchmark.version:'Local benchmark pending'}</strong>
              <p>{board.benchmark?.version&&<>Synthetic benchmark · {board.benchmark.scenarios} scenarios · {board.benchmark.trained.toLocaleString()} training and {board.benchmark.tested.toLocaleString()} test accounts per scenario. </>}No experimental effect is claimed for paused plans.</p></div>
              <button className="pl-btn" type="button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Hide studies':'Studies & simulation'}</button>
            </footer>
          </section>}
          {(!board?.updated||expanded)&&<>
          {/* Decision block at top */}
          <section className="pl-panel" aria-labelledby="pl-heading">
            <div className="pl-decision-head">
              <div className="pl-decision-lead">
                <div className="pl-kicker">
                  <span>Playbook Lift</span>
                  {activeStudy && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`pl-kicker-mode is-${activeStudy.mode}`}
                      >
                        {studyModeKicker(activeStudy.mode)}
                      </span>
                    </>
                  )}
                </div>
                <h2 id="pl-heading" className="pl-question">
                  Does one extra email create more qualified opportunities?
                </h2>
                <p className="pl-distinction">
                  Compare recipients of an extra Marketo nurture email with a holdout group over the same period.
                </p>
              </div>
              <div className="pl-head-actions">
                {data.can_explain && activeStudy && (
                  <button
                    type="button"
                    className="pl-btn pl-btn-primary"
                    disabled={explainLoading}
                    onClick={handleExplain}
                  >
                    {explainLoading ? 'Explaining…' : 'Explain'}
                  </button>
                )}
                {!board?.updated && <a
                  href={pilotSetupHref}
                  onClick={handleOpenPilotSetup}
                  className="pl-btn"
                  aria-label="Open Marketo email pilot setup in Playbooks"
                >
                  Marketo email test
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>}
                <button
                  type="button"
                  className="pl-btn"
                  disabled={loading}
                  onClick={() => loadLift()}
                >
                  <RefreshCw
                    size={15}
                    aria-hidden="true"
                    className={loading ? 'animate-spin' : ''}
                  />
                  Refresh
                </button>
              </div>
            </div>

            {(hasSimulation || hasSavedStudies) && (
              <div className="pl-controls">
                {hasSimulation && hasSavedStudies && (
                  <div
                    className="pl-source-switch"
                    role="group"
                    aria-label="Study source"
                  >
                    <button
                      type="button"
                      aria-pressed={effectiveSource === 'imported'}
                      onClick={() => setSourceTab('imported')}
                    >
                      {recordedTabLabel}
                    </button>
                    <button
                      type="button"
                      aria-pressed={effectiveSource === 'simulated'}
                      onClick={() => setSourceTab('simulated')}
                    >
                      Simulated ({scenarios.length})
                    </button>
                  </div>
                )}

                <div className="pl-select-group">
                  {effectiveSource === 'simulated' && hasSimulation && (
                    <>
                      <label className="pl-field" htmlFor="pl-scenario-select">
                        <span>Scenario (simulated)</span>
                        <select
                          id="pl-scenario-select"
                          value={activeScenario?.id || ''}
                          onChange={(e) => setScenarioId(e.target.value)}
                        >
                          {scenarios.map((scenario) => (
                            <option key={scenario.id} value={scenario.id}>
                              {scenario.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      {availablePolicies.length > 0 && (
                        <label
                          className="pl-field is-compact"
                          htmlFor="pl-budget-select"
                        >
                          <span>Identical budget</span>
                          <select
                            id="pl-budget-select"
                            value={
                              activePolicy
                                ? String(activePolicy.budget_pct)
                                : ''
                            }
                            onChange={(e) =>
                              setBudgetPct(Number(e.target.value))
                            }
                          >
                            {availablePolicies.map((policy) => (
                              <option
                                key={policy.budget_pct}
                                value={policy.budget_pct}
                              >
                                {policy.budget_pct}% budget (
                                {policy.accounts.toLocaleString()} accounts)
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </>
                  )}

                  {effectiveSource === 'imported' && hasSavedStudies && (
                    <label className="pl-field" htmlFor="pl-study-select">
                      <span>Saved study</span>
                      <select
                        id="pl-study-select"
                        value={activeStudy?.id || ''}
                        onChange={(e) => setStudyId(e.target.value)}
                      >
                        {savedStudies.map((study) => (
                          <option key={study.id} value={study.id}>
                            {study.label}
                            {study.mode === 'pilot' ? ' · Live pilot' : ''} · as of{' '}
                            {formatDate(study.as_of)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </div>
            )}

            {activeStudy ? (
              <div className="pl-verdict">
                <div className="pl-verdict-top">
                  <span
                    className={`pl-status-text is-${activeStudy.status}`}
                  >
                    {statusLabel(activeStudy.status, activeStudy.mode)}
                  </span>
                  <div className="pl-meta-line">
                    <span>{activeStudy.label}</span>
                    <span aria-hidden="true">·</span>
                    <span>{studyModeMetaLabel(activeStudy.mode)}</span>
                    <span aria-hidden="true">·</span>
                    <span>As of {formatDate(activeStudy.as_of)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeStudy.horizon_days}-day horizon</span>
                    {effectiveSource === 'simulated' &&
                      data.simulation?.play && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{data.simulation.play}</span>
                        </>
                      )}
                  </div>
                </div>
                <p className="pl-recommendation">
                  {activeStudy.recommendation}
                </p>
                <StrategyQuality study={activeStudy}/>
                <p className="pl-provenance-note">
                  {activeStudy.mode === 'simulated'
                    ? 'Simulated study only: results illustrate how targeting rules behave under synthetic conditions and do not claim observed production lift.'
                    : activeStudy.mode === 'pilot'
                      ? readDesignNote(activeStudy) ||
                        'Live pilot: automated randomized account-level Marketo pilot tracked from enrollment through CRM qualified opportunities; no synthetic model benchmark is shown.'
                      : readDesignNote(activeStudy) ||
                        'Imported study: summarized from an uploaded CSV export (sample or production records). Randomization and Marketo delivery verification are supplied by the workspace owner; no synthetic model benchmark is shown.'}
                </p>
              </div>
            ) : (
              <div className="pl-verdict">
                <p className="pl-recommendation">
                  No simulated scenarios or imported studies are available yet.
                </p>
                <p className="pl-provenance-note">
                  {data.can_import
                    ? 'Import a randomized account-level assignment CSV below to evaluate qualified opportunity lift for your Marketo nurture play.'
                    : 'A workspace owner can import a randomized account-level assignment CSV to evaluate qualified opportunity lift.'}
                </p>
              </div>
            )}

            {explainError && (
              <div className="pl-notice is-error pl-notice-top" role="alert">
                <span>{explainError}</span>
              </div>
            )}

            {currentExplanation && (
              <section
                className="pl-explanation"
                aria-label="Study explanation"
                aria-live="polite"
              >
                <div className="pl-explanation-head">
                  <h3>Explanation</h3>
                  <span className="pl-explanation-source">
                    Source: {currentExplanation.source}
                  </span>
                </div>
                <p>{currentExplanation.summary}</p>
              </section>
            )}
          </section>

          {/* One flat evidence panel: live delivery strip (pilots only), same-scale bars, interval dot, policy table */}
          {activeStudy && (
            <section
              className="pl-panel pl-evidence"
              aria-label="Playbook Lift evidence"
            >
              {activeStudy.mode === 'pilot' && activeStudy.delivery && (() => {
                const delivery = activeStudy.delivery;
                const synced = Boolean(delivery.last_sync);
                const formatDeliveryCount = (value: unknown, allowPreSync = false): string => {
                  if (!isFiniteNumber(value)) return '—';
                  if (!synced && !allowPreSync) return '—';
                  if (!synced && value === 0) return '—';
                  return value.toLocaleString();
                };
                return (
                  <div
                    className="pl-delivery-strip"
                    aria-label="Marketo delivery (treatment arm only)"
                  >
                    <div className="pl-delivery-head">
                      <div className="pl-delivery-title">
                        <h3>Marketo delivery</h3>
                        <span aria-hidden="true">·</span>
                        <span>Treatment arm only</span>
                      </div>
                      <span
                        className={
                          synced
                            ? 'pl-delivery-sync'
                            : 'pl-delivery-sync is-pending'
                        }
                      >
                        {synced
                          ? `Synced ${formatSyncTimestamp(delivery.last_sync)}`
                          : 'Awaiting Marketo activity sync'}
                      </span>
                    </div>

                    <dl className="pl-delivery-metrics">
                      <div>
                        <dt>Enrolled</dt>
                        <dd>{formatDeliveryCount(delivery.enrolled, true)}</dd>
                      </div>
                      <div>
                        <dt>Sent</dt>
                        <dd>{formatDeliveryCount(delivery.sent)}</dd>
                      </div>
                      <div>
                        <dt>Delivered</dt>
                        <dd>{formatDeliveryCount(delivery.delivered)}</dd>
                      </div>
                      <div>
                        <dt>Bounced</dt>
                        <dd>{formatDeliveryCount(delivery.bounced)}</dd>
                      </div>
                    </dl>

                    {activeStudy.status === 'awaiting_outcomes' && (
                      <p className="pl-delivery-note">
                        Email delivery reflects treatment-arm Marketo activity; CRM qualified
                        opportunity outcomes below remain pending until the 30-day horizon matures.
                      </p>
                    )}
                  </div>
                );
              })()}

              <div className="pl-evidence-grid">
                {/* 1. Two same-scale opportunity-rate bars + exact counts */}
                <div className="pl-evidence-block">
                  <div className="pl-block-head">
                    <h3>Qualified opportunity rate by arm</h3>
                    <span className="pl-block-caption">
                      Same scale · 0% to {(rateScaleMax * 100).toFixed(0)}%
                    </span>
                  </div>

                  <div className="pl-bars">
                    {(
                      [
                        {
                          key: 'control',
                          label: 'Normal nurture',
                          arm: activeStudy.arms.control,
                          fillClass: 'is-control',
                        },
                        {
                          key: 'treatment',
                          label: 'Normal nurture + one email',
                          arm: activeStudy.arms.treatment,
                          fillClass: 'is-treatment',
                        },
                      ] as const
                    ).map(({ key, label, arm, fillClass }) => {
                      const rate = arm.rate;
                      const hasRate = isFiniteNumber(rate);
                      const widthPct = hasRate
                        ? Math.max(
                            0,
                            Math.min(100, (rate / rateScaleMax) * 100)
                          )
                        : 0;
                      return (
                        <div key={key} className="pl-bar-row">
                          <div className="pl-bar-top">
                            <span className="pl-bar-label">{label}</span>
                            <span
                              className={
                                hasRate
                                  ? 'pl-bar-value'
                                  : 'pl-bar-value is-muted'
                              }
                            >
                              {formatRatePct(arm.rate)}
                            </span>
                          </div>
                          <div
                            className="pl-bar-track"
                            role="img"
                            aria-label={`${label}: ${formatRatePct(arm.rate)} on a 0% to ${(rateScaleMax * 100).toFixed(0)}% scale`}
                          >
                            {hasRate && (
                              <div
                                className={`pl-bar-fill ${fillClass}`}
                                style={{ width: `${widthPct}%` }}
                              />
                            )}
                          </div>
                          <div className="pl-bar-counts">
                            {armCountSummary(arm)}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pl-bar-scale" aria-hidden="true">
                    <span>0%</span>
                    <span>{((rateScaleMax * 100) / 2).toFixed(1)}%</span>
                    <span>{(rateScaleMax * 100).toFixed(1)}%</span>
                  </div>
                </div>

                {/* 2. Interval dot with zero reference */}
                <div className="pl-evidence-block">
                  <div className="pl-block-head">
                    <h3>Estimated lift (treatment minus control)</h3>
                    <span className="pl-block-caption">
                      Percentage points · 0 pp reference
                    </span>
                  </div>

                  <div className="pl-interval-readout">
                    <span className="pl-interval-point">
                      {formatSignedPp(activeStudy.lift_pp)}
                    </span>
                    <span className="pl-interval-ci">
                      {isFiniteNumber(activeStudy.ci_low_pp) &&
                      isFiniteNumber(activeStudy.ci_high_pp)
                        ? `95% CI ${formatSignedPp(activeStudy.ci_low_pp)} to ${formatSignedPp(activeStudy.ci_high_pp)}`
                        : 'Confidence interval unavailable until outcomes mature'}
                    </span>
                  </div>

                  {intervalGeometry ? (
                    (() => {
                      const zeroPx = 12 + (intervalGeometry.zeroX / 100) * 376;
                      const lowPx = 12 + (intervalGeometry.lowX / 100) * 376;
                      const highPx = 12 + (intervalGeometry.highX / 100) * 376;
                      const liftPx = 12 + (intervalGeometry.liftX / 100) * 376;
                      const accent =
                        activeStudy.status === 'increase'
                          ? '#15803d'
                          : activeStudy.status === 'decrease'
                            ? '#b91c1c'
                            : '#1d4ed8';
                      const zeroLabelAnchor =
                        zeroPx < 36 ? 'start' : zeroPx > 364 ? 'end' : 'middle';
                      const zeroLabelX = Math.max(12, Math.min(388, zeroPx));
                      return (
                        <svg
                          className="pl-interval-svg"
                          viewBox="0 0 400 84"
                          role="img"
                          aria-label={`Estimated lift ${formatSignedPp(intervalGeometry.lift)}, 95% confidence interval ${formatSignedPp(intervalGeometry.low)} to ${formatSignedPp(intervalGeometry.high)}, relative to 0 percentage points.`}
                        >
                          {/* Zero label above dashed reference to avoid endpoint collisions */}
                          <text
                            x={zeroLabelX}
                            y="13"
                            fill="#334155"
                            fontSize="11"
                            fontWeight="600"
                            textAnchor={zeroLabelAnchor}
                          >
                            0 pp
                          </text>
                          {/* Horizontal baseline */}
                          <line
                            x1="12"
                            y1="42"
                            x2="388"
                            y2="42"
                            stroke="#e2e8f0"
                            strokeWidth="2"
                          />
                          {/* Zero reference vertical rule */}
                          <line
                            x1={zeroPx}
                            y1="20"
                            x2={zeroPx}
                            y2="62"
                            stroke="#64748b"
                            strokeWidth="1.5"
                            strokeDasharray="3 3"
                          />
                          {/* Confidence interval whisker */}
                          <line
                            x1={lowPx}
                            y1="42"
                            x2={highPx}
                            y2="42"
                            stroke={accent}
                            strokeWidth="3"
                            strokeLinecap="round"
                          />
                          {/* Whisker end caps */}
                          <line
                            x1={lowPx}
                            y1="35"
                            x2={lowPx}
                            y2="49"
                            stroke={accent}
                            strokeWidth="2"
                          />
                          <line
                            x1={highPx}
                            y1="35"
                            x2={highPx}
                            y2="49"
                            stroke={accent}
                            strokeWidth="2"
                          />
                          {/* Point estimate dot */}
                          <circle
                            cx={liftPx}
                            cy="42"
                            r="6"
                            fill={accent}
                            stroke="#ffffff"
                            strokeWidth="2"
                          />
                          {/* Endpoint tick labels below axis */}
                          <text
                            x="12"
                            y="78"
                            fill="#64748b"
                            fontSize="11"
                            textAnchor="start"
                          >
                            {formatSignedPp(intervalGeometry.axisMin)}
                          </text>
                          <text
                            x="388"
                            y="78"
                            fill="#64748b"
                            fontSize="11"
                            textAnchor="end"
                          >
                            {formatSignedPp(intervalGeometry.axisMax)}
                          </text>
                        </svg>
                      );
                    })()
                  ) : (
                    <svg
                      className="pl-interval-svg"
                      viewBox="0 0 400 84"
                      role="img"
                      aria-label="Zero reference axis awaiting mature lift estimate."
                    >
                      <text
                        x="200"
                        y="13"
                        fill="#334155"
                        fontSize="11"
                        fontWeight="600"
                        textAnchor="middle"
                      >
                        0 pp (no difference)
                      </text>
                      <line
                        x1="12"
                        y1="42"
                        x2="388"
                        y2="42"
                        stroke="#e2e8f0"
                        strokeWidth="2"
                      />
                      <line
                        x1="200"
                        y1="20"
                        x2="200"
                        y2="62"
                        stroke="#64748b"
                        strokeWidth="1.5"
                        strokeDasharray="3 3"
                      />
                    </svg>
                  )}

                  <p className="pl-interval-note">
                    Intervals that cross 0 pp do not rule out zero effect.
                    {activeStudy.mode === 'simulated'
                      ? ' Values above come from the selected simulated scenario.'
                      : activeStudy.mode === 'pilot'
                        ? ' Values above come from mature accounts in this live pilot.'
                        : ' Values above come from mature accounts in this imported CSV study.'}
                  </p>
                </div>
              </div>

              {/* 3. Compact policy comparison table (simulated scenarios only, never imported) */}
              {showPolicyBenchmark && activeScenario && activePolicy && (
                <div className="pl-policy-section">
                  <div className="pl-block-head">
                    <h3>
                      Simulated policy comparison at {activePolicy.budget_pct}%
                      equal budget
                    </h3>
                    <span className="pl-block-caption">
                      {activePolicy.accounts.toLocaleString()} accounts targeted
                      · Train {activeScenario.training_accounts.toLocaleString()}{' '}
                      / Test {activeScenario.test_accounts.toLocaleString()}
                      {activeScenario.causalml_version
                        ? ` · CausalML ${activeScenario.causalml_version}`
                        : ''}
                    </span>
                  </div>

                  <div className="pl-table-wrap">
                    <table className="pl-table">
                      <thead>
                        <tr>
                          <th scope="col">Targeting policy</th>
                          <th scope="col" className="is-num">
                            Expected extra opportunities (simulation)
                          </th>
                          <th scope="col" className="is-num">
                            Held-out estimate
                          </th>
                          <th scope="col" className="is-num">
                            95% CI (held-out)
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {activePolicy.rows.map((row) => (
                          <tr key={row.id}>
                            <td>{row.label}</td>
                            <td className="is-num">
                              {formatSignedNumber(
                                row.incremental_opportunities
                              )}
                            </td>
                            <td className="is-num">
                              {formatNumber(row.estimated_opportunities)}
                            </td>
                            <td className="is-num">
                              {formatNumber(row.ci_low)} to{' '}
                              {formatNumber(row.ci_high)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <p className="pl-table-footnote">
                    Expected extra opportunities (simulation) are computed from
                    the simulation&apos;s underlying model at identical budget
                    and are not observed production outcomes. Held-out estimates
                    and 95% confidence intervals reflect randomized evaluation
                    on the test split and do not promise future campaign gains.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* Owner CSV import */}
          {data.can_import && (
            <section
              className="pl-panel"
              aria-labelledby="pl-import-heading"
            >
              <div className="pl-import-head">
                <h3 id="pl-import-heading">Import study (CSV)</h3>
                <span>Workspace owner · account-level assignment export</span>
              </div>

              <div className="pl-csv-spec">
                <p>Required CSV headings:</p>
                <code className="pl-csv-headings">{EXPECTED_CSV_HEADINGS}</code>
                <p>
                  Allowed arms: <code>control</code> (normal nurture) or{' '}
                  <code>treatment</code> (normal nurture + one email). Use ISO
                  dates (<code>YYYY-MM-DD</code>) and opaque{' '}
                  <code>account_id</code> values; include every assigned
                  account. Outcome columns (
                  <code>qualified_opportunity_on</code>,{' '}
                  <code>opt_out_on</code>) may be empty. Max 850,000 bytes.
                </p>
              </div>

              {importError && (
                <div
                  className="pl-notice is-error pl-notice-bottom"
                  role="alert"
                >
                  <span>{importError}</span>
                </div>
              )}
              {importSuccess && (
                <div
                  className="pl-notice is-success pl-notice-bottom"
                  role="status"
                >
                  <span>{importSuccess}</span>
                </div>
              )}

              <form className="pl-import-form" onSubmit={handleImportSubmit}>
                <div className="pl-import-grid">
                  <label className="pl-field" htmlFor="pl-import-label">
                    <span>Study label</span>
                    <input
                      id="pl-import-label"
                      type="text"
                      required
                      maxLength={MAX_STUDY_LABEL_LENGTH}
                      placeholder="e.g. Q3 Marketo nurture test"
                      value={importLabel}
                      onChange={(e) => setImportLabel(e.target.value)}
                    />
                  </label>

                  <label className="pl-field" htmlFor="pl-import-as-of">
                    <span>As-of date</span>
                    <input
                      id="pl-import-as-of"
                      type="date"
                      required
                      value={importAsOf}
                      onChange={(e) => setImportAsOf(e.target.value)}
                    />
                  </label>

                  <label className="pl-field" htmlFor="pl-import-file">
                    <span>Assignment CSV file</span>
                    <input
                      ref={fileInputRef}
                      id="pl-import-file"
                      type="file"
                      accept=".csv,text/csv"
                      className="pl-file-input"
                      onChange={handleCsvFileChange}
                    />
                  </label>
                </div>

                <div className="pl-import-footer">
                  <span className="pl-file-meta">
                    {importFileName
                      ? `${importFileName}${importRowCount !== null ? ` · ${importRowCount.toLocaleString()} account rows` : ''}`
                      : 'Choose a local CSV file (up to 850,000 bytes) matching the headings above.'}
                  </span>
                  <button
                    type="submit"
                    className="pl-btn pl-btn-primary"
                    disabled={
                      importBusy ||
                      !importLabel.trim() ||
                      !importAsOf ||
                      !importCsv.trim()
                    }
                  >
                    <Upload size={15} aria-hidden="true" />
                    {importBusy ? 'Importing…' : 'Import study'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Methods disclosure */}
          <details className="pl-methods">
            <summary>
              Methods and interpretation
              <span>
                Identical budget, account-level assignment, and 30-day horizon
                <ChevronDown
                  size={15}
                  aria-hidden="true"
                  className="pl-methods-chevron"
                />
              </span>
            </summary>
            <dl className="pl-methods-list">
              <div>
                <dt>Demand priority score vs. action evidence</dt>
                <dd>
                  Demand priority score summarizes account fit, activity intent,
                  and buying-group coverage. Playbook Lift answers a separate
                  causal question: whether adding one Marketo nurture email
                  increases qualified opportunities compared with continuing
                  normal nurture.
                </dd>
              </div>
              <div>
                <dt>Identical budget</dt>
                <dd>
                  Policy comparisons evaluate every targeting rule at the exact
                  same account budget (such as 10%, 25%, or 50% of eligible
                  accounts) so rules compete on targeting quality rather than
                  send volume.
                </dd>
              </div>
              <div>
                <dt>Account-level assignment and arms</dt>
                <dd>
                  Accounts are assigned as whole units to <code>control</code>{' '}
                  (normal nurture, with no suppression) or{' '}
                  <code>treatment</code> (normal nurture + one Marketo email)
                  rather than splitting contacts inside the same company,
                  preventing spillover across a buying group.
                </dd>
              </div>
              <div>
                <dt>Days 1–30 horizon and maturity</dt>
                <dd>
                  Qualified opportunities and opt-outs are counted over days
                  1–30 from assignment. Only mature accounts that have completed
                  the 30-day window enter rate and lift estimates so incomplete
                  follow-up does not bias results.
                </dd>
              </div>
              <div>
                <dt>Imported study requirements and provenance</dt>
                <dd>
                  An imported source must be a randomized account-level
                  assignment export that includes every assigned account, not
                  only responders or delivered contacts. Uploaded CSVs may
                  contain production or sample records; the workspace owner
                  supplies randomization integrity and Marketo delivery
                  verification, and imported studies omit synthetic model
                  benchmarks.
                </dd>
              </div>
              <div>
                <dt>Simulation benchmark definitions</dt>
                <dd>
                  Simulated scenarios (including CausalML uplift benchmarks)
                  test policy behavior on synthetic data and never establish
                  real campaign lift. In the policy table, &ldquo;Expected extra
                  opportunities (simulation)&rdquo; is the synthetic oracle
                  expected incremental opportunity count at identical budget,
                  whereas held-out estimates and 95% confidence intervals are
                  estimated from randomized test splits.
                </dd>
              </div>
            </dl>
          </details>
          </>}
        </>
      )}
    </div>
  );
};
