import {AdvertisingPrograms} from './AdvertisingPrograms';
import {LinkedInPlaybook} from './LinkedInPlaybook';
import {ConversionSync} from './ConversionSync';
import {MarketoGuide} from './MarketoGuide';
import {demoNurtureKey} from '../demo/demoFixtures';
import React, { useEffect, useMemo, useState, useRef } from 'react';
import {
  ArrowRight,
  RefreshCw,
  Sparkles,
  Database,
  ShieldCheck,
  Activity,
  CheckCircle2,
  Send,
  Plus,
  Trash2,
  Layers,
  Search,
  X,
} from 'lucide-react';
import { AccountDemandUnit, ActiveNavTab, CustomPlaybook } from '../types';
import { JevDecisionCard } from '../components/JevDecisionCard';
import { PlaybookSkillPanel, PlaybookRunHistory } from './PlaybookSkillPanel';
import './strategy-navigation.css';
import {
  StrategyDraftPanel,
  type PublishedStrategyRow,
} from '../components/StrategyDraftPanel';
import {
  AccountContextNotFound,
  useAccountContext,
} from '../context/AccountContext';
import { workspaceFetch } from '../demo/demoFetch';
import { DEMO_MODE_EVENT, isDemoMode } from '../demo/demoMode';
import {
  AudiencePlaybookConfig,
  AudiencePlaybookPreview,
  MarketoPlaybookAsset,
  MarketoPlaybookAssets,
  PlaybookRun,
  applyAudiencePlaybook,
  fetchAudiencePlaybookConfig,
  fetchPlaybookRuns,
  fetchMarketoPlaybookAssets,
  fetchMarketoStaticLists,
  previewAudiencePlaybook,
  saveAudiencePlaybookConfig,
  fetchCustomPlaybooks,
  createCustomPlaybook,
  previewCustomPlaybook,
  toggleCustomPlaybook,
  deleteCustomPlaybook,
} from '../services/api';

interface Props {
  commandBrief?: import('../components/StrategyDraftPanel').StrategyBrief | null;
  accounts: AccountDemandUnit[];
  loading?: boolean;
  onNavigateTab?: (tab: ActiveNavTab) => void;
}

type PlaybookSurface = 'bulk' | 'linkedin' | 'sync' | 'guide' | 'library' | 'preview' | 'setup' | 'lift';
type LibraryScope = 'all' | 'managed' | 'custom';

type ManagedPlaybook = {
  id: string;
  name: string;
  description: string;
  is_active: boolean;
  enabled_mappings: number;
  is_custom?: boolean;
};

type StrategySelection =
  | { kind: 'managed'; id: string; item: ManagedPlaybook }
  | { kind: 'custom'; id: string; item: CustomPlaybook };

const channels = [
  {id:'library',label:'Library', icon:Layers},
  {id:'preview',label:'Marketo', logo:'marketo'},
  {id:'linkedin',label:'LinkedIn Ads', logo:'linkedin_ads'},
  {id:'bulk',label:'Ad batches',icon:Layers},
  {id:'sync',label:'Conversion sync', icon:RefreshCw},
] as const;

const readPlaybookSurface = (): PlaybookSurface => {
  const param = new URLSearchParams(window.location.search).get('playbook_view');
  if (param === 'bulk' || param === 'linkedin' || param === 'sync' || param === 'guide' || param === 'lift' || param === 'preview' || param === 'setup') return param;
  return 'library';
};

