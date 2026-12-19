import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Layers3,
  Search,
  ShieldCheck,
  TriangleAlert,
  Zap,
} from 'lucide-react';
import { ApiDecisionsControl } from '../components/ApiDecisionsControl';
import { OperationsAgentPanel } from '../components/OperationsAgentPanel';
import { fetchJevAutomationStatus, type JevAutomationStatus } from '../services/api';

interface JevAutomationViewProps {
  embedded?: boolean;
  theme?: 'dark' | 'light';
}

const timeLabel = (value?: string | null) => {
  if (!value) return 'Not recorded yet';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Not available'
    : date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
};

const readable = (value: string) =>
  value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

const pipeline = [
  {
    key: 'marketo_sync',
    title: 'Collect signals',
    source: 'Marketo activity',
    href: '#connections',
    action: 'Check connections',
  },
  {
    key: 'audience_reconciliation',
    title: 'Plan audiences',
    source: 'Add or remove eligible contacts',
    href: '#playbooks',
    action: 'Review playbooks',
  },
  {
    key: 'delivery',
    title: 'Deliver actions',
    source: 'Approved provider updates',
    href: '#tasks',
    action: 'Check delivery records',
  },
];

const reasons: Record<string, string> = {
  marketo_not_connected: 'Connect Marketo to start importing lead activity.',
  unverified_program_mappings: 'Verify the Marketo program mappings before importing signals.',
  dry_run_no_provider_writes:
    'Audience changes are held for preview.',
};

