import React, { useEffect, useState } from 'react';
import { ArrowRight, RefreshCw, CheckCircle2 } from 'lucide-react';
import {
  getConversionWorkspace,
  uploadSyncFeed,
  reviewSyncFeed,
  runConversionAction,
  type ConversionDestination,
} from '../services/api';
import './conversion-sync.css';

const channels = { google: 'Google Ads', linkedin: 'LinkedIn', meta: 'Meta' };
type Platform = keyof typeof channels;
type Rule = {
  id: string;
  source_id: string;
  stage: string;
  outcome: string;
  targets: string[];
  mode: string;
  test_only?: boolean;
  revision: string;
  counts: { target: string; state: string; total: number; updated: string }[];
};
type Info = {
  sources: { id: string; name: string; kind: string; status: string }[];
  outcomes: string[];
  rules: Rule[];
  live: boolean;
  worker: boolean;
  intake: boolean;
};
const labels: Record<string, string> = {
  qualified_lead: 'Qualified lead',
  converted_lead: 'Converted lead',
  completed_sale: 'Completed sale',
  meeting_held: 'Meeting held',
  meeting_booked: 'Meeting booked',
  proposal_sent: 'Proposal sent',
};
const platforms = Object.keys(channels) as Platform[];
const examples: ConversionDestination[] = platforms.map((platform) => ({
  id: platform,
  kind: 'conversion',
  platform,
  name: channels[platform],
  target: 'Example',
  outcome: 'qualified_lead',
}));
const sample: Info = {
  sources: [
    { id: 'crm', name: 'CRM milestones', kind: 'postgres', status: 'sample' },
  ],
  rules: [],
  live: false,
  worker: false,
  intake: false,
  outcomes: ['qualified_lead'],
};
const records = [
  ['Atlas Cloud', 'SQL', true, true, true],
  ['Copperleaf Labs', 'SQL', false, true, true],
  ['Veridian Bio', 'SQL', true, false, true],
  ['Northwind Freight', 'MQL', true, true, true],
  ['Meridian Health', 'SQL', true, false, false],
] as const;