export const AudiencePlaybookView: React.FC<Props> = ({
  accounts,
  commandBrief,
  loading = false,
  onNavigateTab,
}) => {
  const {
    focusedDomain,
    focusAccount,
    clearAccountContext,
    resolveSelection,
  } = useAccountContext();

  const selection = useMemo(
    () => resolveSelection(accounts, loading),
    [resolveSelection, accounts, loading]
  );
  const selectedAccount = selection.status==='default' ? null : selection.account;
  const selectedKey = selectedAccount?.id || '';


  const [listId, setListId] = useState('');
  const [playCode, setPlayCode] = useState('*');
  const [lists, setLists] = useState<Array<{ id: number; name: string }>>([]);
  const [plan, setPlan] = useState<AudiencePlaybookPreview | null>(null);
  const [config, setConfig] = useState<AudiencePlaybookConfig | null>(null);
  const [role, setRole] = useState('member');
  const [busy, setBusy] = useState<'lists' | 'apply' | 'config' | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [configRevision, setConfigRevision] = useState(0);
  const [configLoading, setConfigLoading] = useState(false);
  const [surface, setSurface] = useState<PlaybookSurface>(readPlaybookSurface);
  const [startLinkedIn, setStartLinkedIn] = useState(false);
  const marketo = surface==='preview' || surface==='setup' || surface==='guide';
  const surfaceNav = useRef<HTMLElement>(null);

  const [managed, setManaged] = useState<ManagedPlaybook[] | null>(null);
  const [managedError, setManagedError] = useState('');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [libraryScope, setLibraryScope] = useState<LibraryScope>('all');
  const [selectedStrategyKey, setSelectedStrategyKey] = useState<string>('');

  const [customBusy, setCustomBusy] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canEdit = role === 'owner';
  const [previewMatches, setPreviewMatches] = useState<NonNullable<CustomPlaybook['matched_units']>>([]);
  const [matching, setMatching] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [assets, setAssets] = useState<MarketoPlaybookAssets | null>(null);
  const [assetQuery, setAssetQuery] = useState('');
  const [assetError, setAssetError] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [recordedRun, setLatestRun] = useState<PlaybookRun | null>(null);
  const latestRun=recordedRun?.demand_unit_key===selectedKey && String(recordedRun.marketo_list_id)===listId ? recordedRun:null;
  const [runError,setRunError]=useState(false);
  useEffect(()=>{
    let active=true;
    setLatestRun(null);setRunError(false);
    if(!selectedKey||!listId||!marketo)return;
    fetchPlaybookRuns(selectedKey).then(({runs})=>{
      if(active)setLatestRun(runs.find(r=>r.demand_unit_key===selectedKey&&String(r.marketo_list_id)===listId)??null);
    }).catch(()=>{if(active)setRunError(true)});
    return ()=>{active=false};
  },[selectedKey,listId,surface,refreshVersion]);

  const [customLoadError, setCustomLoadError] = useState<string | null>(null);
  const [customPlaybooks, setCustomPlaybooks] = useState<CustomPlaybook[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const strategyPicker = useRef<HTMLDialogElement>(null);
  const [isStrategyDraftOpen, setIsStrategyDraftOpen] = useState(false);
  useEffect(() => {
    if (commandBrief && (canEdit || isDemoMode())) setIsStrategyDraftOpen(true);
  }, [commandBrief, canEdit]);
  const [demoMode, setDemoMode] = useState<boolean>(() => isDemoMode());

  // Custom playbook modal form state
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formAction, setFormAction] = useState('');
  const [formLane, setFormLane] = useState('SALES_LANE');
  const [formSlaHours, setFormSlaHours] = useState(4);
  const [formNoulQuestion, setFormNoulQuestion] = useState('progress');
  const [formNoulThreshold, setFormNoulThreshold] = useState(0.7);
  const [formNoulOperator, setFormNoulOperator] = useState('>=');
  const [formMinFit, setFormMinFit] = useState(50);
  const [formMinIntent, setFormMinIntent] = useState(50);
  const [isSavingCustom, setIsSavingCustom] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);

  useEffect(() => {
    surfaceNav.current?.closest('main')?.scrollTo({top:0});
  }, [surface]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (surface === 'lift') {
      onNavigateTab?.('LIFT');
      return;
    }
    const desired = surface === 'library' ? null : surface;
    const current = url.searchParams.get('playbook_view');
    if (current === desired) return;
    if (desired) {
      url.searchParams.set('playbook_view', desired);
    } else {
      url.searchParams.delete('playbook_view');
    }
    window.history.pushState(window.history.state, '', url);
  }, [surface]);

  useEffect(() => {
    const syncFromLocation = () => {
      setSurface(readPlaybookSurface());
      setDemoMode(isDemoMode());
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener(DEMO_MODE_EVENT, syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener(DEMO_MODE_EVENT, syncFromLocation);
    };
  }, []);

  useEffect(() => {
    if (surface !== 'library') return;
    const controller = new AbortController();
    workspaceFetch('/v1/playbooks', { credentials: 'include', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('The playbook library could not load.');
        const rows: ManagedPlaybook[] = await response.json();
        if (!Array.isArray(rows)) throw new Error('The playbook library returned an invalid response.');
        if (!controller.signal.aborted) {
          setManaged(rows.filter((row) => !row.is_custom));
          setManagedError('');
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setManagedError(
            cause instanceof Error ? cause.message : 'The playbook library could not load.'
          );
        }
      });
    return () => controller.abort();
  }, [surface, refreshVersion]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!busy && document.visibilityState === 'visible') {
        setRefreshVersion((value) => value + 1);
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    workspaceFetch('/v1/auth/me', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((session) => setRole(session?.role || 'member'))
      .catch(() => setRole('member'));
  }, []);

  useEffect(() => {
    if(surface==='setup')loadLists();
  }, [surface]);

  useEffect(() => {
    setResult(null);
    setError(null);
    if (!selectedKey || !marketo) {
      setConfig(null);
      setPlan(null);
      setListId('');
      setLatestRun(null);
      setConfigLoading(false);
      return;
    }
    let cancelled = false;
    setConfigLoading(true);
    setConfig(null);
    setPlan(null);
    setListId('');
    fetchAudiencePlaybookConfig(selectedKey, playCode)
      .then((next) => {
        if (!cancelled) {
          setConfig(next);
          setListId(next.marketo_list_id ? String(next.marketo_list_id) : '');
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Could not load playbook settings');
        }
      })
      .finally(() => {
        if (!cancelled) setConfigLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedKey, playCode, configRevision, marketo]);

  useEffect(() => {
    if (!marketo || !selectedKey || configLoading || !config) {
      setPlan(null);
      setPreviewLoading(false);
      return;
    }
    let cancelled = false;
    setPreviewLoading(true);
    setError(null);
    previewAudiencePlaybook(selectedKey, listId, playCode)
      .then((next) => {
        if (!cancelled) {
          setPlan(next);
          if (!listId && next.marketo_list_id) {
            setListId(String(next.marketo_list_id));
          }
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setPlan(null);
          setError(cause instanceof Error ? cause.message : 'Preview unavailable');
        }
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedKey, listId, playCode, refreshVersion, configLoading, config, marketo]);

  useEffect(() => {
    if(surface!=='setup')return;
    let cancelled = false;
    fetchMarketoPlaybookAssets()
      .then((next) => {
        if (!cancelled) setAssets(next);
      })
      .catch((cause) => {
        if (!cancelled) {
          setAssetError(cause instanceof Error ? cause.message : 'Could not load Marketo programs');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [surface]);

  const loadCustomPlaybooks = async () => {
    try {
      const pbs = await fetchCustomPlaybooks();
      setCustomPlaybooks(pbs);
      setCustomLoadError(null);
    } catch (err) {
      setCustomLoadError(err instanceof Error ? err.message : 'Could not load custom rules');
    }
  };

  useEffect(() => {
    loadCustomPlaybooks();
  }, [refreshVersion]);

  const handleToggleCustom = async (id: string) => {
    if (!canEdit || customBusy) return;
    setCustomBusy(id);
    try {
      await toggleCustomPlaybook(id);
      loadCustomPlaybooks();
    } catch (err) {
      setCustomLoadError(err instanceof Error ? err.message : 'Could not change playbook status');
    } finally {
      setCustomBusy(null);
    }
  };

  const handleDeleteCustom = async (id: string) => {
    if (!canEdit || customBusy) return;
    setCustomBusy(id);
    try {
      await deleteCustomPlaybook(id);
      loadCustomPlaybooks();
    } catch (err) {
      setCustomLoadError(err instanceof Error ? err.message : 'Could not delete the playbook');
    } finally {
      setCustomBusy(null);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !formName.trim()) return;
    setIsSavingCustom(true);
    setCustomError(null);
    try {
      await createCustomPlaybook({
        name: formName,
        description: formDescription,
        action: formAction,
        lane: formLane,
        sla_hours: Number(formSlaHours),
        noul_question: formNoulQuestion,
        noul_threshold: Number(formNoulThreshold),
        noul_operator: formNoulOperator,
        min_fit: Number(formMinFit),
        min_intent: Number(formMinIntent),
        is_active: true,
      });
      setIsModalOpen(false);
      setSurface('library');
      loadCustomPlaybooks();
      setResult(`Playbook “${formName.trim()}” saved.`);
      setFormName('');
      setFormDescription('');
      setFormAction('');
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Failed to create playbook');
    } finally {
      setIsSavingCustom(false);
    }
  };

  useEffect(() => {
    if (!isModalOpen) return;
    dialogRef.current?.showModal();
    dialogRef.current?.querySelector<HTMLInputElement>('input')?.focus();
    return () => dialogRef.current?.close();
  }, [isModalOpen]);

  useEffect(() => {
    if (!isModalOpen) return;
    let cancelled = false;
    setMatching(true);
    setPreviewMatches([]);
    setMatchError(null);
    const timer = window.setTimeout(() => {
      previewCustomPlaybook({
        name: 'Draft eligibility rule',
        lane: formLane,
        noul_question: formNoulQuestion,
        noul_operator: formNoulOperator,
        noul_threshold: formNoulThreshold,
        min_fit: formMinFit,
        min_intent: formMinIntent,
      })
        .then((next) => {
          if (!cancelled) setPreviewMatches(next.matched_units);
        })
        .catch((cause) => {
          if (!cancelled) {
            setMatchError(
              cause instanceof Error ? cause.message : 'Eligibility preview unavailable'
            );
          }
        })
        .finally(() => {
          if (!cancelled) setMatching(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    isModalOpen,
    formLane,
    formNoulQuestion,
    formNoulOperator,
    formNoulThreshold,
    formMinFit,
    formMinIntent,
    refreshVersion,
  ]);

  const loadLists = async () => {
    setBusy('lists');
    setError(null);
    try {
      setLists(await fetchMarketoStaticLists());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load Marketo lists');
    } finally {
      setBusy(null);
    }
  };

  const currentListId = listId.trim();
  const validListId = /^[1-9]\d{0,14}$/.test(currentListId);
  const mappingSaved = validListId && String(config?.marketo_list_id ?? '') === currentListId;

  const apply = async () => {
    if (!canEdit || demoMode || !plan?.can_apply || plan.mode!=='local' || plan.demand_unit_key!==selectedKey ||
        String(plan.marketo_list_id)!==currentListId || !mappingSaved || previewLoading || busy) return;
    if (!window.confirm(`Update Marketo list #${currentListId} for ${plan.account_domain} · ${plan.need_key}? This will reconcile membership and may trigger active Marketo campaigns.`)) return;
    setBusy('apply');
    setError(null);
    setResult(null);
    try {
      const next = await applyAudiencePlaybook(selectedKey, currentListId, playCode);
      setResult(
        `${next.status === 'completed' ? 'Reconciled' : 'Partial result'} in Marketo: ${next.applied_count} confirmed, ${next.skipped_count} unverified, ${Math.max(0, next.requested_count - next.resolved_count)} unresolved.`
      );
      setRefreshVersion((v) => v + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Audience update failed');
    } finally {
      setBusy(null);
    }
  };

  const saveMapping = async (enabled: boolean) => {
    if (!canEdit || demoMode || !selectedKey || !validListId || busy || configLoading) return;
    if(enabled && !window.confirm(`Enable automatic updates for list #${currentListId} across this need and play? Updates may trigger active Marketo campaigns.`))return;
    setBusy('config');
    setError(null);
    setResult(null);
    try {
      const next = await saveAudiencePlaybookConfig(selectedKey, currentListId, enabled, playCode);
      setConfig(next);
      setRefreshVersion((value) => value + 1);
      setResult(
        enabled
          ? `Mapping saved for ${next.need_key}.${plan?.mode !== 'local' ? ' This workspace is in dry run; no provider writes will occur.' : ' The worker will check eligibility before each update.'}`
          : `Mapping saved for ${next.need_key}; automatic updates are paused.`
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the mapping');
    } finally {
      setBusy(null);
    }
  };

  const trace = plan?.data_trace;
  const step = plan?.recommendation.operational_next_action;
  const delivery = !plan
    ? 'Checking delivery'
    : plan.mode !== 'local'
      ? 'Dry run · no provider writes'
      : !config?.enabled
        ? 'Delivery paused'
        : plan.blockers.length
          ? 'Mapping enabled · blocked'
          : 'Ready for delivery';
  const decisionCurrent = plan?.recommendation.jev_applied && plan.recommendation.decision_current;
  const recipes = plan?.playbook_library || [];
  const selectedPlayName =
    playCode === '*'
      ? 'General marketing audience (all eligible plays)'
      : recipes.find((recipe) => recipe.code === playCode)?.name || playCode.replaceAll('_', ' ');
  const marketoWriteVerified = Boolean(plan?.delivery_connection_ready && plan?.mode === 'local');
  const activationCapabilityLabel = !plan
    ? 'Checking capability'
    : marketoWriteVerified && mappingSaved
      ? 'Verified write capability · Marketo static list'
      : marketoWriteVerified
        ? 'Verified write capability · map a list to activate'
        : plan.mode !== 'local'
          ? 'Plan & preview only · dry run'
          : 'Plan & preview only · write setup required';
  const friendly = (value: string) => value.replaceAll('_', ' ');
  const date = (value?: string | null) =>
    value
      ? new Date(value).toLocaleString([], {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'Not recorded';

  // Unified Library workbench list (managed + custom)
  const libraryTerm = libraryQuery.trim().toLowerCase();
  const managedRows = useMemo<StrategySelection[]>(
    () =>
      (managed || []).map((item) => ({
        kind: 'managed',
        id: `managed:${item.id}`,
        item,
      })),
    [managed]
  );
  const customRows = useMemo<StrategySelection[]>(
    () =>
      customPlaybooks.map((item) => ({
        kind: 'custom',
        id: `custom:${item.id}`,
        item,
      })),
    [customPlaybooks]
  );

  const visibleStrategies = useMemo(() => {
    const combined =
      libraryScope === 'managed'
        ? managedRows
        : libraryScope === 'custom'
          ? customRows
          : [...managedRows, ...customRows];
    if (!libraryTerm) return combined;
    return combined.filter((entry) => {
      const text =
        entry.kind === 'managed'
          ? `${entry.item.name} ${entry.item.description}`
          : `${entry.item.name} ${entry.item.description} ${entry.item.action} ${entry.item.lane}`;
      return text.toLowerCase().includes(libraryTerm);
    });
  }, [libraryScope, managedRows, customRows, libraryTerm]);

  const selectedStrategy = useMemo<StrategySelection | null>(() => {
    if (!visibleStrategies.length) return null;
    return (
      visibleStrategies.find((entry) => entry.id === selectedStrategyKey) ||
      visibleStrategies[0]
    );
  }, [visibleStrategies, selectedStrategyKey]);

  const eligibleUnitsForManaged = accounts.filter(a => a.committee.coverageScore > 0 &&
    a.scoreAudit?.routingState !== 'HOLD' && a.scoreAudit?.recommendedPlay===selectedStrategy?.item.id);

  const openConnections = () => {
    if (onNavigateTab) {
      onNavigateTab('CONNECTORS');
    } else {
      window.location.hash = 'connections';
    }
  };

  function previewPlaybook(code: string) {
    if (playCode !== code) {
      setPlayCode(code);
      setConfig(null);
      setListId('');
      setPlan(null);
    }
    if(!focusedDomain && eligibleUnitsForManaged.length) focusAccount(eligibleUnitsForManaged[0]);
    setSurface('preview');
  }

  return (
    <div className="dm-playbooks pb-workspace">
      <header className="dm-page-head pb-workspace-heading">
        <div>
          <h1>Strategies</h1>
          <p>{surface==='library'?'Choose a playbook to review its audience and next steps.':
            marketo?'Check who qualifies for nurture and choose the Marketo list.':
            surface==='bulk'?'Prepare paused ads and monitor competitor activity.':
            surface==='linkedin'?'Review the audience, image ad and conversion settings before saving a draft.':
            'Choose which CRM milestones to send to ad platforms.'}</p>
        </div>
        {(canEdit || demoMode) && surface==='library' && <button type="button" className="dm-button dm-button-primary" onClick={()=>strategyPicker.current?.showModal()}>
          <Plus size={16} aria-hidden="true"/> Create strategy
        </button>}
        {(canEdit || demoMode) && marketo && <button type="button" className="dm-button dm-button-primary" onClick={()=>setIsStrategyDraftOpen(true)}>
          <Sparkles size={16}/> Draft nurture strategy
        </button>}
      </header>
      <nav ref={surfaceNav} className="strategy-switch" aria-label="Strategy workspace">
        {channels.map(item=><button type="button" key={item.id}
          aria-current={(marketo?'preview':surface)===item.id?'page':undefined}
          onClick={()=>{setStartLinkedIn(false);setSurface(item.id)}}>
          {'logo' in item?<img src={'/assets/provider-logos/'+item.logo+'.png'} alt=""/>:<item.icon size={16} aria-hidden/>}
          {item.label}
        </button>)}
      </nav>
      {marketo && <nav className="strategy-steps" aria-label="Marketo workflow">
        <button aria-current={surface==='preview'?'step':undefined} onClick={()=>setSurface('preview')}><ShieldCheck size={15}/> Eligibility</button>
        <ArrowRight size={14} aria-hidden/>
        <button type="button" aria-current={surface==='setup'?'step':undefined} onClick={()=>setSurface('setup')}><Send size={15}/> List setup</button>
        <button aria-current={surface==='guide'?'page':undefined} onClick={()=>{
          if(demoMode){
            const unit=accounts.find(a=>a.id===demoNurtureKey);
            if(unit)focusAccount(unit);
            setPlayCode('*');
          }
          setSurface('guide');
        }}>Marketo guide</button>
      </nav>}
      {!canEdit && !demoMode && surface==='setup' && (
        <p className="pb-access-note">
          Only workspace owners can change rules or approve delivery tools.
        </p>
      )}

      {surface==='bulk' && <AdvertisingPrograms key={String(demoMode)} demo={demoMode}/>}
      {surface==='linkedin' && <LinkedInPlaybook key={String(demoMode)} demo={demoMode} startBrief={startLinkedIn}/>}
      {surface==='sync' && <ConversionSync demo={demoMode}/> }
      {surface==='guide' && <MarketoGuide demo={demoMode} accounts={accounts} selected={selectedAccount}
          plan={plan?.demand_unit_key===selectedKey?plan:null} run={latestRun} error={error} runError={runError}
          open={next=>next==='lift'?onNavigateTab?.('LIFT'):setSurface(next)} navigate={onNavigateTab} recheck={()=>setConfigRevision(v=>v+1)} />}
      {(surface === 'preview' || surface === 'setup') && error && (
        <div role="alert" className="dm-notice dm-notice-warning">
          {error}
        </div>
      )}
      {surface === 'setup' && result && (
        <div role="status" className="dm-notice">
          {result}
        </div>
      )}

      <dialog ref={strategyPicker} className="lp-picker" aria-labelledby="lp-title">
        <h2 id="lp-title">Create strategy</h2>
        <p>What do you want to automate?</p>
        <button onClick={()=>{strategyPicker.current?.close();setStartLinkedIn(true);setSurface('linkedin')}}>
          <img src="/assets/provider-logos/linkedin_ads.png" width="30" alt="" />
          <span><strong>LinkedIn Ads</strong>Build an account audience, image ad and draft campaign with paused conversion sync.</span>
        </button>
        <button onClick={()=>{strategyPicker.current?.close();setIsStrategyDraftOpen(true)}}>
          <img src="/assets/provider-logos/marketo.png" width="30" alt=""/><span><strong>Marketo nurture</strong>Plan email follow-up and review account eligibility.</span>
        </button>
        <button onClick={()=>{strategyPicker.current?.close();setSurface('sync')}}>
          <RefreshCw size={25}/><span><strong>Conversion sync</strong>Connect a CRM milestone to an ad conversion action.</span>
        </button>
        {canEdit&&!demoMode&&<button onClick={()=>{strategyPicker.current?.close();setIsModalOpen(true)}}>
          <Layers size={25}/><span><strong>Custom rule</strong>Define your own fit, intent and routing criteria.</span>
        </button>}
        <form method="dialog"><button className="dm-button">Cancel</button></form>
      </dialog>

      <StrategyDraftPanel
        commandBrief={commandBrief}
        open={isStrategyDraftOpen}
        onClose={() => setIsStrategyDraftOpen(false)}
        showPublished={surface === 'library'}
        onOpenMarketoSetup={(row: PublishedStrategyRow) => {
          const targetCode = row.template || '*';
          if (playCode !== targetCode) {
            setPlayCode(targetCode);
            setConfig(null);
            setListId('');
            setPlan(null);
          }
          const matchingUnit = accounts.find(
            (unit) =>
              unit.id.endsWith(`:${row.need_key}`) ||
              unit.solutionTarget?.toLowerCase() === row.need_key.replaceAll('_', ' ').toLowerCase()
          );
          if (matchingUnit && matchingUnit.id !== selectedKey) {
            focusAccount(matchingUnit);
          }
          setSurface('setup');
        }}
        onPublished={() => setRefreshVersion((value) => value + 1)}
      />

      {surface === 'library' && (
        <div className="pb-workbench">
          {/* Left rail: compact searchable strategy navigator */}
          <aside className="dm-panel pb-rail" aria-label="Playbook strategies">
            <div className="pb-rail-head">
              <div className="pb-rail-title-row">
                <h2>Playbook library</h2>
                <span className="pb-rail-count">
                  {visibleStrategies.length} of {managedRows.length + customRows.length}
                </span>
              </div>
              <label className="pb-search">
                <Search size={16} aria-hidden="true" />
                <span className="sr-only">Search playbooks</span>
                <input
                  type="search"
                  placeholder="Search strategies…"
                  value={libraryQuery}
                  onChange={(event) => setLibraryQuery(event.target.value)}
                />
              </label>
              <div className="pb-scope-tabs" role="group" aria-label="Filter strategy type">
                <button
                  type="button"
                  aria-pressed={libraryScope === 'all'}
                  onClick={() => setLibraryScope('all')}
                >
                  All ({managedRows.length + customRows.length})
                </button>
                <button
                  type="button"
                  aria-pressed={libraryScope === 'managed'}
                  onClick={() => setLibraryScope('managed')}
                >
                  Managed ({managedRows.length})
                </button>
                <button
                  type="button"
                  aria-pressed={libraryScope === 'custom'}
                  onClick={() => setLibraryScope('custom')}
                >
                  Custom ({customRows.length})
                </button>
              </div>
            </div>

            {managedError && (
              <div className="pb-empty" role="alert">
                {managedError}{' '}
                <button
                  type="button"
                  className="dm-button"
                  onClick={() => setRefreshVersion((value) => value + 1)}
                >
                  Retry
                </button>
              </div>
            )}
            {customLoadError && (
              <div className="pb-empty" role="alert">
                {customLoadError}{' '}
                <button
                  type="button"
                  className="dm-button dm-button-secondary"
                  onClick={loadCustomPlaybooks}
                >
                  Retry
                </button>
              </div>
            )}

            {!managed && !managedError && !customPlaybooks.length ? (
              <p className="pb-empty" role="status">
                Loading strategies…
              </p>
            ) : visibleStrategies.length === 0 ? (
              <p className="pb-empty">
                {libraryTerm
                  ? 'No strategies match this search.'
                  : 'No strategies are available in this scope.'}
              </p>
            ) : (
              <ul className="pb-strategy-list" role="listbox" aria-label="Playbook strategies">
                {visibleStrategies.map((entry) => {
                  const isSelected = selectedStrategy?.id === entry.id;
                  if (entry.kind === 'managed') {
                    const pb = entry.item;
                    const ready = pb.enabled_mappings > 0;
                    return (
                      <li key={entry.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          className={`pb-strategy-row ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => setSelectedStrategyKey(entry.id)}
                        >
                          <span className="pb-strategy-row-top">
                            <strong>{pb.name}</strong>

                          </span>
                          <span className="pb-strategy-row-meta">
                            <span>{pb.is_active ? 'Enabled' : 'Paused'}</span>
                            <span aria-hidden="true">·</span>
                            <span className={ready ? 'pb-readiness-ready' : 'pb-readiness-warn'}>
                              {ready
                                ? `${pb.enabled_mappings} ${pb.enabled_mappings === 1 ? 'mapping' : 'mappings'} active`
                                : 'No list linked'}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  }
                  const cpb = entry.item;
                  const matchCount = cpb.matched_units_count ?? cpb.matched_units?.length ?? 0;
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        className={`pb-strategy-row ${isSelected ? 'is-selected' : ''}`}
                        onClick={() => setSelectedStrategyKey(entry.id)}
                      >
                        <span className="pb-strategy-row-top">
                          <strong>{cpb.name}</strong>
                          <span className="pb-strategy-kind">Custom</span>
                        </span>
                        <span className="pb-strategy-row-meta">
                          <span>{cpb.is_active ? 'Enabled' : 'Paused'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="pb-readiness-muted">
                            {matchCount} qualifying {matchCount === 1 ? 'unit' : 'units'}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          {/* Right pane: working strategy inspector with ordered workflow */}
          <section className="dm-panel pb-inspector" aria-label="Selected strategy details">
            {!selectedStrategy ? (
              <div className="pb-empty">
                <p>Select a strategy from the list to inspect its eligibility and delivery state.</p>
              </div>
            ) : selectedStrategy.kind === 'managed' ? (
              (() => {
                const pb = selectedStrategy.item;
                const mapped = pb.enabled_mappings > 0;
                return (
                  <>
                    <div className="pb-inspector-head">
                      <div>
                        <div className="pb-inspector-kicker">
                          <span>Managed strategy</span>
                          <span aria-hidden="true">·</span>
                          <span className={pb.is_active ? 'pb-readiness-ready' : 'pb-readiness-muted'}>
                            {pb.is_active ? 'Enabled in workspace' : 'Paused'}
                          </span>
                        </div>
                        <h2>{pb.name}</h2>
                        <p className="pb-inspector-desc">{pb.description}</p>
                      </div>
                      <div className="pb-inspector-actions">
                        <button
                          type="button"
                          className="dm-button dm-button-primary"
                          onClick={() => previewPlaybook(pb.id)}
                        >
                          Preview for account <ArrowRight size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <dl className="pb-inspector-facts" aria-label="Strategy operating summary">
                      <div>
                        <dt>Linked lists</dt>
                        <dd>{pb.enabled_mappings}</dd>
                      </div>
                      <div>
                        <dt>Matching recommendations</dt>
                        <dd>
                          {eligibleUnitsForManaged.length} of {accounts.length}
                        </dd>
                      </div>
                      <div>
                        <dt>Delivery readiness</dt>
                        <dd className={mapped ? 'pb-readiness-ready' : 'pb-readiness-warn'}>
                          {mapped ? 'List mapped · gated by consent' : 'Preview only'}
                        </dd>
                      </div>
                    </dl>

                    <div className="pb-shortlist">
                      <h3>Audience preview</h3>
                      <p>Choose a buying need to check contact consent and list eligibility.</p>
                      {eligibleUnitsForManaged.slice(0,5).map(a=><button type="button" key={a.id}
                        onClick={()=>{focusAccount(a);setPlayCode(pb.id);setSurface('preview')}}>
                        <strong>{a.accountName}</strong><span>{a.solutionTarget}</span><b>{a.compositeScore.toFixed(1)}</b><ArrowRight size={14}/>
                      </button>)}
                      {!eligibleUnitsForManaged.length && <p>{!accounts.length && !loading ? 'No demand units exist yet.' : 'No matching recommendations with buying group coverage.'}</p>}
                      {!accounts.length && !loading && (
                        <div className="dm-notice" role="status">
                          <p>
                            <strong>Enabled</strong> means this playbook rule is active in the workspace.{' '}
                            <strong>Preview only</strong> means no Marketo static list is linked yet; link one after syncing a scored account and buying need.
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <button type="button" className="dm-button" onClick={openConnections}>
                              Open Connections (Marketo Sync now) <ArrowRight size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      )}
                      {eligibleUnitsForManaged.length>5 && <small>Showing the first 5 matches. Select any account above to check it.</small>}
                    </div>
                    <div className="pb-shortcuts">
                      <button type="button" className="dm-button" onClick={()=>{
                        if(!focusedDomain&&eligibleUnitsForManaged[0])focusAccount(eligibleUnitsForManaged[0]);
                        setPlayCode(pb.id);
                        setSurface('setup');
                      }}>Set up Marketo list <ArrowRight size={14}/></button>
                      <button type="button" className="dm-button" onClick={()=>onNavigateTab?.('LIFT')}>View lift</button>
                    </div>
                  </>
                );
              })()
            ) : (
              (() => {
                const cpb = selectedStrategy.item;
                const matchesList = cpb.matched_units || [];
                const matchCount = cpb.matched_units_count ?? matchesList.length;
                return (
                  <>
                    <div className="pb-inspector-head">
                      <div>
                        <div className="pb-inspector-kicker">
                          <span>Custom rule · Eligibility preview only</span>
                          <span aria-hidden="true">·</span>
                          <span className={cpb.is_active ? 'pb-readiness-ready' : 'pb-readiness-muted'}>
                            {cpb.is_active ? 'Enabled rule' : 'Paused rule'}
                          </span>
                        </div>
                        <h2>{cpb.name}</h2>
                        <p className="pb-inspector-desc">
                          {cpb.description || 'Custom decision eligibility rule.'}
                        </p>
                      </div>
                      <div className="pb-inspector-actions">
                        <button
                          type="button"
                          className="dm-button dm-button-secondary"
                          disabled={!canEdit || customBusy !== null}
                          onClick={() => handleToggleCustom(cpb.id)}
                        >
                          {cpb.is_active ? 'Pause rule' : 'Enable rule'}
                        </button>
                        <button
                          type="button"
                          className="dm-button dm-button-secondary"
                          disabled={!canEdit || customBusy !== null}
                          onClick={() => handleDeleteCustom(cpb.id)}
                          aria-label={`Delete rule ${cpb.name}`}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    </div>

                    <dl className="pb-inspector-facts" aria-label="Rule trigger conditions">
                      <div>
                        <dt>Operating lane &amp; SLA</dt>
                        <dd className="capitalize">
                          {friendly(cpb.lane).toLowerCase()} · {cpb.sla_hours}h
                        </dd>
                      </div>
                      <div>
                        <dt>Progression condition</dt>
                        <dd>
                          {cpb.noul_operator} {Math.round(cpb.noul_threshold * 100)}%
                        </dd>
                      </div>
                      <div>
                        <dt>Minimum fit / intent</dt>
                        <dd>
                          {cpb.min_fit} / {cpb.min_intent}
                        </dd>
                      </div>
                    </dl>

                    <div className="dm-notice" role="status">
                      <strong>Action note:</strong> {cpb.action}
                    </div>

                    <ol className="pb-workflow-steps" aria-label="Custom rule sequence">
                      <li className="pb-workflow-step">
                        <span className="pb-workflow-step-num">01 · Choose audience</span>
                        <h3>Matched demand units</h3>
                        <p>
                          {matchCount} demand {matchCount === 1 ? 'unit meets' : 'units meet'} this
                          rule with a current Decision evaluation and coverage above zero.
                        </p>
                      </li>
                      <li className="pb-workflow-step">
                        <span className="pb-workflow-step-num">02 · Check eligibility</span>
                        <h3>Inspect account evidence</h3>
                        <p>
                          Select a qualifying account below to focus it and inspect its full score,
                          consent exclusions, and decision trace.
                        </p>
                        <button
                          type="button"
                          className="pb-link pb-workflow-step-link"
                          onClick={() => setSurface('preview')}
                        >
                          Check eligibility <ArrowRight size={14} aria-hidden="true" />
                        </button>
                      </li>
                      <li className="pb-workflow-step">
                        <span className="pb-workflow-step-num">03 · Review delivery</span>
                        <h3>Eligibility preview only</h3>
                        <p>
                          Custom rules identify accounts for review and do not write directly to
                          Marketo lists. Use a managed strategy for list reconciliation.
                        </p>
                      </li>
                    </ol>

                    <div className="pb-matches-section">
                      <div className="pb-matches-head">
                        <h3>Qualifying demand units</h3>
                        <span>{matchCount} matched</span>
                      </div>
                      {matchesList.length > 0 ? (
                        <ul className="pb-matches-list">
                          {matchesList.map((m) => (
                            <li key={m.demand_unit_key}>
                              <button
                                type="button"
                                className="pb-match-row"
                                onClick={() => {
                                  focusAccount({
                                    domain: m.account_domain,
                                    unitId: m.demand_unit_key,
                                  });
                                  setSurface('preview');
                                }}
                              >
                                <strong>{m.account_domain}</strong>
                                <span>
                                  {friendly(m.need_key)} · {Math.round(m.noul_score * 100)}% progress
                                  · score {m.composite_score}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="space-y-2">
                          <p className="pb-meta-muted">
                            {!accounts.length && !loading
                              ? 'No demand units exist yet. Enabled rules are active in the workspace, but stay preview only until scored accounts are synced.'
                              : 'No demand units currently satisfy this rule with a supported Decision evaluation.'}
                          </p>
                          {!accounts.length && !loading && (
                            <button type="button" className="dm-button" onClick={openConnections}>
                              Open Connections (Marketo Sync now) <ArrowRight size={14} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                );
              })()
            )}
          </section>
        </div>
      )}

      {surface === 'preview' && (
        <>
          {selectedKey && <div className="pb-preview-header">
            <div><h2>{selectedAccount?.accountName || 'Choose an account'}</h2>
            <p>{selectedAccount?.solutionTarget} {playCode!=='*'&&' · '+selectedPlayName}</p></div>
            <div className="flex flex-wrap gap-2">
              <button className="dm-button" disabled={busy!==null||previewLoading||configLoading}
                onClick={()=>setRefreshVersion(v=>v+1)}><RefreshCw size={15}/>Refresh</button>
              <button type="button" className="dm-button dm-button-primary" onClick={() => setSurface('setup')}>
                Set up Marketo list <ArrowRight size={15} />
              </button>
            </div>
          </div>}

          {selection.status === 'loading' ? (
            <div className="dm-panel dm-loading" role="status">
              Reading account evidence for {selection.requestedDomain || 'requested account'}…
            </div>
          ) : selection.status === 'not_found' ? (
            <AccountContextNotFound
              domain={selection.requestedDomain}
              unitId={selection.requestedUnitId}
              onClearContext={clearAccountContext}
            />
          ) : !selectedKey && !loading ? (
            <section className="dm-panel pb-empty">
              <div className="marketo-start">
                <img src="/assets/provider-logos/marketo.png" alt=""/>
                <h2>{accounts.length?'Check an account for nurture':'Scored account required'}</h2>
                <p>{accounts.length?'Review consent, recent activity and buying group coverage before adding contacts to a list.':'A scored account and buying need are required to link a Marketo list and preview eligibility. Open Connections and run Marketo Sync now to import accounts.'}</p>
                {accounts.length?<button type="button" className="dm-button dm-button-primary" onClick={()=>window.dispatchEvent(new Event('dm:choose-account'))}>Choose account <ArrowRight size={15}/></button>:
                  <div className="flex flex-wrap justify-center gap-2">
                    <button type="button" className="dm-button dm-button-primary" onClick={openConnections}>Open Connections (Marketo Sync now) <ArrowRight size={15} aria-hidden="true"/></button>
                    <button type="button" className="dm-button" onClick={()=>setSurface('library')}>Return to Library</button>
                  </div>}
              </div>
            </section>
          ) : !plan && (selectedKey || loading) && !error ? (
            <div className="dm-panel dm-loading" role="status">
              Reading account evidence…
            </div>
          ) : null}

          {plan && plan.demand_unit_key===selectedKey && (
            <>
              <div className="eligibility-line">
                <strong>{plan.action==='add'?plan.eligible_contacts+' of '+plan.candidate_contacts+' contacts eligible':'No additions · review exclusions'}</strong>
                <span>{plan.excluded_for_consent} excluded by consent · {plan.excluded_for_segment} outside segment</span>
                <span>{runError?'History unavailable':delivery}</span>
              </div>
              <div className="dm-playbook-grid">
                <section className="dm-panel dm-decision">
                  <div className="dm-section-heading">
                    <h2>Next best action</h2>
                    <span className="dm-badge">
                      {decisionCurrent ? 'Decision + policy gates' : 'Historical recommendation'}
                    </span>
                  </div>
                  <h3>{step?.title || 'Awaiting an evaluated next step'}</h3>
                  <p>
                    {step?.detail ||
                      'The scoring workflow will record a decision when this unit is evaluated.'}
                  </p>
                  <div className="dm-owner">
                    <span>Responsible team</span>
                    <strong>{step ? friendly(step.owner) : 'Not assigned'}</strong>
                    <span className="dm-badge">Recommendation</span>
                  </div>
                  <div className="dm-strategy-grid">
                    {[
                      ['Campaign strategy', plan.recommendation.campaign.name],
                      ['Audience segment', plan.recommendation.segment.name],
                      ['Preferred channel', plan.recommendation.channel.name],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <span>{label}</span>
                        <strong>{value}</strong>
                      </div>
                    ))}
                  </div>
                  {plan.recommendation.next_action?.reason && plan.recommendation.next_action.reason!==step?.detail &&
                    <p>{plan.recommendation.next_action.reason}</p>}
                  <p className="dm-footnote">
                    Decision recorded {date(plan.recommendation.decided_at)} ·{' '}
                    {friendly(plan.routing_state)} · {plan.stage}
                  </p>
                </section>
                <section className="dm-panel">
                  <div className="dm-section-heading">
                    <h2>Why this decision?</h2>
                    <span className="dm-badge">Score / 100</span>
                  </div>
                  <div className="dm-score-bars">
                    {(['fit', 'intent', 'coverage'] as const).map((metric) => {
                      const val = Math.max(0, Math.min(100, plan.recommendation.score[metric] || 0));
                      return (
                        <div key={metric}>
                          <div>
                            <span className="capitalize">{metric}</span>
                            <strong className="tabular-nums">{val.toFixed(1)}</strong>
                          </div>
                          <div
                            className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#e2e8f0]"
                            role="progressbar"
                            aria-label={`${metric} score`}
                            aria-valuenow={Math.round(val)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                          >
                            <div
                              className="h-full rounded-full bg-[#1d4ed8]"
                              style={{ width: `${val}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="dm-total">
                    <span>Composite score</span>
                    <strong className="tabular-nums">
                      {plan.recommendation.score.composite.toFixed(1)}
                    </strong>
                  </div>
                  <ul className="dm-evidence">
                    {plan.evidence.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                  <p className="dm-footnote">
                    Scores are computed from recorded evidence. The next action is selected within
                    coverage and consent rules.
                  </p>
                </section>
              </div>
              <section className="dm-flow" aria-label="Automated playbook lifecycle">
                {[
                  {
                    icon: Database,
                    label: '01 · Evidence received',
                    value: `${trace?.signal_count ?? '—'} signals`,
                    detail: trace?.sample_account
                      ? 'Synthetic sample account'
                      : 'Recorded workspace evidence',
                  },
                  {
                    icon: Activity,
                    label: '02 · Decision',
                    value: decisionCurrent
                      ? plan.recommendation.campaign.name
                      : 'Awaiting a current decision',
                    detail: `Score ${plan.recommendation.score.composite.toFixed(1)} / 100`,
                  },
                  {
                    icon: Sparkles,
                    label: '03 · Skill & Marketo list',
                    value:
                      plan.delivery_transport === 'mcp'
                        ? 'Adobe MCP skill'
                        : plan.delivery_transport === 'legacy'
                          ? 'Existing Marketo adapter'
                          : 'Approve Adobe MCP skill',
                    detail: config?.marketo_list_id
                      ? `List #${config.marketo_list_id}`
                      : 'Save a dedicated static list',
                  },
                  {
                    icon: ShieldCheck,
                    label: '04 · Readback & reconciliation',
                    value: latestRun ? `${latestRun.applied_count} confirmed` : delivery,
                    detail: latestRun
                      ? `Last readback ${date(latestRun.completed_at)}`
                      : 'Consent and eligibility checked before each update',
                  },
                ].map((item) => (
                  <div key={item.label} className="dm-flow-step">
                    <item.icon size={19} />
                    <span>{item.label}</span>
                    <strong>{item.value}</strong>
                    <small>{item.detail}</small>
                  </div>
                ))}
              </section>

              <details className="dm-panel dm-setup">
                <summary>
                  Recorded decision evaluation{' '}
                  <span>
                    {decisionCurrent ? 'Current decision' : 'Evaluation required before activation'}
                  </span>
                </summary>
                <JevDecisionCard jevDecision={plan.jev_decision} />
              </details>
              <div className="dm-playbook-grid">
                <section className="dm-panel">
                  <div className="dm-section-heading">
                    <h2>Data behind the playbook</h2>
                    <span className="dm-badge">
                      {trace?.sample_account ? 'Sample account' : 'Workspace records'}
                    </span>
                  </div>
                  <p className="dm-muted">
                    Marketo activities become signals after identity and need mapping. Ad exports
                    provide campaign reporting; they do not identify an individual buyer.
                  </p>
                  <div className="dm-source-tags">
                    {trace?.sources.map((source) => (
                      <span key={source.name}>
                        {source.name}
                        <strong className="tabular-nums">{source.count.toLocaleString()}</strong>
                      </span>
                    ))}
                  </div>
                  <ol className="dm-timeline">
                    {trace?.recent_signals.map((signal, index) => (
                      <li key={`${signal.at}-${index}`}>
                        <div>
                          <strong>{friendly(signal.type)}</strong>
                          <span className="tabular-nums">
                            {signal.source} · {date(signal.at)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ol>
                  {!trace?.recent_signals.length && (
                    <p className="dm-empty">No recorded signals for this account and need.</p>
                  )}
                  <a href="#simulator" className="dm-text-link">
                    Inspect the supplied CSV exports <ArrowRight size={14} />
                  </a>
                </section>
                <section className="dm-panel">
                  <div className="dm-section-heading">
                    <h2>Audience &amp; execution</h2>
                    <span className="dm-badge">{delivery}</span>
                  </div>
                  <div className="dm-contact-counts">
                    {[
                      ['Known contacts', plan.candidate_contacts],
                      [
                        plan.action === 'remove' ? 'Removal candidates' : 'Eligible contacts',
                        plan.eligible_contacts,
                      ],
                      ['Consent exclusions', plan.excluded_for_consent],
                    ].map(([label, value]) => (
                      <div key={String(label)}>
                        <strong>{value}</strong>
                        <span>{label}</span>
                      </div>
                    ))}
                  </div>
                  {plan.blockers.length > 0 && (
                    <div className="dm-notice dm-notice-warning">
                      <strong>Delivery requirements</strong>
                      <ul>
                        {plan.blockers.map((blocker) => (
                          <li key={blocker}>{blocker}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <h3 className="dm-small-heading">Recent integration jobs</h3>
                  <div className="dm-job-list">
                    {trace?.recent_jobs.map((job) => (
                      <div key={job.id}>
                        <span>
                          <strong>{friendly(job.action)}</strong>
                          <small>
                            {job.destination} · {date(job.at)}
                          </small>
                        </span>
                        <span className="dm-badge">{friendly(job.status)}</span>
                      </div>
                    ))}
                  </div>
                  {!trace?.recent_jobs.length && (
                    <p className="dm-empty">
                      No delivery jobs recorded. A recommendation is not a delivery receipt.
                    </p>
                  )}
                </section>
              </div>
            </>
          )}
        </>
      )}

      {surface === 'setup' &&
        (() => {
          const jumpToSection = (id: string) => {
            const target = document.getElementById(id);
            target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          };

          const step1Status = plan
            ? marketoWriteVerified
              ? plan.delivery_transport==='mcp'?'Verified Adobe MCP':'Verified Marketo adapter'
              : plan.delivery_connection_ready
                ? 'Dry run · connection ready'
                : 'Connection or approval needed'
            : 'Review skill and connection';

          const step2Status = !plan
            ? accounts.length
              ? 'Select a demand unit'
              : 'Available after account import'
            : mappingSaved
              ? `List #${currentListId} · ${config?.enabled ? 'Automatic on' : 'Paused'}`
              : 'No static list mapped';

          const step3Status = latestRun
            ? `${latestRun.applied_count} confirmed · ${date(latestRun.completed_at)}`
            : runError?'History unavailable':'No provider readbacks yet';

          const primaryStep2Action: 'save' | 'enable' | 'apply' = !mappingSaved
            ? 'save'
            : !config?.enabled && plan?.mode === 'local'
              ? 'enable'
              : 'apply';

          return (
            <>
              <div className="pb-preview-header pb-setup-top">
                <div>
                  <h2>Marketo delivery</h2>
                  <p>
                    {plan
                      ? `${selectedPlayName} · ${delivery}`
                      : 'Complete connection and skill approval first, then map a static list and review delivery readbacks.'}
                  </p>
                </div>
                <button
                  type="button"
                  className="dm-button dm-button-secondary"
                  onClick={() => setSurface(!accounts.length && !loading ? 'library' : 'preview')}
                >
                  {selectedKey ? 'Account preview' : !accounts.length && !loading ? 'Return to Library' : 'Choose account'}
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>

              {!selectedKey && !loading && (
                <section className="dm-panel" role="status" aria-label="List setup prerequisite">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3>{accounts.length ? 'Select a scored account to link a list' : 'Scored account and buying need required'}</h3>
                      <p className="dm-footnote mt-1">
                        {accounts.length
                          ? `Selected play: ${selectedPlayName}. Choose an account and buying need before saving a dedicated Marketo static list.`
                          : `Selected play: ${selectedPlayName}. A scored account and buying need are required to link a Marketo static list. Sync Marketo in Connections first, then return here.`}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!accounts.length ? (
                        <button type="button" className="dm-button dm-button-primary" onClick={openConnections}>
                          Open Connections (Marketo Sync now) <ArrowRight size={14} aria-hidden="true" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="dm-button dm-button-primary"
                          onClick={() => window.dispatchEvent(new Event('dm:choose-account'))}
                        >
                          Choose account <ArrowRight size={14} aria-hidden="true" />
                        </button>
                      )}
                      <button type="button" className="dm-button" onClick={() => setSurface('library')}>
                        Return to Library
                      </button>
                    </div>
                  </div>
                </section>
              )}

              <nav className="pb-setup-guide" aria-label="Marketo setup steps">
                <ol className="pb-setup-guide-list">
                  <li>
                    <button
                      type="button"
                      className="pb-guide-item"
                      onClick={() => jumpToSection('pb-step-connection')}
                    >
                      <span className="pb-guide-num">01</span>
                      <span className="pb-guide-body">
                        <strong>Connection &amp; skill</strong>
                        <span
                          className={
                            plan && marketoWriteVerified
                              ? 'pb-guide-status pb-guide-status-ready'
                              : 'pb-guide-status'
                          }
                        >
                          {step1Status}
                        </span>
                      </span>
                      <ArrowRight size={14} className="pb-guide-arrow" aria-hidden="true" />
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="pb-guide-item"
                      onClick={() => jumpToSection('dm-automation-setup')}
                    >
                      <span className="pb-guide-num">02</span>
                      <span className="pb-guide-body">
                        <strong>List mapping</strong>
                        <span
                          className={
                            plan && mappingSaved && config?.enabled && !plan.blockers.length
                              ? 'pb-guide-status pb-guide-status-ready'
                              : 'pb-guide-status'
                          }
                        >
                          {step2Status}
                        </span>
                      </span>
                      <ArrowRight size={14} className="pb-guide-arrow" aria-hidden="true" />
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className="pb-guide-item"
                      onClick={() => jumpToSection('playbook-runs')}
                    >
                      <span className="pb-guide-num">03</span>
                      <span className="pb-guide-body">
                        <strong>Delivery history</strong>
                        <span className="pb-guide-status">{step3Status}</span>
                      </span>
                      <ArrowRight size={14} className="pb-guide-arrow" aria-hidden="true" />
                    </button>
                  </li>
                </ol>
              </nav>

              <section
                id="pb-step-connection"
                className="dm-panel pb-setup-step"
                aria-labelledby="pb-step-1-title"
              >
                <div className="pb-step-header">
                  <div>
                    <p className="pb-step-kicker">Step 1 of 3</p>
                    <h2 id="pb-step-1-title">Connection and skill approval</h2>
                    <p className="pb-step-subtitle">
                      Verify the Adobe MCP server and approve the published static-list skill before
                      enabling provider writes.
                    </p>
                  </div>
                  <span
                    className={
                      plan && marketoWriteVerified
                        ? 'pb-step-state pb-step-state-ready'
                        : 'pb-step-state'
                    }
                  >
                    {step1Status}
                  </span>
                </div>

                <PlaybookSkillPanel
                  embedded
                  refreshKey={refreshVersion}
                  onApproved={() => setRefreshVersion((value) => value + 1)}
                  onNavigateTab={onNavigateTab}
                />
              </section>

              <section
                id="dm-automation-setup"
                className="dm-panel pb-setup-step"
                aria-labelledby="pb-marketo-activation-title"
              >
                <div className="pb-step-header">
                  <div>
                    <p className="pb-step-kicker">Step 2 of 3</p>
                    <h2 id="pb-marketo-activation-title">Dedicated static-list mapping</h2>
                    <p className="pb-step-subtitle">
                      {plan
                        ? 'Assign a dedicated Marketo static list to the selected play, review consent blockers, and control updates.'
                        : 'Bind a managed play to a dedicated Marketo static list once demand units are available.'}
                    </p>
                  </div>
                  <span
                    className={
                      plan && marketoWriteVerified && mappingSaved
                        ? 'pb-step-state pb-step-state-ready'
                        : 'pb-step-state'
                    }
                  >
                    {plan ? activationCapabilityLabel : step2Status}
                  </span>
                </div>

                {!plan ? (
                  <div className="pb-step-preimport">
                    {selection.status === 'not_found' ? (
                      <AccountContextNotFound
                        domain={selection.requestedDomain}
                        unitId={selection.requestedUnitId}
                        onClearContext={clearAccountContext}
                      />
                    ) : !accounts.length && !loading ? (
                      <>
                        <p>
                          A scored account and buying need are required to link a Marketo static
                          list. Open Connections to run Marketo Sync now, or finish Step 1 above and
                          browse Marketo assets below first.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="dm-button dm-button-primary"
                            onClick={openConnections}
                          >
                            Open Connections (Marketo Sync now) <ArrowRight size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="dm-button"
                            onClick={() => setSurface('library')}
                          >
                            Return to Library
                          </button>
                          {onNavigateTab ? (
                            <button
                              type="button"
                              className="dm-button"
                              onClick={() => onNavigateTab('SIMULATOR')}
                            >
                              Open data imports
                            </button>
                          ) : (
                            <a href="#simulator" className="dm-button">
                              Open data imports
                            </a>
                          )}
                        </div>
                      </>
                    ) : loading || (selectedKey && (configLoading || previewLoading)) ? (
                      <p role="status">Loading playbook mapping and account evidence…</p>
                    ) : (
                      <>
                        <p>
                          Choose a demand unit to select a playbook scope, inspect contact consent
                          counts, and save a dedicated Marketo static list.
                        </p>
                        <button
                          type="button"
                          className="dm-button dm-button-primary"
                          onClick={() => setSurface('preview')}
                        >
                          Open account preview <ArrowRight size={15} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="pb-step-body">
                    <div className="dm-playbook-grid">
                      <div className="dm-selector m-0 flex-col items-stretch">
                        <label className="w-full">
                          Playbook scope
                          <select
                            value={playCode}
                            disabled={busy !== null}
                            onChange={(event) => {
                              setPlayCode(event.target.value);
                              setConfig(null);
                              setListId('');
                            }}
                          >
                            <option value="*">
                              General marketing audience (all eligible plays)
                            </option>
                            {plan.playbook_library?.map((recipe) => (
                              <option key={recipe.code} value={recipe.code}>
                                {recipe.name} (
                                {recipe.mapping.enabled
                                  ? 'Active'
                                  : recipe.mapping.marketo_list_id
                                    ? 'Paused'
                                    : 'Unmapped'}
                                )
                              </option>
                            ))}
                          </select>
                        </label>
                        <p className="dm-footnote mt-1">
                          Selected play: <strong>{selectedPlayName}</strong> · Need:{' '}
                          <strong>{plan.need_key.replace('_', ' ')}</strong> · Stage:{' '}
                          <strong>{plan.stage}</strong>
                        </p>
                      </div>
                      <div className="dm-selector m-0 flex-col items-stretch">
                        <label>
                          Marketo static list ID
                          <input
                            className="pb-list-input"
                            inputMode="numeric"
                            list="pb-list-options"
                            placeholder="e.g. 1001"
                            value={listId}
                            disabled={
                              !canEdit ||
                              busy !== null ||
                              configLoading ||
                              Boolean(config?.marketo_list_id)
                            }
                            onChange={(event) => {
                              setListId(event.target.value);
                              setResult(null);
                            }}
                          />
                          <datalist id="pb-list-options">
                            {lists.map((list) => (
                              <option key={list.id} value={list.id}>
                                {list.name}
                              </option>
                            ))}
                          </datalist>
                        </label>
                        <p className="dm-footnote mt-1">
                          Mapped list:{' '}
                          <strong>{currentListId ? `#${currentListId}` : 'None mapped'}</strong> ·
                          Pending action: <strong className="capitalize">{plan.action}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="pb-setup-evidence-grid">
                      <div className="pb-setup-evidence-col">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3>Available evidence</h3>
                          <span className="pb-meta-muted">
                            {trace?.sample_account
                              ? 'Synthetic sample account'
                              : `${trace?.signal_count ?? 0} recorded signals`}
                          </span>
                        </div>
                        <dl className="pb-contact-strip">
                          <div>
                            <dt>Known contacts</dt>
                            <dd>{plan.candidate_contacts}</dd>
                          </div>
                          <div>
                            <dt>
                              {plan.action === 'remove'
                                ? 'Removal candidates'
                                : 'Eligible contacts'}
                            </dt>
                            <dd>{plan.eligible_contacts}</dd>
                          </div>
                          <div>
                            <dt>Consent exclusions</dt>
                            <dd>{plan.excluded_for_consent}</dd>
                          </div>
                        </dl>
                        {plan.evidence.length > 0 ? (
                          <ul className="pb-evidence-list">
                            {plan.evidence.slice(0, 4).map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="pb-meta-muted">
                            No scored evidence summary recorded for this play yet.
                          </p>
                        )}
                      </div>

                      <div className="pb-setup-evidence-col">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3>Latest readback</h3>
                          <button
                            type="button"
                            className="pb-link pb-link-compact"
                            onClick={() => jumpToSection('playbook-runs')}
                          >
                            Step 3 history <ArrowRight size={13} aria-hidden="true" />
                          </button>
                        </div>
                        {latestRun ? (
                          <dl className="pb-readback-grid">
                            <div>
                              <dt>Recorded at</dt>
                              <dd>{date(latestRun.completed_at)}</dd>
                            </div>
                            <div>
                              <dt>Destination &amp; transport</dt>
                              <dd>
                                List #{latestRun.marketo_list_id} ·{' '}
                                {latestRun.transport === 'mcp'
                                  ? `Adobe MCP (${latestRun.skill_digest?.slice(7, 19) || 'skill recorded'})`
                                  : 'Existing adapter'}
                              </dd>
                            </div>
                            <div>
                              <dt>Provider status</dt>
                              <dd className="capitalize">
                                {latestRun.status?.replaceAll('_', ' ') || 'Recorded'} (
                                {latestRun.action})
                              </dd>
                            </div>
                            <div>
                              <dt>Confirmed / Unverified</dt>
                              <dd>
                                {latestRun.applied_count} confirmed ({latestRun.added_count ?? '—'}{' '}
                                added · {latestRun.removed_count ?? '—'} removed) ·{' '}
                                {Math.max(
                                  latestRun.requested_count - latestRun.applied_count,
                                  latestRun.skipped_count
                                )}{' '}
                                unverified
                              </dd>
                            </div>
                          </dl>
                        ) : (
                          <p className="pb-meta-muted">
                            No provider readback recorded for this demand unit yet. A plan preview
                            or recommendation is not a confirmed Marketo write.
                          </p>
                        )}
                      </div>
                    </div>

                    {plan.blockers.length > 0 && (
                      <div role="status" className="dm-notice dm-notice-warning">
                        <strong>Blocked reasons ({plan.blockers.length})</strong>
                        <ul>
                          {plan.blockers.map((blocker) => (
                            <li key={blocker}>{blocker}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="pb-step-actions">
                      <div className="pb-delivery-readout">
                        <CheckCircle2
                          size={16}
                          aria-hidden="true"
                          className={
                            config?.enabled && !plan.blockers.length
                              ? 'text-[#15803d]'
                              : 'text-[#b45309]'
                          }
                        />
                        <span>
                          Delivery status:{' '}
                          <strong
                            className={
                              config?.enabled && !plan.blockers.length
                                ? 'text-[#15803d]'
                                : 'text-[#b45309]'
                            }
                          >
                            {delivery}
                          </strong>
                        </span>
                      </div>
                      <div className="pb-mapping-buttons">
                        {config?.enabled && (
                          <button
                            type="button"
                            className="dm-button dm-button-secondary"
                            onClick={() => saveMapping(false)}
                            disabled={!canEdit || busy !== null || configLoading}
                          >
                            Pause delivery
                          </button>
                        )}
                        {!mappingSaved && (
                          <button
                            type="button"
                            className="dm-button dm-button-primary"
                            onClick={() => saveMapping(false)}
                            disabled={
                              !canEdit ||
                              !validListId ||
                              !plan.delivery_connection_ready ||
                              busy !== null ||
                              configLoading
                            }
                          >
                            Save list mapping
                          </button>
                        )}
                        {!config?.enabled && mappingSaved && plan.mode === 'local' && (
                          <button
                            type="button"
                            className="dm-button dm-button-primary"
                            onClick={() => saveMapping(true)}
                            disabled={
                              !canEdit ||
                              !plan.delivery_connection_ready ||
                              busy !== null ||
                              configLoading
                            }
                          >
                            Enable automatic delivery
                          </button>
                        )}
                        <button
                          type="button"
                          className={
                            primaryStep2Action === 'apply' && plan.can_apply
                              ? 'dm-button dm-button-primary'
                              : 'dm-button dm-button-secondary'
                          }
                          onClick={apply}
                          disabled={
                            !canEdit ||
                            !mappingSaved ||
                            !plan.can_apply ||
                            busy !== null ||
                            previewLoading ||
                            configLoading
                          }
                        >
                          <Send
                            size={13}
                            aria-hidden="true"
                            className={busy === 'apply' ? 'animate-spin' : ''}
                          />
                          {busy === 'apply' ? 'Applying…' : `Apply ${plan.action} once`}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </section>

              <div className="dm-panel pb-setup-history-wrap">
                <div className="pb-step-history-bar">
                  <p className="pb-step-kicker">Step 3 of 3</p>
                  <span className="pb-step-state">{step3Status}</span>
                </div>
                <PlaybookRunHistory
                  demandUnitKey={selectedKey}
                  refreshKey={refreshVersion}
                />
              </div>

              <div className="pb-setup-reference" aria-label="Supporting Marketo reference">
                <details className="dm-panel dm-setup">
                  <summary>
                    Browse Marketo assets{' '}
                    <span>
                      {assets
                        ? `${assets.counts.programs} programs · ${assets.counts.smart_campaigns} campaigns · ${assets.counts.smart_lists} smart lists`
                        : assetError
                          ? 'Catalog unavailable'
                          : 'Loading catalog…'}
                    </span>
                  </summary>
                  {assetError ? (
                    <p role="alert" className="dm-muted">
                      {assetError}
                    </p>
                  ) : (
                    <MarketoAssetCatalog
                      assets={assets}
                      query={assetQuery}
                      onQuery={setAssetQuery}
                    />
                  )}
                </details>

                {plan && (
                  <details className="dm-panel dm-setup">
                    <summary>
                      Provider destinations{' '}
                      <span>Verified write vs plan &amp; preview availability</span>
                    </summary>
                    <div className="dm-provider-list">
                      {plan.providers.map((provider) => {
                        const capLabel =
                          provider.status === 'ready'
                            ? 'Verified write capability'
                            : provider.status === 'blocked'
                              ? 'Write blocked'
                              : 'Plan & preview only';
                        return (
                          <div key={provider.id}>
                            <div>
                              <strong>{provider.name}</strong>
                              <p>{provider.detail}</p>
                            </div>
                            <span
                              className={
                                provider.status === 'ready' ? 'dm-badge dm-badge-ready' : 'dm-badge'
                              }
                            >
                              {capLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </details>
                )}

                <details className="dm-panel dm-setup">
                  <summary>
                    How Marketo runs the play <span>Lists, filters, and campaign flows</span>
                  </summary>
                  <div className="dm-recipe-grid">
                    <article className="dm-recipe">
                      <h3>1. Static list · who enters</h3>
                      <p>
                        Dual Motion adds eligible, consented contacts to the auto-managed list.
                        Event, content, and pricing plays also require matching activity for that
                        person. It removes them when consent, segment eligibility, or the chosen
                        play changes. A list update itself does not send an email.
                      </p>
                    </article>
                    <article className="dm-recipe">
                      <h3>2. Smart List · who qualifies</h3>
                      <p>
                        Marketo evaluates filters such as Member of List, lifecycle status, and
                        consent. Membership is computed from those rules; there is no direct
                        add-to-Smart-List action.
                      </p>
                    </article>
                    <article className="dm-recipe">
                      <h3>3. Smart Campaign · what happens</h3>
                      <p>
                        Configure and activate an approved campaign in Marketo using Added to List
                        or a scheduled Member of List filter. Its flow can send nurture, update
                        program status, or alert an owner. Set qualification rules to prevent repeated
                        sends.
                      </p>
                    </article>
                  </div>
                  <p className="dm-footnote">
                    Program membership is separate from list membership. Campaign flows and Smart
                    List rules must be configured in Marketo. Direct campaign execution and program
                    enrollment are not implied by the list worker.
                  </p>
                </details>
              </div>
            </>
          );
        })()}



      {isModalOpen && (
        <dialog
          ref={dialogRef}
          className="dm-playbook-dialog pb-create-dialog"
          aria-labelledby="dm-rule-title"
          onCancel={() => setIsModalOpen(false)}
        >
          <div className="dm-section-heading">
            <div>
              <h2 id="dm-rule-title">Create custom rule</h2>
            </div>
            <button
              type="button"
              className="dm-button dm-button-secondary"
              aria-label="Close custom rule"
              onClick={() => setIsModalOpen(false)}
            >
              <X size={18} />
            </button>
          </div>
          <p className="dm-muted">
            Define who qualifies and preview the result against stored decisions.
          </p>
          <form onSubmit={handleCreateCustom} className="dm-rule-form">
            {customError && (
              <p role="alert" className="dm-notice dm-notice-warning">
                {customError}
              </p>
            )}
            <label>
              Playbook name
              <input
                required
                autoFocus
                maxLength={200}
                placeholder="e.g. Webinar follow-up"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
              />
            </label>
            <label>
              Purpose
              <textarea
                rows={2}
                placeholder="When should this playbook apply?"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
              />
            </label>
            <div className="dm-rule-columns">
              <label>
                Operating lane
                <select value={formLane} onChange={(e) => setFormLane(e.target.value)}>
                  <option value="SALES_LANE">Sales follow-up</option>
                  <option value="MARKETING_LANE">Marketing nurture</option>
                  <option value="HOLD">Hold</option>
                </select>
              </label>
              <label>
                Response target
                <select
                  value={formSlaHours}
                  onChange={(e) => setFormSlaHours(Number(e.target.value))}
                >
                  {[4, 12, 24, 48].map((hours) => (
                    <option key={hours} value={hours}>
                      {hours} hours
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Action note
              <input
                required
                placeholder="e.g. Ask the account owner to review recent activity"
                value={formAction}
                onChange={(e) => setFormAction(e.target.value)}
              />
              <small>Record the follow-up you want the team to take.</small>
            </label>
            <fieldset>
              <legend>
                <Layers size={16} /> Entry criteria
              </legend>
              <p className="dm-muted">
                Eligibility requires a current evaluation, a matching lane, and coverage above zero.
              </p>
              <div className="dm-rule-columns">
                <label>
                  Progression estimate
                  <select
                    value={formNoulQuestion}
                    onChange={(e) => setFormNoulQuestion(e.target.value)}
                  >
                    <option value="progress">Stage progression probability</option>
                  </select>
                </label>
                <label>
                  Condition
                  <select
                    value={formNoulOperator}
                    onChange={(e) => setFormNoulOperator(e.target.value)}
                  >
                    <option value=">=">At least</option>
                    <option value="<=">At most</option>
                  </select>
                </label>
              </div>
              <label>
                Progress threshold <strong>{Math.round(formNoulThreshold * 100)}%</strong>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={formNoulThreshold}
                  onChange={(e) => setFormNoulThreshold(Number(e.target.value))}
                />
              </label>
              <div className="dm-rule-columns">
                <label>
                  Minimum fit <strong>{formMinFit} / 100</strong>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={formMinFit}
                    onChange={(e) => setFormMinFit(Number(e.target.value))}
                  />
                </label>
                <label>
                  Minimum intent <strong>{formMinIntent} / 100</strong>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={formMinIntent}
                    onChange={(e) => setFormMinIntent(Number(e.target.value))}
                  />
                </label>
              </div>
            </fieldset>
            <div className="dm-match-preview" aria-live="polite">
              <h3>
                {matching
                  ? 'Checking stored decisions…'
                  : matchError
                    ? 'Preview unavailable'
                    : `${previewMatches.length} qualifying demand units`}
              </h3>
              {matchError ? (
                <p role="alert">{matchError}</p>
              ) : (
                <div className="dm-match-list">
                  {previewMatches.map((m) => (
                    <div key={m.demand_unit_key}>
                      <strong>{m.account_domain}</strong>
                      <span>
                        {friendly(m.need_key)} · {Math.round(m.noul_score * 100)}% progress
                      </span>
                    </div>
                  ))}
                  {!matching && !previewMatches.length && (
                    <p>No current decisions match these criteria.</p>
                  )}
                </div>
              )}
            </div>
            <div className="dm-playbook-actions dm-dialog-footer">
              <button
                type="button"
                className="dm-button dm-button-secondary"
                onClick={() => setIsModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="dm-button dm-button-primary"
                disabled={!canEdit || isSavingCustom || !formName.trim() || !formAction.trim()}
              >
                {isSavingCustom ? 'Saving…' : 'Save rule'}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  );
};

function matches(asset: MarketoPlaybookAsset, query: string) {
  const haystack = `${asset.name} ${asset.folder || ''} ${asset.type || ''} ${asset.status || ''}`.toLowerCase();
  return haystack.includes(query.trim().toLowerCase());
}

function MarketoAssetCatalog({
  assets,
  query,
  onQuery,
}: {
  assets: MarketoPlaybookAssets | null;
  query: string;
  onQuery: (value: string) => void;
}) {
  const columns: Array<{
    title: string;
    rows: MarketoPlaybookAsset[];
    detail: (row: MarketoPlaybookAsset) => string;
  }> = [
    {
      title: 'Programs',
      rows: assets?.programs || [],
      detail: (row) => [row.type, row.status, row.folder].filter(Boolean).join(' · '),
    },
    {
      title: 'Smart campaigns',
      rows: assets?.smart_campaigns || [],
      detail: (row) =>
        [
          row.is_active ? 'Active' : row.status,
          row.smart_list_id ? `Smart list ${row.smart_list_id}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
    },
    {
      title: 'Smart lists',
      rows: assets?.smart_lists || [],
      detail: (row) => row.folder || 'No folder',
    },
  ];
  return (
    <section className="dm-asset-catalog">
      <div className="dm-section-heading">
        <div>
          <h3>Marketo playbook catalog</h3>
          <p className="dm-muted">
            {assets
              ? `${assets.counts.programs} programs · ${assets.counts.smart_campaigns} campaigns · ${assets.counts.smart_lists} smart lists`
              : 'Loading catalog…'}
          </p>
        </div>
        <input
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Filter by name"
          aria-label="Filter Marketo assets"
        />
      </div>
      <div className="dm-recipe-grid">
        {columns.map((column) => {
          const rows = column.rows.filter((row) => matches(row, query));
          return (
            <section key={column.title} className="dm-asset-column">
              <h4>
                {column.title} <span>{rows.length}</span>
              </h4>
              <ul>
                {rows.map((row) => (
                  <li key={row.id}>
                    <strong>{row.name}</strong>
                    <span>
                      {column.detail(row)} · #{row.id}
                    </span>
                  </li>
                ))}
                {assets && !rows.length && <li>No matching assets.</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}
