import React, { useState } from 'react';
import { ArrowRight, ArrowUpRight, Download, Grid2X2, List, Search, SlidersHorizontal } from 'lucide-react';
import { AccountDemandUnit, ActiveNavTab } from '../types';
import { normalizeAccountDomain, useAccountContext } from '../context/AccountContext';
import './account-matrix.css';

interface Props {
  accounts: AccountDemandUnit[];
  theme?: 'dark' | 'light';
  loading?: boolean;
  onSelectAccount: (account: AccountDemandUnit) => void;
  onNavigateTab?: (tab: ActiveNavTab) => void;
}

const PAGE_SIZE = 25;
const orderings = [
  ['composite','Highest score'],['intent','Highest intent'],['fit','Highest fit'],
  ['coverage','Lowest coverage'],['name','Account A–Z']
] as const;
type SortKey = typeof orderings[number][0];
const quadrants = [
  { id: 'intent', title: 'Develop the fit', detail: 'Active intent · lower fit', fit: false, intent: true },
  { id: 'strong', title: 'Review for activation', detail: 'Strong fit · active intent', fit: true, intent: true },
  { id: 'quiet', title: 'Monitor for signals', detail: 'Lower fit · quiet intent', fit: false, intent: false },
  { id: 'fit', title: 'Build engagement', detail: 'Strong fit · quiet intent', fit: true, intent: false },
];

const score = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null;
const fit = (a: AccountDemandUnit) => score(a.scoreAudit?.fit ?? a.scores?.firmographicFit);
const intent = (a: AccountDemandUnit) => score(a.scoreAudit?.intent ?? a.scores?.behavioralEngagement);
const coverage = (a: AccountDemandUnit) => score(a.scoreAudit?.coverage ?? a.committee?.coverageScore);
const composite = (a: AccountDemandUnit) => score(a.scoreAudit?.composite ?? a.compositeScore);
const display = (value: number | null) => value === null ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: 1 });
const need = (a: AccountDemandUnit) => !a.solutionTarget || a.solutionTarget === 'unclassified' ? 'Need not classified' : a.solutionTarget;
const lane = (a: AccountDemandUnit) => a.scoreAudit?.routingState?.replaceAll('_', ' ').toLowerCase() || 'Not evaluated';
const accountName = (a: AccountDemandUnit) => a.accountName || a.domain || 'Unnamed account';

function AccountScore({ value }: { value: number | null }) {
  return <span className="am-score">
    <strong>{display(value)}</strong>
    {value !== null && <span className="am-score-track" aria-hidden="true">
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </span>}
  </span>;
}

function AccountLane({ account }: { account: AccountDemandUnit }) {
  const state = lane(account);
  return <span data-lane={state} className={state === 'hold' ? 'am-lane am-lane-hold' : 'am-lane'}>{state}</span>;
}

