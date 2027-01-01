import React, { useState, useEffect, lazy, Suspense, useCallback } from 'react';
import {
  ActiveNavTab,
  AccountDemandUnit,
  TelemetrySignal,
  AutomationPlaybook,
  DataConnector,
  OperationalTask,
} from './types';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { WorkspaceSubNav } from './components/WorkspaceSubNav';
import { AccountDrawer } from './components/AccountDrawer';
import { AccountContextBar } from './components/AccountContextBar';
import { WorkspaceErrorBoundary } from './components/WorkspaceErrorBoundary';
import {
  AccountContextProvider,
  useAccountContext,
} from './context/AccountContext';
import {
  DEMO_MODE_EVENT,
  isDemoMode,
  isDemoModeAllowed,
  setDemoModeInUrl,
} from './demo/demoMode';
import {
  HASH_TO_TAB,
  TAB_TO_HASH,
  INDEPENDENT_TABS,
  getWorkspaceSection,
} from './config/workspaceNav';
import {
  fetchDemandUnits,
  fetchScoringPolicy,
  fetchTasks,
  fetchJevAutomationStatus,
  JevAutomationStatus,
  fetchConnectors,
  fetchSignals,
  fetchPlaybooks,
} from './services/api';

import { CommandMenu } from './components/CommandMenu';
const EmailPilots = lazy(() => import('./components/MarketoEmailPilotsPanel').then(m => ({default:m.MarketoEmailPilotsPanel})));
const LiftReport = lazy(() => import('./components/PlaybookLiftPanel').then(m => ({default:m.PlaybookLiftPanel})));
const DemandOverviewView = lazy(() =>
  import('./views/DemandOverviewView').then((m) => ({ default: m.DemandOverviewView }))
);
const DemandUnitScoringView = lazy(() =>
  import('./views/DemandUnitScoringView').then((m) => ({ default: m.DemandUnitScoringView }))
);
const DemandFunnelView = lazy(() =>
  import('./views/DemandFunnelView').then((m) => ({ default: m.DemandFunnelView }))
);
const CustomerJourneyView = lazy(() =>
  import('./views/CustomerJourneyView').then((m) => ({ default: m.CustomerJourneyView }))
);
const AccountMatrixView = lazy(() =>
  import('./views/AccountMatrixView').then((m) => ({ default: m.AccountMatrixView }))
);
const BuyingCommitteesView = lazy(() =>
  import('./views/BuyingCommitteesView').then((m) => ({ default: m.BuyingCommitteesView }))
);
const CommitteeCoverageInspectorView = lazy(() =>
  import('./views/CommitteeCoverageInspectorView').then((m) => ({
    default: m.CommitteeCoverageInspectorView,
  }))
);
const DecisionOperationsView = lazy(() =>
  import('./views/DecisionOperationsView').then((m) => ({ default: m.DecisionOperationsView }))
);
const OperationsDeskView = lazy(() =>
  import('./views/OperationsDeskView').then((m) => ({ default: m.OperationsDeskView }))
);
const AudiencePlaybookView = lazy(() =>
  import('./views/AudiencePlaybookView').then((m) => ({ default: m.AudiencePlaybookView }))
);
const ScoringRulesStudioView = lazy(() =>
  import('./views/ScoringRulesStudioView').then((m) => ({ default: m.ScoringRulesStudioView }))
);
const DataConnectorsView = lazy(() =>
  import('./views/DataConnectorsView').then((m) => ({ default: m.DataConnectorsView }))
);
const TasksActivityView = lazy(() =>
  import('./views/TasksActivityView').then((m) => ({ default: m.TasksActivityView }))
);
const WorkspaceTerminalView = lazy(() =>
  import('./views/WorkspaceTerminalView').then((m) => ({ default: m.WorkspaceTerminalView }))
);
const LandingPageView = lazy(() =>
  import('./views/LandingPageView').then((m) => ({ default: m.LandingPageView }))
);
const JevAutomationView = lazy(() =>
  import('./views/JevAutomationView').then((m) => ({ default: m.JevAutomationView }))
);
const SignalSimulatorView = lazy(() =>
  import('./views/SignalSimulatorView').then((m) => ({ default: m.SignalSimulatorView }))
);
const AccountSegmentsView = lazy(() =>
  import('./views/AccountSegmentsView').then((m) => ({ default: m.AccountSegmentsView }))
);
const ConversionWorkspaceView = lazy(() =>
  import('./views/ConversionWorkspaceView').then((m) => ({ default: m.ConversionWorkspaceView }))
);
const SearchVisibility = lazy(() => import('./views/SearchVisibility'));
const CompetitorAds = lazy(() => import('./views/CompetitorAds'));
const CompanyIntelligenceView = lazy(() =>
  import('./views/CompanyIntelligenceView').then((m) => ({ default: m.CompanyIntelligenceView }))
);

