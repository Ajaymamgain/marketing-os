import {LinkedInPlaybook} from './LinkedInPlaybook';
import {ConversionSync} from './ConversionSync';
import {LinkedInConversion} from './LinkedInConversion';
import {CampaignEvents, AdMetrics} from './AdMetrics';
import {useEffect, useRef, useState} from 'react';
import type {FormEvent} from 'react';
import {ChevronRight, RefreshCw} from 'lucide-react';
import {conversionBatchLink, getConversionBatch, getConversionWorkspace, runConversionAction} from '../services/api';
import type {ConversionBatch, ConversionBatchDetail, ConversionDestination, ConversionReceipt, ConversionWorkspace} from '../services/api';
import {DEMO_MODE_EVENT, isDemoMode} from '../demo/demoMode';
import {ConversionFlow} from './ConversionFlow';
import {ConversionOverview} from './ConversionOverview';
import type {ConversionReviewSettings} from './ConversionOverview';
import './conversion-workspace.css';

type Platform = ConversionDestination['platform'];
type Operation = ConversionBatch['operation'];
type TabView = 'metrics' | 'status' | 'delivery' | 'audiences' | 'destinations' | 'history' | 'overview';
type View = TabView | 'trace';

const platformOrder: Platform[] = ['google', 'meta', 'linkedin'];
const platforms: Record<Platform, string> = {google: 'Google Ads', meta: 'Meta', linkedin: 'LinkedIn'};
const operations: Record<Operation, string> = {conversion: 'Offline conversion', add: 'Add audience members', remove: 'Remove audience members'};
const tabs: Record<TabView, string> = {
  status: 'Delivery status',
  metrics: 'Ad metrics',
  audiences: 'LinkedIn campaign',
  delivery: 'Conversion sync',
  destinations: 'Destinations',
  history: 'Run history',
  overview: 'Conversion funnel',
};
const status: Record<string, string> = {
  ready: 'Ready', blocked: 'Held', sending: 'Sending',
  accepted: 'Accepted', processed: 'Processed', failed: 'Failed', uncertain: 'Check provider',
};
const outcomes: Record<string, string> = {
  qualified_lead: 'Qualified lead', converted_lead: 'Converted lead', completed_sale: 'Completed sale',
  meeting_booked: 'Meeting booked', meeting_held: 'Meeting held', proposal_sent: 'Proposal sent',
};
const emptyDemoWorkspace: ConversionWorkspace = {
  can_manage: false,
  live_enabled: false,
  destinations: platformOrder.map(platform=>({id:platform,platform,kind:'conversion',name:platforms[platform]+' · Qualified lead',target:'Sample',outcome:'qualified_lead'})),
  batches: Array.from({length:18},(_,i)=>({
    id:'sample-'+i,managed_sync:true,created:new Date(Date.now()-i*21600000).toISOString(),operation:'conversion',mode:'review',assigned:true,
    destination:{id:platformOrder[i%3],platform:platformOrder[i%3],kind:'conversion',name:platforms[platformOrder[i%3]]+' · Qualified lead',target:'Sample',outcome:'qualified_lead'},
    counts:{ready:14+(i*13)%47,blocked:i%6+1}
  })),
  templates: {
    conversion: 'email,gclid,conversion_time,outcome,value,currency,consent\n',
    add: 'email,consent\n',
    remove: 'email\n',
  },
  receipt_summary: null,
};

function incomingView(): View {
  const query = new URLSearchParams(location.search);
  const value = query.get('conversion_view');
  if (value === 'trace' || query.get('conversion_trace')) return 'trace';
  if (value === 'delivery' && incomingOperation() !== 'conversion') return 'audiences';
  return value === 'metrics' || value === 'status' || value === 'overview' || value === 'delivery' || value === 'audiences' || value === 'destinations' || value === 'history'
    ? value
    : 'status';
}
function incomingPlatform(): Platform {
  const value = new URLSearchParams(location.search).get('platform');
  return value === 'meta' || value === 'linkedin' ? value : 'google';
}
function incomingOperation(): Operation {
  const query = new URLSearchParams(location.search);
  const value = query.get('operation');
  return value === 'add' || value === 'remove' ? value : query.get('conversion_view') === 'audiences' ? 'add' : 'conversion';
}
const total = (counts: Record<string, number>) => Object.values(counts).reduce((sum, count) => sum + count, 0);
const formatDate = (value?: string | null) => value ? new Date(value).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'}) : '—';

