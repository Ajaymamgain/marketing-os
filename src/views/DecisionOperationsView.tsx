import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Search,
  ChevronDown,
  X,
  CircleCheck,
  Clock3,
  Layers3,
  CirclePause,
} from 'lucide-react';
import { TelemetrySignal, AccountDemandUnit, ActiveNavTab } from '../types';
import {
  fetchDecisionRecommendations,
  DecisionRecommendation,
} from '../services/api';
import { useAccountContext } from '../context/AccountContext';
import { demoNurtureKey } from '../demo/demoFixtures';
import { buildWorkspaceHref, isDemoMode } from '../demo/demoMode';

interface Props {
  signals: TelemetrySignal[];
  accounts: AccountDemandUnit[];
  onSelectAccount: (account: AccountDemandUnit) => void;
  onNavigateTab?: (tab: ActiveNavTab) => void;
}

function actionFor(item: DecisionRecommendation, account?: AccountDemandUnit) {
  const lane = account?.scoreAudit?.routingState;
  if (item.blockers.length || !item.coverage_score || lane === 'HOLD') {
    const missing = !item.coverage_score;
    return {
      label: missing ? 'Verify buying group' : 'Review hold',
      target: missing ? 'coverage' : 'preview',
      tone: 'hold',
    };
  }
  if (item.overdue_tasks)
    return { label: 'Resolve overdue work', target: 'tasks', tone: 'hold' };
  if (lane === 'SALES_LANE')
    return {
      label: account?.scoreAudit?.recommendedPlay?.includes('expansion')
        ? 'Review expansion'
        : 'Review sales handoff',
      target: 'preview',
      tone: 'sales',
    };
  if (lane === 'MARKETING_LANE')
    return {
      label: /nurture/i.test(account?.scoreAudit?.recommendedPlay || '')
        ? 'Preview nurture'
        : 'Review marketing play',
      target: 'preview',
      tone: 'marketing',
    };
  return { label: 'Review decision', target: 'preview', tone: 'hold' };
}

type DecisionFilter = 'all' | 'blocked' | 'overdue' | 'ready';
type DecisionSort = 'score' | 'coverage_asc' | 'name';