const ACCOUNT_CONTEXT_TABS = new Set<ActiveNavTab>([
  'OVERVIEW',
  'ACCOUNTS',
  'FUNNEL',
  'JOURNEY',
  'COMMITTEES',
  'COVERAGE',
  'DEMAND_UNITS',
  'DECISION_OPS',
  'SIGNALS',
  'INTELLIGENCE',
]);

// Keep account search local when the active view provides its own filters.


interface WorkspaceShellProps {
  activeTab: ActiveNavTab;
  setActiveTab: (tab: ActiveNavTab) => void;
  accounts: AccountDemandUnit[];
  signals: TelemetrySignal[];
  playbooks: AutomationPlaybook[];
  connectors: DataConnector[];
  tasks: OperationalTask[];
  theme: 'dark' | 'light';
  handleToggleTheme: () => void;
  isSidebarHidden: boolean;
  setIsSidebarHidden: React.Dispatch<React.SetStateAction<boolean>>;
  isSidebarCompact: boolean;
  handleToggleCompact: () => void;
  refreshNonce: number;
  setRefreshNonce: React.Dispatch<React.SetStateAction<number>>;
  scoreFormula: string;
  isLoading: boolean;
  loadError: string;
  lastUpdated: string | null;
  runtime: JevAutomationStatus | null;
  independentView: boolean;
  demoMode: boolean;
}

function WorkspaceLoading() {
  return (
    <div
      className="mx-auto max-w-[1440px] space-y-5"
      role="status"
      aria-label="Loading workspace view"
    >
      <div className="space-y-2">
        <div className="dm-skeleton h-8 w-56" />
        <div className="dm-skeleton h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="dm-card space-y-3">
            <div className="dm-skeleton h-3.5 w-24" />
            <div className="dm-skeleton h-8 w-20" />
            <div className="dm-skeleton h-3 w-36" />
          </div>
        ))}
      </div>
      <div className="dm-card space-y-3">
        <div className="dm-skeleton h-5 w-44" />
        <div className="dm-skeleton h-10 w-full" />
        <div className="dm-skeleton h-10 w-full" />
        <div className="dm-skeleton h-10 w-full" />
      </div>
    </div>
  );
}