function summarizeWorkspaceCounts(workspace: ConversionWorkspace | null): Record<string, number> {
  const summary: Record<string, number> = {};
  if (!workspace) return summary;
  const receiptGroups = workspace.receipt_summary?.operations
    ? Object.values(workspace.receipt_summary.operations)
    : [];
  const hasReceiptTotals = receiptGroups.some(group => total(group || {}) > 0);
  const groups = hasReceiptTotals ? receiptGroups : workspace.batches.map(item => item.counts);
  for (const group of groups) {
    for (const [key, value] of Object.entries(group || {})) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        summary[key] = (summary[key] || 0) + value;
      }
    }
  }
  return summary;
}

function Receipts({rows, diagnostics}: {rows: ConversionReceipt[]; diagnostics?: (line: number) => void}) {
  return <div className="cv-table-container"><table className="cv-table">
    <thead><tr><th scope="col">Row</th><th scope="col">Outcome</th><th scope="col">Matching data</th><th scope="col">Consent</th><th scope="col">Value</th><th scope="col">Result</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.line}>
      <td>{row.line}</td><td>{row.outcome ? outcomes[row.outcome] : '—'}{row.occurred_at && <small><time dateTime={row.occurred_at}>{formatDate(row.occurred_at)}</time></small>}</td>
      <td>{row.matched_by}</td><td className="capitalize">{row.consent}</td>
      <td className="cv-money">{row.value != null ? row.value.toLocaleString(undefined, {maximumFractionDigits: 6}) + ' ' + row.currency : '—'}</td>
      <td><span className={`cv-status is-${row.state}`}>{status[row.state] || row.state}</span><small>{row.message}</small>
        {row.reference && <small>Receipt {row.reference}</small>}
        {diagnostics && row.check_after && row.state === 'accepted' && <div className="cv-diagnostics">
          {Date.parse(row.check_after) <= Date.now() ? <button className="dm-text-button" onClick={() => diagnostics(row.line)}>Check Google status</button>
            : <small>Next check {formatDate(row.check_after)}</small>}
        </div>}
      </td>
    </tr>)}</tbody>
  </table></div>;
}

function Counts({counts}: {counts: Record<string, number>}) {
  const entries = [
    ['Imported', total(counts)], ['Ready', counts.ready || 0],
    ['Accepted or processed', (counts.accepted || 0) + (counts.processed || 0)],
    ['Needs attention', (counts.blocked || 0) + (counts.failed || 0) + (counts.uncertain || 0)],
  ];
  return <div className="cv-counts" aria-live="polite">{entries.map(([name, value]) => <div key={name}><span>{name}</span><strong>{value}</strong></div>)}</div>;
}

const blankDestination = {
  platform: 'google', kind: 'conversion', name: '', target: '', token: '', account: '', manager: '',
  outcome: 'qualified_lead', event: 'Lead', source: 'system_generated', terms: false,
} satisfies Record<string, string | boolean>;

