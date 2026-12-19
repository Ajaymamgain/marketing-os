import { fetchStrategiesCatalog, fetchStrategyJob, makeRequestKey } from '../components/StrategyDraftPanel';
import { useEffect, useState, useRef } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  RefreshCw,
  Search,
  Plus,
  LockKeyhole,
  ExternalLink,
  ShieldCheck,
  TriangleAlert,
  X,
} from 'lucide-react';
import { connectorPost } from '../services/api';
import { SAMPLE_UNITS, nurtureExclusion } from '../demo/demoFixtures';
import './linkedin-play.css';

type AudienceRow = { domain: string; status: string; reason: string; name?: string };
type Plan = {
  routes?: { stage: string; mode: string; test: boolean }[];
  options: { id: string; name: string }[];
  brief?: string;
  name?: string;
  fit?: number;
  intent?: number;
  proof?: string;
  source?: string;
  page?: boolean;
  account?: string;
  copy?: string;
  rule?: string;
  targetCount: number;
  url?: string;
  test?: boolean;
  rows: AudienceRow[];
  blockers: string[];
  receipt?: {
    verified: boolean;
    step: string;
    creative?: string;
    adCampaignGroups?: string;
    adCampaigns?: string;
    sync?: string;
    http?: number;
    conversion?: string;
    image?: string;
    linked?: boolean;
    companies?: number;
  };
};

const connections = '/?demo=0&provider=linkedin-ads#connections';
const headline = 'Who needs sales? Who needs time?';
const groups = [
  ['all', 'Reviewed'],
  ['qualifies', 'Eligible'],
  ['held', 'On hold'],
  ['excluded', 'Excluded'],
] as const;
const canSave = (plan: Plan) =>
  Boolean(
    plan.test &&
    plan.account &&
    plan.source &&
    plan.proof &&
    plan.page &&
    plan.url &&
    plan.targetCount > 0 &&
    !plan.blockers.length &&
    !plan.receipt,
  );