const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  activeTab,
  setActiveTab,
  accounts,
  signals,
  playbooks,
  connectors,
  tasks,
  theme,
  handleToggleTheme,
  isSidebarHidden,
  setIsSidebarHidden,
  isSidebarCompact,
  handleToggleCompact,
  refreshNonce,
  setRefreshNonce,
  scoreFormula,
  isLoading,
  loadError,
  lastUpdated,
  runtime,
  independentView,
  demoMode,
}) => {
  const [brief, setBrief] = useState<import('./components/StrategyDraftPanel').StrategyBrief | null>(null);
  useEffect(() => { if (activeTab !== 'SIGNALS') setBrief(null); }, [activeTab]);
  const mainRef = React.useRef<HTMLElement>(null);
  const {
    drawerAccount,
    openAccountDrawer,
    closeAccountDrawer,
    focusAccount,
    focusedDomain,
    focusedUnitId,
  } = useAccountContext();

  const reportAccounts = React.useMemo(() => {
    if (!focusedUnitId && !focusedDomain) return accounts;
    return accounts.filter(a => (!focusedDomain || a.domain.toLowerCase() === focusedDomain)
      && (!focusedUnitId || a.id === focusedUnitId));
  }, [accounts, focusedDomain, focusedUnitId]);
  // Source events often carry a domain without an individual demand unit.
  const reportSignals = React.useMemo(() => {
    if (!focusedUnitId && !focusedDomain) return signals;
    const scope = new Set(reportAccounts.flatMap(a => [a.domain.toLowerCase(), a.id]));
    return signals.filter(signal => scope.has(signal.accountId) || scope.has(signal.accountId.toLowerCase()));
  }, [signals, reportAccounts, focusedDomain, focusedUnitId]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  const handleTriggerPlaybook = (_playbookId: string, _accountName: string) => {
    if (drawerAccount) {
      focusAccount(drawerAccount);
    }
    closeAccountDrawer();
    const url = new URL(window.location.href);
    url.searchParams.set('playbook_view', 'preview');
    url.hash = '#playbooks';
    window.history.pushState(window.history.state, '', url);
    setActiveTab('SIGNALS');
  };

  const urgentTaskCount = tasks.filter(
    (t) =>
      !t.completed &&
      !t.archived &&
      (t.priority === 'URGENT' || t.priority === 'URGENT_SURGE')
  ).length;
  const coverageHoldCount = accounts.filter((a) => a.committee.coverageScore === 0).length;
  const { section: activeSection, subTab } = getWorkspaceSection(activeTab);
  const showAccountContextBar = ACCOUNT_CONTEXT_TABS.has(activeTab);

  return (
    <div
      className={
        activeTab === 'LANDING'
          ? 'min-h-screen bg-white text-[#1c1917] flex flex-col selection:bg-[#fe551b]/20 selection:text-[#fe551b]'
          : 'hex-app flex h-[100dvh] overflow-hidden flex-col bg-[#f8fafc] text-[#0f172a]'
      }
    >
      <a
        href="#main-content"
        className="dm-skip-link"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        Skip to main content
      </a>

      {demoMode && activeTab !== 'LANDING' && (
        <div className="dm-sample-bar" role="status">
          <div className="dm-sample-bar-copy">
            <strong>Sample workspace · Read-only</strong>
            <span className="dm-sample-bar-note">
              Sample data only. Edits and delivery are disabled.
            </span>
          </div>
          <button
            type="button"
            className="dm-sample-bar-btn"
            onClick={() => setDemoModeInUrl(false)}
          >
            Exit sample mode
          </button>
        </div>
      )}

      {activeTab === 'LANDING' ? (
        <Suspense fallback={<div className="dm-empty" role="status">Loading product website…</div>}>
          <LandingPageView
            onNavigateTab={(tab) => setActiveTab(tab === "OVERVIEW" ? "DECISION_OPS" : tab)}
            onSelectAccount={(acc) => openAccountDrawer(acc)}
            accounts={accounts}
            theme={theme}
            onToggleTheme={handleToggleTheme}
          />
        </Suspense>
      ) : (
        <>
          <CommandMenu key={String(demoMode)} demo={demoMode} navigate={tab => {
            if (window.matchMedia('(max-width: 767px)').matches) setIsSidebarHidden(true);
            setActiveTab(tab);
          }} draft={goal => setBrief({goal})}/>
          <Header
            activeTab={activeTab}
            independentView={independentView}
            isLoading={isLoading}
            lastUpdated={lastUpdated}
            integrationMode={
              demoMode ? 'dry_run' : runtime?.execution_policy.integration_mode
            }
            onRefresh={() => setRefreshNonce((current) => current + 1)}
            activeAccountCount={accounts.length}
            isSidebarHidden={isSidebarHidden}
            onToggleSidebar={() => setIsSidebarHidden((prev) => !prev)}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />

          <div className="flex-1 flex flex-col md:flex-row w-full max-w-[1880px] mx-auto min-h-0 relative">
            {!isSidebarHidden && (
              <Navigation
                activeTab={activeTab}
                onSelectTab={(tab) => {
                  setActiveTab(tab);
                  if (window.matchMedia('(max-width: 767px)').matches) setIsSidebarHidden(true);
                }}
                urgentTaskCount={urgentTaskCount}
                coverageHoldCount={coverageHoldCount}
                isCompact={isSidebarCompact}
                onToggleCompact={handleToggleCompact}
                onHideSidebar={() => setIsSidebarHidden(true)}
              />
            )}

            <main
              ref={mainRef}
              tabIndex={-1}
              id="main-content"
              data-workspace={activeTab}
              className={`min-w-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 xl:px-8 ${!isSidebarHidden && !isSidebarCompact ? 'has-expanded-nav' : ''}`}
            >
              {activeSection && activeSection.tabs.length > 1 && (
                <WorkspaceSubNav
                  section={activeSection}
                  activeTab={subTab?.id ?? activeTab}
                  onSelectTab={(tab) => setActiveTab(tab)}
                  counts={{
                    TASKS: urgentTaskCount,
                    COMMITTEES: coverageHoldCount,
                  }}
                />
              )}

              {showAccountContextBar && (
                <AccountContextBar accounts={accounts} loading={isLoading} />
              )}

              <WorkspaceErrorBoundary key={`${activeTab}-${demoMode ? 'demo' : 'live'}`}>
                <Suspense fallback={<WorkspaceLoading />}>
                  {loadError && !independentView && (
                    <div
                      role="alert"
                      className="dm-notice dm-notice-error mx-auto mb-6 flex max-w-[1440px] flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <strong>Workspace data could not refresh</strong>
                        <p className="mt-0.5">
                          {loadError}{' '}
                          {lastUpdated ? 'The last successful snapshot is still displayed.' : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {isDemoModeAllowed() && !demoMode && (
                          <button
                            type="button"
                            className="dm-button dm-button-primary"
                            onClick={() => setDemoModeInUrl(true)}
                          >
                            Load sample data
                          </button>
                        )}
                        <button
                          type="button"
                          className="dm-button"
                          onClick={() => setRefreshNonce((current) => current + 1)}
                        >
                          Retry
                        </button>
                        <button
                          type="button"
                          className="dm-button"
                          onClick={() => setActiveTab('TERMINAL')}
                        >
                          Workspace access
                        </button>
                      </div>
                    </div>
                  )}

                  {isLoading && !independentView && lastUpdated && (
                    <div role="status" className="workspace-progress">
                      <span className="sr-only">Refreshing workspace data</span>
                    </div>
                  )}

                  {!independentView && !lastUpdated && !loadError ? (
                    <WorkspaceLoading />
                  ) : (
                    <>
                      {activeTab === 'EMAIL_PILOTS' && <div className="mx-auto max-w-[1440px]"><EmailPilots /></div>}
                      {activeTab === 'LIFT' && <LiftReport />}
                      {activeTab === 'OVERVIEW' && (
                        <DemandOverviewView
                          accounts={reportAccounts}
                          signals={reportSignals}
                          theme="light"
                          onSelectAccount={(acc) => openAccountDrawer(acc)}
                          onNavigateTab={(tab) => setActiveTab(tab)}
                        />
                      )}

                      {activeTab === 'DEMAND_UNITS' && (
                        <DemandUnitScoringView
                          accounts={accounts}
                          theme="light"
                          onSelectAccount={(acc) => openAccountDrawer(acc)}
                          onNavigateTab={(tab) => setActiveTab(tab)}
                          onApplied={() => setRefreshNonce((value) => value + 1)}
                        />
                      )}

                      {activeTab === 'FUNNEL' && (
                        <DemandFunnelView
                          scoreFormula={scoreFormula}
                          onNavigateTab={setActiveTab}
                          accounts={reportAccounts}
                          onSelectAccount={(acc) => openAccountDrawer(acc)}
                        />
                      )}

                      {activeTab === 'JOURNEY' && (
                        <CustomerJourneyView
                          accounts={accounts}
                          signals={signals}
                          onSelectAccount={(acc) => openAccountDrawer(acc)}
                          onNavigateTab={(tab) => setActiveTab(tab)}
                        />
                      )}

                      {activeTab === 'ACCOUNTS' && (
                        <AccountMatrixView
                          accounts={accounts}
                          loading={isLoading && !lastUpdated}
                          theme="light"
                          onSelectAccount={(acc) => openAccountDrawer(acc)}
                          onNavigateTab={(tab) => setActiveTab(tab)}
                        />
                      )}

                      {(activeTab === 'COMMITTEES' || activeTab === 'COVERAGE') && (
                        <header className="dm-page-heading mx-auto mb-5 max-w-[1440px]">
                          <div>
                            <h1>Buying groups</h1>
                            <p>{activeTab === 'COMMITTEES'
                              ? 'Review who is involved and the evidence for each role.'
                              : 'Check required roles and see what blocks sales routing.'}</p>
                          </div>
                          <div className="work-filters" role="group" aria-label="Buying group views">
                            <button type="button" aria-pressed={activeTab === 'COMMITTEES'}
                              onClick={() => setActiveTab('COMMITTEES')}>People &amp; roles</button>
                            <button type="button" aria-pressed={activeTab === 'COVERAGE'}
                              onClick={() => setActiveTab('COVERAGE')}>Coverage</button>
                          </div>
                        </header>
                      )}

                      {activeTab === 'COMMITTEES' && (
                        <BuyingCommitteesView
                          accounts={accounts}
                          onSelectAccount={(acc) => openAccountDrawer(acc)}
                          onApplied={() => setRefreshNonce((value) => value + 1)}
                        />
                      )}

                      {activeTab === 'COVERAGE' && (
                        <CommitteeCoverageInspectorView
                          accounts={accounts}
                          onSelectAccount={(acc) => openAccountDrawer(acc)}
                        />
                      )}

                      {activeTab === 'DECISION_OPS' && (
                        <DecisionOperationsView
                          signals={signals}
                          accounts={accounts}
                          onSelectAccount={(acc) => openAccountDrawer(acc)}
                          onNavigateTab={(tab) => setActiveTab(tab)}
                        />
                      )}

                      {activeTab === 'OPERATIONS_DESK' && (
                        <OperationsDeskView onNavigateTab={(tab,source) => {
                          if(tab==='SIGNALS' && source && !demoMode) setBrief(source);
                          setActiveTab(tab);
                        }} />
                      )}

                      {activeTab === 'SIGNALS' && (
                        <AudiencePlaybookView
                          commandBrief={brief}
                          accounts={accounts}
                          loading={isLoading}
                          onNavigateTab={(tab) => setActiveTab(tab)}
                        />
                      )}

                      {activeTab === 'SIMULATOR' && <SignalSimulatorView theme="light" />}
                      {activeTab === 'CONVERSIONS' && (
                        <ConversionWorkspaceView refreshKey={refreshNonce} />
                      )}

                      {activeTab === 'RULES' && (
                        <ScoringRulesStudioView
                          accounts={accounts}
                          onApplied={() => setRefreshNonce((value) => value + 1)}
                        />
                      )}

                      {activeTab === 'SEGMENTS' && <AccountSegmentsView key={refreshNonce} />}
                      {activeTab === 'SEARCH_VISIBILITY' && <SearchVisibility key={refreshNonce} />}
                      {activeTab === 'COMPETITOR_ADS' && <CompetitorAds key={refreshNonce} />}
                      {activeTab === 'INTELLIGENCE' && (
                        <CompanyIntelligenceView
                          key={refreshNonce}
                          signals={signals}
                          accounts={accounts}
                          onOpenFullDrawer={(acc) => openAccountDrawer(acc)}
                        />
                      )}
                      {activeTab === 'CONNECTORS' && (
                        <DataConnectorsView
                          key={refreshNonce}
                          connectors={connectors}
                          onNavigateTab={(tab) => setActiveTab(tab)}
                        />
                      )}

                      {activeTab === 'TASKS' && (
                        <TasksActivityView
                          tasks={tasks}
                          accounts={accounts}
                          onSelectAccount={(acc) => openAccountDrawer(acc)}
                        />
                      )}

                      {activeTab === 'TERMINAL' && (
                        <WorkspaceTerminalView />
                      )}

                      {activeTab === 'AUTOMATION' && (
                        <JevAutomationView theme="light" />
                      )}
                    </>
                  )}
                </Suspense>
              </WorkspaceErrorBoundary>
            </main>
          </div>

          <AccountDrawer
            account={drawerAccount}
            onClose={closeAccountDrawer}
            playbooks={playbooks}
            onTriggerPlaybook={handleTriggerPlaybook}
          />
        </>
      )}
    </div>
  );
};

// Keep saved links working after consolidating campaign and experiment editors.
function workspaceRoute() {
  const url = new URL(window.location.href);
  const tab = HASH_TO_TAB[url.hash.slice(1).toLowerCase()];
  const q = url.searchParams;
  const legacy = q.get('conversion_view');
  if (tab === 'SIGNALS' && q.get('playbook_view') === 'lift') {
    url.hash = 'lift';
    q.delete('playbook_view');
  } else if (tab === 'CONVERSIONS' && (legacy === 'delivery' || legacy === 'audiences')) {
    if (q.has('batch') || q.has('conversion_trace')) {
      q.set('conversion_view', q.has('conversion_trace') ? 'trace' : 'history');
    } else {
      url.hash = 'playbooks';
      const audience = legacy === 'audiences' || ['add','remove'].includes(q.get('operation') || '');
      q.set('playbook_view', audience ? 'linkedin' : 'sync');
      q.delete('conversion_view');
      q.delete('operation');
    }
  }
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
  return HASH_TO_TAB[url.hash.slice(1).toLowerCase()];
}

export function App() {
  const [activeTab, setActiveTabState] = useState<ActiveNavTab>(
    () => workspaceRoute() || 'LANDING'
  );
  const [demoMode, setDemoMode] = useState<boolean>(() => isDemoMode());

  const setActiveTab = useCallback((tab: ActiveNavTab) => {
    if(tab === 'SIGNALS' && window.location.hash === '#playbooks' && new URLSearchParams(location.search).has('playbook_view')){
      const url = new URL(location.href);
      url.searchParams.delete('playbook_view');
      history.pushState(history.state,'',url);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
    setActiveTabState(tab);
    const nextHash = TAB_TO_HASH[tab];
    if (nextHash && window.location.hash !== `#${nextHash}`) {
      window.location.hash = nextHash;
    }
  }, []);

  const [accounts, setAccounts] = useState<AccountDemandUnit[]>([]);
  const [signals, setSignals] = useState<TelemetrySignal[]>([]);
  const [playbooks, setPlaybooks] = useState<AutomationPlaybook[]>([]);
  const [connectors, setConnectors] = useState<DataConnector[]>([]);
  const [tasks, setTasks] = useState<OperationalTask[]>([]);
  const [drawerAccount, setDrawerAccount] = useState<AccountDemandUnit | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  const [isSidebarHidden, setIsSidebarHidden] = useState(
    () => window.matchMedia('(max-width: 767px)').matches
  );
  const [isSidebarCompact, setIsSidebarCompact] = useState(false);
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 767px)');
    const adapt = () => {
      setIsSidebarHidden(mobile.matches);
      if (mobile.matches) setIsSidebarCompact(false);
    };
    mobile.addEventListener('change', adapt);
    return () => mobile.removeEventListener('change', adapt);
  }, []);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [scoreFormula, setScoreFormula] = useState('fit × 0.35 + intent × 0.40 + coverage × 0.25');

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [runtime, setRuntime] = useState<JevAutomationStatus | null>(null);

  // Clean up view-specific query params when leaving those views while keeping account, unit, and demo.
  useEffect(() => {
    const url = new URL(window.location.href);
    let mutated = false;
    if (activeTab !== 'OPERATIONS_DESK') for (const key of ['trace_template','trace_source','trace_job','trace_skill']) {
      if (url.searchParams.has(key)) {url.searchParams.delete(key);mutated = true;}
    }
    if (activeTab !== 'SIGNALS' && url.searchParams.has('draft_skill')) {url.searchParams.delete('draft_skill');mutated=true;}
    if (activeTab !== 'OPERATIONS_DESK' && url.searchParams.has('desk')) {
      url.searchParams.delete('desk');
      mutated = true;
    }
    if (activeTab !== 'INTELLIGENCE') {
      if (url.searchParams.has('intelligence_view')) {
        url.searchParams.delete('intelligence_view');
        mutated = true;
      }
      if (url.searchParams.has('layout')) {
        url.searchParams.delete('layout');
        mutated = true;
      }
    }
    if (activeTab !== 'SIGNALS' && url.searchParams.has('playbook_view')) {
      url.searchParams.delete('playbook_view');
      mutated = true;
    }
    if (activeTab !== 'CONVERSIONS') {
      for (const key of [
        'conversion_view',
        'platform',
        'operation',
        'batch',
        'conversion_outcome',
        'conversion_matching',
        'conversion_trace',
      ]) {
        if (url.searchParams.has(key)) {
          url.searchParams.delete(key);
          mutated = true;
        }
      }
    }
    if (mutated) {
      window.history.replaceState(window.history.state, '', url);
    }
  }, [activeTab]);

  // URL hash, popstate, and explicit sample-mode toggle sync
  useEffect(() => {
    const syncLocation = () => {
      const route = workspaceRoute();
      if (route) setActiveTabState(route);
      setDemoMode(isDemoMode());
    };
    const onDemoChange = () => {
      const nextDemo = isDemoMode();
      setDemoMode(nextDemo);
      if (!nextDemo) {
        setAccounts([]);
        setSignals([]);
        setTasks([]);
        setPlaybooks([]);
        setConnectors([]);
        setDrawerAccount(null);
        setLastUpdated(null);
      }
      setLoadError('');
      setRefreshNonce((n) => n + 1);
    };
    syncLocation();
    window.addEventListener('hashchange', syncLocation);
    window.addEventListener('popstate', syncLocation);
    window.addEventListener(DEMO_MODE_EVENT, onDemoChange);
    return () => {
      window.removeEventListener('hashchange', syncLocation);
      window.removeEventListener('popstate', syncLocation);
      window.removeEventListener(DEMO_MODE_EVENT, onDemoChange);
    };
  }, []);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleToggleCompact = () => {
    setIsSidebarCompact((prev) => !prev);
  };

  const isLanding = activeTab === 'LANDING';
  const independentView = INDEPENDENT_TABS.has(activeTab);

  // Load workspace data from Dual Motion backend (or explicit read-only ?demo=1 fixture router)
  useEffect(() => {
    if (isLanding) {
      setIsLoading(false);
      return;
    }

    // Independent views (e.g. Intelligence, Segments) still benefit from lightweight demand-unit context
    // for AccountContextBar and AccountDrawer without blocking the independent screen.
    if (independentView) {
      setIsLoading(false);
      if (activeTab === 'COMPETITOR_ADS' || activeTab === 'SEARCH_VISIBILITY') return;
      if (accounts.length === 0) {
        let live = true;
        fetchDemandUnits()
          .then((units) => {
            if (live && units.length) setAccounts(units);
          })
          .catch((err) => {
            if (!live) return;
            // Optional context can fail independently. Never switch a workspace to fixtures.
          });
        return () => {
          live = false;
        };
      }
      return;
    }

    let isMounted = true;
    async function loadBackendData() {
      setIsLoading(true);
      try {
        const [liveUnits, liveTasks, liveConnectors, liveSignals, livePlaybooks, policy] =
          await Promise.all([
            fetchDemandUnits(),
            fetchTasks(),
            fetchConnectors(),
            fetchSignals(),
            fetchPlaybooks(),
            fetchScoringPolicy(),
          ]);
        if (!isMounted) return;
        if (policy?.formula) {
          setScoreFormula(policy.formula.replaceAll('×', ' × ').replaceAll('  ', ' '));
        }
        setAccounts(liveUnits);
        setTasks(liveTasks);
        setConnectors(liveConnectors);
        setSignals(liveSignals);
        setPlaybooks(livePlaybooks);
        setDrawerAccount((current) =>
          current ? liveUnits.find((unit) => unit.id === current.id) || null : null
        );
        setLastUpdated(new Date().toISOString());
        setLoadError('');
        const status = await fetchJevAutomationStatus();
        if (isMounted) setRuntime(status);
      } catch (err) {
        if (!isMounted) return;
        const msg = err instanceof Error ? err.message : 'Workspace data is unavailable.';
        setLoadError(msg);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    loadBackendData();
    const refresh = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadBackendData();
    }, 60_000);
    return () => {
      window.clearInterval(refresh);
      isMounted = false;
    };
  }, [refreshNonce, independentView, isLanding, demoMode, activeTab]);

  return (
    <AccountContextProvider
      accounts={accounts}
      accountsLoading={isLoading}
      drawerAccount={drawerAccount}
      onOpenDrawer={(acc) => setDrawerAccount(acc)}
      onCloseDrawer={() => setDrawerAccount(null)}
    >
      <WorkspaceShell
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        accounts={accounts}
        signals={signals}
        playbooks={playbooks}
        connectors={connectors}
        tasks={tasks}
        theme={theme}
        handleToggleTheme={handleToggleTheme}
        isSidebarHidden={isSidebarHidden}
        setIsSidebarHidden={setIsSidebarHidden}
        isSidebarCompact={isSidebarCompact}
        handleToggleCompact={handleToggleCompact}
        refreshNonce={refreshNonce}
        setRefreshNonce={setRefreshNonce}
        scoreFormula={scoreFormula}
        isLoading={isLoading}
        loadError={loadError}
        lastUpdated={lastUpdated}
        runtime={runtime}
        independentView={independentView}
        demoMode={demoMode}
      />
    </AccountContextProvider>
  );
}

export default App;