function DestinationForm({busy, onSave}: {busy: boolean; onSave: (body: Record<string, unknown>) => Promise<boolean>}) {
  const [form, setForm] = useState(blankDestination);
  const set = (field: keyof typeof form, value: string | boolean) => setForm(old => ({...old, [field]: value}));
  const fields = form.platform === 'google' ? 'Google Ads conversion action or Customer Match list'
    : form.platform === 'meta' ? 'Meta dataset or Custom Audience' : 'LinkedIn conversion rule or DMP segment';
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await onSave(form)) setForm(old => ({...old, token: '', name: '', target: ''}));
  }
  const field = (label: string, id: keyof typeof form, attrs?: {placeholder?: string; required?: boolean; type?: string; inputMode?: 'numeric'}) => <label>{label}<input className="dm-input" value={String(form[id])} onChange={e => set(id, e.target.value)} {...attrs}/></label>;
  return <form className="cv-pane" onSubmit={submit}>
    <div className="cv-pane-title"><h2>Save a destination</h2><p>{fields}. Saving stores the credential for your workspace.</p></div>
    <fieldset className="cv-form-grid" disabled={busy}>
      <label>Platform<select className="dm-input" value={form.platform} onChange={e => set('platform', e.target.value)}>
        {Object.entries(platforms).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label>Asset type<select className="dm-input" value={form.kind} onChange={e => set('kind', e.target.value)}><option value="conversion">Conversion action</option><option value="audience">Audience</option></select></label>
      {field('Display name', 'name', {required: true})}
      {field('Platform asset ID', 'target', {required: true, inputMode: 'numeric'})}
      {form.platform === 'google' && <>{field('Google Ads account ID', 'account', {required: true, inputMode: 'numeric'})}{field('Manager account ID (optional)', 'manager', {inputMode: 'numeric'})}</>}
      {form.kind === 'conversion' && <label>CRM outcome<select className="dm-input" value={form.outcome} onChange={e => set('outcome', e.target.value)}>
        {Object.entries(outcomes).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}
      {form.platform === 'meta' && form.kind === 'conversion' && <>
        {field('Meta event name', 'event', {required: true})}
        <label>Offline source<select className="dm-input" value={form.source} onChange={e => set('source', e.target.value)}><option value="system_generated">CRM or system</option><option value="physical_store">In store</option><option value="phone_call">Phone call</option><option value="other">Other offline activity</option></select></label>
      </>}
      <label>Bearer token<input className="dm-input" type="password" autoComplete="off" required value={form.token} onChange={e => set('token', e.target.value)}/></label>
      {form.platform === 'google' && form.kind === 'audience' && <label className="cv-inline-check"><input type="checkbox" checked={form.terms} onChange={e => set('terms', e.target.checked)}/> Customer Match terms accepted in Google Ads</label>}
    </fieldset>
    <p className="cv-caption">{form.platform === 'google' ? 'Use a Data Manager–scoped OAuth access token.' : form.platform === 'meta' ? 'Use a token authorized for the selected dataset or audience.' : form.kind === 'conversion' ? 'Use a Conversions API token with conversion write access.' : 'Use a Matched Audiences token with rw_dmp_segments access.'}</p>
    <button className="dm-button dm-button-primary" disabled={busy}>Save destination</button>
  </form>;
}

export function ConversionWorkspaceView({refreshKey}: {refreshKey?: number}) {
  const [demo, setDemo] = useState<boolean>(() => isDemoMode());
  const [view, setView] = useState<View>(() => incomingView());
  const [workspace, setWorkspace] = useState<ConversionWorkspace | null>(() => (isDemoMode() ? emptyDemoWorkspace : null));
  const [operation, setOperation] = useState<Operation>(incomingOperation);
  const [batch, setBatch] = useState<ConversionBatchDetail | null>(null);
  const [assignment, setAssignment] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => {mounted.current = true; return () => {mounted.current = false;};}, []);

  useEffect(() => {
    const syncDemo = () => {
      const nextDemo = isDemoMode();
      setDemo(nextDemo);
    };
    window.addEventListener(DEMO_MODE_EVENT, syncDemo);
    window.addEventListener('popstate', syncDemo);
    return () => {
      window.removeEventListener(DEMO_MODE_EVENT, syncDemo);
      window.removeEventListener('popstate', syncDemo);
    };
  }, []);

  const refresh = async () => {
    if (demo) {
      setWorkspace(emptyDemoWorkspace);
      setBatch(null);
      return;
    }
    setWorkspace(await getConversionWorkspace());
  };
  useEffect(() => {
    if (demo) {
      setWorkspace(emptyDemoWorkspace);
      setBatch(null);
      setError('');
      return;
    }
    void refresh().catch(reason => setError(reason.message));
  }, [view, refreshKey, demo]);
  useEffect(() => {
    if (demo) return;
    const query = new URLSearchParams(location.search);
    const id = query.get('batch') || query.get('conversion_trace');
    const initial = incomingView();
    if ((initial === 'history' || initial === 'trace') && id) {
      void getConversionBatch(id).then(setBatch).catch(reason => setError(reason.message));
    }
  }, [demo]);

  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {await work(); return true;}
    catch (reason) {setError(reason instanceof Error ? reason.message : 'Conversion request failed.'); return false;}
    finally {setBusy(false);}
  }
  const changeView = (next: View, requested?: Operation, batchId?: string) => {
    const safeNext = next;
    const nextOperation = safeNext === 'delivery' ? 'conversion'
      : safeNext === 'audiences' ? requested || (operation === 'remove' ? 'remove' : 'add') : operation;
    if (nextOperation !== operation) {
      setOperation(nextOperation);
      setBatch(null);


    }
    setView(safeNext);
    const url = new URL(location.href);
    for (const key of ['conversion_view', 'platform', 'operation', 'batch', 'conversion_outcome', 'conversion_matching', 'conversion_trace']) url.searchParams.delete(key);
    if (safeNext !== 'status') url.searchParams.set('conversion_view', safeNext);
    if (safeNext === 'audiences') url.searchParams.set('operation', nextOperation);
    if ((safeNext === 'trace' || safeNext === 'history') && batchId) url.searchParams.set('batch', batchId);
    history.replaceState(history.state, '', url);
    setError('');
    setConfirmation('');
    setAssignment('');
  };
  const openBatch = (id: string, target: 'history' | 'trace' = 'history') => {
    changeView(target, undefined, id);
    if (demo) {
      const b=workspace?.batches.find(item=>item.id===id);
      if(b)setBatch({...b,rows:[]});
    } else void act(async () => setBatch(await getConversionBatch(id)));
  };
  const startWithSettings = (next: Operation, settings: ConversionReviewSettings) => {
    changeView(next==='conversion'?'delivery':'audiences',next);
  };
  const assignmentOptions = batch && !batch.assigned ? workspace?.destinations.filter(item => item.platform === batch.destination.platform && item.kind === batch.destination.kind && (!batch.review_policy?.outcome || item.outcome === batch.review_policy.outcome)) || [] : [];
  const canMutate = Boolean(!demo && workspace?.can_manage);
  const statusCounts = summarizeWorkspaceCounts(workspace);

  async function sendBatch(start: ConversionBatchDetail) {
    if (demo) return;
    await act(async () => {
      let current = start;
      while (mounted.current && current.counts.ready > 0) {
        const next = await runConversionAction<ConversionBatchDetail>({action: 'send', batch: current.id, confirmation});
        setBatch(next);
        // Stop the client loop on an uncertain or rejected row, leaving the remaining rows resumable.
        const failure = (next.counts.failed || 0) > (current.counts.failed || 0) ||
          (next.counts.uncertain || 0) > (current.counts.uncertain || 0);
        if (failure || next.counts.ready === current.counts.ready) break;
        current = next;
      }
      setConfirmation('');
      if (mounted.current) await refresh();
    });
  }

  return <div className="cv-root">
    <header className="dm-page-heading">
      <div><h1>Ad Delivery</h1><p>Review campaigns, route CRM milestones and verify delivery.</p></div>
      <a className="dm-button dm-button-primary" href={demo?'/?demo=1&playbook_view=linkedin#playbooks':'/?playbook_view=linkedin#playbooks'}>LinkedIn playbook →</a>
    </header>
    <nav className="cv-tabs" aria-label="Ad Delivery workspace">
      {(Object.keys(tabs) as TabView[]).map(key => <button key={key} type="button" aria-current={view === key ? 'page' : undefined} onClick={() => changeView(key)} disabled={busy}>{tabs[key]}</button>)}
    </nav>
    {error && <div className="dm-notice dm-notice-error" role="alert">{error} {!workspace && !demo && <button type="button" className="dm-button" onClick={() => void act(refresh)}>Retry</button>}</div>}

    {view==='metrics' && <AdMetrics workspace={workspace}/> }
    {view === 'status' && <>

      <section className="cv-pane">
        <div className="cv-pane-title cv-results-heading">
          <div><h2>Delivery status</h2><p>Configured ad platform destinations and workspace delivery readiness.</p></div>
          <div className="cv-actions">
            <span className={`cv-status ${workspace?.live_enabled ? 'is-accepted' : 'is-blocked'}`}>
              {workspace ? (workspace.live_enabled ? 'Live delivery enabled' : 'Live delivery disabled') : 'Loading status…'}
            </span>
            {!demo && <button type="button" className="dm-button" disabled={busy} onClick={() => void act(refresh)}><RefreshCw size={15}/> Refresh</button>}
          </div>
        </div>
        {demo && <p className="cv-caption">Sample CRM milestones · Review only. No events will be sent.</p>}
        <Counts counts={statusCounts}/>
        <div className="cv-destinations">
          {platformOrder.map(id => {
            const items = workspace?.destinations.filter(item => item.platform === id) || [];
            const conversionCount = items.filter(item => item.kind === 'conversion').length;
            const audienceCount = items.filter(item => item.kind === 'audience').length;
            const summaryText = items.length > 0
              ? `${conversionCount} conversion ${conversionCount === 1 ? 'action' : 'actions'} · ${audienceCount} ${audienceCount === 1 ? 'audience' : 'audiences'}`
              : 'No delivery destinations';
            return <div key={id}>
              <strong>{demo?platforms[id]:id==='linkedin'?<a className="dm-button" href="/?demo=0&provider=linkedin-ads#connections">LinkedIn →</a>:id==='google'?<a className="dm-button" href="/?demo=0&provider=google-ads#connections">{demo?'Exit sample · ':''}Google Ads →</a>:platforms[id]}</strong>
              <span>{summaryText}</span>
            </div>;
          })}
        </div>
        <div className="cv-actions">
          <button type="button" className="dm-button dm-button-primary" onClick={() => changeView('delivery')}>Conversion strategy</button>
          <button type="button" className="dm-button" onClick={() => changeView('audiences')}>LinkedIn campaign</button>
          <button type="button" className="dm-button" onClick={() => changeView('destinations')}>Destinations</button>
        </div>
      </section>
      <section className="cv-pane">
        <div className="cv-pane-title cv-results-heading">
          <div><h2>Recent batches</h2><p>CRM milestones and provider delivery receipts.</p></div>
          <button type="button" className="dm-button" onClick={() => changeView('history')}>Run history <ChevronRight size={15}/></button>
        </div>
        {!workspace?.batches.length ? <p className="dm-empty">{demo ? 'No delivery batches are shown in read-only demo mode.' : 'No delivery batches recorded yet.'}</p> : <div className="cv-history">
          {workspace.batches.slice(0, 8).map(item => <button key={item.id} type="button" disabled={busy} aria-pressed={batch?.id === item.id} onClick={() => openBatch(item.id, 'history')}>
            <span><strong>{item.destination.name}</strong><small>{platforms[item.destination.platform]} · {operations[item.operation]} · {item.mode === 'live' ? 'Live' : 'Review'}</small></span>
            <span><strong>{total(item.counts)} rows</strong><small>{formatDate(item.created)}</small></span><ChevronRight size={16}/>
          </button>)}
        </div>}
      </section>
    </>}

    {view==='status' && !demo && <CampaignEvents workspace={workspace}/>}
    {view === 'trace' && <ConversionFlow
      batch={demo ? null : batch}
      onOpenBatch={id => openBatch(id, 'history')}
    />}

    {view === 'overview' && <ConversionOverview workspace={workspace} refreshKey={refreshKey}
      onStart={startWithSettings}
      onDestinations={() => changeView('destinations')}
      onHistory={() => changeView('history')}
      onBatch={id => openBatch(id, 'history')} />}

    {view==='delivery' && <ConversionSync demo={demo}/>}
    {view==='audiences' && (demo || canMutate ? <LinkedInPlaybook demo={demo}/> : <p>Workspace owner access is required to review LinkedIn campaigns.</p>)}
    {view === 'destinations' && <>
      {canMutate && workspace && <LinkedInConversion receipt={workspace.batches.find(x=>x.managed_sync && x.destination.platform==='linkedin' && x.destination.auth==='linkedin_oauth' && x.counts.accepted)?.id} destinations={workspace.destinations} refresh={refresh}/>}
      <section className="cv-pane">
        <div className="cv-pane-title"><h2>Saved destinations</h2><p>Platform permissions are checked on delivery.</p></div>
        {!workspace?.destinations.length ? <p className="dm-empty">No conversion actions or audiences have been configured.</p> :
          <div className="cv-destinations">{workspace.destinations.map(item => <div key={item.id}><strong>{item.name}</strong><span>{platforms[item.platform]} · {item.target} · {item.kind === 'audience' ? 'Audience' : outcomes[item.outcome || ''] || 'Conversion action'}</span></div>)}</div>}
      </section>
      {canMutate && <details className="cv-pane"><summary style={{cursor:"pointer"}}>Manual setup · Other destinations</summary><DestinationForm busy={busy} onSave={body => act(async () => {
        if (demo) return;
        await runConversionAction({action: 'save_destination', ...body});
        await refresh();
      })}/></details>}
    </>}
    {view==='history' && batch?.destination.platform==='linkedin' && batch.rows.filter(row=>row.test_delivery).map(row=>
      <section className="cv-pane li-conversion" key={batch.id+row.line} aria-label="LinkedIn delivery receipt">
        <header><img width="38" height="38" src="/assets/provider-logos/linkedin_ads.png" alt=""/>
          <div><h2>LinkedIn delivery receipt</h2><p>Automatic · Test account {batch.destination.account} · Rule {batch.destination.target}</p></div>
          {row.state==='accepted'&&<strong>Accepted by LinkedIn</strong>}
        </header>
        <div className="li-steps">
          <div><small>Conversion</small><b>{outcomes[row.outcome||'']||row.outcome}</b><p>Consent {row.consent}</p></div>
          <div><small>Delivery result</small><b>{row.message}</b><p>{row.updated_at&&new Date(row.updated_at).toLocaleString()}</p></div>
          <div><small>Dual Motion batch</small><b>{batch.id}</b></div>
        </div>
        <p style={{overflowWrap:'anywhere'}}>Event ID · {row.event_id}</p>
        {row.state==='accepted'&&<p>LinkedIn accepted this test event. Matching and campaign attribution are unconfirmed.</p>}
      </section>)}
    {demo && view==='history' && batch && <section className="cv-pane"><h2>{batch.destination.name}</h2><p>Sample review · {batch.counts.ready} ready · {batch.counts.blocked} held for consent · No sends</p></section>}
    {view === 'history' && <section className="cv-pane">
      <div className="cv-pane-title cv-results-heading"><div><h2>Conversion batches</h2><p>CRM milestones and their provider receipts.</p></div>{!demo && <button type="button" className="dm-button" disabled={busy} onClick={() => void act(refresh)}><RefreshCw size={15}/> Refresh</button>}</div>
      {!workspace?.batches.length ? <p className="dm-empty">No CRM batches yet.</p> : <div className="cv-history">
        {workspace.batches.map(item => <button key={item.id} type="button" disabled={busy} aria-pressed={batch?.id === item.id} onClick={() => openBatch(item.id, 'history')}>
          <span><strong>{item.destination.name}</strong><small>{platforms[item.destination.platform]} · {operations[item.operation]}</small></span>
          <span><strong>{total(item.counts)} rows</strong><small>{formatDate(item.created)}</small></span><ChevronRight size={16}/>
        </button>)}
      </div>}
    </section>}

    {!demo && batch && (view === 'delivery' || view === 'audiences' || view === 'history') && <section className="cv-pane">
      <div className="cv-pane-title cv-results-heading"><div><h2>{batch.mode === 'review' ? 'Delivery review' : 'Delivery receipts'}</h2><p>{batch.destination.name} · {operations[batch.operation]} · {batch.id.slice(0, 8)}</p></div>
        <div className="cv-actions">
          <a
            className="dm-button"
            href={conversionBatchLink(batch.id, 'trace')}
            onClick={e => {
              e.preventDefault();
              changeView('trace', undefined, batch.id);
            }}
          >
            View in flow <ChevronRight size={15}/>
          </a>
          <button type="button" className="dm-button" disabled={busy} onClick={() => void act(async () => setBatch(await getConversionBatch(batch.id)))}><RefreshCw size={15}/> Refresh batch</button>
        </div></div>
      <Counts counts={batch.counts}/>
      {batch.review_policy && <p className="cv-caption">
        {batch.review_policy.outcome ? `CRM outcome · ${outcomes[batch.review_policy.outcome]}` : ''}
        {batch.review_policy.matching === 'gclid' ? ' · GCLID required' : batch.review_policy.matching === 'email' ? ' · Email-only matching' : ''}
        {batch.review_policy.max_click_age ? ` · ${batch.review_policy.max_click_age}-day click-age limit` : ''}
      </p>}
      {!batch.assigned && canMutate && batch.counts.ready > 0 && <div className="cv-inline cv-send">
        {assignmentOptions.length > 0 ? <>
          <label>Assign destination<select className="dm-input" value={assignment} onChange={e => setAssignment(e.target.value)}>
            <option value="">Choose a destination</option>
            {assignmentOptions.map(item => <option key={item.id} value={item.id}>{item.name} · {item.target}</option>)}
          </select></label>
          <button type="button" className="dm-button" disabled={!assignment || busy} onClick={() => void act(async () => {
            setBatch(await runConversionAction<ConversionBatchDetail>({action: 'assign', batch: batch.id, target: assignment}));
            await refresh();
          })}>Assign reviewed batch</button>
        </> : <>
          <p>Save a {platforms[batch.destination.platform]} destination to deliver eligible rows.</p>
          <button type="button" className="dm-button" onClick={() => changeView('destinations')}>Configure destination</button>
        </>}
      </div>}
      {batch.managed_sync && <p>Managed by Conversion sync. Review records stay in this workspace. Only new events after activation can be sent automatically.</p>}
      {!batch.managed_sync && batch.assigned && workspace?.live_enabled && canMutate && batch.counts.ready > 0 && <div className="cv-inline cv-send">
        {batch.mode === 'review' && <label>Confirm live delivery<input className="dm-input" value={confirmation} onChange={e => setConfirmation(e.target.value)} placeholder="Type SEND" autoComplete="off"/></label>}
        <button type="button" className="dm-button dm-button-primary" disabled={busy || (batch.mode === 'review' && confirmation !== 'SEND')} onClick={() => void sendBatch(batch)}>
          {busy ? 'Delivering…' : batch.mode === 'review' ? `Send ${batch.counts.ready} ${batch.counts.ready === 1 ? 'row' : 'rows'}` : 'Resume remaining rows'}</button>
      </div>}
      <Receipts rows={batch.rows} diagnostics={!busy && workspace?.live_enabled && canMutate && batch.destination.platform === 'google'
        ? line => void act(async () => setBatch(await runConversionAction<ConversionBatchDetail>({action: 'diagnostics', batch: batch.id, line}))) : undefined}/>
    </section>}
  </div>;
}