export const AccountMatrixView: React.FC<Props> = ({ accounts, loading, onSelectAccount, onNavigateTab }) => {
  const { focusedDomain, focusedUnitId, focusAccount } = useAccountContext();
  const [mode, setMode] = useState<'matrix' | 'table'>(() => window.location.hash.toLowerCase() === '#matrix' ? 'matrix' : 'table');
  React.useEffect(() => {
    const syncMode = () => setMode(location.hash.toLowerCase() === '#matrix' ? 'matrix' : 'table');
    window.addEventListener('hashchange', syncMode);
    return () => window.removeEventListener('hashchange', syncMode);
  }, []);
  function changeMode(next: 'table' | 'matrix') {
    setMode(next);
    const url = new URL(location.href);
    url.hash = next === 'matrix' ? 'matrix' : 'accounts';
    history.replaceState(history.state, '', url);
  }
  function scoreLink(account: AccountDemandUnit) {
    return <button type="button" className="directory-score"
      aria-label={`Review score ${display(composite(account))} for ${accountName(account)} · ${need(account)}`}
      onClick={() => {
        focusAccount(account, {replace:true});
        onNavigateTab?.('DEMAND_UNITS');
      }}>
      <AccountScore value={composite(account)} />
      <ArrowUpRight size={13} aria-hidden="true" />
    </button>;
  }
  const [cellId, setCellId] = useState('all');
  const [order, setOrder] = useState<SortKey>('composite');
  const [query, setQuery] = useState('');
  const [fitThreshold, setFitThreshold] = useState(80);
  const [intentThreshold, setIntentThreshold] = useState(55);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const keyword = query.trim().toLowerCase();
  const searched = accounts.filter(account => [account.accountName, account.domain, account.solutionTarget]
    .some(value => (value || '').toLowerCase().includes(keyword)));
  const matches = (account: AccountDemandUnit, cell: typeof quadrants[number]) => {
    const fitScore = fit(account);
    const intentScore = intent(account);
    return fitScore !== null && intentScore !== null &&
      (fitScore >= fitThreshold) === cell.fit && (intentScore >= intentThreshold) === cell.intent;
  };
  const groups = quadrants.map(cell => ({ ...cell, units: searched.filter(account => matches(account, cell)) }));
  const incomplete = searched.filter(account => fit(account) === null || intent(account) === null);
  const selected = groups.find(cell => cell.id === cellId);
  const shown = [...(cellId === 'incomplete' ? incomplete : selected ? selected.units : searched)]
    .sort((a, b) => {
      const byName = accountName(a).localeCompare(accountName(b));
      if (order === 'name') return byName;
      if (order === 'coverage') return (coverage(a) ?? Infinity) - (coverage(b) ?? Infinity) || byName;
      const metric = { composite, fit, intent }[order];
      return (metric(b) ?? -1) - (metric(a) ?? -1) || byName;
    });
  const visible = shown.slice(0, limit);
  const noIntent = searched.length > 0 && searched.every(account => intent(account) === 0);
  const noCoverage = searched.length > 0 && searched.every(account => coverage(account) === 0);

  function reset() {
    setQuery('');
    setCellId('all');
    setLimit(PAGE_SIZE);
  }

  function selectGroup(id: string) {
    setCellId(cellId === id ? 'all' : id);
    setLimit(PAGE_SIZE);
  }

  function exportCsv() {
    const rows = [
      ['Account', 'Domain', 'Need', 'Fit', 'Intent', 'Coverage', 'Composite', 'Operating lane'],
      ...shown.map(a => [a.accountName, a.domain, need(a), fit(a) ?? '', intent(a) ?? '', coverage(a) ?? '', composite(a) ?? '', lane(a)]),
    ];
    const csv = rows.map(row => row.map(value => {
      const str = String(value ?? '');
      return `"${/^[=+@-]/.test(str) ? "'" : ''}${str.replaceAll('"', '""')}"`;
    }).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'dual-motion-demand-matrix.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const listTitle = cellId === 'incomplete' ? 'Incomplete scores' : selected?.title || 'Account list';

  return <div className="account-matrix">
    <header className="am-heading">
      <div><h1>Account directory</h1><p>Open an account for details or select a score to see its evidence.</p></div>
      <button className="dm-button am-export" aria-label="Export CSV" type="button" onClick={exportCsv} disabled={!shown.length}>
        <Download size={17} aria-hidden="true" /> <span>Export CSV</span>
      </button>
    </header>

    {!accounts.length ? (
      loading ? <section className="am-panel am-empty" role="status">Loading account scores…</section> :
        <section className="am-panel am-empty">
          <h2>No demand units available</h2>
          <p>Import account data to see fit and intent scores.</p>
          <button type="button" className="dm-button" onClick={() => onNavigateTab?.('SIMULATOR')}>Open data imports</button>
        </section>
    ) : <>
      <section className="am-panel am-accounts" aria-labelledby="am-accounts-title">
        <div className="am-toolbar" aria-label="Account filters">
          <label className="am-search">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Search accounts, domains, or needs</span>
            <input type="search" value={query} placeholder="Search accounts, domains, or needs" onChange={e => {
              setQuery(e.target.value);
              setLimit(PAGE_SIZE);
            }} />
          </label>
          <details className="am-thresholds">
            <summary><SlidersHorizontal size={16} aria-hidden="true" /> Thresholds</summary>
            <div>
              <label className="dm-field">Strong fit starts at
                <select className="dm-input" value={fitThreshold} onChange={e => {
                  setFitThreshold(Number(e.target.value));
                  setLimit(PAGE_SIZE);
                }}>{[50, 60, 75, 80, 90].map(v => <option key={v} value={v}>{v} / 100</option>)}</select>
              </label>
              <label className="dm-field">Active intent starts at
                <select className="dm-input" value={intentThreshold} onChange={e => {
                  setIntentThreshold(Number(e.target.value));
                  setLimit(PAGE_SIZE);
                }}>{[35, 55, 75, 90].map(v => <option key={v} value={v}>{v} / 100</option>)}</select>
              </label>
              <p>These filters only change how this directory groups accounts.</p>
              <button type="button" className="am-text-button" onClick={() => onNavigateTab?.('RULES')}>
                Scoring models <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </details>
          <div className="am-mode" role="group" aria-label="Account view">
            <button type="button" aria-pressed={mode === 'table'} onClick={() => changeMode('table')}><List size={16} aria-hidden="true" /> List</button>
            <button type="button" aria-pressed={mode === 'matrix'} onClick={() => changeMode('matrix')}><Grid2X2 size={16} aria-hidden="true" /> Matrix</button>
          </div>
        </div>

        {mode === 'table' && (
          <div className="work-filters directory-filters" role="group" aria-label="Filter by fit and intent">
            <button type="button" aria-pressed={cellId === 'all'} onClick={() => selectGroup('all')}>
              All <b>{searched.length.toLocaleString()}</b>
            </button>
            {groups.map(group => <button type="button" key={group.id} title={group.title} aria-pressed={cellId===group.id} onClick={()=>selectGroup(group.id)}>
              <span>{group.detail}</span>
              <b>{group.units.length.toLocaleString()}</b>
            </button>)}
            {!!incomplete.length && <button className="p-missing" type="button" aria-pressed={cellId==='incomplete'} onClick={()=>selectGroup('incomplete')}>Incomplete scores ({incomplete.length})</button>}
          </div>
        )}
        {mode === 'matrix' && <div className="am-chart" aria-labelledby="am-chart-title">
          <div className="am-section-heading"><h2 id="am-chart-title">Fit × intent</h2><span>{searched.length.toLocaleString()} demand units</span></div>
          <div className="portfolio-map">
            <div className="fit-map" role="img" aria-label={`Fit versus intent for ${searched.length-incomplete.length} scored demand units. Fit threshold ${fitThreshold}, intent threshold ${intentThreshold}. Use the group filters to see accounts below.`}>
              <span>Intent ↑</span><span>Account fit →</span>
              <div className="fit-plot">
                <div className="fit-zone" style={{width:(100-fitThreshold)+'%',height:(100-intentThreshold)+'%'}}/>
                <div className="fit-axis" style={{left:fitThreshold+'%'}}><small>{fitThreshold}</small></div>
                <div className="intent-axis" style={{bottom:intentThreshold+'%'}}><small>{intentThreshold}</small></div>
                {groups.map(group=><React.Fragment key={group.id}>
                  {group.units.map(a=><i key={a.id} data-group={group.id} className={cellId!=='all' && cellId!==group.id ? 'dim' : ''} style={{left:Math.max(0,Math.min(100,fit(a)!))+'%',bottom:Math.max(0,Math.min(100,intent(a)!))+'%'}} title={accountName(a)+' · '+need(a)+' · Fit '+display(fit(a))+' · Intent '+display(intent(a))}/>)}
                </React.Fragment>)}
              </div>
            </div>
            <div className="am-grid">
            {groups.map(group => <button type="button" className="am-quadrant" key={group.id} aria-pressed={cellId === group.id} onClick={() => selectGroup(group.id)}>
              <span className="am-quadrant-title">{group.title}<ArrowRight size={15} aria-hidden="true" /></span>
              <strong>{group.units.length.toLocaleString()}</strong>
              <span className="am-quadrant-description">{group.detail}</span>
            </button>)}
          </div>
          </div>
          {incomplete.length > 0 && <button type="button" className="am-text-button" aria-pressed={cellId === 'incomplete'} onClick={() => selectGroup('incomplete')}>
            {incomplete.length} with incomplete scores
          </button>}
          <p className="am-chart-note">Fit ≥ {fitThreshold} / 100 · Active intent ≥ {intentThreshold} / 100</p>
        </div>}

        {noIntent && <aside className="am-context">
          <span><strong>Intent scores are zero.</strong> {noCoverage ? 'Connect activity and contact evidence to assess engagement.' : 'Review first-party activity before activation.'}</span>
          <button type="button" className="am-text-button" onClick={() => onNavigateTab?.('CONNECTORS')}>Review connections <ArrowRight size={14} aria-hidden="true" /></button>
        </aside>}

        <div className="am-list-heading am-section-heading">
          <div><h2 id="am-accounts-title">{listTitle}</h2><p role="status">{shown.length.toLocaleString()} demand units</p></div>
          <select className="dm-input" aria-label="Sort accounts" value={order} onChange={e=>{setOrder(e.target.value as SortKey);setLimit(PAGE_SIZE)}}>
            {orderings.map(([key,label])=><option key={key} value={key}>{label}</option>)}
          </select>
          {(cellId !== 'all' || keyword) && <button type="button" className="am-text-button" onClick={reset}>Clear filters</button>}
        </div>

        {shown.length ? <>
          <div className="am-table-scroll">
            <table className="am-table">
              <thead><tr><th scope="col">Account</th><th scope="col">Need</th><th scope="col">Score</th><th scope="col">Fit</th><th scope="col">Intent</th><th scope="col">Coverage</th><th scope="col">Operating lane</th></tr></thead>
              <tbody>{visible.map(account => {
                const isFocused = Boolean(focusedUnitId ? account.id === focusedUnitId : focusedDomain && normalizeAccountDomain(account.domain) === focusedDomain);
                return <tr key={account.id} aria-current={isFocused ? 'true' : undefined} className={isFocused ? 'bg-[#f8fbff]' : undefined}>
                <td><div className="am-identity">
                  <span className="am-initial" aria-hidden="true">{accountName(account).slice(0, 1).toUpperCase()}</span>
                  <div><button type="button" className="am-account-link" onClick={() => { focusAccount(account); onSelectAccount(account); }}>
                  {accountName(account)}<ArrowUpRight size={13} aria-hidden="true" />
                </button><span className="am-account-subline">{account.domain || 'Domain unavailable'}</span></div></div></td>
                <td>{need(account)}</td>
                <td>{scoreLink(account)}</td>
                <td>{display(fit(account))}</td>
                <td>{display(intent(account))}</td>
                <td>{display(coverage(account))}{coverage(account) !== null && '%'}</td>
                <td><AccountLane account={account} /></td>
              </tr>;
              })}</tbody>
            </table>
          </div>
          <ul className="am-mobile-accounts">{visible.map(account => {
            const isFocused = Boolean(focusedUnitId ? account.id === focusedUnitId : focusedDomain && normalizeAccountDomain(account.domain) === focusedDomain);
            return <li key={account.id} className={isFocused ? 'border-[#93c5fd] bg-[#f8fbff]' : undefined}>
            <div className="am-mobile-top">
              <div><button type="button" className="am-account-link" onClick={() => { focusAccount(account); onSelectAccount(account); }}>
                {accountName(account)}<ArrowUpRight size={13} aria-hidden="true" />
              </button><span className="am-account-subline">{account.domain || 'Domain unavailable'}</span></div>
              <div className="am-mobile-score"><span>Score</span>{scoreLink(account)}</div>
            </div>
            <div className="am-mobile-need"><span>{need(account)}</span><AccountLane account={account} /></div>
            <dl>
              <div><dt>Fit</dt><dd>{display(fit(account))}</dd></div>
              <div><dt>Intent</dt><dd>{display(intent(account))}</dd></div>
              <div><dt>Coverage</dt><dd>{display(coverage(account))}{coverage(account) !== null && '%'}</dd></div>
            </dl>
          </li>;
          })}</ul>
          <footer className="am-table-footer">
            <span>Showing 1–{visible.length} of {shown.length.toLocaleString()}</span>
            {shown.length > limit && <button type="button" className="dm-button" onClick={() => setLimit(value => value + PAGE_SIZE)}>Show {Math.min(PAGE_SIZE, shown.length - limit)} more</button>}
          </footer>
        </> : <div className="am-empty">
          <h3>No accounts match these filters</h3><p>Try another search or return to the full list.</p>
          <button type="button" className="dm-button" onClick={reset}>Show all accounts</button>
        </div>}
      </section>
    </>}
  </div>;
};