export const JevAutomationView: React.FC<JevAutomationViewProps> = ({
  embedded = false,
  theme = 'dark',
}) => {
  const [status, setStatus] = useState<JevAutomationStatus | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [decisionFilter, setDecisionFilter] = useState<'all' | 'changed' | 'review'>('all');
  const [decisionQuery, setDecisionQuery] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      const next = await fetchJevAutomationStatus();
      if (!active) return;
      setUnavailable(!next);
      if (next) {
        setStatus(next);
        setLastRefresh(new Date());
      }
    };
    void load();
    const timer = window.setInterval(load, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const automation = status?.automation;
  const mode = status?.execution_policy.integration_mode;
  const live = mode === 'local';
  const dryRun = mode === 'dry_run';

  const workersHealthy = Boolean(
    automation?.workers?.jev?.healthy && automation?.workers?.integration?.healthy
  );
  const working = Boolean(
    workersHealthy && status?.decision_engine.configured && automation?.enabled
  );
  const problem = Boolean(automation?.last_error || automation?.failed_units);
  const operations = automation?.operations;
  const steps = pipeline.map(step => {
    const run = operations?.[step.key];
    const failed = Boolean(run?.status === 'failed' || run?.last_error || run?.result?.failed);
    const preview = !failed && run?.result?.reason === 'dry_run_no_provider_writes';
    const attention = failed || (!preview && run?.status === 'blocked');
    return { ...step, run, preview, attention };
  });
  const blocked = steps.filter(step => step.attention).length;

  const allDecisions = automation?.recent_decisions || [];
  const filteredDecisions = useMemo(() => {
    const q = decisionQuery.trim().toLowerCase();
    return allDecisions.filter((decision) => {
      if (decisionFilter === 'changed' && !decision.changed) return false;
      if (decisionFilter === 'review' && !decision.error) return false;
      if (!q) return true;
      return [
        decision.account_domain,
        decision.need_key,
        decision.demand_unit_key,
        decision.stage,
        decision.routing_state,
      ].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [allDecisions, decisionFilter, decisionQuery]);

  const decisions = filteredDecisions.slice(0, embedded ? 5 : 12);

  return (
    <section className="dm-automation" data-theme={theme} aria-label="Automation workspace">
      <header className="dm-page-heading">
        <div>
          <h1>Automation</h1>
          <p>Manage automatic recommendations and check what reaches your marketing tools.</p>
        </div>
        <a href="#operations-desk" className="dm-button">Operations desk <ArrowRight size={15}/></a>
      </header>

      <ApiDecisionsControl />

      <div
        className={`auto-notice ${unavailable || problem ? 'is-warning' : ''}`}
        role={unavailable ? 'alert' : 'status'}
      >
        <div>
          <ShieldCheck size={17} />
          <p>
            <strong>
              {unavailable ? 'Status unavailable' : !status ? 'Checking delivery…'
                : live ? 'Live delivery' : dryRun ? 'Preview only' : 'Delivery mode unknown'}
            </strong>
            <span>
              {unavailable ? 'Updates have stopped. Displayed results may be out of date. Retrying automatically.'
                : !status ? 'Checking your workspace.'
                : live ? 'Approved changes can reach connected platforms.'
                : dryRun ? 'No changes are sent to connected platforms.'
                : 'Check workspace settings before approving changes.'}
            </span>
          </p>
        </div>
        {blocked > 0 && <span className="auto-badge is-warning">
          {blocked === 1 ? '1 step needs attention' : blocked + ' steps need attention'}
        </span>}
      </div>

      <section className="auto-surface auto-pipeline" aria-labelledby="automation-pipeline-title">
        <div className="auto-section-heading">
          <div>
            <h2 id="automation-pipeline-title">Delivery status</h2>
            <p>Check the latest result for each step.</p>
          </div>
          <span className="auto-caption tabular-nums">
            {lastRefresh
              ? `Updated ${lastRefresh.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : 'Connecting…'}
          </span>
        </div>
        <div className="auto-pipeline-grid">
          {steps.map((step, index) => {
            const { run: operation, attention, preview } = step;
            const complete = !preview && operation?.status === 'completed';
            const reason = operation?.result?.reason;
            return (
              <article key={step.key} className="auto-pipeline-step">
                <div className="auto-step-top">
                  <span className="auto-step-number tabular-nums">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span
                    className={`auto-badge ${
                      attention ? 'is-warning' : complete ? 'is-success' : 'is-neutral'
                    }`}
                  >
                    {attention ? (
                      <TriangleAlert size={12} />
                    ) : complete ? (
                      <CheckCircle2 size={12} />
                    ) : (
                      <Clock3 size={12} />
                    )}
                    {!operation ? 'No status' : attention ? 'Needs attention' : preview ? 'Preview only' : readable(operation.status)}
                  </span>
                </div>
                <h3>{step.title}</h3>
                <span className="auto-caption">{step.source}</span>
                <p>
                  {attention && reason === 'dry_run_no_provider_writes' ? 'Review the failed jobs before retrying.'
                    : reason ? reasons[reason] || readable(reason)
                    : attention ? 'Check the last attempt before retrying.'
                    : operation?.last_completed_at ? 'Last completed ' + timeLabel(operation.last_completed_at)
                    : operation ? 'No completed runs recorded.' : 'Waiting for the first update.'}
                </p>
                {!!operation?.result?.failed && (
                  <p className="tabular-nums">{operation.result.failed} jobs need review.</p>
                )}
                <a href={step.href} className="auto-text-link">
                  {reason === 'marketo_not_connected' ? 'Connect Marketo' : step.action}
                  <ArrowRight size={14} />
                </a>
              </article>
            );
          })}
        </div>
      </section>

      <div className="run-summary">
        <h2>Latest evaluation</h2>
        <span role="status">
          {unavailable ? 'Status unavailable' : !status ? 'Checking…'
            : problem ? 'Evaluation errors · Review history below'
            : status.decision_engine.provider === 'paused' || !automation?.enabled ? 'Paused'
            : automation.running ? 'Evaluating accounts'
            : working ? 'Evaluation service ready' : 'Check service health below'}
        </span>
      </div>
      <div className="auto-metrics metric-ribbon">
        {[
          {
            label: 'Units evaluated',
            value: automation?.units_evaluated,
            note: 'In the latest cycle',
            icon: Layers3,
          },
          {
            label: 'Decisions updated',
            value: automation?.changes_applied,
            note: `${automation?.decisions_applied ?? '—'} decisions applied`,
            icon: Zap,
          },
          {
            label: 'Waiting to be scored',
            value: automation?.queue?.pending,
            note: `${automation?.queue?.retrying ?? '—'} awaiting retry`,
            icon: Activity,
          },
          {
            label: 'Review interval',
            value: automation ? automation.cadence_seconds % 60 ? `${automation.cadence_seconds} sec` : `${automation.cadence_seconds / 60} min` : undefined,
            note: `Next: ${timeLabel(automation?.next_run_at)}`,
            icon: Clock3,
          },
        ].map((metric) => (
          <div className="auto-metric" key={metric.label}>
            <div>
              <span>{metric.label}</span>
              <metric.icon size={17} />
            </div>
            <strong className="tabular-nums">{metric.value ?? '—'}</strong>
            <small className="tabular-nums">{metric.note}</small>
          </div>
        ))}
      </div>

      <details className="work-disclosure auto-surface automation-details">
        <summary>Review history and checks <span>Recent decisions, service health and scoring rules</span></summary>
      <div className="auto-bottom-grid">
        <section className="auto-surface" aria-labelledby="recent-decisions-title">
          <div className="auto-section-heading">
            <div>
              <h2 id="recent-decisions-title">Recent decisions</h2>
              <p className="tabular-nums">
                {allDecisions.length
                  ? `Showing ${decisions.length} of ${filteredDecisions.length} matching (${allDecisions.length} recorded)`
                  : 'The latest evaluated accounts and their current routing.'}
              </p>
            </div>
            <a href="#decisions" className="auto-text-link">
              Open decisions
              <ArrowRight size={14} />
            </a>
          </div>

          {!embedded && allDecisions.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#e2e8f0] px-5 py-3">
              <div className="work-filters" role="group" aria-label="Filter recent decisions">
                {(
                  [
                    ['all', 'All'],
                    ['changed', 'Updated'],
                    ['review', 'Needs review'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={decisionFilter === id}
                    onClick={() => setDecisionFilter(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="relative w-full sm:w-56">
                <span className="sr-only">Filter recent decisions</span>
                <Search
                  size={14}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#94a3b8]"
                />
                <input
                  type="search"
                  className="dm-input dm-search-input w-full text-[13px]"
                  placeholder="Account or route…"
                  value={decisionQuery}
                  onChange={(e) => setDecisionQuery(e.target.value)}
                />
              </label>
            </div>
          )}

          <div className="auto-decisions">
            {decisions.length ? (
              decisions.map((decision, index) => (
                <div key={`${decision.demand_unit_key}-${index}`} className="auto-decision">
                  <div className="auto-decision-account">
                    <strong>{decision.account_domain || 'Account unavailable'}</strong>
                    <span>
                      {readable(
                        String(
                          decision.need_key ||
                            decision.demand_unit_key?.split(':').at(-1) ||
                            'Demand evaluation'
                        )
                      )}
                    </span>
                  </div>
                  <div>
                    <span className="auto-caption">Stage</span>
                    <strong>{decision.stage || 'Not evaluated'}</strong>
                  </div>
                  <div>
                    <span className="auto-caption">Route</span>
                    <strong>
                      {decision.routing_state === 'HOLD'
                        ? 'On hold'
                        : decision.routing_state
                          ? readable(decision.routing_state.toLowerCase())
                          : 'Not assigned'}
                    </strong>
                  </div>
                  <span
                    className={`auto-badge ${
                      decision.error
                        ? 'is-warning'
                        : decision.changed
                          ? 'is-info'
                          : 'is-neutral'
                    }`}
                  >
                    {decision.error
                      ? 'Needs review'
                      : decision.changed
                        ? 'Updated'
                        : 'Unchanged'}
                  </span>
                </div>
              ))
            ) : (
              <div className="auto-empty">
                <Activity size={24} />
                <strong>
                  {allDecisions.length
                    ? 'No decisions match this filter'
                    : status
                      ? 'No decisions recorded yet'
                      : 'Loading recent decisions'}
                </strong>
                <p>
                  {allDecisions.length
                    ? 'Clear the search or status filter to inspect all recent decisions.'
                    : 'Evaluated accounts will appear here with their current stage and route.'}
                </p>
              </div>
            )}
          </div>
        </section>

        <aside className="auto-support">
          {!embedded && <OperationsAgentPanel light={theme === 'light'} />}
          <section className="auto-surface auto-controls">
            <div className="auto-section-heading">
              <div>
                <h2>Scoring and routing</h2>
                <p>Applied to every evaluation.</p>
              </div>
              <ShieldCheck size={18} />
            </div>
            <dl>
              <div>
                <dt>Score model</dt>
                <dd>{status?.execution_policy.score_formula || 'Unavailable'}</dd>
              </div>
              <div>
                <dt>Coverage gate</dt>
                <dd>Zero coverage blocks Engaged, A1 and immediate sales routing.</dd>
              </div>
              <div>
                <dt>Last cycle</dt>
                <dd className="tabular-nums">{timeLabel(automation?.last_completed_at)}</dd>
              </div>
            </dl>
            <a href="#scoring-studio" className="auto-text-link">
              Scoring models
              <ArrowRight size={14} />
            </a>
          </section>
        </aside>
      </div>
      </details>
    </section>
  );
};
