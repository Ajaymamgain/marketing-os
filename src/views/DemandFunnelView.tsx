import React, { useState } from 'react';
import { AccountDemandUnit, ActiveNavTab, FunnelStage } from '../types';
import {
  DemandWaterfallFunnel,
  DEMAND_WATERFALL_STAGES,
} from '../components/DemandWaterfallFunnel';

interface Props {
  scoreFormula: string;
  onNavigateTab: (tab: ActiveNavTab) => void;
  accounts: AccountDemandUnit[];
  onSelectAccount: (account: AccountDemandUnit) => void;
}

const STAGE_ORDER: FunnelStage[] = [
  'target',
  'engaged',
  'prioritized_du',
  'qualified_du',
  'pipeline_deal',
  'closed_won',
  'expansion',
];

const count = (value: number) => value.toLocaleString();

export const DemandFunnelView: React.FC<Props> = ({
  accounts,
  scoreFormula,
  onNavigateTab,
  onSelectAccount,
}) => {
  const [selectedStage, setSelectedStage] =
    useState<FunnelStage>('prioritized_du');
  const [cohort, setCohort] = useState<'all' | 'stage' | 'cumulative'>(
    'cumulative',
  );
  const atOrLater = (stage: FunnelStage) => {
    const idx = STAGE_ORDER.indexOf(stage);
    return accounts.filter(
      (account) => Math.max(0, STAGE_ORDER.indexOf(account.stage)) >= idx,
    );
  };

  const selectedDef =
    DEMAND_WATERFALL_STAGES.find((s) => s.stage === selectedStage) ??
    DEMAND_WATERFALL_STAGES[0];
  const liveInStage = accounts.filter((account) =>
    selectedStage === 'closed_won'
      ? account.stage === 'closed_won' || account.stage === 'expansion'
      : account.stage === selectedStage,
  );
  const visibleAccounts =
    cohort === 'all'
      ? accounts
      : cohort === 'cumulative'
        ? atOrLater(selectedStage)
        : liveInStage;
  const cohortLabel =
    cohort === 'all' || (cohort === 'cumulative' && selectedStage === 'target')
      ? 'All demand units'
      : cohort === 'cumulative'
        ? selectedDef.label + ' or later'
        : selectedDef.label + ' cohort';
  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-6">
      <header className="dm-page-heading">
        <div>
          <h1>Demand funnel</h1>
          <p className="max-w-[70ch]">
            See how many demand units reached each stage or moved beyond it.
          </p>
        </div>
      </header>

      <section
        className="metric-ribbon funnel-ribbon"
        aria-label="Workspace funnel summary"
      >
        {[
          {
            stage: 'target' as const,
            label: 'Tracked units',
            value: accounts.length,
            detail: 'All current stages',
          },
          {
            stage: 'prioritized_du' as const,
            label: 'Prioritized or later',
            value: atOrLater('prioritized_du').length,
            detail: 'At or beyond priority',
          },
          {
            stage: 'qualified_du' as const,
            label: 'Qualified or later',
            value: atOrLater('qualified_du').length,
            detail: 'At or beyond qualification',
          },
          {
            stage: 'closed_won' as const,
            label: 'Closed won or later',
            value: atOrLater('closed_won').length,
            detail: 'Closed won and expansion',
          },
        ].map((metric) => (
          <button
            type="button"
            key={metric.label}
            className="dm-card dm-metric"
            aria-pressed={
              selectedStage === metric.stage && cohort === 'cumulative'
            }
            onClick={() => {
              setSelectedStage(metric.stage);
              setCohort('cumulative');
            }}
          >
            <div>{metric.label}</div>
            <strong>{count(metric.value)}</strong>
            <p>{metric.detail}</p>
            <i aria-hidden="true">
              <i
                style={{
                  width:
                    (accounts.length
                      ? (metric.value * 100) / accounts.length
                      : 0) + '%',
                }}
              />
            </i>
          </button>
        ))}
      </section>

      <DemandWaterfallFunnel
        scoreFormula={scoreFormula}
        onNavigateTab={onNavigateTab}
        accounts={accounts}
        selectedStage={selectedStage}
        onSelectStage={(stage) => {
          setSelectedStage(stage);
          setCohort('stage');
        }}
        onSelectAccount={onSelectAccount}
        title="Volume by stage"
        subtitle="Select a stage to see its accounts and score breakdown."
      />

      <section
        className="dm-card !p-0 overflow-hidden"
        aria-labelledby="live-units-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div>
            <h2
              id="live-units-heading"
              className="text-base font-semibold text-[#0f172a]"
            >
              {cohortLabel} · Recorded results
            </h2>
            <p className="dm-caption mt-0.5 tabular-nums" role="status">
              {count(visibleAccounts.length)}{' '}
              {visibleAccounts.length === 1 ? 'unit' : 'units'} shown
            </p>
          </div>
          <select
            className="dm-input"
            style={{ width: 'auto' }}
            aria-label="Funnel cohort"
            value={cohort}
            onChange={(e) => setCohort(e.target.value as typeof cohort)}
          >
            <option value="stage">This stage only</option>
            <option value="cumulative">This stage or later</option>
            <option value="all">All demand units</option>
          </select>
        </div>

        {visibleAccounts.length === 0 ? (
          <p className="dm-empty border-t border-[#e2e8f0]">
            No demand units are currently in this stage.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="dm-table w-full min-w-[560px]">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Need</th>
                  <th className="text-right">Coverage</th>
                  <th className="text-right">Score</th>
                </tr>
              </thead>
              <tbody>
                {visibleAccounts.map((account) => (
                  <tr
                    key={account.id}
                    onClick={() => onSelectAccount(account)}
                    className="cursor-pointer"
                  >
                    <td>
                      <button
                        type="button"
                        className="dm-account-link"
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelectAccount(account);
                        }}
                      >
                        {account.accountName}
                      </button>
                    </td>
                    <td className="text-[#475569]">{account.solutionTarget}</td>
                    <td className="text-right">
                      {account.scoreAudit?.coverage ?? account.committee.coverageScore}%
                    </td>
                    <td className="text-right font-semibold text-[#0f172a]">
                      {account.scoreAudit?.composite ?? account.compositeScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