export function ConversionSync({ demo }: { demo: boolean }) {
  const [info, setInfo] = useState<Info | null>(demo ? sample : null);
  const [dest, setDest] = useState<ConversionDestination[]>(
    demo ? examples : [],
  );
  const [source, setSource] = useState(demo ? 'crm' : '');
  const [stage, setStage] = useState('SQL');
  const [outcome, setOutcome] = useState('qualified_lead');
  const [targets, setTargets] = useState<string[]>(demo ? platforms : []);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [preview, setPreview] = useState(false);
  const [message, setMessage] = useState('');
  async function load(
    input: Record<string, unknown> = { action: 'sync_status' },
  ) {
    if (demo) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const w = await getConversionWorkspace();
      if (!w.can_manage)
        throw new Error('A workspace owner can configure conversion sync.');
      setDest(w.destinations.filter((d) => d.kind === 'conversion'));
      const next = await runConversionAction<Info>(input);
      setInfo(next);
      if (input.action === 'sync_rule') {
        setMessage('Playbook saved. Changes apply to future imports.');
        setTargets([]);
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Unable to load conversion sync.',
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, [demo]);
  async function feed(input: File | string) {
    if (demo || busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (typeof input === 'string') {
        const result = await reviewSyncFeed(input);
        await load();
        setMessage(
          'Source run ' +
            result.run.status +
            ' · ' +
            result.run.rows_loaded +
            ' records loaded. Review the results below.',
        );
      } else {
        const result = await uploadSyncFeed(input);
        setSource(result.connection.connection_id);
        await load();
        setMessage(
          'CSV registered for workspace ingestion. Save a review rule before the next source run.',
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Source request failed.');
    } finally {
      setBusy(false);
    }
  }
  function change(r: Rule, mode: string) {
    if (
      mode === 'automatic' &&
      !window.confirm(
        'Enable ongoing delivery of new ' +
          r.stage +
          ' events to ' +
          r.targets
            .map((id) => dest.find((d) => d.id === id)?.name || id)
            .join(', ') +
          '? This authorizes external sends on future imports.',
      )
    )
      return;
    void load({
      action: 'sync_rule',
      rule: r.id,
      revision: r.revision,
      mode,
      confirmation: mode === 'automatic' ? 'ENABLE' : undefined,
    });
  }
  useEffect(() => {
    if (preview)
      document
        .getElementById('sync-preview')
        ?.scrollIntoView({ block: 'nearest' });
  }, [preview]);
  function reason(
    [, s, allowed, email, gclid]: (typeof records)[number],
    p: Platform,
  ) {
    return s !== stage.trim().toUpperCase()
      ? 'Different stage'
      : !allowed
        ? 'Consent denied'
        : !email && !(gclid && p === 'google')
          ? 'Missing email'
          : email
            ? 'Eligible · email'
            : 'Eligible · GCLID';
  }
  const selected = dest.filter((d) => targets.includes(d.id));
  const options = dest.filter((d) => d.outcome === outcome);
  return (
    <section className="cs-panel" aria-label="Conversion sync">
      <div className="cs-title">
        <div>
          <h2>Conversion sync</h2>
          <p>
            {demo
              ? 'Sample records only. Preview how each channel matches CRM events.'
              : 'Route new CRM milestones to advertising platforms across this workspace.'}
          </p>
        </div>
        {!demo && (
          <button onClick={() => load()} disabled={busy} className="dm-button">
            <RefreshCw size={14} /> Refresh
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {!info && busy && <p role="status">Loading playbooks…</p>}
      {info && (
        <>
          {!demo && (
            <div className="cs-health">
              {[
                [info.intake, 'Source sync'],
                [info.worker, 'Delivery worker'],
                [info.live, 'General delivery'],
              ].map(([v, name]) => (
                <span key={String(name)} data-up={!!v}>
                  {name} · {v ? 'On' : 'Off'}
                </span>
              ))}
              <a href="/#ad-delivery">Ad delivery →</a>
            </div>
          )}
          {!demo&&<p>{info.rules.some(r=>r.test_only&&r.mode==='automatic')?'LinkedIn test delivery is restricted to one authorized sample event. Other destinations remain off.':info.live?'Automatic delivery applies only to approved routes.':'Review mode keeps events in this workspace. Live delivery requires a secured workspace and delivery enabled on the server.'} <a href="/?conversion_view=destinations#ad-delivery">Manage conversion rules →</a></p>}
          {info.rules.map((r) => (
            <article key={r.id}>
              <div className="cs-title">
                <div>
                  <h3>
                    {info.sources.find((s) => s.id === r.source_id)?.name ||
                      'Disconnected source'}{' '}
                    · {r.stage.toUpperCase()} → {labels[r.outcome]}
                  </h3>
                  <p>All runs · {r.mode} mode{r.test_only?' · LinkedIn test only':''}</p>
                </div>
                <div className="cs-buttons">
                  {r.mode !== 'paused' && (
                    <button
                      className="dm-button"
                      disabled={busy}
                      onClick={() => change(r, 'paused')}
                    >
                      Pause
                    </button>
                  )}
                  {r.mode !== 'review' && (
                    <button
                      className="dm-button"
                      disabled={busy}
                      onClick={() => change(r, 'review')}
                    >
                      Review only
                    </button>
                  )}
                  {r.mode === 'review' && (
                    <button
                      className="dm-button dm-button-primary"
                      disabled={
                        busy || !info.worker || !info.live || !info.intake
                      }
                      onClick={() => change(r, 'automatic')}
                    >
                      Enable automatic delivery
                    </button>
                  )}
                </div>
              </div>
              {r.targets.map((id) => {
                const d = dest.find((x) => x.id === id),
                  counts = r.counts.filter((c) => c.target === id);
                return (
                  <div key={id} className="cs-line">
                    <strong>
                      {d
                        ? channels[d.platform] + ' · ' + d.name
                        : 'Missing destination'}
                    </strong>
                    <span>
                      {counts.map((c) => c.total + ' ' + c.state).join(' · ') ||
                        'Awaiting events'}
                    </span>
                    {!!counts.length && (
                      <small>
                        Last update{' '}
                        {new Date(
                          counts
                            .map((c) => c.updated)
                            .sort()
                            .at(-1)!,
                        ).toLocaleString()}
                      </small>
                    )}
                  </div>
                );
              })}
              {r.mode === 'review' && (
                <button
                  className="dm-button"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        'Import new source rows into the workspace? This updates scoring and may trigger other active playbooks. This rule stays in review.',
                      )
                    )
                      void feed(r.source_id);
                  }}
                >
                  Run source import
                </button>
              )}{' '}
              <a href="/?conversion_view=history#ad-delivery">
                Review delivery receipts →
              </a>
            </article>
          ))}
          <article onChange={() => setPreview(false)}>
            <div className="cs-flow">
              <div>
                <h3>1 · CRM event</h3>
                <label>
                  Data source
                  <select
                    className="dm-input"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    disabled={demo}
                  >
                    <option value="">Select a source</option>
                    {info.sources.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} · {s.kind}
                      </option>
                    ))}
                  </select>
                </label>
                {!demo && (
                  <details>
                    <summary>Add a CSV source</summary>
                    <a href="/assets/conversion-milestones.csv" download>Download CSV template</a>
                    <p>
                      Registers a workspace import. Scheduled imports can update
                      account activity. Use one row per CRM milestone.
                    </p>
                    <input
                      disabled={busy}
                      type="file"
                      accept=".csv,text/csv"
                      aria-label="CRM export CSV"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (
                          file &&
                          window.confirm(
                            'Register this CSV for workspace ingestion? This may affect scoring and active playbooks.',
                          )
                        )
                          void feed(file);
                      }}
                    />
                  </details>
                )}
                <label>
                  Stage equals
                  <input
                    className="dm-input"
                    maxLength={80}
                    value={stage}
                    onChange={(e) => setStage(e.target.value)}
                  />
                </label>
                <label>
                  Conversion outcome
                  <select
                    className="dm-input"
                    value={outcome}
                    onChange={(e) => {
                      setOutcome(e.target.value);
                      setTargets([]);
                    }}
                  >
                    {info.outcomes.map((o) => (
                      <option value={o} key={o}>
                        {labels[o] || o}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div>
                <h3>2 · Eligibility</h3>
                {[
                  'Exact stage match',
                  'Ad data consent granted',
                  'Valid email or Google click ID',
                  'Event within upload window',
                  'No duplicate delivery',
                ].map((x) => (
                  <div className="cs-gate" key={x}>
                    <CheckCircle2 size={16} />
                    {x}
                  </div>
                ))}
              </div>
              <div>
                <h3>3 · Destinations</h3>
                {platforms.map((p) => {
                  const list = options.filter((d) => d.platform === p);
                  return (
                    <label key={p}>
                      <span>
                        <img
                          alt=""
                          src={'/assets/provider-logos/' + p + '_ads.png'}
                        />
                        {channels[p]}
                      </span>
                      <select
                        aria-label={channels[p]}
                        disabled={!list.length}
                        className="dm-input"
                        value={
                          list.find((d) => targets.includes(d.id))?.id || ''
                        }
                        onChange={(e) =>
                          setTargets(
                            [
                              ...targets.filter(
                                (id) => !list.some((d) => d.id === id),
                              ),
                              e.target.value,
                            ].filter(Boolean),
                          )
                        }
                      >
                        <option value="">
                          {list.length ? 'Off' : 'No matching action'}
                        </option>
                        {list.map((d) => (
                          <option value={d.id} key={d.id}>
                            {demo
                              ? 'Qualified lead'
                              : d.name + ' · ' + d.target}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
                {!demo && (
                  <a href="/?conversion_view=destinations#ad-delivery">
                    Manage destinations →
                  </a>
                )}
              </div>
            </div>
            <div className="cs-title">
              <p>
                {demo
                  ? 'Five sample accounts · no external sends'
                  : 'Review mode records matches without sending. Automatic delivery requires both workers and live access.'}
              </p>
              <button
                className="dm-button dm-button-primary"
                disabled={busy || !source || !stage.trim() || !selected.length}
                onClick={() =>
                  demo
                    ? setPreview(true)
                    : load({
                        action: 'sync_rule',
                        mode: 'review',
                        source_id: source,
                        stage,
                        outcome,
                        targets,
                      })
                }
              >
                {demo ? 'Preview sync' : 'Save in review mode'}{' '}
                <ArrowRight size={15} />
              </button>
            </div>
            {!demo && (
              <details>
                <summary>Required source fields</summary>
                <p>
                  Use a dedicated PostgreSQL view, Google Sheet or CSV with one
                  row per milestone. Include id, updated_at, stage,
                  conversion_at with time zone, ad_user_data (granted or denied)
                  and email or domain. Google can match a gclid. Supply value
                  and currency together. A stage is counted once per record ID.
                  Only conversions after activation can be sent.
                </p>
              </details>
            )}
          </article>
          {demo && preview && (
            <article id="sync-preview" aria-live="polite">
              <h3>Sample eligibility</h3>
              <div
                className="cs-grid"
                style={{
                  gridTemplateColumns:
                    'minmax(150px,1fr) repeat(' +
                    selected.length +
                    ',minmax(140px,1fr))',
                }}
              >
                <strong>Account</strong>
                {selected.map((d) => (
                  <strong key={d.id}>
                    {d.name} ·{' '}
                    {
                      records.filter((r) =>
                        reason(r, d.platform).startsWith('Eligible'),
                      ).length
                    }
                    /{records.length}
                  </strong>
                ))}
                {records.map((r) => (
                  <React.Fragment key={r[0]}>
                    <b>{r[0]}</b>
                    {selected.map((d) => (
                      <span
                        key={d.id}
                        data-up={reason(r, d.platform).startsWith('Eligible')}
                      >
                        {reason(r, d.platform)}
                      </span>
                    ))}
                  </React.Fragment>
                ))}
              </div>
            </article>
          )}
        </>
      )}
    </section>
  );
}
