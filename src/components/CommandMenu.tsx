import { requestCaseFocus } from '../services/caseFocus';
import { WorkspaceChat } from './WorkspaceChat';
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CornerDownLeft,
  Search,
  Sparkles,
  X,
  type LucideIcon,
} from 'lucide-react';
import { WORKSPACE_SECTIONS, HASH_TO_TAB } from '../config/workspaceNav';
import { ActiveNavTab } from '../types';
import {
  bridgeReport,
  commandContext,
  runCommand,
  type CommandWorkflow,
} from '../services/api';

type Action = {
  title: string;
  words: string;
  icon: LucideIcon;
  tab?: ActiveNavTab;
  group: string;
  workflow?: CommandWorkflow;
  description?: string;
};
const actions: Action[] = [
  {
    title: 'Draft a Marketo nurture strategy',
    words: 'create new campaign email playbook follow up audience',
    description:
      'Choose a buying need and review the goal in Playbooks before generating a draft. Publishing is separate.',
  },
  {
    title: 'Review data bridges',
    words: 'postgres reporting dlt warehouse sync health imports pipeline mcp',
    workflow: 'connector-review',
    description:
      'Review source imports, queued events, verified loads and failures across all reporting routes.',
  },
  {
    title: 'Check a connection',
    words: 'linkedin google ads marketo oauth access audience connector mcp',
    workflow: 'connector-review',
    description:
      'Inspect authorization and evidence for one connection. Ad checks read available accounts and audiences.',
  },
  {
    title: 'Investigate a failed sync',
    words:
      'why error failure failed delivery troubleshoot linkedin google marketo',
    workflow: 'sync-investigation',
    description:
      'Inspect the selected failed job and recommend recovery steps. No replay.',
  },
  {
    title: 'Review scoring configuration',
    words: 'analyze scoring rules model fit',
    workflow: 'configuration-analysis',
    description:
      'Review a demand unit against the current policy. No changes to published scores.',
  },
  {
    title: 'Research a company',
    words: 'enrich account company enrichment',
    workflow: 'company-enrichment',
    description:
      'Gather evidence for one company. This may use external research services.',
  },
  {
    title: 'Review a data import',
    words: 'customer onboarding csv migration',
    workflow: 'customer-onboarding',
    description: 'Check one import for processing errors and activation holds.',
  },
].map((a) => ({
  ...a,
  workflow: a.workflow as CommandWorkflow | undefined,
  group: 'Agent',
  icon: Sparkles,
}));
const destinations: Action[] = WORKSPACE_SECTIONS.flatMap((s) =>
  s.tabs.map((t) => ({
    title: t.label,
    tab: t.id,
    icon: s.icon,
    group: s.label,
    words: [
      s.label,
      t.id === 'CONNECTORS' ? 'data sources integrations imports' : '',
      ...Object.keys(HASH_TO_TAB).filter((k) => HASH_TO_TAB[k] === t.id),
    ].join(' '),
  })),
);
const choices = [...actions, ...destinations];
function match(a: Action, q: string) {
  if (!q) return 1;
  const title = a.title.toLowerCase();
  const text = title + ' ' + a.words.toLowerCase();
  if (title === q) return 120;
  if (
    a.tab &&
    a.group.toLowerCase() === q &&
    WORKSPACE_SECTIONS.some((s) => s.defaultTab === a.tab)
  )
    return 115;
  if (title.includes(q)) return 100;
  const words = q
    .split(/[^a-z0-9]+/)
    .filter(
      (w) =>
        w.length > 1 &&
        ![
          'the',
          'my',
          'to',
          'for',
          'show',
          'me',
          'and',
          'is',
          'of',
          'in',
        ].includes(w),
    );
  return words.reduce(
    (n, w) => n + (title.includes(w) ? 5 : text.includes(w) ? 2 : 0),
    0,
  );
}
type Props = {
  demo: boolean;
  navigate: (tab: ActiveNavTab) => void;
  draft: (goal: string) => void;
};
export function CommandMenu(props: Props) {
  const [open, setOpen] = useState<'' | 'ask' | 'commands'>('');
  useEffect(() => {
    const show = (event?: Event) => {
      if (!document.querySelector('dialog[open],[aria-modal="true"]'))
        setOpen(event?.type === 'dm:ask' ? 'ask' : 'commands');
    };
    const key = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        e.key.toLowerCase() === 'k'
      ) {
        e.preventDefault();
        if (!e.repeat) show();
      }
    };
    window.addEventListener('dm:commands', show);
    window.addEventListener('dm:ask', show);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('dm:commands', show);
      window.removeEventListener('dm:ask', show);
      window.removeEventListener('keydown', key);
    };
  }, []);
  return open ? (
    <Palette {...props} initialAsk={open === 'ask'} close={() => setOpen('')} />
  ) : null;
}

