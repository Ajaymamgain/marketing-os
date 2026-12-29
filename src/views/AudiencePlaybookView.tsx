import {CampaignPlan,PlanSteps} from './CampaignPlan';
import {AdPlan,type PlanRequest} from '../components/AdPlan';
import {PlaybookTrace} from './PlaybookTrace';
import {PlaybookGuide} from './PlaybookGuide';
import {AudienceChecks} from './AudienceChecks';
import {AudienceReview} from './AudienceReview';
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
  DEMO_SAMPLE_CATALOG,
  StrategyDraftPanel,
  fetchPlaybookAuthoringSkills,
  fetchStrategiesCatalog,
  type AuthoringSkillRecord,
  type PublishedStrategyRow,
  type StrategyNeedOption,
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
  connectorPost,
  fetchAudiencePlaybookConfig,
  fetchAudiencePlaybookConfigByNeed,
  fetchPlaybookRuns,
  fetchMarketoPlaybookAssets,
  fetchMarketoStaticLists,
  previewAudiencePlaybook,
  saveAudiencePlaybookConfig,
  savePausedAudiencePlaybookConfig,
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

type PlaybookSurface = 'variants' | 'bulk' | 'linkedin' | 'sync' | 'guide' | 'library' | 'preview' | 'setup' | 'lift';
type LibraryScope = 'all' | 'managed' | 'custom';

type ManagedPlaybook = {
  id: string;
  name: string;
  description: string;
  is_active: boolean;
  enabled_mappings: number;
  is_custom?: boolean;
};

type PlaybookDestinationChannel =
  | 'marketo'
  | 'google_ads'
  | 'linkedin_ads'
  | 'google_audience'
  | 'linkedin_audience'
  | 'meta_audience'
  | 'conversion_sync';

interface PlaybookDestinationRecord {
  play_code: string;
  channels: string[];
  channel?: string;
  revision: number;
}

const DESTINATION_OPTIONS: Array<{
  value: PlaybookDestinationChannel;
  label: string;
  setupLabel: string;
}> = [
  { value: 'marketo', label: 'Marketo', setupLabel: 'Open Marketo list setup' },
  { value: 'google_ads', label: 'Google Ads', setupLabel: 'Open Google Ads setup' },
  { value: 'linkedin_ads', label: 'LinkedIn Ads', setupLabel: 'Open LinkedIn Ads creation' },
  {
    value: 'google_audience',
    label: 'Google Ads audience verification',
    setupLabel: 'Verify Google Ads audience',
  },
  {
    value: 'linkedin_audience',
    label: 'LinkedIn Ads audience verification',
    setupLabel: 'Verify LinkedIn Ads audience',
  },
  {
    value: 'meta_audience',
    label: 'Meta Ads audience verification',
    setupLabel: 'Verify Meta Ads audience',
  },
  { value: 'conversion_sync', label: 'Conversion sync', setupLabel: 'Open Conversion sync' },
];

const getDestinationOption = (channel?: string | null) =>
  DESTINATION_OPTIONS.find((opt) => opt.value === channel) || null;

type StrategySelection =
  | { kind: 'managed'; id: string; item: ManagedPlaybook }
  | { kind: 'custom'; id: string; item: CustomPlaybook };

