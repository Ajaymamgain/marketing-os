import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  Check,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import {
  demoNurtureKey,
  nurtureExclusion,
  SAMPLE_UNITS,
} from '../demo/demoFixtures';
import { sampleWeights } from '../scoring/sampleScore';
import {
  fetchSegmentSources,
  fetchScoringModels,
  fetchPlaybookLiftPilots,
  type AudiencePlaybookPreview,
  type PlaybookRun,
} from '../services/api';
import type { AccountDemandUnit, ActiveNavTab } from '../types';
import { useAccountContext } from '../context/AccountContext';
import { isDemoModeAllowed } from '../demo/demoMode';

interface Props {
  demo: boolean;
  recheck: () => void;
  accounts: AccountDemandUnit[];
  selected: AccountDemandUnit | null;
  plan: AudiencePlaybookPreview | null;
  run: PlaybookRun | null;
  error: string | null;
  runError: boolean;
  open: (surface: 'preview' | 'setup' | 'lift') => void;
  navigate?: (tab: ActiveNavTab) => void;
}
const steps = ['Source', 'Scoring', 'Audience', 'Delivery', 'Outcomes'];
const unit = SAMPLE_UNITS.find((s) => s.key === demoNurtureKey)!;
const sales = SAMPLE_UNITS.find(
  (s) => s.domain === unit.domain && s.key !== unit.key,
)!;
const audience = unit.members.map((m) => ({
  ...m,
  reason:
    m.consent === 'opted_out'
      ? 'Opted out'
      : m.consent !== 'allowed'
        ? 'Consent unknown'
        : !m.active
          ? 'Inactive contact'
          : nurtureExclusion(unit),
}));
const included = audience.filter((m) => !m.reason);
const initialList = ['avery.shaw@atlas-cloud.example'];
const campaignEvents: Record<string, { email: string; crm: string }> = {
  'owen.park@atlas-cloud.example': {
    email: 'Delivered',
    crm: 'Meeting requested',
  },
  'tessa.lind@atlas-cloud.example': {
    email: 'Bounced',
    crm: 'Check email address',
  },
};

// A local set models the static list. This function has no API or persistence.
export function rehearseNurture() {
  const members = new Set(initialList);
  const add = included.filter((m) => !members.has(m.email));
  const remove = audience.filter((m) => m.reason && members.has(m.email));
  remove.forEach((m) => members.delete(m.email));
  add.forEach((m) => members.add(m.email));
  const verified = audience.every((m) => members.has(m.email) === !m.reason);
  return { add, remove, verified, members };
}