function Palette({
  demo,
  navigate,
  draft,
  close,
  initialAsk,
}: Props & { close: () => void; initialAsk: boolean }) {
  const [chat, setChat] = useState(initialAsk);
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, filter] = useState('');
  const [index, highlight] = useState(0);
  const [action, select] = useState<Action>();
  const [state, load] = useState<Awaited<ReturnType<typeof commandContext>>>();
  const [target, pick] = useState('');
  const [error, fail] = useState('');
  const [job, setJob] = useState('');
  const [report, showReport] = useState('');
  const [busy, wait] = useState(false);
  const request = useRef('');
  const q = query.trim().toLowerCase();
  const rows = choices
    .map((a) => ({ a, score: match(a, q) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
  const go = (tab: ActiveNavTab) => {
    if (tab === 'OPERATIONS_DESK' && job)
      requestCaseFocus({ filter: 'all', job });
    dialog.current?.close();
    close();
    navigate(tab);
  };
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    if (initialAsk) el.querySelector('textarea')?.focus();
    const dismiss = () => close();
    window.addEventListener('hashchange', dismiss);
    return () => {
      el.close();
      window.removeEventListener('hashchange', dismiss);
    };
  }, []);
  useEffect(() => {
    if (!action) {
      search.current?.focus();
      return;
    }
    dialog.current?.querySelector<HTMLButtonElement>('.cmd-back')?.focus();
    if (demo) return;
    const controller = new AbortController();
    commandContext(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        load(data);
        if (action === actions[1]) pick('warehouse');
        if (action === actions[2]) {
          const provider = /google/i.test(query)
            ? 'google-ads-access'
            : /linkedin/i.test(query)
              ? 'linkedin-ads-access'
              : /marketo/i.test(query)
                ? 'marketo'
                : '';
          if (data.targets['connector-review']?.some((t) => t.id === provider))
            pick(provider);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e.message);
      });
    return () => controller.abort();
  }, [action, demo, chat]);
  useEffect(() => {
    if (!job) return;
    let active = true,
      timer: number;
    async function poll() {
      try {
        const { job: r } = await bridgeReport(job);
        if (!active) return;
        if (['queued', 'running'].includes(r.status)) {
          timer = window.setTimeout(poll, 2400);
          return;
        }
        showReport(
          r.result?.report?.summary ||
            r.last_error ||
            'Case status · ' + r.status,
        );
      } catch {
        if (active)
          fail('Could not refresh the case. Open Cases to check its status.');
      }
    }
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [job]);
  useEffect(() => {
    document
      .getElementById('cmd-option-' + index)
      ?.scrollIntoView({ block: 'nearest' });
  }, [index, query, action]);
  function choose(a: Action) {
    if (a.tab) return go(a.tab);
    select(a);
    request.current = crypto.randomUUID();
  }
  const workflow = action?.workflow;
  const targets = ((workflow && state?.targets[workflow]) || []).filter(
    (t) =>
      workflow !== 'connector-review' ||
      (action === actions[1]) === (t.id === 'warehouse'),
  );
  const selected = targets.find((t) => t.id === target);
  const available =
    state?.configured ||
    (workflow === 'connector-review' &&
      ['warehouse', 'google-ads-access', 'linkedin-ads-access'].includes(
        target,
      ) &&
      state?.strategy_model_configured);
  const blocker = demo
    ? 'Sample mode is read-only. No agent jobs will run.'
    : !state
      ? ''
      : !workflow
        ? ''
        : !state.api_enabled
          ? 'Automatic decisions are paused.'
          : !state.worker_healthy || !state.installed || !state.enabled
            ? 'The operations worker is unavailable.'
            : !targets.length
              ? 'No eligible targets are available in this workspace.'
              : selected && !available
                ? 'This workflow needs a configured operations model.'
                : '';
  async function start() {
    if (!selected || !workflow || busy || job || blocker) return;
    wait(true);
    fail('');
    try {
      const result = await runCommand(workflow, selected.id, request.current);
      if (!result.job?.id)
        throw new Error('Check Cases for the request status.');
      setJob(result.job.id);
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Could not start the case.');
    } finally {
      wait(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-label="Workspace commands"
      className="cmd-box"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      {chat && (
        <WorkspaceChat
          initial={query}
          demo={demo}
          close={close}
          commands={() => setChat(false)}
          label={(a) =>
            a.caseFilter === 'review'
              ? 'View cases awaiting review'
              : a.caseFilter === 'failed'
                ? 'View failures'
                : a.action ||
                  destinations.find((d) => d.tab === a.tab)?.title ||
                  ''
          }
          pick={(a, message) => {
            const page = destinations.find((d) => d.tab === a.tab);
            if (page?.tab === 'OPERATIONS_DESK' && a.caseFilter)
              requestCaseFocus({ filter: a.caseFilter });
            if (page?.tab) return go(page.tab);
            const item = actions.find((x) => x.title === a.action);
            if (item) {
              filter(message);
              highlight(0);
              setChat(false);
              choose(item);
            }
          }}
        />
      )}
      {!chat && (
        <div className="cmd-body">
          <div className="cmd-head">
            {action ? (
              <>
                <button
                  className="cmd-back"
                  aria-label="Back to commands"
                  disabled={busy}
                  onClick={() => {
                    select(undefined);
                    pick('');
                    load(undefined);
                    fail('');
                    setJob('');
                    showReport('');
                  }}
                >
                  <ArrowLeft size={17} />
                </button>
                <strong>{action.title}</strong>
              </>
            ) : (
              <>
                <Search size={18} />
                <input
                  ref={search}
                  aria-label="Search commands and views"
                  placeholder="Find a view or describe a task…"
                  role="combobox"
                  aria-expanded="true"
                  aria-controls="cmd-list"
                  aria-autocomplete="list"
                  aria-activedescendant={
                    rows.length ? 'cmd-option-' + index : undefined
                  }
                  value={query}
                  onChange={(e) => {
                    filter(e.target.value);
                    highlight(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing || !rows.length) return;
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      choose(rows[index].a);
                    }
                    if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
                      e.preventDefault();
                      highlight(
                        (index + (e.key === 'ArrowUp' ? -1 : 1) + rows.length) %
                          rows.length,
                      );
                    }
                  }}
                />
              </>
            )}
            {!action && !demo && (
              <button onClick={() => setChat(true)}>
                <Sparkles size={15} />
                Ask
              </button>
            )}
            <button aria-label="Close commands" onClick={close}>
              <X size={17} />
            </button>
          </div>
          {!action ? (
            <>
              <div
                className="cmd-list"
                id="cmd-list"
                role="listbox"
                aria-label="Available commands"
              >
                {rows.map(({ a }, i) => (
                  <button
                    key={a.title}
                    role="option"
                    aria-selected={index === i}
                    tabIndex={-1}
                    id={'cmd-option-' + i}
                    onPointerMove={() => highlight(i)}
                    onClick={() => choose(a)}
                  >
                    <a.icon size={16} />
                    <span>{a.title}</span>
                    <small>{a.group}</small>
                    {i === index ? <CornerDownLeft size={14} /> : <i />}
                  </button>
                ))}
                {!rows.length && (
                  <p role="status">
                    No matching command. Try “draft nurture” or “review sync”.
                  </p>
                )}
              </div>
              <footer>
                <span>↑ ↓ Select</span>
                <span>↵ Open</span>
                <span>Esc Close</span>
              </footer>
            </>
          ) : (
            <div className="cmd-preview">
              <p>{action.description}</p>
              {!demo && !state && !error && (
                <p role="status">Checking permissions and available targets…</p>
              )}
              {workflow && targets.length > 0 && (
                <label>
                  Scope
                  <select
                    value={target}
                    disabled={busy || !!job || action === actions[1]}
                    onChange={(e) => {
                      pick(e.target.value);
                      fail('');
                      request.current = crypto.randomUUID();
                    }}
                  >
                    <option value="">Choose a target…</option>
                    {targets.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {blocker && <p role="status">{blocker}</p>}
              {error && <p role="alert">{error}</p>}
              {job && (
                <p role="status">
                  {report ||
                    'Case submitted. You can close this window and follow progress in Cases.'}
                </p>
              )}
              {!workflow && (state || demo) && (
                <button
                  className="cmd-primary"
                  onClick={() => {
                    draft(query.trim());
                    go('SIGNALS');
                  }}
                >
                  Open draft editor <ArrowRight size={15} />
                </button>
              )}
              {workflow && !job && (
                <button
                  className="cmd-primary"
                  disabled={busy || !!blocker || !selected}
                  onClick={start}
                >
                  {busy ? 'Submitting…' : 'Run review'} <ArrowRight size={15} />
                </button>
              )}
              {workflow && (
                <button
                  onClick={() =>
                    go(
                      job
                        ? 'OPERATIONS_DESK'
                        : workflow === 'connector-review'
                          ? 'CONNECTORS'
                          : 'OPERATIONS_DESK',
                    )
                  }
                >
                  {job || workflow !== 'connector-review'
                    ? 'Open cases'
                    : 'Open connections'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
