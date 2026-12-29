import {sampleWeights,sampleScore} from '../scoring/sampleScore';
import { useState, useEffect } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDown,
  Layers,
  Play,
  Menu,
  X,
  Copy,
  ChevronsRight,
  Check,
  ShieldCheck,
  Workflow,
  ChartNoAxesCombined,
  Radio,
} from 'lucide-react';
import type { ActiveNavTab, AccountDemandUnit } from '../types';
import { DualMotionLogo } from '../components/DualMotionLogo';
import { isDemoModeAllowed } from '../demo/demoMode';

import { mcpExamples } from './mcpExamples';
import './motion-site.css';

interface LandingPageViewProps {
  onNavigateTab: (tab: ActiveNavTab) => void;
  onSelectAccount?: (account: AccountDemandUnit) => void;
  accounts?: AccountDemandUnit[];
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}
const examples = [
  {
    name: 'Atlas Cloud',
    need: 'Cloud observability',
    fit: 91,
    intent: 84,
    coverage: 100,
  },
  {
    name: 'Copperleaf Labs',
    need: 'Lab automation',
    fit: 86,
    intent: 71,
    coverage: 0,
  },
  {
    name: 'Veridian Bio',
    need: 'Clinical data',
    fit: 82,
    intent: 68,
    coverage: 67,
  },
];
const steps = [
  {
    icon: Radio,
    name: 'Accounts',
    title: 'Connect the signals.',
    text: 'See activity across people and campaigns in one account. Separate buying needs so interest in one product doesn’t inflate the score for another.',
    tab: 'ACCOUNTS',
  },
  {
    icon: ShieldCheck,
    name: 'Decisions',
    title: 'Check the evidence.',
    text: 'See what changed the score and what’s missing. Resolve gaps in buying group coverage and consent before routing an audience.',
    tab: 'DECISION_OPS',
  },
  {
    icon: Workflow,
    name: 'Playbooks',
    title: 'Choose the next move.',
    text: 'Draft a nurture strategy, inspect every exclusion and review the proposed audience before enabling delivery.',
    tab: 'SIGNALS',
  },
  {
    icon: ChartNoAxesCombined,
    name: 'Reports',
    title: 'Measure the result.',
    text: 'Compare treatment and holdout groups. Check delivery records and CRM outcomes before drawing a conclusion about lift.',
    tab: 'LIFT',
  },
] as const;
const providers = [
  ['marketo.png', 'Marketo'],
  ['google_ads.png', 'Google Ads'],
  ['linkedin_ads.png', 'LinkedIn Ads'],
  ['meta_ads.png', 'Meta Ads'],
  ['salesforce.png', 'Salesforce'],
];
const links = [
  ['How it works', 'platform'],
  ['Score lab', 'score-lab'],
  ['Integrations', 'connections'],
];
function jump(id: string) {
  document
    .getElementById(id)
    ?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
    });
}
export function LandingPageView({ onNavigateTab: go }: LandingPageViewProps) {
  const [open, menu] = useState(false);
  const [index, choose] = useState(0),
    [covered, verify] = useState(true),
    [weights, setWeights] = useState(sampleWeights);
  const [tool, select] = useState<keyof typeof mcpExamples>('cursor'),
    [copyStatus, copy] = useState('');
  const account = examples[index],
    values = [
      account.fit,
      account.intent,
      covered ? account.coverage || 50 : 0,
    ];
  const total = weights.reduce((a, b) => a + b, 0);
  const score = total
    ? sampleScore(values[0],values[1],values[2],weights)
    : null;
  const routes = () =>
    links.map(([label, id]) => (
      <button
        key={id}
        onClick={() => {
          menu(false);
          jump(id);
        }}
      >
        {label}
      </button>
    ));
  useEffect(() => {
    window.scrollTo(0, 0);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') menu(false);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return (
    <main id="main-content" tabIndex={-1} className="flux-site">
      <header className="flux-bar">
        <div className="flux-width">
          <button className="flux-brand" onClick={() => jump('main-content')}>
            <DualMotionLogo />
            Dual Motion
          </button>
          <nav aria-label="Product">{routes()}</nav>
          <div className="flux-access">
            <button className="flux-signin" onClick={() => go('TERMINAL')}>
              Workspace access
            </button>
            <button
              className="flux-btn paper"
              onClick={() => go('DECISION_OPS')}
            >
              Open workspace <ArrowUpRight size={16} />
            </button>
            <button
              aria-expanded={open}
              aria-label={open ? 'Close menu' : 'Open menu'}
              className="flux-menu"
              onClick={() => menu(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
          {open && (
            <div className="flux-drawer">
              {routes()}
              <button onClick={() => go('TERMINAL')}>Workspace access</button>
              <button onClick={() => go('DECISION_OPS')}>Open workspace</button>
            </div>
          )}
        </div>
      </header>
      <section className="flux-hero">
        <div className="flux-width">
          <div className="flux-copy">
            <div className="flux-label">
              <i />
              Marketing operations
            </div>
            <h1>
              From signal
              <br />
              to <em>action.</em>
            </h1>
            <p>
              Know which accounts are ready, what’s holding them back and which
              campaign to run next.
            </p>
            <div className="flux-ctas">
              <button
                className="flux-btn orange"
                onClick={() => go('DECISION_OPS')}
              >
                Open workspace <ArrowRight size={18} />
              </button>
              <button
                className="flux-btn ghost"
                onClick={() => jump('score-lab')}
              >
                <Play size={14} fill="currentColor" />
                Try the demo
              </button>
            </div>
          </div>
          <section className="signal-preview" aria-label="Interactive scoring example">
            <header><Workflow size={17}/> Account signals <span>Sample data</span></header>
            <div className="signal-table">
              {examples.map((item,i)=>(
                <button key={item.name} aria-pressed={index===i} onClick={()=>{choose(i);verify(item.coverage>0);setWeights(sampleWeights)}}>
                  <Layers size={16}/>
                  <strong>{item.name}</strong>
                  <span>{item.coverage?'Review':'Coverage hold'}</span>
                  <b>{sampleScore(item.fit,item.intent,item.coverage)?.toFixed(1)}</b>
                </button>
              ))}
            </div>
            <div className="signal-detail" aria-live="polite">
              <h3>{account.need}</h3>
              {['Fit','Intent','Coverage'].map((name,i)=>{
                const value=[account.fit,account.intent,account.coverage][i];
                return <div key={name}><span>{name}</span><i><b style={{width:value+'%'}}/></i><strong>{value}</strong></div>
              })}
              <button onClick={()=>{verify(account.coverage>0);setWeights(sampleWeights);jump('score-lab')}}>Inspect score <ArrowRight size={15}/></button>
            </div>
          </section>
        </div>
      </section>
      <div className="flux-connect">
        <div className="flux-width">
          <button onClick={() => jump('connections')}>
            Explore connections <ArrowDown size={14} />
          </button>
          {providers.map(([img, name]) => (
            <button key={img} onClick={() => go('CONNECTORS')}>
              <img alt="" src={'/assets/provider-logos/' + img} />
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="flux-light">
        <section className="flux-width" id="platform">
          <div className="flux-label">
            <i />
            How it works
          </div>
          <h2>One account. One clear next step.</h2>
          <div className="flux-steps">
            {steps.map(({ icon: Icon, tab, name, title, text }, i) => (
              <article key={name}>
                <div>
                  <Icon size={22} />
                  <span>0{i + 1}</span>
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
                <button onClick={() => go(tab)}>
                  Open {name.toLowerCase()} <ArrowUpRight size={16} />
                </button>
              </article>
            ))}
          </div>
        </section>
        <section id="score-lab" className="flux-width">
          <div>
            <div className="flux-label">
              <i />
              Interactive demo
            </div>
            <h2>
              What changes
              <br />a decision?
            </h2>
            <p>
              Pick a sample account. Adjust how much each signal counts, then
              check what happens when buying group coverage is missing.
            </p>
            <div className="flux-accounts">
              {examples.map((a, i) => (
                <button
                  key={a.name}
                  aria-pressed={index === i}
                  onClick={() => {
                    choose(i);
                    verify(!!a.coverage);
                  }}
                >
                  {a.name}
                  <ArrowRight size={17} />
                </button>
              ))}
            </div>
            {isDemoModeAllowed() && (
              <a href="/?demo=1#decisions">
                Explore the decision inbox <ArrowUpRight size={16} />
              </a>
            )}
          </div>
          <div className="flux-lab">
            <header>
              <div>
                <b>{account.name}</b>
                <span>{account.need}</span>
              </div>
              <div className="flux-number" aria-live="polite">
                {score?.toFixed(1) ?? '—'}
                <small>/100</small>
              </div>
            </header>
            {['Account fit', 'Buyer intent', 'Group coverage'].map(
              (name, i) => (
                <label key={name}>
                  <span>
                    {name} <small>{values[i]}/100</small>
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    aria-label={name + ' weight'}
                    value={weights[i]}
                    onChange={(e) =>
                      setWeights(
                        weights.map((v, j) =>
                          i === j ? Number(e.target.value) : v,
                        ),
                      )
                    }
                  />
                  <b>{weights[i]}</b>
                </label>
              ),
            )}
            <div className="flux-weights">
              <span>Weights normalized to 100%</span>
              <button
                onClick={() => {
                  setWeights(sampleWeights);
                  verify(!!account.coverage);
                }}
              >
                Reset
              </button>
            </div>
            <button
              role="switch"
              aria-checked={covered}
              onClick={() => verify(!covered)}
            >
              Verified buying group <i />
            </button>
            <div role="status">
              <ChevronsRight size={21} />
              {score === null
                ? 'Set at least one weight.'
                : !covered
                  ? 'Hold for coverage. Verify a buying group first.'
                  : score >= 70
                    ? 'Ready for review. Check consent and destination before delivery.'
                    : 'Below the sample threshold of 70. Keep nurturing.'}
            </div>
          </div>
        </section>
      </div>
      <section id="connections" className="flux-width">
        <div>
          <div className="flux-label">
            <i />
            Integrations
          </div>
          <h2>Work with your stack.</h2>
          <p>
            Connect sources in your workspace or give an agent scoped access
            through MCP. Each destination needs its own permissions and
            verification.
          </p>
          <button className="flux-btn orange" onClick={() => go('CONNECTORS')}>
            Review connections <ArrowRight size={16} />
          </button>
        </div>
        <div className="flux-code">
          <div>
            {(Object.keys(mcpExamples) as (keyof typeof mcpExamples)[]).map(
              (k) => (
                <button
                  key={k}
                  aria-pressed={tool === k}
                  onClick={() => {
                    select(k);
                    copy('');
                  }}
                >
                  {k === 'curl' ? 'cURL' : k[0].toUpperCase() + k.slice(1)}
                </button>
              ),
            )}
            <button
              aria-label="Copy example"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(mcpExamples[tool]);
                  copy('Copied');
                } catch {
                  copy('Select code to copy');
                }
              }}
            >
              {copyStatus === 'Copied' ? (
                <Check size={16} />
              ) : (
                <Copy size={16} />
              )}
            </button>
          </div>
          <pre>{mcpExamples[tool]}</pre>
          <small role="status">
            {copyStatus || 'Example only · Use a short-lived agent session'}
          </small>
        </div>
      </section>
      <footer>
        <div className="flux-width">
          <button className="flux-brand" onClick={() => jump('main-content')}>
            <DualMotionLogo />
            Dual Motion
          </button>
          {routes()}
          <button onClick={() => go('RULES')}>Scoring studio</button>
          <button onClick={() => go('AUTOMATION')}>Automation</button>
        </div>
      </footer>
    </main>
  );
}