const readPlaybookSurface = (): PlaybookSurface => {
  const param = new URLSearchParams(window.location.search).get('playbook_view');
  if (param === 'variants' || param === 'bulk' || param === 'linkedin' || param === 'sync' || param === 'guide' || param === 'lift' || param === 'preview' || param === 'setup') return param;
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
  const [campaignRule,preferRule]=useState('');
  const historyView=()=>{
    const url=new URL(window.location.href);
    url.searchParams.set('conversion_view','history');
    url.searchParams.delete('batch');
    window.history.replaceState(window.history.state,'',url);
    onNavigateTab?.('CONVERSIONS');
  };
  const [startLinkedIn, setStartLinkedIn] = useState(false);
  const marketo = surface==='preview' || surface==='setup' || surface==='guide';
  const strategyFirstSetup = surface === 'setup' && !selectedKey && !loading && selection.status !== 'not_found';
  const inspector = useRef<HTMLElement>(null);
  function inspectStrategy(key: string) {
    setSelectedStrategyKey(key);
    if (window.matchMedia('(max-width: 1023px)').matches) {
      requestAnimationFrame(() => {
        inspector.current?.focus({preventScroll:true});
        inspector.current?.scrollIntoView({block:'start'});
      });
    }
  }
  const surfaceNav = useRef<HTMLElement>(null);

  const [scopeNeeds, setScopeNeeds] = useState<StrategyNeedOption[]>([]);
  const [scopeNeedsLoading, setScopeNeedsLoading] = useState(false);
  const [scopeNeedsError, setScopeNeedsError] = useState<string | null>(null);
  const [scopeNeedsRetry, setScopeNeedsRetry] = useState(0);
  const [scopeNeedKey, setScopeNeedKey] = useState('');
  const [scopeConfig, setScopeConfig] = useState<AudiencePlaybookConfig | null>(null);
  const [scopeConfigLoading, setScopeConfigLoading] = useState(false);
  const [scopeConfigError, setScopeConfigError] = useState<string | null>(null);
  const scopeConfigReqRef = useRef(0);

  const [managed, setManaged] = useState<ManagedPlaybook[] | null>(null);
  const [managedError, setManagedError] = useState('');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [libraryScope, setLibraryScope] = useState<LibraryScope>('all');
  const [selectedStrategyKey, setSelectedStrategyKey] = useState<string>('');

  const [savedDestinations, setSavedDestinations] = useState<Record<string, PlaybookDestinationRecord>>({});
  const [destinationDrafts, setDestinationDrafts] = useState<Record<string, {channels:string[]; revision:number}>>({});
  const [destinationsLoading, setDestinationsLoading] = useState(false);
  const [destinationsError, setDestinationsError] = useState<string | null>(null);
  const [destinationsRetry, setDestinationsRetry] = useState(0);
  const [savingDestinationFor, setSavingDestinationFor] = useState<string | null>(null);
  const [destinationFeedback, setDestinationFeedback] = useState<
    Record<string, { kind: 'ok' | 'err'; text: string }>
  >({});
  const destLoadSeqRef = useRef(0);
  const destSaveSeqRef = useRef<Record<string, number>>({});

  const [isSkillsOpen, setIsSkillsOpen] = useState(false);
  const skillsDialogRef = useRef<HTMLDialogElement>(null);
  const [authoringSkills, setAuthoringSkills] = useState<AuthoringSkillRecord[]>([]);
  const [skillsCanEdit, setSkillsCanEdit] = useState(false);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [skillsError, setSkillsError] = useState<string | null>(null);
  const [skillsRetry, setSkillsRetry] = useState(0);
  const [toolScope,setToolScope] = useState<string[]|null>(null);
  useEffect(()=>{
    if(!isSkillsOpen)return;
    const controller=new AbortController();
    setToolScope(null);
    workspaceFetch('/v1/operations/status',{credentials:'include',signal:controller.signal})
      .then(response=>response.ok?response.json():null)
      .then(data=>{
        const tools=data?.workflow_skills?.['playbook-authoring']?.tools;
        if(!controller.signal.aborted)setToolScope(Array.isArray(tools)?tools.filter((v:unknown)=>typeof v==='string'):[]);
      }).catch(()=>{if(!controller.signal.aborted)setToolScope([])});
    return ()=>controller.abort();
  },[isSkillsOpen,skillsRetry]);
  const [skillRequest,requestSkill] = useState<{id:string}>();
  const [skillSearch,searchSkills] = useState('');
  const [skillsVersion, setSkillsVersion] = useState(0);
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [skillName, setSkillName] = useState('');
  const [skillDescription, setSkillDescription] = useState('');
  const [skillInstructions, setSkillInstructions] = useState('');
  const [skillReviewConfirmed, setSkillReviewConfirmed] = useState(false);
  const [skillSaving, setSkillSaving] = useState(false);
  const [skillPublishing, setSkillPublishing] = useState(false);
  const [skillFeedback, setSkillFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const skillsLoadSeqRef = useRef(0);
  const skillsMutSeqRef = useRef(0);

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
  const [campaign,openCampaign]=useState<{rule:CustomPlaybook;start:number}>();
  const [guideVersion,refreshGuide]=useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [adRequest,planAds]=useState<PlanRequest>();
  useEffect(()=>{
    const q=new URLSearchParams(location.search);
    if((canEdit||isDemoMode())&&q.has('ad_job'))planAds({jobId:q.get('ad_job')!});
    else if((canEdit||isDemoMode())&&q.has('ad_skill'))planAds({skill:q.get('ad_skill')!});
  },[canEdit]);
  const strategyPicker = useRef<HTMLDialogElement>(null);
  const [isStrategyDraftOpen, setIsStrategyDraftOpen] = useState(false);
  useEffect(() => {
    if ((commandBrief || new URLSearchParams(location.search).has('draft_skill')) && (canEdit || isDemoMode())) setIsStrategyDraftOpen(true);
  }, [commandBrief, canEdit]);
  const [demoMode, setDemoMode] = useState<boolean>(() => isDemoMode());

  // Custom playbook modal form state
  function newRule(){
    setFormName('');setFormDescription('');setFormAction('');setFormSlaHours(24);
    setFormLane('MARKETING_LANE');setFormNoulOperator('>=');setFormNoulThreshold(0.7);
    setFormMinFit(50);setFormMinIntent(50);setFormChannels([]);setCustomError(null);
    setIsModalOpen(true);
  }
  const [formChannels,setFormChannels]=useState<string[]>([]);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formAction, setFormAction] = useState('');
  const [formLane, setFormLane] = useState('MARKETING_LANE');
  const [formSlaHours, setFormSlaHours] = useState(24);
  const formNoulQuestion = 'progress';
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
    if (surface !== 'library' && !strategyFirstSetup) return;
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
  }, [surface, strategyFirstSetup, refreshVersion]);

  useEffect(() => {
    if (surface !== 'library') return;
    if (demoMode) {
      destLoadSeqRef.current += 1;
      setSavedDestinations({});
      setDestinationsLoading(false);
      setDestinationsError(null);
      return;
    }
    const controller = new AbortController();
    const loadSeq = ++destLoadSeqRef.current;
    setDestinationsLoading(true);
    setDestinationsError(null);
    workspaceFetch('/v1/playbook-destinations', {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(
            (body && typeof body.error === 'string' && body.error.trim()) ||
              `Could not load destination plans (${response.status}).`
          );
        }
        const rows: PlaybookDestinationRecord[] = Array.isArray(body?.destinations)
          ? body.destinations
          : [];
        if (controller.signal.aborted || loadSeq !== destLoadSeqRef.current) return;
        const nextMap: Record<string, PlaybookDestinationRecord> = {};
        for (const row of rows) {
          if (row && typeof row.play_code === 'string' && (Array.isArray(row.channels) || typeof row.channel === 'string')) {
            nextMap[row.play_code] = {
              play_code: row.play_code,
              channels: row.channels ?? (row.channel ? [row.channel] : []),
              revision: typeof row.revision === 'number' ? row.revision : 0,
            };
          }
        }
        setSavedDestinations(nextMap);
      })
      .catch((cause) => {
        if (!controller.signal.aborted && loadSeq === destLoadSeqRef.current) {
          setDestinationsError(
            cause instanceof Error ? cause.message : 'Could not load destination plans.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && loadSeq === destLoadSeqRef.current) {
          setDestinationsLoading(false);
        }
      });
    return () => controller.abort();
  }, [surface, demoMode, destinationsRetry]);

  useEffect(() => {
    if (!isSkillsOpen) return;
    const dialog = skillsDialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [isSkillsOpen]);

  useEffect(() => {
    if (!isSkillsOpen) return;
    const controller = new AbortController();
    const loadSeq = ++skillsLoadSeqRef.current;
    setSkillsLoading(true);
    setSkillsError(null);
    fetchPlaybookAuthoringSkills(controller.signal)
      .then(({ skills, can_edit }) => {
        if (controller.signal.aborted || loadSeq !== skillsLoadSeqRef.current) return;
        setAuthoringSkills(skills);
        setSkillsCanEdit(can_edit);
        const current = skills.find(item => item.id === selectedSkillId);
        loadSkillIntoEditor(current ?? skills.find(item => item.status==='published') ?? skills[0] ?? null);
      })
      .catch((cause) => {
        if (!controller.signal.aborted && loadSeq === skillsLoadSeqRef.current) {
          setSkillsError(cause instanceof Error ? cause.message : 'Could not load skills.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && loadSeq === skillsLoadSeqRef.current) {
          setSkillsLoading(false);
        }
      });
    return () => controller.abort();
  }, [isSkillsOpen, demoMode, skillsRetry]);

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
      if (!strategyFirstSetup) setListId('');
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
  }, [selectedKey, playCode, configRevision, marketo, strategyFirstSetup]);

  useEffect(() => {
    if (!strategyFirstSetup) return;
    if (demoMode) {
      setScopeNeeds(DEMO_SAMPLE_CATALOG.needs);
      setScopeNeedsError(null);
      setScopeNeedsLoading(false);
      setScopeNeedKey((prev) =>
        prev && DEMO_SAMPLE_CATALOG.needs.some((item) => item.id === prev)
          ? prev
          : DEMO_SAMPLE_CATALOG.needs[0]?.id || ''
      );
      return;
    }
    const controller = new AbortController();
    setScopeNeedsLoading(true);
    setScopeNeedsError(null);
    fetchStrategiesCatalog(controller.signal)
      .then((catalog) => {
        if (controller.signal.aborted) return;
        setScopeNeeds(catalog.needs);
        setScopeNeedKey((prev) =>
          prev && catalog.needs.some((item) => item.id === prev)
            ? prev
            : catalog.needs[0]?.id || ''
        );
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setScopeNeedsError(
            cause instanceof Error ? cause.message : 'Could not load buying needs.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setScopeNeedsLoading(false);
      });
    return () => controller.abort();
  }, [strategyFirstSetup, demoMode, scopeNeedsRetry]);

  useEffect(() => {
    if (!strategyFirstSetup || !scopeNeedKey || demoMode) {
      scopeConfigReqRef.current += 1;
      setScopeConfig(null);
      setScopeConfigError(null);
      setScopeConfigLoading(false);
      if (strategyFirstSetup && demoMode) setListId('');
      return;
    }
    const reqId = ++scopeConfigReqRef.current;
    let cancelled = false;
    setScopeConfig(null);
    setScopeConfigError(null);
    setScopeConfigLoading(true);
    setListId('');
    fetchAudiencePlaybookConfigByNeed(scopeNeedKey, playCode)
      .then((next) => {
        if (cancelled || reqId !== scopeConfigReqRef.current) return;
        setScopeConfig(next);
        setListId(next.marketo_list_id ? String(next.marketo_list_id) : '');
      })
      .catch((cause) => {
        if (cancelled || reqId !== scopeConfigReqRef.current) return;
        setScopeConfigError(
          cause instanceof Error ? cause.message : 'Could not load mapping for this scope.'
        );
      })
      .finally(() => {
        if (!cancelled && reqId === scopeConfigReqRef.current) setScopeConfigLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [strategyFirstSetup, scopeNeedKey, playCode, demoMode, configRevision]);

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
    if ((!demoMode&&!canEdit)||isSavingCustom||!formName.trim())return;
    if(demoMode){
      setIsModalOpen(false);
      openCampaign({start:1,rule:{id:'sample',name:formName,description:formDescription,action:formAction,lane:formLane,sla_hours:formSlaHours,noul_question:'progress',noul_operator:formNoulOperator,noul_threshold:formNoulThreshold,min_fit:formMinFit,min_intent:formMinIntent,is_active:false}});
      return;
    }
    setIsSavingCustom(true);
    setCustomError(null);
    try {
      const created = await createCustomPlaybook({
        ...{channels:formChannels},
        name: formName,
        description: formDescription,
        action: formAction.trim() || 'Review eligible contacts before delivery',
        lane: formLane,
        sla_hours: Number(formSlaHours),
        noul_question: formNoulQuestion,
        noul_threshold: Number(formNoulThreshold),
        noul_operator: formNoulOperator,
        min_fit: Number(formMinFit),
        min_intent: Number(formMinIntent),
        is_active: false,
      });
      if(formChannels.length)setSavedDestinations(prev=>({...prev,[created.id]:{play_code:created.id,channels:formChannels,revision:1}}));
      setFormChannels([]);
      setSelectedStrategyKey('custom:'+created.id);
      if(formChannels.length)openCampaign({rule:created,start:1});
      setCustomPlaybooks(prev=>[created,...prev.filter(p=>p.id!==created.id)]);
      setLibraryScope('all');setLibraryQuery('');
      setIsModalOpen(false);
      setSurface('library');
      loadCustomPlaybooks();
      setResult(`Playbook “${formName.trim()}” saved paused.`);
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
    if (!isModalOpen || demoMode || !canEdit) return;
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
    isModalOpen, demoMode, canEdit,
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

  const savePausedMapping = async () => {
    if (
      !canEdit ||
      demoMode ||
      !strategyFirstSetup ||
      !scopeNeedKey ||
      !validListId ||
      busy ||
      scopeConfigLoading ||
      scopeConfig?.enabled ||
      scopeConfig?.marketo_list_id
    ) {
      return;
    }
    const reqId = scopeConfigReqRef.current;
    setBusy('config');
    setError(null);
    setScopeConfigError(null);
    setResult(null);
    try {
      const next = await savePausedAudiencePlaybookConfig(scopeNeedKey, currentListId, playCode);
      if (reqId !== scopeConfigReqRef.current) return;
      setScopeConfig(next);
      setListId(next.marketo_list_id ? String(next.marketo_list_id) : currentListId);
      setRefreshVersion((value) => value + 1);
      setResult(
        `Paused mapping saved for ${next.need_key || scopeNeedKey} · ${selectedPlayName}. Delivery remains paused until explicitly enabled.`
      );
    } catch (cause) {
      if (reqId === scopeConfigReqRef.current) {
        setError(cause instanceof Error ? cause.message : 'Could not save paused mapping');
      }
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
  const libraryPending = managed === null && !managedError;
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

  const [pane,changePane]=useState<'audience'|'channels'>('audience');
  const inspectedCode=selectedStrategy?.item.id;
  useEffect(()=>changePane('audience'),[inspectedCode]);
  function inspectorTabs(code:string){
    const saved=savedDestinations[code]?.channels||[];
    const draft=destinationDrafts[code]?.channels??saved;
    const modified=JSON.stringify([...draft].sort())!==JSON.stringify([...saved].sort());
    const template=demoMode&&code==='marketo_educational_nurture'?'CONTENT_NURTURE':code;
    return <nav className="pt-tabs"  aria-label="Playbook details">
      <button aria-pressed={pane==='audience'} onClick={()=>changePane('audience')}>Audience</button>
      <button aria-pressed={pane==='channels'} onClick={()=>changePane('channels')}>Destinations {draft.length||''}{modified?' · Unsaved':''}</button>
      {(canEdit||demoMode)&&<button onClick={()=>{
        const url=new URL(location.href);
        url.searchParams.delete('playbook_view');
        url.searchParams.set('desk','board');
        if(['CONTENT_NURTURE','EVENT_FOLLOW_UP'].includes(template))url.searchParams.set('trace_template',template);
        else url.searchParams.delete('trace_template');
        if(selectedStrategy?.kind==='custom')url.searchParams.set('trace_source',code);
        else url.searchParams.delete('trace_source');
        url.hash='operations-desk';
        location.assign(url.href);
      }}>{selectedStrategy?.kind==='custom'?'Rule runs':['CONTENT_NURTURE','EVENT_FOLLOW_UP'].includes(template)?'Template runs':'All runs'} <ArrowRight size={13}/></button>}
      <button onClick={()=>onNavigateTab?.('LIFT')}>Lift <ArrowRight size={13}/></button>
    </nav>
  }

  const buildConnectionsUrl = (provider: 'google-ads' | 'linkedin-ads' | 'meta-ads') => {
    const params = new URLSearchParams();
    const currentParams = new URLSearchParams(window.location.search);
    const currentDemo = currentParams.get('demo');
    if (currentDemo) {
      params.set('demo', currentDemo);
    } else if (demoMode) {
      params.set('demo', '1');
    }
    params.set('provider', provider);
    return `${window.location.pathname}?${params.toString()}#connections`;
  };

  const openManagedMarketoSetup = (playId: string) => {
    if (playCode !== playId) {
      setPlayCode(playId);
      setConfig(null);
      setScopeConfig(null);
      setScopeConfigError(null);
      setListId('');
      setPlan(null);
    }
    setSurface('setup');
  };

  const saveDestinationPlan = async (playId: string) => {
    if (!canEdit || demoMode || savingDestinationFor !== null || destinationsLoading) return;
    const saved = savedDestinations[playId];
    const draftPlan = destinationDrafts[playId];
    const channels = draftPlan?.channels;
    if (!channels || destinationsError) return;
    const expectedRevision = draftPlan.revision;
    if (expectedRevision !== (saved?.revision ?? 0)) return;
    const saveSeq = (destSaveSeqRef.current[playId] = (destSaveSeqRef.current[playId] || 0) + 1);
    destLoadSeqRef.current += 1;
    setSavingDestinationFor(playId);
    setDestinationFeedback((prev) => {
      const next = { ...prev };
      delete next[playId];
      return next;
    });

    try {
      const response = (await connectorPost('/v1/playbook-destinations', {
        play_code: playId,
        channels, revision: expectedRevision,
      })) as PlaybookDestinationRecord;
      if (destSaveSeqRef.current[playId] !== saveSeq) return;
      if (response.play_code!==playId || response.revision!==expectedRevision+1 || !Array.isArray(response.channels)) throw Error('Refresh this strategy to confirm the saved platforms.');
      setSavedDestinations(prev=>({...prev,[playId]:response}));
      setDestinationDrafts(prev=>{const copy={...prev};delete copy[playId];return copy});
      setDestinationFeedback((prev) => ({
        ...prev,
        [playId]: {
          kind: 'ok',
          text: 'Strategy saved. Existing delivery settings are unchanged.',
        },
      }));
    } catch (cause) {
      if (destSaveSeqRef.current[playId] !== saveSeq) return;
      setDestinationFeedback((prev) => ({
        ...prev,
        [playId]: {
          kind: 'err',
          text:
            cause instanceof Error
              ? cause.message
              : 'Could not save destination plan. Refresh plans and try again.',
        },
      }));
    } finally {
      if (destSaveSeqRef.current[playId] === saveSeq) {
        setSavingDestinationFor(null);
      }
    }
  };

  const selectedSkill = selectedSkillId
    ? authoringSkills.find((item) => item.id === selectedSkillId) || null
    : null;
  const isPublishedSkill = selectedSkill?.status === 'published';
  const canEditSkills = Boolean(skillsCanEdit && canEdit && !demoMode && !skillsError);
  const trimmedSkillName = skillName.trim();
  const trimmedSkillInstructions = skillInstructions.trim();
  const skillInstructionsValid =
    trimmedSkillInstructions.length >= 1 && trimmedSkillInstructions.length <= 4000;
  const hasUnsavedSkillChanges = selectedSkill
    ? skillName !== selectedSkill.name ||
      skillDescription !== selectedSkill.description ||
      skillInstructions !== selectedSkill.instructions
    : Boolean(skillName || skillDescription || skillInstructions);

  const loadSkillIntoEditor = (skill: AuthoringSkillRecord | null) => {
    setSelectedSkillId(skill ? skill.id : null);
    setSkillName(skill ? skill.name : '');
    setSkillDescription(skill ? skill.description : '');
    setSkillInstructions(skill ? skill.instructions : '');
    setSkillReviewConfirmed(false);
    setSkillFeedback(null);
  };

  const toolPermissions = <>
                    <h4>{demoMode?'Sample MCP tools':'Allowed MCP tools'}</h4>
                    {!toolScope ? <p>Checking workflow permissions…</p> : !toolScope.length ? <p>Tool permissions unavailable. Check the agent board.</p> :
                      <ol className="skill-tools">{toolScope.map(tool=><li key={tool}>
                        <strong>{({dm_operation_context:'Read the brief',dm_strategy_preview:'Preview eligibility',dm_operation_submit:'Submit for review'} as Record<string,string>)[tool]||'Workflow tool'}</strong>
                        <code>{tool}</code>
                      </li>)}</ol>}
  </>;
  const skillStarters = [
    {name:'Paid audience',description:'Plan one audience across LinkedIn, Google Ads and Meta.',
      instructions:'For a new paid audience start at fit 70 and intent 65. Preserve the existing criteria in reviews. For proposals change only requested thresholds. Compare matching demand units. Never authorize provider changes.'},
    {name:'Enterprise nurture',description:'Prioritize accounts with strong fit and sustained interest.',
      instructions:'For new drafts, use content nurture with minimum fit 75 and intent 70. Use the selected buying need. Explain the qualifying count and the main exclusions from the preview. Flag missing consent and buying group coverage. For reviews, keep the current rule unchanged. For revisions, change only the requested criteria.'},
    {name:'Webinar follow-up',description:'Follow up with eligible contacts after an event.',
      instructions:'For new drafts, choose event follow-up with minimum fit 70 and intent 60. Require recent event activity. Check the eligibility preview for missing activity and consent. If the goal names an event that the available evidence cannot distinguish, flag this limitation before recommending delivery. Preserve the original criteria during review.'},
    {name:'Reactivation',description:'Review renewed interest before resuming nurture.',
      instructions:'For new drafts, start with content nurture, fit 65 and intent 55. Review recent activity, consent and coverage. Explain exclusions using the preview. If historical inactivity cannot be verified, state that limitation and request a segment review. Do not infer dormancy from a low score. Preserve existing criteria during review.'},
  ];
  const allowSkillChange = () => !skillSaving && !skillPublishing && (
    !hasUnsavedSkillChanges || window.confirm('Discard unsaved skill edits?')
  );
  const showSkillRuns = (id:string) => {
    const url = new URL(location.pathname,location.origin);
    if(demoMode)url.searchParams.set('demo','1');
    url.searchParams.set('desk','board');
    url.searchParams.set('trace_skill',id);
    url.hash='operations-desk';
    location.assign(url.href);
  };
  const closeSkills = () => {
    if (!allowSkillChange()) return;
    loadSkillIntoEditor(selectedSkill);
    setIsSkillsOpen(false);
  };
  const filteredSkills = authoringSkills.filter(item =>
    [item.name,item.description,item.status].join(' ').toLowerCase().includes(skillSearch.trim().toLowerCase()));
  const handleSaveSkill = async () => {
    if (!canEditSkills || isPublishedSkill || skillSaving || skillPublishing) return;
    if (!trimmedSkillName) {
      setSkillFeedback({ kind: 'err', text: 'Enter a skill name before saving.' });
      return;
    }
    if (!skillInstructionsValid) {
      setSkillFeedback({
        kind: 'err',
        text: 'Instructions must be between 1 and 4000 characters.',
      });
      return;
    }
    const seq = ++skillsMutSeqRef.current;
    skillsLoadSeqRef.current += 1;
    setSkillSaving(true);
    setSkillFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        action: 'save',
        workflow: 'playbook-authoring',
        name: trimmedSkillName,
        description: skillDescription.trim(),
        instructions: trimmedSkillInstructions,
      };
      if (selectedSkill) {
        payload.id = selectedSkill.id;
        payload.revision = selectedSkill.revision;
      }
      const res = (await connectorPost('/v1/operations/skills', payload)) as {
        skill?: AuthoringSkillRecord;
      };
      if (seq !== skillsMutSeqRef.current) return;
      const saved = res?.skill;
      if (!saved?.id) {
        throw new Error('Could not confirm the saved skill.');
      }
      setAuthoringSkills((prev) => {
        const exists = prev.some((item) => item.id === saved.id);
        return exists
          ? prev.map((item) => (item.id === saved.id ? saved : item))
          : [saved, ...prev];
      });
      setSelectedSkillId(saved.id);
      setSkillName(saved.name);
      setSkillDescription(saved.description);
      setSkillInstructions(saved.instructions);
      setSkillReviewConfirmed(false);
      setSkillsVersion((v) => v + 1);
      setSkillFeedback({
        kind: 'ok',
        text: `Draft “${saved.name}” saved (rev ${saved.revision}). Review it before publishing.`,
      });
    } catch (cause) {
      if (seq !== skillsMutSeqRef.current) return;
      setSkillFeedback({
        kind: 'err',
        text: cause instanceof Error ? cause.message : 'Could not save skill draft.',
      });
    } finally {
      if (seq === skillsMutSeqRef.current) setSkillSaving(false);
    }
  };

  const handlePublishSkill = async () => {
    if (
      !canEditSkills ||
      !selectedSkill ||
      selectedSkill.status !== 'draft' ||
      !skillReviewConfirmed ||
      hasUnsavedSkillChanges ||
      skillSaving ||
      skillPublishing
    ) {
      return;
    }
    const seq = ++skillsMutSeqRef.current;
    skillsLoadSeqRef.current += 1;
    setSkillPublishing(true);
    setSkillFeedback(null);
    try {
      const res = (await connectorPost('/v1/operations/skills', {
        action: 'publish',
        id: selectedSkill.id,
        revision: selectedSkill.revision,
      })) as { skill?: AuthoringSkillRecord };
      if (seq !== skillsMutSeqRef.current) return;
      const published = res?.skill;
      if (!published?.id) {
        throw new Error('Could not confirm the published skill.');
      }
      setAuthoringSkills((prev) =>
        prev.map((item) => (item.id === published.id ? published : item))
      );
      setSelectedSkillId(published.id);
      setSkillName(published.name);
      setSkillDescription(published.description);
      setSkillInstructions(published.instructions);
      setSkillReviewConfirmed(false);
      setSkillsVersion((v) => v + 1);
      setSkillFeedback({
        kind: 'ok',
        text: `Published “${published.name}” (rev ${published.revision}). Published skills are immutable and now available for drafting.`,
      });
    } catch (cause) {
      if (seq !== skillsMutSeqRef.current) return;
      setSkillFeedback({
        kind: 'err',
        text: cause instanceof Error ? cause.message : 'Could not publish skill.',
      });
    } finally {
      if (seq === skillsMutSeqRef.current) setSkillPublishing(false);
    }
  };

  function routing(code:string,managedRule:boolean){
    const saved=savedDestinations[code]?.channels||[];
    const selected=destinationDrafts[code]?.channels??saved;
    const changed=JSON.stringify([...selected].sort())!==JSON.stringify([...saved].sort());
    const revision = savedDestinations[code]?.revision ?? 0;
    const conflict = !destinationsLoading && !!destinationDrafts[code] && destinationDrafts[code].revision !== revision;
    const disabled=conflict||!!savingDestinationFor||destinationsLoading||!!destinationsError||(!demoMode&&!canEdit);
    const feedback=destinationFeedback[code];
    const change=(values:string[])=>{
      setDestinationDrafts(d=>{
        const next = {...d};
        if (JSON.stringify([...values].sort()) === JSON.stringify([...saved].sort())) delete next[code];
        else next[code]={channels:[...values],revision:d[code]?.revision ?? revision};
        return next;
      });
      setDestinationFeedback(d=>{const next={...d};delete next[code];return next});
    };
    return <section className="ar-wrap" aria-label="Strategy channels" key={code}>
      {conflict && <div role="alert" className="dm-notice dm-notice-warning">
        Destinations changed while you were editing. Review the latest version before saving.
        <button type="button" className="dm-button" onClick={()=>change(saved)}>Discard my edits and use latest</button>
      </div>}
      <AudienceReview code={code} selected={selected} saved={saved} disabled={disabled} edit={canEdit&&!demoMode}
        change={change} connect={buildConnectionsUrl}/>
      {managedRule&&<details open={selected.some(c=>!c.endsWith('_audience'))||undefined}>
        <summary>Campaigns and conversion sync</summary>
        {DESTINATION_OPTIONS.filter(o=>!o.value.endsWith('_audience')).map(o=>
          <div key={o.value} className="ar-line"><label><input type="checkbox" disabled={disabled} checked={selected.includes(o.value)}
            onChange={e=>change(e.target.checked?[...selected,o.value]:selected.filter(c=>c!==o.value))}/> {o.label}</label>
            {selected.includes(o.value)&&<button type="button" className="dm-button" onClick={()=>{
              if(o.value==='marketo')openManagedMarketoSetup(code);
              if(o.value==='conversion_sync')setSurface('sync');
              if(o.value==='google_ads')setSurface('bulk');
              if(o.value==='linkedin_ads'){setStartLinkedIn(true);setSurface('linkedin')}
            }}>{o.setupLabel} →</button>}
          </div>)}
        <p>Each action has its own setup and delivery controls.</p>
      </details>}
      {changed&&!conflict&&<div className="ar-actions"><button type="button" className="dm-button dm-button-primary" disabled={disabled||demoMode}
        onClick={()=>void saveDestinationPlan(code)}>{savingDestinationFor===code?'Saving…':'Save destinations'}</button>
        <button type="button" className="dm-button" disabled={!!savingDestinationFor} onClick={()=>change(saved)}>Discard</button>
        <small>{demoMode?'Sample only':'Saves channel choices only. No delivery.'}</small></div>}
      {feedback&&<p role={feedback.kind==='err'?'alert':'status'}>{feedback.text}</p>}
      {(destinationsError||feedback?.kind==='err')&&<p role="alert">{destinationsError} <button type="button" onClick={()=>{setDestinationDrafts(prev=>{const next={...prev};delete next[code];return next});setDestinationsRetry(v=>v+1)}}>Reload strategy</button></p>}
    </section>
  }
  return (
    <div className="dm-playbooks pb-workspace" data-view={surface}>
      <header className="dm-page-head pb-workspace-heading">
        <div>
          <h1>{surface==='library'?'Playbooks':marketo?'Marketo nurture':surface==='sync'?'Conversion sync':'Campaign builder'}</h1>
          <p>{surface==='library'?'Inspect eligibility and configure destinations.':
            marketo?'Check who qualifies for nurture and choose the Marketo list.':
            surface==='bulk'||surface==='variants'?'Choose a rule, add messages and review paused drafts.':
            surface==='linkedin'?'Review the audience, image ad and conversion settings before saving a draft.':
            'Choose which CRM milestones to send to ad platforms.'}</p>
        </div>
        {surface==='library' && (
          <div className="flex flex-wrap items-center gap-2">
            <button className="dm-button" type="button" aria-label="Manage drafting skills"
              onClick={()=>{searchSkills('');setSkillsLoading(true);setSkillFeedback(null);setSkillReviewConfirmed(false);setIsSkillsOpen(true)}}>
              <Sparkles size={15} aria-hidden/> Drafting skills
            </button>
            {(canEdit || demoMode) && (
              <button
                type="button"
                className="dm-button dm-button-primary"
                onClick={() => strategyPicker.current?.showModal()}
              >
                <Plus size={16} aria-hidden="true" /> Create playbook
              </button>
            )}
          </div>
        )}
        {(canEdit || demoMode) && marketo && <button type="button" className="dm-button dm-button-primary" onClick={()=>setIsStrategyDraftOpen(true)}>
          <Sparkles size={16}/> Draft nurture strategy
        </button>}
      </header>
      <nav ref={surfaceNav} className="pb-builder-nav" aria-label="Playbook actions">
        {surface!=='library'&&<button onClick={()=>setSurface('library')}>← Library</button>}
        {surface!=='library'&&(canEdit||demoMode)&&<button onClick={()=>strategyPicker.current?.showModal()}>Change objective</button>}
        {surface==='library'&&(canEdit||demoMode)&&<button onClick={()=>planAds({})}><Sparkles size={15}/>Plan ad audience</button>}
        {surface==='library'&&<button onClick={()=>setSurface('preview')}><img alt="" src="/assets/provider-logos/marketo.png"/>Nurture</button>}
        {surface==='library'&&<button onClick={()=>{preferRule('');setStartLinkedIn(false);setSurface('linkedin')}}><Layers size={16}/>Campaigns</button>}
        {surface==='library'&&<button onClick={()=>setSurface('sync')}><RefreshCw size={15}/>Conversions</button>}
        <button onClick={historyView}>Delivery history <ArrowRight size={14}/></button>
      </nav>
      {surface==='library'&&canEdit&&!demoMode&&<PlaybookGuide key={guideVersion} rules={customPlaybooks} go={(id,code)=>{
        if(id==='resume'||id==='review'){
          const rule=customPlaybooks.find(x=>x.id===code);
          if(rule){setLibraryScope('all');setLibraryQuery('');setSelectedStrategyKey('custom:'+rule.id);openCampaign({rule,start:id==='review'?3:0})}
          return;
        }
        if(id==='history')historyView();
        else if(id==='automation')onNavigateTab?.('AUTOMATION');
        else if(id==='audience'){newRule()}
        else onNavigateTab?.(id==='connections'?'CONNECTORS':id==='imports'?'SIMULATOR':'COMMITTEES');
      }}/>}
      {['linkedin','bulk','variants'].includes(surface)&&<nav className="pb-builder-nav" aria-label="Creative format">
        <button aria-pressed={surface==='linkedin'} onClick={()=>{setStartLinkedIn(false);setSurface('linkedin')}}><img alt="" src="/assets/provider-logos/linkedin_ads.png"/>Single image</button>
        <button aria-pressed={surface==='variants'} onClick={()=>setSurface('variants')}>LinkedIn variations</button>
        <button aria-pressed={surface==='bulk'} onClick={()=>setSurface('bulk')}><img alt="" src="/assets/provider-logos/google_ads.png"/>Google Search</button>
      </nav>}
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

      {(surface==='bulk'||surface==='variants') && ((canEdit||demoMode)?
        <AdvertisingPrograms key={surface+String(demoMode)} demo={demoMode} platform={surface==='bulk'?'google':'linkedin'}
          preferred={campaignRule} create={()=>{setSurface('library');newRule()}}/>:
        <p>Ask a workspace owner to prepare campaign drafts.</p>)}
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

      {campaign&&<CampaignPlan rule={campaign.rule} demo={demoMode} start={campaign.start} channels={savedDestinations[campaign.rule.id]?.channels||formChannels} close={()=>{openCampaign(undefined);refreshGuide(v=>v+1)}}/>}
      {adRequest&&<AdPlan request={adRequest} close={() => {
        planAds(undefined);
        const url=new URL(location.href);
        url.searchParams.delete('ad_job');url.searchParams.delete('ad_skill');
        history.replaceState(history.state,'',url);
      }} apply={plan=>{
        setFormName(plan.name.slice(0,91)+(plan.mode==='revise'?' (copy)':''));
        setCustomError(null);setFormDescription(adRequest.rule?.description||'Pi audience proposal');setFormAction(adRequest.rule?.action||'Review eligibility before delivery');
        setFormLane(plan.lane);setFormSlaHours(adRequest.rule?.sla_hours||24);setFormChannels(plan.channels);
        setFormNoulOperator(plan.noul_operator);setFormNoulThreshold(plan.noul_threshold);
        setFormMinFit(plan.min_fit);setFormMinIntent(plan.min_intent);
        planAds(undefined);setIsModalOpen(true);
      }}/>}
      <dialog ref={strategyPicker} className="lp-picker" aria-labelledby="lp-title">
        <h2 id="lp-title">Create playbook</h2>
        <p>What would you like to do?</p>
        <button type="button" onClick={()=>{strategyPicker.current?.close();planAds({})}}>
          <Sparkles size={25}/><span><strong>Start with Pi</strong>Describe an audience and review the proposed rule.</span>
        </button>
        <button type="button" onClick={()=>{strategyPicker.current?.close();setSurface('library');setLibraryQuery('');setLibraryScope('all');if(canEdit||demoMode)newRule()}}>
          <Layers size={25}/><span><strong>Build a campaign playbook</strong>Define your audience, write ad copy and map CRM conversions.</span>
        </button>
        <button type="button" onClick={()=>{strategyPicker.current?.close();setSurface('preview');setIsStrategyDraftOpen(true)}}>
          <img src="/assets/provider-logos/marketo.png" width="30" alt=""/><span><strong>Marketo nurture</strong>Plan email follow-up and review account eligibility.</span>
        </button>
        <button type="button" onClick={()=>{strategyPicker.current?.close();setSurface('sync')}}>
          <RefreshCw size={25}/><span><strong>Conversion sync</strong>Connect a CRM milestone to an ad conversion action.</span>
        </button>
        <form method="dialog"><button className="dm-button">Cancel</button></form>
      </dialog>

      <StrategyDraftPanel
        commandBrief={commandBrief}
        open={isStrategyDraftOpen}
        onClose={() => setIsStrategyDraftOpen(false)}
        showPublished={surface === 'library'}
        skillRequest={skillRequest}
        skillsRefreshKey={skillsVersion}
        onOpenMarketoSetup={(row: PublishedStrategyRow) => {
          const targetCode = row.template || '*';
          if (playCode !== targetCode) {
            setPlayCode(targetCode);
            setConfig(null);
            setScopeConfig(null);
            setListId('');
            setPlan(null);
          }
          if (row.need_key) {
            setScopeNeedKey(row.need_key);
            setScopeConfig(null);
            setScopeConfigError(null);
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

      {surface === 'library' && canEdit && !demoMode && <AudienceChecks/>}
      {surface === 'library' && (
        <div className="pb-workbench">
          {/* Left rail: compact searchable strategy navigator */}
          <aside className="dm-panel pb-rail" aria-label="Playbook strategies">
            <div className="pb-rail-head">
              <div className="pb-rail-title-row">
                <h2 aria-live="polite">Library{!libraryPending && !managedError && <> · {visibleStrategies.length}</>}</h2>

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
                  All{!libraryPending && !managedError && <> ({managedRows.length + customRows.length})</>}
                </button>
                <button
                  type="button"
                  aria-pressed={libraryScope === 'managed'}
                  onClick={() => setLibraryScope('managed')}
                >
                  Managed{!libraryPending && !managedError && <> ({managedRows.length})</>}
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

            {libraryPending && !customPlaybooks.length ? (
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
                    const savedDest = savedDestinations[pb.id];
                    const summary = savedDest?.channels.map(c=>getDestinationOption(c)?.label.replace(' verification','')).join(' · ');
                    return (
                      <li key={entry.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          className={`pb-strategy-row ${isSelected ? 'is-selected' : ''}`}
                          onClick={() => inspectStrategy(entry.id)}
                        >
                          <span className="pb-strategy-row-top"><Layers size={14} aria-hidden/>
                            <strong>{pb.name}</strong>
                          </span>
                          <span className="pb-strategy-row-meta">
                            <span className="pb-state-dot" data-active={pb.is_active}>{pb.is_active ? 'Enabled' : 'Paused'}</span>
                            <span aria-hidden="true">·</span>
                            <span className={summary ? 'pb-readiness-ready' : 'pb-readiness-muted'}>
                              {summary || 'No destinations'}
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
                        onClick={() => inspectStrategy(entry.id)}
                      >
                        <span className="pb-strategy-row-top"><Layers size={14} aria-hidden/>
                          <strong>{cpb.name}</strong>
                          <span className="pb-strategy-kind">Custom</span>
                        </span>
                        <span className="pb-strategy-row-meta">
                          <span className="pb-state-dot" data-active={cpb.is_active}>{cpb.is_active ? 'Enabled' : 'Paused'}</span>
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
          <section ref={inspector} tabIndex={-1} className="dm-panel pb-inspector" aria-label="Selected strategy details">
            {selectedStrategy && <button className="pb-back-library" type="button" onClick={()=>{
              const selected = inspector.current?.closest('.pb-workbench')?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
              selected?.focus({preventScroll:true});
              selected?.scrollIntoView({block:'center'});
            }}>← Back to strategies</button>}
            {!selectedStrategy ? (
              <div className="pb-empty">
                {libraryPending ? <div className="strategy-placeholder" aria-hidden="true"><span/><span/><span/></div>
                  : managedError ? <p>Retry loading the library to view strategy details.</p>
                  : libraryQuery || libraryScope !== 'all' ? <button type="button" className="dm-button" onClick={() => {setLibraryQuery('');setLibraryScope('all')}}>Clear filters</button>
                  : <p>Create a playbook to define an audience and choose destinations.</p>}
              </div>
            ) : selectedStrategy.kind === 'managed' ? (
              (() => {
                const pb = selectedStrategy.item;
                return (
                  <>
                    <div className="pb-inspector-head">
                      <div>
                        <div className="pb-inspector-kicker">
                          <span>Managed strategy</span>
                          <span aria-hidden="true">·</span>
                          <span className={pb.is_active ? 'pb-readiness-ready' : 'pb-readiness-muted'}>
                            {pb.is_active ? 'Rule enabled' : 'Rule paused'}
                          </span>
                        </div>
                        <h2>{pb.name}</h2>
                        <p className="pb-inspector-desc">{pb.description}</p>
                      </div>
                    </div>

                    {inspectorTabs(pb.id)}
                    <div hidden={pane!=='audience'}><PlaybookTrace key={pb.id} units={accounts} code={pb.id} inspect={unit=>{focusAccount(unit);onNavigateTab?.('DEMAND_UNITS')}}/></div>
                    <div hidden={pane!=='channels'}>{routing(pb.id,true)}</div>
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
                          <span>Custom audience rule</span>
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
                        {(canEdit||demoMode)&&<button className="dm-button dm-button-primary" onClick={()=>openCampaign({rule:cpb,start:0})}>Open campaign plan <ArrowRight size={14}/></button>}
                        {(canEdit||demoMode)&&<button type="button" className="dm-button" onClick={()=>planAds({rule:cpb,channels:savedDestinations[cpb.id]?.channels})}><Sparkles size={14}/>Review with Pi</button>}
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

                    {inspectorTabs(cpb.id)}
                    <div hidden={pane!=='channels'}>
                    {routing(cpb.id,false)}

                    </div>
                    <div hidden={pane!=='audience'}>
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
                        <p className="pb-meta-muted">
                          {!accounts.length && !loading
                            ? 'Ready for future accounts. This rule will evaluate matching accounts once scored; per-account evidence requires account data.'
                            : 'No demand units currently satisfy this rule with a supported Decision evaluation.'}
                        </p>
                      )}
                    </div>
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
                <h2>{accounts.length?'Check an account for nurture':'Ready for future accounts'}</h2>
                <p>{accounts.length?'Review consent, recent activity and buying group coverage before adding contacts to a list.':'Per-account evidence appears once accounts are scored. You can draft and publish nurture rules or save a paused Marketo static-list mapping now.'}</p>
                {accounts.length ? (
                  <div className="flex flex-wrap justify-center gap-2">
                    <button type="button" className="dm-button dm-button-primary" onClick={()=>window.dispatchEvent(new Event('dm:choose-account'))}>Choose account <ArrowRight size={15}/></button>
                    <button type="button" className="dm-button" onClick={()=>setSurface('setup')}>List setup</button>
                  </div>
                ) : (
                  <div className="flex flex-wrap justify-center gap-2">
                    {(canEdit || demoMode) && (
                      <button type="button" className="dm-button dm-button-primary" onClick={()=>setIsStrategyDraftOpen(true)}>Draft nurture strategy <Sparkles size={15} aria-hidden="true"/></button>
                    )}
                    <button type="button" className="dm-button" onClick={()=>setSurface('setup')}>List setup <ArrowRight size={15} aria-hidden="true"/></button>
                    <button type="button" className="dm-button" onClick={()=>setSurface('library')}>Return to Library</button>
                  </div>
                )}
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
            ? strategyFirstSetup
              ? scopeConfigLoading
                ? 'Checking mapping…'
                : scopeConfig?.marketo_list_id
                  ? `List #${scopeConfig.marketo_list_id} · ${scopeConfig.enabled ? 'Automatic on' : 'Paused'}`
                  : 'Ready for paused mapping'
              : 'Loading mapping…'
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
                      : 'Complete connection and skill approval, then save a paused static-list mapping for future accounts or review delivery readbacks.'}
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
                        : 'Select a buying need and managed play to save a paused Marketo static-list mapping for future accounts.'}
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
                  selection.status === 'not_found' ? (
                    <div className="pb-step-preimport">
                      <AccountContextNotFound
                        domain={selection.requestedDomain}
                        unitId={selection.requestedUnitId}
                        onClearContext={clearAccountContext}
                      />
                    </div>
                  ) : strategyFirstSetup ? (
                    <div className="pb-step-body">
                      {scopeNeedsError && (
                        <div className="dm-notice dm-notice-warning" role="alert">
                          {scopeNeedsError}{' '}
                          <button
                            type="button"
                            className="dm-button dm-button-secondary"
                            onClick={() => setScopeNeedsRetry((v) => v + 1)}
                          >
                            Retry
                          </button>
                        </div>
                      )}
                      <div className="dm-playbook-grid">
                        <div className="dm-selector m-0 flex-col items-stretch">
                          <label className="w-full">
                            Buying need
                            <select
                              value={scopeNeedKey}
                              disabled={busy !== null || scopeNeedsLoading || !scopeNeeds.length}
                              onChange={(event) => {
                                setScopeNeedKey(event.target.value);
                                setScopeConfig(null);
                                setScopeConfigError(null);
                                setListId('');
                                setResult(null);
                              }}
                            >
                              {!scopeNeeds.length ? (
                                <option value="">
                                  {scopeNeedsLoading ? 'Loading needs…' : 'No buying needs available'}
                                </option>
                              ) : (
                                scopeNeeds.map((item) => (
                                  <option key={item.id} value={item.id}>
                                    {item.label}
                                  </option>
                                ))
                              )}
                            </select>
                          </label>
                          <label className="mt-3 w-full">
                            Managed play
                            <select
                              value={playCode}
                              disabled={busy !== null}
                              onChange={(event) => {
                                setPlayCode(event.target.value);
                                setScopeConfig(null);
                                setScopeConfigError(null);
                                setListId('');
                                setResult(null);
                              }}
                            >
                              <option value="*">
                                General marketing audience (all eligible plays)
                              </option>
                              {(managed || []).map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.name}
                                </option>
                              ))}
                              {playCode !== '*' && !(managed || []).some((item) => item.id === playCode) && (
                                <option value={playCode}>{playCode.replaceAll('_', ' ')}</option>
                              )}
                            </select>
                          </label>
                        </div>
                        <div className="dm-selector m-0 flex-col items-stretch">
                          <label className="w-full">
                            Marketo static list ID
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                className="pb-list-input"
                                inputMode="numeric"
                                list="pb-list-options"
                                placeholder="e.g. 1001"
                                value={listId}
                                disabled={
                                  !canEdit ||
                                  demoMode ||
                                  busy !== null ||
                                  scopeConfigLoading ||
                                  Boolean(scopeConfig?.enabled) ||
                                  Boolean(scopeConfig?.marketo_list_id)
                                }
                                onChange={(event) => {
                                  setListId(event.target.value);
                                  setResult(null);
                                }}
                              />
                              <button
                                type="button"
                                className="dm-button dm-button-secondary"
                                disabled={busy !== null}
                                onClick={loadLists}
                              >
                                <RefreshCw
                                  size={14}
                                  aria-hidden="true"
                                  className={busy === 'lists' ? 'animate-spin' : ''}
                                />
                                Refresh lists
                              </button>
                            </div>
                            <datalist id="pb-list-options">
                              {lists.map((list) => (
                                <option key={list.id} value={list.id}>
                                  {list.name}
                                </option>
                              ))}
                            </datalist>
                          </label>
                          <p className="dm-footnote mt-2">
                            {scopeConfigLoading
                              ? 'Checking existing mapping for this scope…'
                              : scopeConfig?.marketo_list_id
                                ? `Saved mapping: List #${scopeConfig.marketo_list_id} · ${scopeConfig.enabled ? 'Automatic delivery enabled' : 'Paused'}`
                                : 'No list mapped for this buying need and play yet. Saving creates a paused mapping only.'}
                          </p>
                        </div>
                      </div>

                      {scopeConfigError && (
                        <div className="dm-notice dm-notice-warning" role="alert">
                          {scopeConfigError}{' '}
                          <button
                            type="button"
                            className="dm-button dm-button-secondary"
                            onClick={() => setConfigRevision((v) => v + 1)}
                          >
                            Retry
                          </button>
                        </div>
                      )}

                      {scopeConfig?.enabled ? (
                        <div className="dm-notice dm-notice-warning" role="status">
                          A live mapping (<strong>List #{scopeConfig.marketo_list_id}</strong>) is
                          already active for this buying need and play. Saving here is disabled to
                          avoid overwriting live delivery.
                        </div>
                      ) : scopeConfig?.marketo_list_id ? (
                        <div className="dm-notice" role="status">
                          A paused mapping (<strong>List #{scopeConfig.marketo_list_id}</strong>) is
                          saved for this buying need and play. Delivery stays paused until enabled
                          from an account preview.
                        </div>
                      ) : demoMode ? (
                        <div className="dm-notice" role="status">
                          Saving paused mappings is disabled in read-only sample mode.
                        </div>
                      ) : !canEdit ? (
                        <div className="dm-notice" role="status">
                          Only workspace owners can save Marketo static-list mappings.
                        </div>
                      ) : null}

                      <div className="pb-step-actions">
                        <p className="dm-footnote m-0">
                          Ready for future accounts. Saving stores a <strong>paused</strong> list
                          mapping and never enables or triggers delivery.
                        </p>
                        <div className="pb-mapping-buttons">
                          {(canEdit || demoMode) && (
                            <button
                              type="button"
                              className="dm-button dm-button-secondary"
                              onClick={() => setIsStrategyDraftOpen(true)}
                            >
                              Draft nurture strategy
                            </button>
                          )}
                          <button
                            type="button"
                            className="dm-button dm-button-primary"
                            onClick={savePausedMapping}
                            disabled={
                              !canEdit ||
                              demoMode ||
                              !scopeNeedKey ||
                              !validListId ||
                              busy !== null ||
                              scopeConfigLoading ||
                              Boolean(scopeConfig?.enabled) ||
                              Boolean(scopeConfig?.marketo_list_id)
                            }
                          >
                            {busy === 'config' ? 'Saving…' : 'Save paused mapping'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pb-step-preimport">
                      <p role="status">Loading playbook mapping and account evidence…</p>
                    </div>
                  )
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
              <h2 id="dm-rule-title">Build a campaign playbook</h2>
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
            {demoMode ? 'Preview a strategy with sample data. Saving and delivery are off.' : 'You can save before accounts arrive. This rule starts paused.'}
          </p>
          <PlanSteps step={0}/>
          <form onSubmit={handleCreateCustom} className="dm-rule-form">
            {customError && (
              <p role="alert" className="dm-notice dm-notice-warning">
                {customError}
              </p>
            )}
            <label>
              Strategy name
              <input
                required
                autoFocus
                maxLength={200}
                placeholder="e.g. Webinar follow-up"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
              />
            </label>
            <div className="ar-wrap">
              <AudienceReview code="" selected={formChannels} saved={[]} edit={false} disabled={isSavingCustom}
                change={setFormChannels} connect={buildConnectionsUrl}/>
            </div>
            <div className="dm-rule-columns">
              <label>
                Route matching accounts to
                <select value={formLane} onChange={(e) => setFormLane(e.target.value)}>
                  <option value="SALES_LANE">Sales follow-up</option>
                  <option value="MARKETING_LANE">Marketing nurture</option>
                  <option value="HOLD">Hold</option>
                </select>
              </label>
              <label>
                Respond within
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
            <details className="pb-notes"><summary>Purpose and follow-up notes</summary>
            <label>
              Purpose
              <textarea
                rows={2}
                placeholder="When should this playbook apply?"
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
              />
            </label>
            <label>
              Follow-up note (optional)
              <input
                placeholder="e.g. Ask the account owner to review recent activity"
                value={formAction}
                onChange={(e) => setFormAction(e.target.value)}
              />
              <small>Record the follow-up you want the team to take.</small>
            </label>
            </details>
            <fieldset>
              <legend>
                Entry criteria
              </legend>
              <p className="dm-muted">
                Accounts need a current score, a matching route and verified buying group coverage.
              </p>
              <div className="dm-rule-columns">
                <label>
                  Stage progression probability
                  <select
                    value={formNoulOperator}
                    onChange={(e) => setFormNoulOperator(e.target.value)}
                  >
                    <option value=">=">At least</option>
                    <option value="<=">At most</option>
                  </select>
                </label>
              <label>
                Threshold <strong>{Math.round(formNoulThreshold * 100)}%</strong>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={formNoulThreshold}
                  onChange={(e) => setFormNoulThreshold(Number(e.target.value))}
                />
              </label>
              </div>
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
            {!demoMode && <div className="dm-match-preview" aria-live="polite">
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
            </div>}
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
                disabled={(!demoMode&&!canEdit)||isSavingCustom||!formName.trim()||(demoMode&&!formChannels.length)}
              >
                {isSavingCustom ? 'Saving…' : demoMode?'Next · Creative':formChannels.length?'Save paused rule & continue':'Save audience only'}
              </button>
            </div>
          </form>
        </dialog>
      )}

      {isSkillsOpen && (
        <dialog
          ref={skillsDialogRef}
          className="sd-dialog skill-browser"
          aria-labelledby="pb-skills-dialog-title"
          aria-describedby="pb-skills-dialog-subtitle"
          onCancel={(event) => {
            event.preventDefault();
            closeSkills();
          }}
          onClick={(event) => {
            if (event.target === skillsDialogRef.current) closeSkills();
          }}
        >
          <div className="sd-dialog-shell">
            <div className="sd-dialog-header">
              <div>
                <h2 id="pb-skills-dialog-title">Drafting skills</h2>
                <p id="pb-skills-dialog-subtitle">
                  Choose instructions for Marketo nurture drafts. Skills inherit approved tools and cannot start delivery.
                </p>
              </div>
              <button
                type="button"
                className="dm-button dm-button-secondary sd-close-btn"
                aria-label="Close playbook authoring skills"
                onClick={() => closeSkills()}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="sd-dialog-body">
              {demoMode && (
                <div className="dm-notice" role="status">
                  <span>Try a sample skill in a local draft. Changes cannot be saved.</span>
                </div>
              )}

              {!demoMode && !canEditSkills && !skillsLoading && (
                <div className="dm-notice" role="status">
                  Only workspace owners can create, edit, or publish authoring skills.
                </div>
              )}

              {skillsError && (
                <div className="dm-notice dm-notice-warning" role="alert">
                  {skillsError}{' '}
                  <button
                    type="button"
                    className="dm-button dm-button-secondary"
                    onClick={() => {if(allowSkillChange())setSkillsRetry((v) => v + 1)}}
                  >
                    Retry
                  </button>
                </div>
              )}

              {skillFeedback && (
                <div
                  className={
                    skillFeedback.kind === 'err' ? 'dm-notice dm-notice-warning' : 'dm-notice'
                  }
                  role={skillFeedback.kind === 'err' ? 'alert' : 'status'}
                >
                  {skillFeedback.text}
                </div>
              )}

              <section className="sd-section skill-index" aria-label="Saved playbook-authoring skills">
                <div className="sd-section-head">
                  <h3>Library{!skillsLoading && !skillsError && ' · '+authoringSkills.length}</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="dm-button dm-button-secondary"
                      disabled={skillsLoading||skillSaving||skillPublishing}
                      onClick={() => {if(allowSkillChange())setSkillsRetry((v) => v + 1)}}
                    >
                      <RefreshCw
                        size={14}
                        aria-hidden="true"
                        className={skillsLoading ? 'animate-spin' : ''}
                      />
                      Refresh
                    </button>
                    {canEditSkills && (
                      <button
                        type="button"
                        className="dm-button dm-button-secondary"
                        disabled={skillsLoading || skillSaving || skillPublishing}
                        onClick={() => {if(allowSkillChange())loadSkillIntoEditor(null)}}
                      >
                        <Plus size={14} aria-hidden="true" /> New skill
                      </button>
                    )}
                  </div>
                </div>

                {skillsLoading && !authoringSkills.length ? (
                  <p className="sd-section-sub" role="status">
                    Loading skills…
                  </p>
                ) : authoringSkills.length === 0 ? (
                  <p className="sd-section-sub">
                    No drafting skills yet.{' '}
                    {canEditSkills ? 'Start with an example or write your own instructions.' : ''}
                  </p>
                ) : (
                  <div className="skill-list" role="group" aria-label="Select a skill">
                    <input type="search" aria-label="Search skills" placeholder="Search skills…" value={skillSearch} onChange={e=>searchSkills(e.target.value)}/>
                    {!filteredSkills.length && <p role="status">No skills match this search.</p>}
                    {filteredSkills.map((skill) => {
                      const active = selectedSkillId === skill.id;
                      return (
                        <button
                          key={skill.id}
                          type="button"
                          aria-pressed={active}
                          className="skill-row"
                          disabled={skillSaving||skillPublishing||skillsLoading} onClick={() => {if(!active&&allowSkillChange())loadSkillIntoEditor(skill)}}
                        >
                          <span>{skill.name}</span>
                          <span className="text-xs opacity-80">
                            {skill.status === 'published' ? 'Published' : 'Draft'} · v{skill.revision}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {canEditSkills && !skillsLoading && <div className="skill-starters">
                  <h4>Start from an example</h4>
                  {skillStarters.map(item=><button type="button" key={item.name} disabled={skillPublishing||skillSaving}
                    onClick={()=>{
                      if(!allowSkillChange())return;
                      loadSkillIntoEditor(null);
                      setSkillName(item.name);setSkillDescription(item.description);setSkillInstructions(item.instructions);
                      requestAnimationFrame(()=>skillsDialogRef.current?.querySelector<HTMLInputElement>('#pb-skill-name')?.focus());
                    }}>
                    <span>{item.name} <ArrowRight size={14}/></span><small>{item.description}</small>
                  </button>)}
                </div>}
              </section>

              {skillsLoading ? <div role="status" className="pb-empty">Loading instructions…</div> :
              isPublishedSkill || !canEditSkills ? (
                <article className="skill-detail">
                  {selectedSkill ? <>
                    <small>{isPublishedSkill?'Published':'Draft'} · Version {selectedSkill.revision}</small>
                    <h3>{selectedSkill.name}</h3>
                    <p>{selectedSkill.description}</p>
                    <h4>Instructions</h4>
                    <p className="skill-copy">{selectedSkill.instructions}</p>
                    {toolPermissions}
                    <h4>Scope</h4>
                    <p>Guides the draft. Audience rules, connected destinations and delivery permissions are checked separately.</p>
                  </> : <p>Select a skill to read its instructions.</p>}
                </article>
              ) : <section className="sd-section skill-detail" aria-labelledby="pb-skill-editor-heading">
                <div className="sd-section-head">
                  <h3 id="pb-skill-editor-heading">
                    {selectedSkill ? 'Edit draft · '+selectedSkill.name : 'New drafting skill'}
                  </h3>
                  <span className="sd-char-count">
                    {skillInstructions.length} / 4000
                  </span>
                </div>

                <label className="sd-field" htmlFor="pb-skill-name">
                  Skill name
                  <input
                    id="pb-skill-name"
                    type="text"
                    maxLength={120}
                    placeholder="e.g. Executive event follow-up rubric"
                    value={skillName}
                    disabled={!canEditSkills || isPublishedSkill || skillSaving || skillPublishing}
                    onChange={(event) => {
                      setSkillName(event.target.value);
                      setSkillReviewConfirmed(false);
                      setSkillFeedback(null);
                    }}
                  />
                </label>

                <label className="sd-field" htmlFor="pb-skill-desc">
                  Description (optional)
                  <input
                    id="pb-skill-desc"
                    type="text"
                    maxLength={240}
                    placeholder="Short summary of when to use this skill"
                    value={skillDescription}
                    disabled={!canEditSkills || isPublishedSkill || skillSaving || skillPublishing}
                    onChange={(event) => {
                      setSkillDescription(event.target.value);
                      setSkillReviewConfirmed(false);
                      setSkillFeedback(null);
                    }}
                  />
                </label>

                <label className="sd-field" htmlFor="pb-skill-instructions">
                  Instructions (1–4000 characters)
                  <textarea
                    id="pb-skill-instructions"
                    rows={6}
                    maxLength={4000}
                    placeholder="Describe tone, scoring priorities, guardrails, and review criteria for playbook authoring…"
                    value={skillInstructions}
                    disabled={!canEditSkills || isPublishedSkill || skillSaving || skillPublishing}
                    onChange={(event) => {
                      setSkillInstructions(event.target.value.slice(0, 4000));
                      setSkillReviewConfirmed(false);
                      setSkillFeedback(null);
                    }}
                  />
                </label>

                <div>{toolPermissions}</div>
                {selectedSkill && selectedSkill.status === 'draft' && canEditSkills && (
                  <label className="flex items-start gap-2 text-sm text-[#334155]">
                    <input
                      type="checkbox"
                      checked={skillReviewConfirmed}
                      disabled={hasUnsavedSkillChanges || skillSaving || skillPublishing}
                      onChange={(event) => setSkillReviewConfirmed(event.target.checked)}
                    />
                    <span>
                      I have reviewed these instructions and understand published skills cannot be
                      edited.
                      {hasUnsavedSkillChanges ? ' Save your changes first.' : ''}
                    </span>
                  </label>
                )}
              </section>}
            </div>

            <div className="sd-dialog-footer">
              <p className="sd-footer-note">
                {hasUnsavedSkillChanges ? 'Unsaved changes' : isPublishedSkill ? 'Published versions are read-only.' : 'Publish a reviewed version to use it in drafts.'}
              </p>
              <div className="sd-actions-row">
                <button
                  type="button"
                  className="dm-button dm-button-secondary"
                  onClick={() => closeSkills()}
                >
                  Close
                </button>
                {isPublishedSkill && selectedSkill && !skillsLoading && !skillsError && <>
                  {(canEdit||demoMode) && <button className="dm-button" onClick={()=>showSkillRuns(selectedSkill.id)}>View runs</button>}
                  {canEditSkills && <button className="dm-button" onClick={()=>{
                    setSelectedSkillId(null);setSkillName((selectedSkill.name.slice(0,113)+' (copy)'));
                    setSkillReviewConfirmed(false);setSkillFeedback(null);
                  }}>Duplicate as draft</button>}
                  {(canEdit||demoMode) && <button className="dm-button dm-button-primary" onClick={()=>{
                    setIsSkillsOpen(false);planAds({skill:selectedSkill.id});
                  }}>Use for ads</button>}
                  {(canEdit||demoMode) && <button className="dm-button" onClick={()=>{
                    requestSkill({id:selectedSkill.id});setIsSkillsOpen(false);setIsStrategyDraftOpen(true);
                  }}>Use for nurture <ArrowRight size={14}/></button>}
                </>}
                {!isPublishedSkill && canEditSkills && !skillsLoading && (
                  <button
                    type="button"
                    className="dm-button dm-button-secondary"
                    disabled={
                      !canEditSkills ||
                      !trimmedSkillName ||
                      !skillInstructionsValid ||
                      skillSaving ||
                      skillPublishing
                    }
                    onClick={() => void handleSaveSkill()}
                  >
                    {skillSaving
                      ? 'Saving…'
                      : selectedSkill
                        ? 'Update draft'
                        : 'Save draft'}
                  </button>
                )}
                {canEditSkills && !skillsLoading && selectedSkill && selectedSkill.status === 'draft' && (
                  <button
                    type="button"
                    className="dm-button dm-button-primary"
                    disabled={
                      !canEditSkills ||
                      !skillReviewConfirmed ||
                      hasUnsavedSkillChanges ||
                      skillSaving ||
                      skillPublishing
                    }
                    onClick={() => void handlePublishSkill()}
                  >
                    {skillPublishing ? 'Publishing…' : 'Publish skill'}
                  </button>
                )}
              </div>
            </div>
          </div>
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