function Row({
  title,
  detail,
  value,
  kind = '',
}: {
  title: string;
  detail: string;
  value: string;
  kind?: string;
}) {
  return (
    <div className="mg-row">
      <div>
        <strong>{title}</strong>
        <p>{detail}</p>
      </div>
      <span data-kind={kind}>{value}</span>
    </div>
  );
}
function Metrics({ items }: { items: [string, string | number][] }) {
  return (
    <div className="mg-metrics">
      {items.map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}

export function MarketoGuide(props: Props) {
  return props.demo ? <SampleGuide {...props} /> : <SetupGuide {...props} />;
}
function SampleGuide({ open, selected, accounts }: Props) {
  const [step, setStep] = useState(0);
  const [receipt, setReceipt] = useState<ReturnType<
    typeof rehearseNurture
  > | null>(null);
  const [expand, setExpand] = useState(false);
  const { focusAccount } = useAccountContext();
  const [heading, caption] = [
    [
      'Two needs, one account',
      'A Marketo download signals interest in cloud costs. The same company is also evaluating observability.',
    ],
    [
      'Score each buying need',
      'Atlas Cloud has a strong fit. The finance sponsor is still missing for FinOps, so Marketing keeps this conversation.',
    ],
    [
      'Check who qualifies',
      'Only active contacts with permission can enter the FinOps nurture list. An opt-out takes priority over the score.',
    ],
    [
      'Reconcile the static list',
      'Preview list 4102 in the Educational Nurture program. New members would trigger the Added to List campaign in Marketo.',
    ],
    [
      'Follow the response',
      'Sample campaign events illustrate what happens after list membership is confirmed. A meeting request still needs sales qualification.',
    ],
  ][step];
  const events = (receipt?.add || [])
    .filter((m) => receipt?.members.has(m.email))
    .map((m) => ({ name: m.name, event: campaignEvents[m.email] }));
  const rail = useRef<HTMLElement>(null);
  function move(n: number) {
    setStep(n);
    if (n < 4) setReceipt(null);
    if (rail.current && rail.current.getBoundingClientRect().top < 64)
      rail.current.scrollIntoView({ block: 'start' });
  }
  if (selected?.id !== unit.key)
    return (
      <section className="mg-card">
        <h2>Follow Atlas Cloud’s FinOps campaign</h2>
        <p>
          The walkthrough uses a fixed set of sample contacts. Your current
          selection is outside this example.
        </p>
        <button
          className="dm-button dm-button-primary"
          onClick={() => {
            const a = accounts.find((a) => a.id === unit.key);
            if (a) focusAccount(a);
          }}
        >
          Select Atlas Cloud · FinOps
        </button>
      </section>
    );
  return (
    <section className="mg-card" aria-label="Marketo nurture demo">
      <header className="mg-top">
        <img src="/assets/provider-logos/marketo.png" alt="" />
        <strong>Educational nurture</strong>
        <span>Simulation · No emails sent</span>
      </header>
      <nav ref={rail} aria-label="Campaign walkthrough">
        {steps.map((s, i) => (
          <button
            key={s}
            aria-current={i === step ? 'step' : undefined}
            disabled={i === 4 && !receipt}
            onClick={() => move(i)}
          >
            <b>{i < step ? <Check size={14} /> : i + 1}</b>
            {s}
          </button>
        ))}
      </nav>
      <div className="mg-main">
        <div className="mg-intro" aria-live="polite">
          <small>Atlas Cloud / FinOps governance</small>
          <h2>{heading}</h2>
          <p>{caption}</p>
        </div>
        <div className="mg-content">
          {step === 0 && (
            <>
              <Row
                title="Marketo · Content download"
                detail={unit.recentSignals[0].detail}
                value="Dec 6"
              />
              <Row
                title="FinOps governance"
                detail="Cloud spend attribution and budget controls"
                value="Marketing"
                kind="warm"
              />
              <Row
                title="Cloud observability"
                detail="Pricing visit after webinar attendance"
                value="Sales"
                kind="good"
              />
            </>
          )}
          {step === 1 && (
            <>
              <div className="mg-total">
                <strong>
                  {unit.composite.toFixed(1)}
                  <small> / 100</small>
                </strong>
                <span>Marketing nurture</span>
              </div>
              {[unit.fit, unit.intent, unit.coverage].map((v, i) => (
                <div key={i} className="mg-bar">
                  <span>{['Account fit', 'Intent', 'Coverage'][i]}</span>
                  <div>
                    <i style={{ width: v + '%' }} />
                  </div>
                  <b>
                    {v} × {sampleWeights[i]}%
                  </b>
                </div>
              ))}
              <p>
                Cloud observability scored {sales.composite.toFixed(1)} with{' '}
                {sales.coverage}% coverage. Its sales handoff stays separate.
              </p>
            </>
          )}
          {step === 2 && (
            <>
              <Metrics
                items={[
                  ['Contacts', audience.length],
                  ['Qualify', included.length],
                  ['Excluded', audience.length - included.length],
                ]}
              />
              {audience.map((m) => (
                <Row
                  key={m.email}
                  title={m.name}
                  detail={m.title}
                  value={m.reason || 'Active · consented'}
                  kind={m.reason ? 'warm' : 'good'}
                />
              ))}
              <button
                className="mg-link"
                onClick={() => setExpand(!expand)}
                aria-expanded={expand}
              >
                {expand ? 'Hide' : 'Compare'} all {SAMPLE_UNITS.length} buying
                needs
              </button>
              {expand &&
                SAMPLE_UNITS.map((s) => (
                  <Row
                    key={s.key}
                    title={s.name}
                    detail={s.needKey.replaceAll('_', ' ')}
                    value={nurtureExclusion(s) || 'Nurture candidate'}
                    kind={nurtureExclusion(s) ? '' : 'good'}
                  />
                ))}
            </>
          )}
          {step === 3 && (
            <>
              <Row
                title="Static list #4102"
                detail="Educational nurture · current sample membership"
                value={initialList.length + ' member'}
              />
              {audience.map((m) => (
                <Row
                  key={m.email}
                  title={m.name}
                  detail={m.reason || 'Active with marketing consent'}
                  value={m.reason ? 'Remove' : 'Add'}
                  kind={m.reason ? 'warm' : 'good'}
                />
              ))}
              <Row
                title="Smart campaign #9101"
                detail="Added to List → Check consent → Send email #5201"
                value="Simulated"
              />
            </>
          )}
          {step === 4 && receipt && (
            <>
              <Metrics
                items={[
                  ['List additions', receipt.add.length],
                  ['Removals', receipt.remove.length],
                  ['Final members', receipt.members.size],
                ]}
              />
              <p className="mg-receipt">
                <ShieldCheck size={16} />{' '}
                {receipt.verified
                  ? 'Sample membership matches the eligible audience.'
                  : 'Membership mismatch. Check the preview.'}
              </p>
              {receipt.verified &&
                events.map((m) => (
                  <Row
                    key={m.name}
                    title={m.name}
                    detail={m.event?.crm || 'No CRM event'}
                    value={m.event?.email || 'Pending'}
                    kind={m.event?.email === 'Delivered' ? 'good' : 'warm'}
                  />
                ))}
              <p>
                This example cannot establish lift. Compare with a separate
                simulated holdout study in Lift.
              </p>
            </>
          )}
        </div>
      </div>
      <footer>
        <button
          className="dm-button"
          disabled={!step}
          onClick={() => move(step - 1)}
        >
          <ArrowLeft size={14} />
          Back
        </button>
        {step === 4 && (
          <button
            className="dm-button"
            onClick={() => {
              setExpand(false);
              move(0);
            }}
          >
            <RotateCcw size={14} />
            Restart
          </button>
        )}
        <button
          className="dm-button dm-button-primary"
          onClick={() => {
            if (step === 4) {
              open('lift');
              return;
            }
            if (step === 3) setReceipt(rehearseNurture());
            move(step + 1);
          }}
        >
          {
            [
              'See scoring',
              'Check eligibility',
              'Review list changes',
              'Simulate delivery',
              'Explore simulated lift',
            ][step]
          }
          <ArrowRight size={15} />
        </button>
      </footer>
    </section>
  );
}

function SetupGuide({
  accounts,
  selected,
  plan,
  run,
  error,
  runError,
  open,
  navigate,
  recheck,
}: Props) {
  const [checks, setChecks] = useState<{
    source: string;
    weights: string;
    outcome: string;
  } | null>(null);
  const [reload, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    setChecks(null);
    Promise.allSettled([
      fetchSegmentSources(),
      fetchScoringModels(),
      fetchPlaybookLiftPilots(),
    ]).then(([source, model, pilots]) => {
      if (!active) return;
      const m = source.status === 'fulfilled' ? source.value.marketo : null;
      const w =
        model.status === 'fulfilled'
          ? model.value.workspace?.document?.weights
          : null;
      const pilot =
        pilots.status === 'fulfilled' && plan?.marketo_list_id
          ? pilots.value.pilots.find(
              (p) =>
                p.mode === 'live' && p.marketo_list_id === plan.marketo_list_id,
            )
          : null;
      setChecks({
        source: !m
          ? 'Status unavailable'
          : m.mcp_verified
            ? 'MCP verified'
            : m.native_adapter_configured
              ? 'Adapter configured'
              : 'Connection needed',
        weights: w
          ? [w.fit, w.intent, w.coverage].map((v) => v + '%').join(' / ')
          : 'Policy unavailable',
        outcome:
          pilots.status === 'rejected'
            ? 'History unavailable'
            : pilot?.last_sync
              ? pilot.counts.delivered +
                ' delivered · ' +
                (pilot.counts.qualified_control +
                  pilot.counts.qualified_treatment) +
                ' qualified across both groups'
              : 'No synced live pilot for this list',
      });
    });
    return () => {
      active = false;
    };
  }, [reload, plan?.marketo_list_id]);
  const checklist: [string, string, string, () => void][] = [
    [
      'Connect Marketo',
      checks?.source || 'Checking source…',
      'Connections',
      () => navigate?.('CONNECTORS'),
    ],
    [
      'Load account activity',
      accounts.length +
        ' demand units in this workspace. Import historical activity or sync a source.',
      'Imports',
      () => navigate?.('SIMULATOR'),
    ],
    [
      'Review scoring',
      'Fit, intent and coverage · ' + (checks?.weights || 'Checking policy…'),
      'Scoring models',
      () => navigate?.('RULES'),
    ],
    [
      'Check eligibility',
      !selected
        ? 'Choose an account first.'
        : selected.accountName +
          ' · ' +
          selected.solutionTarget +
          ' · ' +
          (error ||
            (!plan
              ? 'Checking eligibility…'
              : plan.action === 'add'
                ? plan.eligible_contacts +
                  ' of ' +
                  plan.candidate_contacts +
                  ' eligible'
                : 'No additions · review suppression')),
      'Eligibility',
      () => open('preview'),
    ],
    [
      'Verify list delivery',
      runError
        ? 'Run history unavailable'
        : run
          ? 'List #' +
            run.marketo_list_id +
            ' · ' +
            run.applied_count +
            ' of ' +
            run.requested_count +
            ' confirmed · ' +
            (run.status || 'Recorded')
          : !plan?.marketo_list_id
            ? 'Map a dedicated static list.'
            : plan.mode !== 'local'
              ? 'Dry run · provider updates disabled'
              : plan.blockers[0] || 'No confirmed list update yet.',
      'Delivery',
      () => open('setup'),
    ],
    [
      'Measure email and CRM outcomes',
      checks?.outcome || 'Checking pilot history…',
      'Marketo email test',
      () => navigate?.('EMAIL_PILOTS'),
    ],
  ];
  return (
    <section className="mg-card">
      <header className="mg-top">
        <img src="/assets/provider-logos/marketo.png" alt="" />
        <strong>Set up Marketo</strong>
        <button
          className="dm-button"
          onClick={() => {
            recheck();
            refresh((v) => v + 1);
          }}
        >
          <RefreshCw size={14} />
          Recheck
        </button>
      </header>
      <div className="mg-checks">
        <p>
          Use the account selector above for eligibility and delivery. Each step
          opens the relevant workspace. Recheck your progress here after setup.
        </p>
        {checklist.map(([title, detail, label, go], i) => (
          <div className="mg-check" key={title}>
            <b>{i + 1}</b>
            <div>
              <strong>{title}</strong>
              <p>{detail}</p>
            </div>
            <button className="dm-button" onClick={go}>
              {label}
              <ArrowRight size={14} />
            </button>
          </div>
        ))}
        {isDemoModeAllowed() && (
          <a
            className="mg-link"
            href="/?demo=1&playbook_view=guide&account=atlas-cloud.example&unit=atlas-cloud.example%3A%3Afinops_governance#playbooks"
          >
            Try the sample campaign without connecting Marketo →
          </a>
        )}
      </div>
    </section>
  );
}