function example(id: string): Plan {
  const options = [
    { id: 'lead_routing', name: 'Lead routing • Operations webinar' },
    { id: 'platform_consolidation', name: 'Cloud platform • Content nurture' },
    { id: 'access_governance', name: 'Security • Evaluation follow-up' },
  ];
  const item = options.find((o) => o.id === id) || options[0];
  const fit = item === options[0] ? 65 : 69,
    intent = item === options[1] ? 42 : 35;
  let eligible = 0;
  const rows = SAMPLE_UNITS.filter((u) => u.needKey === item.id).map((u) => {
    const reason =
      nurtureExclusion(u) ||
      (u.fit < fit ? 'Fit below ' + fit : u.intent < intent ? 'Intent below ' + intent : '');
    // Illustrate the two holds in read-only fixtures only. Real assignments come from MCP.
    if (!reason && ++eligible === 2)
      return { name: u.name, domain: u.domain, status: 'held', reason: 'Lift holdout · no ad' };
    if (!reason && eligible === 4)
      return {
        name: u.name,
        domain: u.domain,
        status: 'held',
        reason: 'Company and location approval pending',
      };
    return {
      name: u.name,
      domain: u.domain,
      status: reason ? 'excluded' : 'qualifies',
      reason: reason || 'Fit ' + u.fit + ' · Intent ' + u.intent + ' · Verified coverage and consent',
    };
  });
  const order = ['qualifies', 'held', 'excluded'];
  rows.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  return {
    options,
    rows,
    routes: [{ stage: 'SQL', mode: 'paused', test: true }],
    source: item.id,
    name: item.name,
    fit,
    intent,
    rule: 'SQL · Sample',
    account: 'Sample advertiser',
    page: true,
    blockers: [],
    targetCount: rows.filter((r) => r.status === 'qualifies').length,
    brief: [
      'Follow up with webinar attendees who are still evaluating. Exclude companies already working with sales.',
      'Reach cloud buyers comparing platforms. Prioritize strong intent and verified buying groups.',
      'Help security teams prepare for evaluation. Only include companies cleared for marketing follow-up.',
    ][options.indexOf(item)],
    copy: [
      'Your webinar is over. Who needs a sales call, and who needs more time? Turn buying signals into the right follow-up.',
      'Your cloud buyers are comparing options. See which accounts are ready for a technical conversation.',
      'Security reviews involve a whole committee. See when to bring sales into the conversation.',
    ][options.indexOf(item)],
  };
}
async function invoke(args: Record<string, string | undefined>) {
  const r = await connectorPost('/mcp', {
    jsonrpc: '2.0',
    id: 11,
    method: 'tools/call',
    params: { name: 'dm_linkedin_playbook', arguments: args },
  });
  if (r.error || r.result?.isError) throw Error();
  return JSON.parse(r.result.content[0].text);
}
export function LinkedInPlaybook({ demo, startBrief = false }: { demo: boolean; startBrief?: boolean }) {
  const [p, set] = useState<Plan | undefined>(() => (demo ? example('') : undefined));
  const [busy, loading] = useState(!demo),
    [error, fail] = useState(''),
    [filter, show] = useState('all');
  const [query, search] = useState(''),
    [brief, edit] = useState(startBrief),
    [automatic, automate] = useState(false);
  const [needs, setNeeds] = useState<{ id: string; label: string }[]>([]),
    [need, choose] = useState(''),
    [goal, describe] = useState(''),
    [progress, report] = useState('');
  const [ready, enable] = useState(false),
    [note, notify] = useState('');
  const [saved, message] = useState('');
  const epoch = useRef(0);
  const path = demo ? '/?demo=1' : '/?demo=0';
  const resetFilters = () => {
    show('all');
    search('');
  };
  const retrySource = useRef('');
  async function load(source = '', confirm?: string) {
    if (demo) {
      set(example(source));
      resetFilters();
      return;
    }
    const id = ++epoch.current;
    retrySource.current = source;
    loading(true);
    fail('');
    message('');
    report(
      confirm ? 'Saving and verifying the LinkedIn draft…' : 'Checking the strategy and test advertiser…',
    );
    // Loading the authoring catalogue must never discard a successful campaign receipt.
    if (!confirm) {
      enable(false);
      void fetchStrategiesCatalog()
        .then((catalog) => {
          if (epoch.current !== id) return;
          setNeeds(catalog.needs);
          choose((n) => (catalog.needs.some((x) => x.id === n) ? n : catalog.needs[0]?.id || ''));
          enable(catalog.can_generate && catalog.can_manage);
          notify(catalog.generator_note);
        })
        .catch(() => {
          if (epoch.current === id) notify('Buying needs could not load. Recheck to try again.');
        });
    }
    try {
      const plan: Plan = await invoke({ source: source || undefined, confirm });
      if (epoch.current !== id) return;
      if (
        !plan.test ||
        !plan.account ||
        (source && plan.source !== source) ||
        (confirm && (plan.account !== p?.account || !plan.receipt))
      )
        throw Error();
      if (plan.source !== p?.source) resetFilters();
      if (plan.account !== p?.account) {
        automate(false);
        describe('');
      }
      if (plan.blockers.some((b) => b.includes('Lift plan only'))) automate(false);
      set(plan);
    } catch {
      if (epoch.current === id) {
        set(undefined);
        fail(
          confirm
            ? 'The save could not be verified. Recheck the receipt before retrying.'
            : 'Could not verify the campaign. Check the selected test advertiser and sign in as the workspace owner.',
        );
      }
    } finally {
      if (epoch.current === id) loading(false);
    }
  }
  useEffect(() => {
    if (!demo) void load();
    return () => {
      ++epoch.current;
    };
  }, [demo]);
  async function create() {
    if (demo || !ready || !need || !goal.trim() || busy || !p?.test || !p.account) return;
    if (
      automatic &&
      !locked &&
      !window.confirm(
        'Allow Pi to save one draft campaign, image ad and paused conversion sync in LinkedIn test account ' +
          p.account +
          ' if all checks pass? No activation or event sends.',
      )
    )
      return;
    const id = ++epoch.current;
    loading(true);
    fail('');
    message('');
    report('Pi is choosing score thresholds and checking eligibility…');
    try {
      const { job } = await invoke({ need, goal: goal.trim(), request_key: makeRequestKey() });
      if (epoch.current !== id) return;
      retrySource.current = job.id;
      for (let i = 0; i < 100 && epoch.current === id; i++) {
        await new Promise((done) => setTimeout(done, 1500));
        if (epoch.current !== id) return;
        const { job: next } = await fetchStrategyJob(job.id);
        if (epoch.current !== id) return;
        if (next.draft) {
          report('Verifying exact companies, Page, permissions and conversion settings…');
          let plan: Plan = await invoke({ source: job.id });
          if (epoch.current !== id) return;
          if (!plan.test || plan.source !== job.id || plan.account !== p.account) throw Error();
          set(plan);
          resetFilters();
          edit(false);
          automate(false);
          describe('');
          retrySource.current = job.id;
          if (automatic && !locked && canSave(plan)) {
            report('Saving and verifying the draft and paused sync…');
            plan = await invoke({ source: job.id, confirm: plan.proof });
            if (!plan.test || plan.account !== p.account || plan.source !== job.id || !plan.receipt)
              throw Error();
            if (epoch.current === id) set(plan);
          } else if (epoch.current === id) {
            message('Strategy prepared. No ad created.');
          }
          return;
        }
        if (['blocked', 'failed', 'cancelled'].includes(next.status)) throw Error();
      }
      throw Error();
    } catch {
      if (epoch.current === id) {
        set(undefined);
        fail('Could not verify completion. Recheck the saved strategy and receipt before retrying.');
      }
    } finally {
      if (epoch.current === id) loading(false);
    }
  }
  const locked = p?.blockers.some((b) => b.includes('Lift plan only'));
  const receipt = p?.receipt;
  const issues = p?.blockers.filter((b) => !receipt || !b.startsWith('This revision already')) || [];
  const authoring = !demo && (brief || !p?.source);
  const term = query.trim().toLowerCase();
  const rows =
    p?.rows.filter(
      (r) => !term || [r.domain, r.name, r.reason].some((s) => s?.toLowerCase().includes(term)),
    ) || [];
  const list = rows.filter((r) => filter === 'all' || filter === r.status);
  const holds = p?.rows.filter((r) => r.status === 'held' && r.reason.includes('Lift')) || [];
  const sync = path + '&playbook_view=sync#playbooks';
  const conversion = p?.rule || receipt?.conversion;

  return (
    <section className="lp" aria-label="LinkedIn campaign playbook" aria-busy={busy}>
      <header className="li-line">
        <div className="li-brand">
          <img src="/assets/provider-logos/linkedin_ads.png" width="32" height="32" alt="" />
          <div>
            <h2>LinkedIn campaign</h2>
            <p>
              {demo
                ? 'Sample advertiser · Read only'
                : 'Test advertiser' + (p?.account ? ' ' + p.account : '') + ' · Draft only'}
            </p>
          </div>
        </div>
        {demo && (
          <button
            className="dm-button"
            aria-expanded={brief}
            aria-controls="li-sample-brief"
            onClick={() => edit(!brief)}
          >
            {brief ? 'Hide brief' : 'View sample brief'}
          </button>
        )}
        {!demo && (
          <div className="li-tools">
            <button
              className="dm-button"
              disabled={busy}
              onClick={() => load(p?.source || retrySource.current)}
            >
              <RefreshCw size={14} /> Recheck
            </button>
            {p && !authoring && (
              <button className="dm-button dm-button-primary" disabled={busy} onClick={() => edit(true)}>
                <Plus size={15} />
                New strategy
              </button>
            )}
          </div>
        )}
      </header>
      {busy && (
        <p role="status" className="li-note">
          {progress || 'Loading campaign…'}
        </p>
      )}
      {error && (
        <div role="alert" className="li-note li-warning">
          {error}{' '}
          <a href={connections}>
            Check connection <ArrowUpRight size={14} />
          </a>
          {!p && retrySource.current && (
            <button className="dm-button" onClick={() => load()}>
              Reload strategies
            </button>
          )}
        </div>
      )}
      {!busy && saved && (
        <p role="status" className="li-note">
          {saved}
        </p>
      )}
      {p && (
        <>
          {authoring && (
            <section className="li-panel li-brief">
              <div className="li-line">
                <h3>New campaign strategy</h3>
                {p.source && (
                  <button
                    className="dm-button"
                    disabled={busy}
                    onClick={() => {
                      edit(false);
                      automate(false);
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
              <div className="li-fields">
                <label>
                  Buying need
                  <select
                    className="dm-input"
                    value={need}
                    disabled={busy || !needs.length}
                    onChange={(e) => choose(e.target.value)}
                  >
                    {!needs.length && <option value="">No buying needs available</option>}
                    {needs.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Campaign goal
                  <textarea
                    className="dm-input"
                    maxLength={180}
                    value={goal}
                    disabled={busy}
                    onChange={(e) => describe(e.target.value)}
                    placeholder="Follow up with webinar attendees showing strong intent. Skip accounts already with sales."
                  />
                </label>
              </div>
              <p>
                Pi selects score thresholds and ad copy. Only approved company and location matches can
                qualify.
              </p>
              <div className="li-line">
                {locked ? (
                  <span className="li-lock">
                    <LockKeyhole size={14} />
                    Lift allows planning only
                  </span>
                ) : (
                  <label className="li-opt">
                    <input
                      type="checkbox"
                      checked={automatic}
                      disabled={busy || !ready}
                      onChange={(e) => automate(e.target.checked)}
                    />
                    Automatically save a test draft if all checks pass
                  </label>
                )}
                <button
                  className="dm-button dm-button-primary"
                  disabled={busy || !ready || !need || !goal.trim()}
                  onClick={create}
                >
                  {automatic && !locked ? 'Prepare and save draft' : 'Prepare strategy'}
                </button>
              </div>
              {!ready && !busy && (
                <p role="status">
                  {note || 'Strategy generation is unavailable. Check workspace access and automation.'}
                </p>
              )}
            </section>
          )}

          {receipt && (
            <section
              className={'li-panel li-receipt ' + (!receipt.verified ? 'li-warning' : '')}
              aria-label="Draft receipt"
            >
              <div className="li-line">
                <h3 role="status">
                  {receipt.verified ? (
                    <>
                      <CheckCircle2 size={17} /> Verified LinkedIn draft
                    </>
                  ) : (
                    'Review required at ' + receipt.step + (receipt.http ? ' · HTTP ' + receipt.http : '')
                  )}
                </h3>
                <a href={path + '#ad-delivery'}>
                  Ad delivery <ArrowUpRight size={14} />
                </a>
              </div>
              <dl>
                {[
                  ['Campaign group', receipt.adCampaignGroups],
                  ['Campaign', receipt.adCampaigns],
                  ['Image', receipt.image],
                  ['Creative', receipt.creative],
                  ['Conversion', receipt.conversion],
                  ['Sync', receipt.sync],
                  ['Companies', receipt.companies],
                ].map(
                  ([key, value]) =>
                    value != null && (
                      <div key={key}>
                        <dt>{key}</dt>
                        <dd>{value}</dd>
                      </div>
                    ),
                )}
              </dl>
              {!receipt.verified && (
                <p>Check the recorded IDs in LinkedIn before retrying. Some steps may already be complete.</p>
              )}
            </section>
          )}
          {issues.length > 0 && (
            <section className="li-warning" aria-label="Campaign checks">
              <div className="li-line">
                <h3>
                  <TriangleAlert size={16} />
                  {locked
                    ? 'Planning only · Lift has locked ad creation and delivery'
                    : receipt
                      ? 'Current campaign checks'
                      : 'Before saving a draft'}
                </h3>
                <div className="li-tools">
                  {locked && (
                    <a href={path + '#lift'}>
                      Review Lift <ArrowUpRight size={14} />
                    </a>
                  )}
                  {issues.some((b) => /reconnect/i.test(b)) && (
                    <a href="/v1/test-ads/linkedin">
                      Authorize test account <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              </div>
              {issues.some((b) => !b.includes('Lift plan only')) && (
                <ul>
                  {issues
                    .filter((b) => !b.includes('Lift plan only'))
                    .map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                </ul>
              )}
            </section>
          )}

          <div className="li-layout">
            <div className="li-stack">
              <section className="li-panel">
                <div className="li-line">
                  <h3>Campaign strategy</h3>
                  {p.source && (
                    <span className="li-meta">
                      Fit ≥ {p.fit} · Intent ≥ {p.intent}
                    </span>
                  )}
                </div>
                {p.options.length ? (
                  <select
                    className="dm-input"
                    aria-label="Campaign strategy"
                    value={p.source}
                    disabled={busy}
                    onChange={(e) => void load(e.target.value)}
                  >
                    {p.options.map((o) => (
                      <option value={o.id} key={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p>
                    Start with a campaign brief or{' '}
                    <a href={path + '#playbooks'}>
                      browse strategies <ArrowUpRight size={14} />
                    </a>
                  </p>
                )}
                {demo && (
                  <div id="li-sample-brief" hidden={!brief}>
                    <p>
                      <strong>Campaign goal</strong>
                    </p>
                    <p>{p.brief}</p>
                  </div>
                )}
                <p>
                  Reviews all accounts for this need. Requires marketing eligibility, buying-group coverage,
                  approval and consent.
                </p>
              </section>
              {p.source && (
                <section className="li-panel li-audience">
                  <div className="li-line">
                    <h3>Target accounts</h3>
                    <label className="li-search">
                      <Search size={15} />
                      <input
                        type="search"
                        aria-label="Search accounts and reasons"
                        placeholder="Find account or reason"
                        value={query}
                        onChange={(e) => search(e.target.value)}
                      />
                      {query && (
                        <button onClick={() => search('')} aria-label="Clear search">
                          <X size={15} />
                        </button>
                      )}
                    </label>
                  </div>
                  <div role="group" aria-label="Filter eligibility" className="li-filters">
                    {groups.map(([key, label]) => (
                      <button key={key} aria-pressed={filter === key} onClick={() => show(key)}>
                        {label}
                        <b>{key === 'all' ? rows.length : rows.filter((r) => r.status === key).length}</b>
                      </button>
                    ))}
                  </div>
                  <div
                    className="li-list"
                    tabIndex={0}
                    role="region"
                    aria-label="Account eligibility"
                    key={filter + p.source + query}
                  >
                    {list.map((r) => (
                      <div key={r.domain} className="li-account">
                        <div>
                          <strong title={r.name ? r.domain : undefined}>{r.name || r.domain}</strong>
                          <p>{r.reason}</p>
                        </div>
                        <span data-state={r.status}>
                          {groups.find(([k]) => k === r.status)?.[1] || r.status}
                        </span>
                      </div>
                    ))}
                    {!list.length && (
                      <div className="li-empty">
                        <p>
                          {p.rows.length
                            ? 'No accounts match these filters.'
                            : 'No accounts match this buying need.'}
                        </p>
                        {!!p.rows.length && (
                          <button className="dm-button" onClick={resetFilters}>
                            Clear filters
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="li-total">
                    <ShieldCheck size={17} />
                    <div>
                      <strong>
                        {p.targetCount} approved company and location {p.targetCount === 1 ? 'pair' : 'pairs'}
                      </strong>
                      <p>No contact upload or audience expansion. Filters only change this view.</p>
                      {holds.length > 0 && (
                        <details key={p.source} className="li-holds">
                          <summary>
                            {demo ? 'Sample Lift assignments' : 'Lift assignments'} ({holds.length} held)
                          </summary>
                          <p>
                            Holdout accounts stay out of the ad audience so you can compare outcomes. Accounts
                            awaiting assignment also stay out.
                          </p>
                          <ul>
                            {holds.map((row) => (
                              <li key={row.domain}>
                                <strong>{row.name || row.domain}</strong> · {row.reason}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                  </div>
                </section>
              )}
            </div>
            <div className="li-stack">
              <article className="li-panel li-ad" aria-label="Image ad preview">
                <div className="li-line">
                  <h3>{p.copy ? 'Image ad preview' : 'Image ad template'}</h3>
                  <span className="li-meta">Sponsored · LinkedIn</span>
                </div>
                {p.copy && <p>{p.copy}</p>}
                <img
                  className="li-image"
                  src="/assets/sales-handoff.png"
                  alt="Who needs sales? Who needs time? Use fit, intent and buying signals to choose your next move. See the workflow."
                />
                <footer>
                  <strong>{headline}</strong>
                  {p.url ? (
                    <a href={p.url} rel="noreferrer" target="_blank">
                      Learn more <ExternalLink size={12} />
                    </a>
                  ) : (
                    <span>Learn more</span>
                  )}
                </footer>
                <dl>
                  <div>
                    <dt>Objective</dt>
                    <dd>Website visits</dd>
                  </div>
                  <div>
                    <dt>Duration</dt>
                    <dd>7 days</dd>
                  </div>
                  <div>
                    <dt>Daily budget</dt>
                    <dd>$20</dd>
                  </div>
                  <div>
                    <dt>CPC bid</dt>
                    <dd>$3</dd>
                  </div>
                </dl>
              </article>
              <section className="li-panel">
                <div className="li-line">
                  <h3>Conversion tracking</h3>
                  <a href={sync}>
                    Review sync <ArrowUpRight size={14} />
                  </a>
                </div>
                <p>
                  <strong>Sales-qualified lead → LinkedIn</strong>
                </p>
                {p.routes?.length ? (
                  p.routes.map((r, i) => (
                    <p key={i}>
                      {r.stage.toUpperCase()} ·{' '}
                      {r.mode === 'automatic'
                        ? 'Automatic'
                        : r.mode === 'review'
                          ? 'Review only'
                          : r.mode === 'paused'
                            ? 'Paused'
                            : 'Check route'}
                      {r.test ? ' · Test only' : ''}
                    </p>
                  ))
                ) : (
                  <p>No CRM route linked. A verified source is required to save a paused sync.</p>
                )}
                <p>
                  {conversion
                    ? 'Action ' + conversion
                    : 'Create or reuse a qualified lead action with the draft.'}
                </p>
                {(demo || !conversion) && <p>Planned attribution · 30-day click / 7-day view</p>}
              </section>
              {!demo && p.source && !receipt && !authoring && (
                <div className="li-save">
                  <p>
                    {canSave(p)
                      ? 'Draft only. No activation, spend or conversion events.'
                      : 'Resolve the campaign checks before saving.'}
                  </p>
                  <button
                    className="dm-button dm-button-primary"
                    disabled={busy || !!error || !canSave(p)}
                    onClick={() => {
                      if (
                        window.confirm(
                          'Save one campaign, image ad and conversion association in LinkedIn test account ' +
                            p.account +
                            ' for ' +
                            p.targetCount +
                            ' approved targets? Sync will stay paused. No activation or event sends.',
                        )
                      )
                        void load(p.source, p.proof);
                    }}
                  >
                    Save test draft
                  </button>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
