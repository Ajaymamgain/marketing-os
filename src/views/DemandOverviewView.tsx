import React from 'react';
import { ArrowRight } from 'lucide-react';
import { AccountDemandUnit, ActiveNavTab, TelemetrySignal } from '../types';
import { DemandMomentumChart } from '../components/DemandMomentumChart';

interface Props {
  accounts: AccountDemandUnit[];
  signals: TelemetrySignal[];
  theme?: 'dark' | 'light';
  onSelectAccount: (account: AccountDemandUnit) => void;
  onNavigateTab: (tab: ActiveNavTab) => void;
}

const readable = (value: string) => value.replaceAll('_', ' ').toLowerCase();

export const DemandOverviewView: React.FC<Props> = ({
  accounts,
  signals,
  onSelectAccount,
  onNavigateTab,
}) => {
  const [filter, setFilter] = React.useState('All');
  const score = (a: AccountDemandUnit) => a.scoreAudit?.composite ?? a.compositeScore;
  const coverage = (a: AccountDemandUnit) => a.scoreAudit?.coverage ?? a.committee.coverageScore;
  const group = (a: AccountDemandUnit) => coverage(a) === 0
    ? 'Coverage holds' : a.scoreAudit?.routingState === 'SALES_LANE' ? 'Sales ready' : 'Other demand';
  const ready = accounts.filter(a => group(a) === 'Sales ready').length;
  const blocked = accounts.filter(a => group(a) === 'Coverage holds').length;
  const other = accounts.length - ready - blocked;
  const companies = new Set(accounts.map(a => a.domain)).size;
  const ranked = accounts.filter(a => filter === 'All' || group(a) === filter)
    .sort((a,b) => score(b) - score(a)).slice(0, 7);

  return (
    <div className="dm-overview mx-auto max-w-[1440px] space-y-6">
      <div className="dm-page-heading">
        <div>
          <h1>Demand overview</h1>
          <p>See which accounts are ready for sales and where buying groups need attention.</p>
        </div>
        <button
          type="button"
          className="dm-button dm-button-primary"
          onClick={() => onNavigateTab('FUNNEL')}
        >
          View demand funnel <ArrowRight size={15} />
        </button>
      </div>

      <section className="report-band" aria-label="Demand readiness">
        <div className="readiness">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="50" stroke="#45454a"/>
            {accounts.length>0 && [ready,blocked,other].map((value,i)=>{
              const start = [0,ready,ready+blocked][i]*100/accounts.length;
              const length = value*100/accounts.length;
              return value>0 && <circle key={i} cx="60" cy="60" r="50" stroke={['#58d3ac','#ff8551','#9ca6b6'][i]} pathLength="100"
                strokeDasharray={Math.max(length-Math.min(.8,length/4),0)+' 100'} strokeDashoffset={-start}/>;
            })}
          </svg>
          <div><b>{accounts.length? Math.round(100*ready/accounts.length)+'%' : '—'}</b><span>Sales ready</span></div>
        </div>
        <div className="report-total">
          <strong>{accounts.length.toLocaleString()} demand {accounts.length === 1 ? 'unit' : 'units'}</strong>
          <span>From {companies.toLocaleString()} {companies === 1 ? 'account' : 'accounts'}</span>
        </div>
        <div className="report-split" role="group" aria-label="Filter ranked accounts">
          {['Sales ready','Coverage holds','Other demand'].map((label,i) =>
            <button key={label} aria-pressed={label === filter}
              onClick={() => setFilter(filter === label ? 'All' : label)}>
              <span>{label}</span>
              <strong>{[ready,blocked,other][i].toLocaleString()}</strong>
              <small>{['Verified for sales','Missing role evidence','Outside the sales lane'][i]}</small>
            </button>)}
        </div>
      </section>

      <section className="dm-card !p-0 overflow-hidden">
        <div className="dm-section-title px-6 py-5">
          <div aria-live="polite">
            <h2>{filter === 'All' ? 'Top accounts by score' : filter}</h2>
            <p>Ranked by score for each account and buying need.</p>
          </div>
          {filter !== 'All' && <button className="dm-text-button" onClick={() => setFilter('All')}>Clear filter</button>}
          <button type="button" className="dm-text-button" onClick={() => onNavigateTab('ACCOUNTS')}>
            Account directory <ArrowRight size={14} />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="dm-table w-full min-w-[680px]">
            <thead>
              <tr>
                <th>Account & need</th>
                <th className="text-right">Score</th>
                <th className="text-right">Coverage</th>
                <th>Routing</th>
                <th>Recommended play</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((a) => {
                const isHold = group(a) === 'Coverage holds';
                const isSales = !isHold && a.scoreAudit?.routingState === 'SALES_LANE';
                return (
                  <tr key={a.id}>
                    <td>
                      <button
                        type="button"
                        className="dm-account-link"
                        onClick={() => onSelectAccount(a)}
                      >
                        {a.accountName}
                      </button>
                      <p className="dm-caption mt-0.5">{a.solutionTarget}</p>
                    </td>
                    <td className="text-right">
                      <strong className="font-semibold text-[#0f172a]">{score(a)}</strong>
                      <span className="dm-caption"> / 100</span>
                    </td>
                    <td className="text-right">{coverage(a)}%</td>
                    <td>
                      <span
                        className={`text-xs font-semibold capitalize ${
                          isHold
                            ? 'text-[#b45309]'
                            : isSales
                              ? 'text-[#15803d]'
                              : 'text-[#1d4ed8]'
                        }`}
                      >
                        {isHold ? 'Coverage hold' : isSales ? 'Sales ready' : readable(a.scoreAudit?.routingState || 'review')}
                      </span>
                    </td>
                    <td className="capitalize text-[#334155]">
                      {readable(a.scoreAudit?.recommendedPlay || a.recommendedPlaybookId || 'Not evaluated')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!ranked.length && accounts.length > 0 && <p className="dm-empty">No accounts in this group.</p>}
          {!accounts.length && (
            <div className="dm-empty flex flex-col items-center gap-3 py-10">
              <p>No demand units match this filter. Connect a data source or import historical activity.</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  className="dm-button dm-button-primary"
                  onClick={() => onNavigateTab('SIMULATOR')}
                >
                  Open data imports
                </button>
                <button
                  type="button"
                  className="dm-button"
                  onClick={() => onNavigateTab('CONNECTORS')}
                >
                  Review connections
                </button>
              </div>
            </div>
          )}
        </div>

      </section>

      <DemandMomentumChart accounts={accounts} signals={signals} onNavigateTab={onNavigateTab} />

      <details className="dm-card work-disclosure !p-0">
        <summary>Recent signals <span>{Math.min(signals.length, 4)} latest</span></summary>
        <div className="px-5 divide-y divide-[#e2e8f0]">
            {signals.slice(0, 4).map((s) => (
              <div key={s.id} className="py-3.5">
                <p className="text-sm font-medium leading-5 text-[#0f172a]">
                  {s.title.replaceAll('_', ' ')}
                </p>
                <p className="dm-caption mt-1 tabular-nums">
                  {s.sourceFeed} ·{' '}
                  {s.timestamp && !Number.isNaN(Date.parse(s.timestamp))
                    ? new Date(s.timestamp).toLocaleString()
                    : s.timestamp || 'Time not recorded'}
                </p>
              </div>
            ))}
            {!signals.length && <p className="dm-empty">No recorded signals yet.</p>}
          </div>
      </details>
    </div>
  );
};