export const DecisionOperationsView: React.FC<Props> = ({
  accounts,
  onSelectAccount,
  onNavigateTab,
}) => {
  const { focusAccount, focusedDomain, focusedUnitId } = useAccountContext();
  const [items, setItems] = useState<DecisionRecommendation[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<DecisionFilter>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<DecisionSort>('score');
  const [limit, setLimit] = useState(20);

  useEffect(() => {
    let active = true;
    fetchDecisionRecommendations()
      .then((rows) => {
        if (active) {
          setItems(rows);
          setError('');
        }
      })
      .catch((err) => {
        if (active)
          setError(
            err instanceof Error ? err.message : 'Decisions unavailable.',
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [accounts]);

  const accountById = useMemo(
    () =>
      new Map(
        accounts
          .filter(
            (a) =>
              (!focusedDomain || a.domain.toLowerCase() === focusedDomain) &&
              (!focusedUnitId || a.id === focusedUnitId),
          )
          .map((a) => [a.id, a]),
      ),
    [accounts, focusedDomain, focusedUnitId],
  );

  useEffect(() => {
    setFilter('all');
    setQuery('');
    setLimit(20);
  }, [focusedDomain, focusedUnitId]);

  const matchingAccounts = useMemo(
    () => items.filter((item) => accountById.has(item.demand_unit_key)),
    [items, accountById],
  );

  const held = (item: DecisionRecommendation) =>
    !!item.blockers.length ||
    !item.coverage_score ||
    accountById.get(item.demand_unit_key)?.scoreAudit?.routingState === 'HOLD';
  const blockedCount = useMemo(
    () => matchingAccounts.filter(held).length,
    [matchingAccounts],
  );

  const overdueCount = matchingAccounts.filter(
    (item) => !held(item) && item.overdue_tasks > 0,
  ).length;
  const readyCount = matchingAccounts.length - blockedCount - overdueCount;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return matchingAccounts
      .filter((item) => {
        if (filter === 'blocked' && !held(item)) return false;
        if (filter === 'overdue' && (held(item) || !item.overdue_tasks))
          return false;
        if (filter === 'ready' && (held(item) || item.overdue_tasks > 0))
          return false;
        if (!q) return true;
        const account = accountById.get(item.demand_unit_key);
        return [
          account?.accountName,
          item.account_domain,
          item.need_key.replaceAll('_', ' '),
          item.recommended_action,
          actionFor(item, account).label,
          ...item.blockers.map((b) => b.message),
        ].some((v) => v?.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (sort === 'coverage_asc') {
          return (
            a.coverage_score - b.coverage_score ||
            b.composite_score - a.composite_score
          );
        }
        if (sort === 'name') {
          const na =
            accountById.get(a.demand_unit_key)?.accountName || a.account_domain;
          const nb =
            accountById.get(b.demand_unit_key)?.accountName || b.account_domain;
          return na.localeCompare(nb);
        }
        return b.composite_score - a.composite_score;
      });
  }, [matchingAccounts, filter, query, sort, accountById]);

  const demo = isDemoMode();
  const hasFilters = filter !== 'all' || query.trim().length > 0;

  return (
    <div className="dm-queue mx-auto max-w-[1440px] space-y-6">
      <div className="dm-page-heading">
        <div>
          <h1>Inbox</h1>
          <p>Review recommended actions and resolve holds before delivery.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onNavigateTab ? (
            <>
              <button
                type="button"
                className="dm-button"
                onClick={() => onNavigateTab('OPERATIONS_DESK')}
              >
                Cases
              </button>
              <button
                type="button"
                className="dm-button dm-button-primary"
                onClick={() => onNavigateTab('SIGNALS')}
              >
                Open Playbooks <ArrowRight size={15} />
              </button>
            </>
          ) : (
            <>
              <a href="#operations-desk" className="dm-button">
                Cases
              </a>
              <a href="#playbooks" className="dm-button dm-button-primary">
                Open Playbooks <ArrowRight size={15} />
              </a>
            </>
          )}
        </div>
      </div>

      <a
        className="guide-entry"
        href={buildWorkspaceHref({
          hash: 'playbooks',
          params: {
            playbook_view: 'guide',
            ...(demo
              ? { account: 'atlas-cloud.example', unit: demoNurtureKey }
              : { account: focusedDomain, unit: focusedUnitId }),
          },
        })}
      >
        <img src="/assets/provider-logos/marketo.png" alt="" />
        <span>
          <strong>
            {demo
              ? 'Walk through a Marketo campaign'
              : 'Set up Marketo nurture'}
          </strong>
          <small>
            {demo
              ? 'Follow Atlas Cloud from first signal to delivery and CRM outcomes using sample data.'
              : 'Connect a source, review scoring and verify your first audience.'}
          </small>
        </span>
        <b>
          {demo ? 'Start demo' : 'Open guide'} <ArrowRight size={15} />
        </b>
      </a>
      <div className="space-y-3">
        <div
          role="group"
          aria-label="Decision filters"
          className="decision-stats"
        >
          {(
            [
              ['all', 'All decisions', matchingAccounts.length, Layers3],
              ['blocked', 'On hold', blockedCount, CirclePause],
              ['overdue', 'Overdue', overdueCount, Clock3],
              ['ready', 'Ready to review', readyCount, CircleCheck],
            ] as const
          ).map(([id, label, count, Icon]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => {
                setFilter(id);
                setLimit(20);
              }}
            >
              <span>
                <Icon size={16} />
                {label}
              </span>
              <strong>{count.toLocaleString()}</strong>
              <i aria-hidden="true">
                <i
                  style={{
                    width:
                      (matchingAccounts.length
                        ? (count * 100) / matchingAccounts.length
                        : 0) + '%',
                  }}
                />
              </i>
            </button>
          ))}
        </div>
        <div className="pt-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="relative min-w-36 flex-1">
              <span className="sr-only">Search decisions</span>
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#94a3b8]"
              />
              <input
                type="search"
                className="dm-input dm-search-input w-full"
                placeholder="Find decisions…"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(20);
                }}
              />
            </label>

            <label className="shrink-0">
              <span className="sr-only">Sort decisions</span>
              <select
                className="dm-input h-[38px] text-[13px]"
                value={sort}
                onChange={(e) => setSort(e.target.value as DecisionSort)}
              >
                <option value="score">Highest score</option>
                <option value="coverage_asc">Lowest coverage</option>
                <option value="name">Account A–Z</option>
              </select>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748b] tabular-nums">
          <span>
            Showing{' '}
            <strong className="font-semibold text-[#0f172a]">
              {Math.min(limit, visible.length).toLocaleString()}
            </strong>{' '}
            of{' '}
            <strong className="font-semibold text-[#0f172a]">
              {visible.length.toLocaleString()}
            </strong>{' '}
            matching decisions
            {hasFilters
              ? ` (${matchingAccounts.length.toLocaleString()} total)`
              : ''}
          </span>
          {hasFilters && (
            <button
              type="button"
              className="inline-flex items-center gap-1 font-medium text-[#1d4ed8] hover:underline"
              onClick={() => {
                setFilter('all');
                setQuery('');
                setLimit(20);
              }}
            >
              <X size={13} /> Clear filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="dm-notice dm-notice-error" role="alert">
          {error}
        </div>
      )}

      {loading && (
        <div
          className="grid gap-4 lg:grid-cols-2"
          role="status"
          aria-label="Loading decision queue"
        >
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="dm-card space-y-3">
              <div className="dm-skeleton h-5 w-48" />
              <div className="dm-skeleton h-4 w-full" />
              <div className="dm-skeleton h-4 w-32" />
            </div>
          ))}
        </div>
      )}

      {!loading && (
        <div className="queue-list">
          <div className="queue-labels" aria-hidden="true">
            <span>Account &amp; need</span>
            <span>Recommended action</span>
            <span>Score</span>
            <span>Status</span>
            <span />
          </div>
          {visible.slice(0, limit).map((item) => {
            const account = accountById.get(item.demand_unit_key);
            const action = actionFor(item, account);
            const hasHold = action.tone === 'hold';
            const actionHref = buildWorkspaceHref({
              hash: action.target === 'preview' ? 'playbooks' : action.target,
              params: {
                account: item.account_domain,
                unit: item.demand_unit_key,
                ...(action.target === 'preview'
                  ? { playbook_view: 'preview' }
                  : {}),
              },
            });
            return (
              <details key={item.demand_unit_key} className="queue-row">
                <summary>
                  <span className="q-name">
                    <span className="q-monogram" aria-hidden="true">
                      {(account?.accountName || item.account_domain)
                        .slice(0, 2)
                        .toUpperCase()}
                    </span>
                    <strong>
                      {account?.accountName || item.account_domain}
                    </strong>
                    <small>{item.need_key.replaceAll('_', ' ')}</small>
                  </span>
                  <a
                    href={actionHref}
                    className="q-action quick-action"
                    data-tone={action.tone}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {action.label} <ArrowRight size={14} />
                  </a>
                  <span className="q-score">
                    <span className="sr-only">Score </span>
                    {item.composite_score.toFixed(1)}
                  </span>
                  <span className={hasHold ? 'q-hold' : 'q-ready'}>
                    {hasHold ? (
                      <CirclePause size={15} />
                    ) : (
                      <CircleCheck size={15} />
                    )}
                    {!hasHold
                      ? 'Review'
                      : item.overdue_tasks && !item.blockers.length
                        ? 'Overdue'
                        : 'Hold'}
                  </span>
                  <ChevronDown size={15} className="q-chevron" />
                </summary>
                <div className="q-detail">
                  <p>{item.recommended_action}</p>
                  <strong>
                    Buying group coverage · {item.coverage_score}%
                  </strong>
                  {item.blockers.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-[#f1f5f9] pt-3">
                      {item.blockers.map((blocker) => (
                        <p
                          className="text-xs text-[#92400e]"
                          key={blocker.code}
                        >
                          {blocker.message}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="mt-auto flex flex-wrap items-center gap-4 pt-5">
                    {account && (
                      <button
                        type="button"
                        className="dm-button"
                        onClick={() => onSelectAccount(account)}
                      >
                        Inspect evidence <ArrowRight size={14} />
                      </button>
                    )}
                    <a
                      className="dm-text-button"
                      href={buildWorkspaceHref({
                        hash: 'playbooks',
                        params: {
                          account: item.account_domain,
                          unit: item.demand_unit_key,
                          playbook_view: 'preview',
                        },
                      })}
                      onClick={(event) => {
                        focusAccount({
                          domain: item.account_domain,
                          unitId: item.demand_unit_key,
                        });
                        if (onNavigateTab) {
                          event.preventDefault();
                          const url = new URL(window.location.href);
                          url.searchParams.set('playbook_view', 'preview');
                          window.history.replaceState(
                            window.history.state,
                            '',
                            url,
                          );
                          onNavigateTab('SIGNALS');
                        }
                      }}
                    >
                      Open in Playbooks
                    </a>
                    <a
                      className="dm-text-button"
                      href="#tasks"
                      onClick={(event) => {
                        if (onNavigateTab) {
                          event.preventDefault();
                          onNavigateTab('TASKS');
                        }
                      }}
                    >
                      View activity
                    </a>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      )}

      {visible.length > limit && (
        <button
          type="button"
          className="dm-button w-full"
          onClick={() => setLimit((count) => count + 20)}
        >
          Show {Math.min(20, visible.length - limit)} more decisions (
          {visible.length - limit} remaining)
        </button>
      )}

      {!loading && !error && !visible.length && (
        <div className="dm-card dm-empty space-y-2">
          <p>No decisions match these criteria.</p>
          {hasFilters && (
            <button
              type="button"
              className="dm-text-button"
              onClick={() => {
                setFilter('all');
                setQuery('');
                setLimit(20);
              }}
            >
              Reset filters
            </button>
          )}
        </div>
      )}
    </div>
  );
};
