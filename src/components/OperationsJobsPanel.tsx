import { onCaseFocus } from '../services/caseFocus';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileCheck2,
  GitBranch,
  KeyRound,
  ListChecks,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { ActiveNavTab } from '../types';
import { workspaceFetch } from '../demo/demoFetch';
import { OperationsInstructions, type InstructionProfile } from './OperationsInstructions';
import {
  OperationsAgentBoard,
  extractRecordedSubagents,
  type RecordedSubagent,
  type WorkflowSkillScope,
  type WorkspaceSkill,
} from './OperationsAgentBoard';
import {
  formatActorLabel,
  type JobDetailPayload,
  type StepActor,
} from './OperationsWorkflowVisualization';
import './operations-desk.css';

type Fact = {
  field: string;
  value: string;
  source_url: string;
  quote: string;
  evidence_sequence: number;
};

type Report = {
  facts?: Fact[];
  summary: string;
  proposal: string;
  outcome: string;
  evidence_sequences: number[];
  subagents?: RecordedSubagent[];
};

type Job = {
  id: string;
  workflow: string;
  target: string;
  status: string;
  trigger?: 'manual' | 'automatic' | string | null;
  created_at?: string | null;
  updated_at: string;
  completed_at?: string | null;
  last_error?: string;
  skill_id?: string | null;
  skill_name?: string | null;
  skill_revision?: number | null;
  result?: {
    report?: Report;
    usage?: { model_calls?: number; total_tokens?: number };
    provider_receipt?: { status?: string; confirmed_at?: string | null; summary?: string } | null;
    subagents?: RecordedSubagent[];
  };
};

type Step = {
  sequence: number;
  tool: string;
  status: string;
  actor?: StepActor;
  created_at?: string | null;
  completed_at?: string | null;
  updated_at?: string | null;
  timestamp?: string | null;
  result: Record<string, unknown>;
};

type OperationsState = {
  api_enabled?: boolean;
  instructions: Record<string, InstructionProfile>;
  research_configured: boolean;
  enabled: boolean;
  configured: boolean;
  strategy_model_configured?: boolean;
  installed: boolean;
  worker_healthy: boolean;
  state: string;
  workflows: string[];
  automatic_workflows: string[];
  workflow_skills?: Record<string, WorkflowSkillScope>;
  targets: Record<string, Array<{ id: string; label: string }>>;
  jobs: Job[];
  policy: { enabled: boolean; workflows: string[]; revision: number };
};

type DeskTab = 'inbox' | 'board' | 'triggers' | 'instructions';
type StatusFilter = 'all' | 'draft' | 'active' | 'paused' | 'completed' | 'review' | 'failed';

const INITIAL_VISIBLE_RUNS = 12;

const WORKFLOW_NAMES: Record<string, string> = {
  'playbook-authoring': 'Playbook strategy',
  'connector-review': 'MCP connection review',
  'sync-investigation': 'Investigate a failed delivery',
  'customer-onboarding': 'Review imported data',
  'company-enrichment': 'Research company evidence',
  'configuration-analysis': 'Analyze scoring configuration',
  'people-enrichment': 'Research public professional roles',
};

const STEP_NAMES: Record<string, string> = {
  dm_operation_context: 'Job evidence',
  dm_connector_inspect: 'Connection inspection',
  dm_analyze_data: 'Registered analysis',
  dm_extract_sources: 'Source extraction',
  dm_research_people: 'Professional role evidence',
  dm_research_company: 'Company source evidence',
  dm_configuration_preview: 'Configuration preview',
  dm_operation_submit: 'Validated report',
};

const SKILLS = [
  {
    id: 'sync-investigation',
    title: 'Delivery investigation',
    text: 'Find delivery blockers and prepare a repair proposal.',
    icon: Wrench,
    steps: ['Read context', 'Inspect evidence', 'Analyze issues', 'Report findings'],
  },
  {
    id: 'connector-review',
    title: 'MCP connection review',
    text: 'Inspect approved read tools and investigate connected data.',
    icon: Wrench,
    steps: ['Read context', 'Inspect tools', 'Review evidence', 'Report findings'],
  },
  {
    id: 'customer-onboarding',
    title: 'Data onboarding',
    text: 'Check imported data quality and scoring readiness.',
    icon: FileCheck2,
    steps: ['Read context', 'Inspect imports', 'Check readiness', 'Report findings'],
  },
  {
    id: 'company-enrichment',
    title: 'Company research',
    text: 'Search, extract, and cite public company evidence.',
    icon: Search,
    steps: ['Read context', 'Search sources', 'Extract evidence', 'Propose facts'],
  },
  {
    id: 'configuration-analysis',
    title: 'Scoring analysis',
    text: 'Analyze score distribution and preview configuration changes.',
    icon: SlidersHorizontal,
    steps: ['Read context', 'Analyze scores', 'Preview draft', 'Report findings'],
  },
  {
    id: 'people-enrichment',
    title: 'Professional roles',
    text: 'Research public names and job titles for review.',
    icon: Users,
    steps: ['Read context', 'Search sources', 'Extract evidence', 'Propose facts'],
  },
] as const;

async function read<T>(path: string): Promise<T> {
  const response = await workspaceFetch(path, { credentials: 'include' });
  if (!response.ok) throw new Error('Operations Desk status could not load.');
  return response.json();
}

async function mutate<T = Record<string, unknown>>(path: string, body: unknown): Promise<T> {
  const session = await read<{ csrf_token: string }>('/v1/auth/me');
  const response = await workspaceFetch(path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrf_token },
    body: JSON.stringify(body),
  });
  let value: Record<string, unknown> = {};
  try {
    value = await response.json();
  } catch {
    value = {};
  }
  if (!response.ok) {
    const message =
      typeof value.error === 'string' && value.error
        ? value.error
        : 'Operations Desk request was rejected.';
    throw new Error(message);
  }
  return value as T;
}

function formatStamp(value?: string | null): string {
  if (!value) return 'Not recorded';
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return 'Not recorded';
  return new Date(parsed).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatStatusLabel(status?: string | null): string {
  if (!status) return 'Unknown';
  const normalized = status.toLowerCase();
  if (normalized === 'draft') return 'Draft';
  if (normalized === 'paused') return 'Paused';
  if (normalized === 'awaiting_review') return 'Awaiting review';
  if (normalized === 'succeeded' || normalized === 'completed') return 'Completed';
  if (normalized === 'failed') return 'Failed';
  if (normalized === 'blocked') return 'Held / blocked';
  if (normalized === 'cancelled' || normalized === 'canceled') return 'Cancelled';
  if (normalized === 'queued') return 'Queued';
  if (normalized === 'running') return 'Running';
  return status.replaceAll('_', ' ');
}

function statusTextTone(status?: string | null): string {
  const normalized = (status || '').toLowerCase();
  if (normalized === 'failed') return 'text-[#b91c1c]';
  if (normalized === 'paused' || normalized === 'blocked' || normalized === 'awaiting_review')
    return 'text-[#b45309]';
  if (normalized === 'succeeded' || normalized === 'completed') return 'text-[#15803d]';
  if (normalized === 'running' || normalized === 'queued') return 'text-[#4338ca]';
  return 'text-[#475569]';
}

function statusDotClass(status?: string | null): string {
  const normalized = (status || '').toLowerCase();
  if (normalized === 'failed') return 'od-dot-danger';
  if (normalized === 'paused' || normalized === 'blocked' || normalized === 'awaiting_review')
    return 'od-dot-warning';
  if (normalized === 'succeeded' || normalized === 'completed') return 'od-dot-ready';
  if (normalized === 'running' || normalized === 'queued') return 'od-dot-active';
  return 'od-dot-neutral';
}

function hasPendingProposal(job?: Job | null): boolean {
  if (!job) return false;
  const report = job.result?.report;
  return Boolean(
    job.status === 'awaiting_review' ||
      (report?.proposal && report.proposal.trim().length > 0) ||
      (report?.facts && report.facts.length > 0)
  );
}

function workflowNextTab(workflow?: string): { tab: ActiveNavTab; label: string; hash: string } {
  if (workflow === 'playbook-authoring')
    return { tab: 'SIGNALS', label: 'Open Playbooks', hash: '#playbooks' };
  if (workflow === 'customer-onboarding')
    return { tab: 'SIMULATOR', label: 'Review imports', hash: '#simulator' };
  if (workflow === 'connector-review')
    return { tab: 'CONNECTORS', label: 'Review Connections', hash: '#connections' };
  if (workflow === 'configuration-analysis')
    return { tab: 'RULES', label: 'Open Scoring Studio', hash: '#scoring' };
  if (workflow === 'sync-investigation')
    return { tab: 'SIGNALS', label: 'Open Playbooks', hash: '#playbooks' };
  return { tab: 'DECISION_OPS', label: 'Open Decision Inbox', hash: '#decisions' };
}

function formatOutcomeLabel(outcome?: string | null): string {
  if (!outcome) return '';
  const cleaned = outcome.replaceAll('_', ' ').trim();
  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function OperationsJobsPanel({
  light,
  onNavigateTab,
  decisionSettingsSlot,
}: {
  light: boolean;
  onNavigateTab?: (tab: ActiveNavTab, source?: import('../components/StrategyDraftPanel').StrategyBrief) => void;
  decisionSettingsSlot?: React.ReactNode;
}) {
  const [state, setState] = useState<OperationsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [owner, setOwner] = useState(false);
  const [boardWorkflow, setBoardWorkflow] = useState<string>(SKILLS[0].id);
  const [workflow, setWorkflow] = useState('sync-investigation');
  const [selectedSkillId, setSelectedSkillId] = useState('');
  const [target, setTarget] = useState('');
  const [targetSearch, setTargetSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [newCaseOpen, setNewCaseOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [skills, setSkills] = useState<WorkspaceSkill[]>([]);
  const [skillsCanEdit, setSkillsCanEdit] = useState(false);
  const [skillsLoaded, setSkillsLoaded] = useState(false);
  const [skillsLoading, setSkillsLoading] = useState(true);
  const [skillsUnavailable, setSkillsUnavailable] = useState(false);
  const [skillsError, setSkillsError] = useState('');

  const [tab, setTab] = useState<DeskTab>(() =>
    new URLSearchParams(location.search).get('desk') === 'board' ? 'board' : 'inbox'
  );
  useEffect(() => {
    const url = new URL(window.location.href);
    if (tab === 'board') url.searchParams.set('desk', 'board');
    else url.searchParams.delete('desk');
    if (url.href !== window.location.href) window.history.replaceState(history.state, '', url);
  }, [tab]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [workflowFilter, setWorkflowFilter] = useState<string>('all');
  const [runSearch, setRunSearch] = useState('');
  const [showAllRuns, setShowAllRuns] = useState(false);

  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [detail, setDetail] = useState<{ job: Job; steps: Step[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const [vizWorkflowId, setVizWorkflowId] = useState<string | null>(null);
  const [vizPinnedCaseId, setVizPinnedCaseId] = useState<string | null>(null);
  const [vizFocusTick, setVizFocusTick] = useState(0);

  const [requestedCase, requestCase] = useState('');
  useEffect(()=>onCaseFocus(({filter,job})=>{
    setNewCaseOpen(false);
    setSettingsOpen(false);
    setStatusFilter(filter);
    window.requestAnimationFrame(()=>{
      listTopRef.current?.closest('main')?.scrollTo({top:0});
      listTopRef.current?.querySelector('.od-list-scroll')?.scrollTo({top:0});
    });
    setWorkflowFilter('all');
    setRunSearch('');
    setShowAllRuns(Boolean(job));
    setTab('inbox');
    requestCase(job || '');
  }),[]);
  const [selectedTriggers, setSelectedTriggers] = useState<string[]>([]);
  const [draftDirty, setDraftDirty] = useState(false);

  const listTopRef = useRef<HTMLDivElement | null>(null);
  const inspectorRef = useRef<HTMLDivElement | null>(null);
  const newCaseButtonRef = useRef<HTMLButtonElement | null>(null);
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);
  const newCaseRef = useRef<HTMLElement | null>(null);
  const workflowSelectRef = useRef<HTMLSelectElement | null>(null);
  const targetSelectRef = useRef<HTMLSelectElement | null>(null);

  async function refresh() {
    const next = await read<OperationsState>('/v1/operations/status');
    setState(next);
    setUnavailable(false);
    return next;
  }

  const loadSkills = async (showSpinner = true) => {
    if (showSpinner) setSkillsLoading(true);
    try {
      const response = await workspaceFetch('/v1/operations/skills', { credentials: 'include' });
      if (!response.ok) {
        throw new Error(
          response.status === 404
            ? 'Workspace skills endpoint (/v1/operations/skills) is not available on this server.'
            : 'Workspace skills could not load.'
        );
      }
      const data = (await response.json()) as {
        skills?: WorkspaceSkill[];
        can_edit?: boolean;
      };
      setSkills(Array.isArray(data?.skills) ? data.skills : []);
      setSkillsCanEdit(Boolean(data?.can_edit));
      setSkillsLoaded(true);
      setSkillsUnavailable(false);
      setSkillsError('');
    } catch (cause) {
      setSkillsUnavailable(true);
      setSkillsError(
        cause instanceof Error ? cause.message : 'Workspace skills API is unavailable.'
      );
    } finally {
      if (showSpinner) setSkillsLoading(false);
    }
  };

  const reloadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [next, me] = await Promise.all([
        read<OperationsState>('/v1/operations/status'),
        read<{ role: string }>('/v1/auth/me'),
      ]);
      setState(next);
      setOwner(me.role === 'owner');
      setUnavailable(false);
    } catch {
      setUnavailable(true);
      setError('Operations Desk status is currently unavailable. Retry or check workspace session.');
    } finally {
      setLoading(false);
    }
    void loadSkills(true);
  };

  useEffect(() => {
    let active = true;
    const load = async (initial = false) => {
      if (initial) setLoading(true);
      try {
        const [next, me] = await Promise.all([
          read<OperationsState>('/v1/operations/status'),
          read<{ role: string }>('/v1/auth/me'),
        ]);
        if (!active) return;
        setState(next);
        setOwner(me.role === 'owner');
        setUnavailable(false);
      } catch {
        if (!active) return;
        setUnavailable(true);
        if (initial) {
          setError('Operations Desk is currently unavailable.');
        }
      } finally {
        if (active && initial) setLoading(false);
      }
    };
    void load(true);
    void loadSkills(true);
    const timer = window.setInterval(() => void load(false), 8000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Close on-demand drawers with Escape for clean keyboard support
  useEffect(() => {
    if (!newCaseOpen && !settingsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      if (newCaseOpen) {
        setNewCaseOpen(false);
        newCaseButtonRef.current?.focus();
      } else if (settingsOpen) {
        setSettingsOpen(false);
        settingsButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [newCaseOpen, settingsOpen]);

  useEffect(()=>{
    if (!requestedCase || !state) return;
    if(state.jobs.some(j=>j.id===requestedCase)){
      setSelectedJobId(requestedCase);
      requestCase('');
    } else {
      void refresh().then(next=>{
        if(next.jobs.some(j=>j.id===requestedCase)) setSelectedJobId(requestedCase);
        else setError('The requested case is outside the recent queue.');
      }).catch(()=>setError('Could not refresh cases.'));
      requestCase('');
    }
  },[requestedCase,state]);
  const policySignature = JSON.stringify(state?.policy?.workflows || []);
  useEffect(() => {
    if (!draftDirty) setSelectedTriggers(JSON.parse(policySignature));
  }, [policySignature, draftDirty]);

  const jobs = state?.jobs || [];

  // Resolve human-readable target labels from workspace targets catalog when available
  const targetLabelLookup = useMemo(() => {
    const byWorkflow = new Map<string, Map<string, string>>();
    const globalLookup = new Map<string, string>();
    const rawTargets = state?.targets || {};
    for (const [wfId, list] of Object.entries(rawTargets)) {
      const wfMap = new Map<string, string>();
      for (const item of list || []) {
        const cleanLabel = item.label.replaceAll('_', ' ').trim();
        wfMap.set(item.id, cleanLabel);
        if (!globalLookup.has(item.id)) globalLookup.set(item.id, cleanLabel);
      }
      byWorkflow.set(wfId, wfMap);
    }
    return { byWorkflow, globalLookup };
  }, [state?.targets]);

  const resolveTargetLabel = useCallback(
    (job: Pick<Job, 'workflow' | 'target' | 'result'>): string => {
      if (!job.target) return 'Target not recorded';
      const wfMatch = targetLabelLookup.byWorkflow.get(job.workflow)?.get(job.target);
      if (wfMatch) return wfMatch.replaceAll('_', ' ');
      const anyMatch = targetLabelLookup.globalLookup.get(job.target);
      if (anyMatch) return anyMatch.replaceAll('_', ' ');
      if (job.workflow === 'playbook-authoring') {
        const name = job.result?.report?.proposal?.match(/^Name: (.+)$/m)?.[1];
        if(name) return name;
      }
      return job.target.replaceAll('_', ' ');
    },
    [targetLabelLookup]
  );

  const reviewCount = jobs.filter((j) => j.status === 'awaiting_review').length;
  const attentionCount = useMemo(
    () => jobs.filter((j) => ['failed', 'blocked'].includes(j.status)).length,
    [jobs]
  );
  const activeRunCount = useMemo(
    () => jobs.filter((j) => ['queued', 'running'].includes(j.status)).length,
    [jobs]
  );

  const matchingJobs = useMemo(() => {
    const q = runSearch.trim().toLowerCase();
    return jobs.filter((job) => {
      if (workflowFilter !== 'all' && job.workflow !== workflowFilter) return false;
      if (!q) return true;
      const wfName = WORKFLOW_NAMES[job.workflow] || job.workflow;
      const humanTarget = resolveTargetLabel(job);
      const statusLabel = formatStatusLabel(job.status);
      return (
        wfName.toLowerCase().includes(q) ||
        humanTarget.toLowerCase().includes(q) ||
        job.target.toLowerCase().includes(q) ||
        statusLabel.toLowerCase().includes(q) ||
        job.status.toLowerCase().includes(q) ||
        (job.last_error || '').toLowerCase().includes(q)
      );
    });
  }, [jobs, workflowFilter, runSearch, resolveTargetLabel]);

  const grouped = useMemo(() => {
    const groups: Record<StatusFilter, Job[]> = {
      all:matchingJobs, draft:[], active:[], paused:[], completed:[], review:[], failed:[]
    };
    for (const job of matchingJobs) {
      switch(job.status) {
        case 'draft': groups.draft.push(job); break;
        case 'queued': case 'running': groups.active.push(job); break;
        case 'paused': groups.paused.push(job); break;
        case 'succeeded': case 'completed': groups.completed.push(job); break;
        case 'awaiting_review': groups.review.push(job); break;
        case 'failed': case 'blocked': groups.failed.push(job); break;
      }
    }
    return groups;
  },[matchingJobs]);
  const filteredJobs = grouped[statusFilter];
  useEffect(()=>{
    inspectorRef.current?.scrollTo({top:0});
  },[selectedJobId]);

  // Keep selection strictly inside filteredJobs at all times (even across background refreshes)
  const activeJobSummary = useMemo(() => {
    if (!filteredJobs.length) return null;
    return filteredJobs.find((j) => j.id === selectedJobId) || filteredJobs[0];
  }, [filteredJobs, selectedJobId]);

  useEffect(() => {
    const nextId = activeJobSummary?.id || '';
    if (nextId !== selectedJobId) {
      setSelectedJobId(nextId);
    }
    if (!nextId) {
      setDetail(null);
      setDetailError('');
    }
  }, [activeJobSummary?.id, selectedJobId]);

  const displayedJobs = useMemo(() => {
    if (showAllRuns) return filteredJobs;
    const sliced = filteredJobs.slice(0, INITIAL_VISIBLE_RUNS);
    if (activeJobSummary && !sliced.some((j) => j.id === activeJobSummary.id)) {
      return filteredJobs;
    }
    return sliced;
  }, [filteredJobs, showAllRuns, activeJobSummary]);

  // Fetch detailed checks & evidence whenever the active filtered job or its updated_at/status changes
  useEffect(() => {
    if (!activeJobSummary) {
      setDetail(null);
      setDetailError('');
      setDetailLoading(false);
      return;
    }
    let active = true;
    setDetailLoading(true);
    setDetailError('');
    read<{ job: Job; steps: Step[] }>(
      `/v1/operations/jobs/${encodeURIComponent(activeJobSummary.id)}`
    )
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((cause) => {
        if (active) {
          setDetail(null);
          setDetailError(
            cause instanceof Error ? cause.message : 'Run evidence could not be loaded.'
          );
        }
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeJobSummary?.id, activeJobSummary?.updated_at, activeJobSummary?.status]);

  // Only consume fetched detail when it matches the currently active filtered job (prevents stale detail)
  const matchedDetail =
    detail && activeJobSummary && detail.job.id === activeJobSummary.id ? detail : null;
  const inspectedJob = matchedDetail?.job || activeJobSummary;
  const inspectedReport = inspectedJob?.result?.report;
  const inspectedSteps = matchedDetail?.steps || [];
  const inspectedHasProposal = hasPendingProposal(inspectedJob);
  const inspectedUsage = inspectedJob?.result?.usage;
  const inspectedReceipt = inspectedJob?.result?.provider_receipt;
  const inspectedSubagents = useMemo(
    () => extractRecordedSubagents(inspectedJob),
    [inspectedJob]
  );

  const targets = state?.targets?.[workflow] || [];
  const filteredTargets = useMemo(
    () =>
      targets.filter((item) =>
        item.label.toLowerCase().includes(targetSearch.trim().toLowerCase())
      ),
    [targets, targetSearch]
  );
  const confirmedTarget = targets.some((item) => item.id === target)
    ? target
    : targets[0]?.id || '';
  const visibleTarget = filteredTargets.some((item) => item.id === confirmedTarget)
    ? confirmedTarget
    : filteredTargets[0]?.id || '';

  const ready = state?.state === 'running';
  const paused = state?.state === 'paused';
  const needsResearch = ['company-enrichment', 'people-enrichment'].includes(workflow);
  const activeSkill = SKILLS.find((item) => item.id === workflow) || SKILLS[0];

  const matchingPublishedSkills = useMemo(
    () => skills.filter((item) => item.status === 'published' && item.workflow === workflow),
    [skills, workflow]
  );
  const validSelectedSkillId = matchingPublishedSkills.some((item) => item.id === selectedSkillId)
    ? selectedSkillId
    : '';
  const canEditSkills = skillsLoaded ? skillsCanEdit : owner;

  async function act<T>(fn: () => Promise<T>, successNote?: string): Promise<T | undefined> {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const value = await fn();
      await refresh();
      if (successNote) setNotice(successNote);
      return value;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Operations Desk request failed.');
      return undefined;
    } finally {
      setBusy(false);
    }
  }

  const upsertSkill = (nextSkill: WorkspaceSkill) => {
    setSkills((prev) => {
      const exists = prev.some((item) => item.id === nextSkill.id);
      if (!exists) return [nextSkill, ...prev];
      return prev.map((item) => (item.id === nextSkill.id ? nextSkill : item));
    });
  };

  const handleSaveSkill = async (payload: {
    action: 'save';
    workflow: string;
    name: string;
    description: string;
    instructions: string;
    id?: string;
    revision?: number;
  }): Promise<WorkspaceSkill> => {
    const res = (await mutate('/v1/operations/skills', payload)) as { skill?: WorkspaceSkill };
    if (!res?.skill) {
      throw new Error('Workspace skill save response did not include a skill record.');
    }
    upsertSkill(res.skill);
    void loadSkills(false);
    return res.skill;
  };

  const handlePublishSkill = async (payload: {
    action: 'publish';
    id: string;
    revision: number;
  }): Promise<WorkspaceSkill> => {
    const res = (await mutate('/v1/operations/skills', payload)) as { skill?: WorkspaceSkill };
    if (!res?.skill) {
      throw new Error('Workspace skill publish response did not include a skill record.');
    }
    upsertSkill(res.skill);
    void loadSkills(false);
    return res.skill;
  };

  const openNewCaseDrawer = (workflowId?: string, skillId?: string) => {
    // Avoid opening a delivery investigation when no failed jobs exist.
    if (!workflowId && !targets.length && state) {
      workflowId = ['configuration-analysis', 'connector-review', 'customer-onboarding', 'sync-investigation']
        .find(id => state.targets[id]?.length);
    }
    if (workflowId) {
      setWorkflow(workflowId);
      setSelectedSkillId(skillId || '');
      setTarget('');
      setTargetSearch('');
    }
    setSettingsOpen(false);
    setNewCaseOpen(true);
    window.setTimeout(() => {
      newCaseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      if (workflowId && targetSelectRef.current && !targetSelectRef.current.disabled) {
        targetSelectRef.current.focus();
      } else {
        workflowSelectRef.current?.focus();
      }
    }, 60);
  };

  const handleSelectWorkflowForNewCase = (workflowId: string, skillId?: string) => {
    openNewCaseDrawer(workflowId, skillId);
  };

  const handleInspectJobInInbox = (jobId: string) => {
    setSelectedJobId(jobId);
    setStatusFilter('all');
    setWorkflowFilter('all');
    setRunSearch('');
    setTab('inbox');
    window.setTimeout(() => {
      inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleFilterInboxByWorkflow = (workflowId: string) => {
    setWorkflowFilter(workflowId);
    setStatusFilter('all');
    setRunSearch('');
    setTab('inbox');
  };

  const handleRunWorkflow = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready || !owner || busy || !visibleTarget || (needsResearch && !state?.research_configured))
      return;
    const payload: Record<string, unknown> = {
      workflow,
      target: visibleTarget,
      request_key: crypto.randomUUID(),
    };
    if (validSelectedSkillId) payload.skill_id = validSelectedSkillId;

    const targetLabel =
      targets.find((t) => t.id === visibleTarget)?.label.replaceAll('_', ' ') || visibleTarget;
    const created = (await act(
      () => mutate('/v1/operations/jobs', payload),
      `Started case: ${WORKFLOW_NAMES[workflow] || workflow} for ${targetLabel}.`
    )) as { job?: { id?: string }; id?: string } | undefined;
    const createdId = created?.job?.id || created?.id;
    if (createdId) setSelectedJobId(createdId);
    if (created) {
      if (statusFilter !== 'all' && statusFilter !== 'active') setStatusFilter('all');
      if (workflowFilter !== 'all' && workflowFilter !== workflow) setWorkflowFilter('all');
      setNewCaseOpen(false);
      setTab('inbox');
    }
  };

  const handleSaveDraft = async () => {
    if (!owner || busy || !visibleTarget) return;
    const payload: Record<string, unknown> = {
      workflow,
      target: visibleTarget,
      request_key: crypto.randomUUID(),
      draft: true,
    };
    if (validSelectedSkillId) payload.skill_id = validSelectedSkillId;

    const targetLabel =
      targets.find((t) => t.id === visibleTarget)?.label.replaceAll('_', ' ') || visibleTarget;
    const created = (await act(
      () => mutate('/v1/operations/jobs', payload),
      `Saved draft case: ${WORKFLOW_NAMES[workflow] || workflow} for ${targetLabel} (no model calls).`
    )) as { job?: { id?: string }; id?: string } | undefined;
    const createdId = created?.job?.id || created?.id;
    if (createdId) setSelectedJobId(createdId);
    if (created) {
      if (statusFilter !== 'all' && statusFilter !== 'draft') setStatusFilter('all');
      if (workflowFilter !== 'all' && workflowFilter !== workflow) setWorkflowFilter('all');
      setNewCaseOpen(false);
      setTab('inbox');
    }
  };

  const handleStartDraftCase = async (job: Job) => {
    const draftNeedsResearch = ['company-enrichment', 'people-enrichment'].includes(job.workflow);
    if (!ready || !owner || busy || (draftNeedsResearch && !state?.research_configured)) return;
    const started = (await act(
      () =>
        mutate('/v1/operations/jobs', {
          action: 'start',
          case_id: job.id,
        }),
      `Started case: ${WORKFLOW_NAMES[job.workflow] || job.workflow} for ${resolveTargetLabel(job)}.`
    )) as { job?: { id?: string }; id?: string } | undefined;
    if (started) {
      const nextId = started?.job?.id || started?.id || job.id;
      setSelectedJobId(nextId);
      if (statusFilter === 'draft') setStatusFilter('all');
    }
  };

  const handleSelectRun = (job: Job) => {
    setSelectedJobId(job.id);
    if (window.innerWidth < 1024) {
      window.setTimeout(() => {
        inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    }
  };

  const handleListKeyDown = (event: React.KeyboardEvent, currentIndex: number) => {
    if (!displayedJobs.length) return;
    let nextIndex = -1;
    if (event.key === 'ArrowDown') {
      nextIndex = Math.min(displayedJobs.length - 1, currentIndex + 1);
    } else if (event.key === 'ArrowUp') {
      nextIndex = Math.max(0, currentIndex - 1);
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = displayedJobs.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const nextJob = displayedJobs[nextIndex];
    if (nextJob) {
      setSelectedJobId(nextJob.id);
      document.getElementById(`ops-case-row-${nextJob.id}`)?.focus();
    }
  };

  const handleOpenCaseVisualization = (job: Job) => {
    setVizWorkflowId(job.workflow);
    setVizPinnedCaseId(job.id);
    setVizFocusTick((t) => t + 1);
    setTab('board');
  };

  const openAgentSettings = (focusDecision = false) => {
    setNewCaseOpen(false);
    setSettingsOpen(true);
    if (focusDecision) {
      window.setTimeout(() => {
        const el = document.getElementById('decision-service-settings');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          el.querySelector<HTMLElement>('button[role="switch"]')?.focus();
        }
      }, 60);
    }
  };

  const navigateSettings = (targetTab: ActiveNavTab, hash: string) => {
    if (onNavigateTab) {
      onNavigateTab(targetTab);
    } else {
      window.location.hash = hash;
    }
  };

  const tabs: Array<{ id: DeskTab; label: string; count?: number }> = [
    { id: 'inbox', label: 'Inbox', count: jobs.length },
    { id: 'board', label: 'Agent board', count: SKILLS.length },
    { id: 'triggers', label: 'Triggers' },
    { id: 'instructions', label: 'Instructions' },
  ];

  const decisionServiceOn: boolean | null = !state
    ? null
    : state.api_enabled !== undefined
      ? state.api_enabled
      : state.state === 'running'
        ? true
        : state.state === 'paused'
          ? false
          : null;

  const readinessChecks = useMemo(() => {
    if (!state) return [];
    const workerReady = Boolean(state.enabled && state.worker_healthy);
    const workerLabel = workerReady
      ? 'Online'
      : !state.enabled
        ? 'Worker off'
        : 'Worker offline';

    return [
      {
        id: 'decision-service',
        label: 'Decision service',
        ready: decisionServiceOn === true,
        unknown: decisionServiceOn === null,
        status:
          decisionServiceOn === true
            ? 'Enabled'
            : decisionServiceOn === false
              ? 'Decision service off'
              : 'Status unknown',
        detail:
          decisionServiceOn === false
            ? 'Manual runs also require the decision service enabled.'
            : decisionServiceOn === true
              ? 'Automatic and manual runs are permitted.'
              : 'Service status was not reported by the backend.',
      },
      {
        id: 'operations-model',
        label: 'Operations model',
        ready: Boolean(state.configured),
        unknown: false,
        status: state.configured ? 'Configured' : 'Needs setup',
        detail: state.configured
          ? 'Server-side operations model configuration is present.'
          : 'An administrator must configure the operations model on the server.',
      },
      {
        id: 'operations-runtime',
        label: 'Operations runtime',
        ready: Boolean(state.installed),
        unknown: false,
        status: state.installed ? 'Available' : 'Unavailable',
        detail: state.installed
          ? 'Predefined workflow runtime is installed.'
          : 'The operations execution runtime is not available on this host.',
      },
      {
        id: 'operations-worker',
        label: 'Operations worker',
        ready: workerReady,
        unknown: false,
        status: workerLabel,
        detail: workerReady
          ? 'Worker heartbeat is healthy.'
          : !state.enabled
            ? 'The background operations worker is turned off.'
            : 'The operations worker is offline or not reporting healthy.',
      },
    ];
  }, [state, decisionServiceOn]);

  const hasTechnicalDetails = Boolean(
    inspectedJob &&
      (inspectedJob.id ||
        inspectedJob.workflow ||
        inspectedJob.target ||
        inspectedUsage?.model_calls != null ||
        inspectedUsage?.total_tokens != null ||
        (inspectedReport?.evidence_sequences && inspectedReport.evidence_sequences.length > 0))
  );

  const deskStatusLabel =
    loading && !state
      ? 'Checking…'
      : unavailable && !state
        ? 'Unavailable'
        : ready
          ? 'Ready'
          : paused
            ? 'Runs paused'
            : 'Setup required';

  const deskStatusDot =
    loading && !state
      ? 'od-dot-neutral'
      : unavailable && !state
        ? 'od-dot-danger'
        : ready
          ? 'od-dot-ready'
          : 'od-dot-warning';

  const deskStatusTone =
    loading && !state
      ? 'od-tone-muted'
      : unavailable && !state
        ? 'od-tone-danger'
        : ready
          ? 'od-tone-ready'
          : 'od-tone-warning';

  const nextHandoff = workflowNextTab(inspectedJob?.workflow);
  const handoff = async () => {
    if (!inspectedJob || busy) return;
    if (!onNavigateTab) return navigateSettings(nextHandoff.tab,nextHandoff.hash);
    if (inspectedJob.workflow !== 'playbook-authoring' || !owner || inspectedJob.status !== 'awaiting_review') {
      onNavigateTab(nextHandoff.tab);
      return;
    }
    const id = inspectedJob.id;
    setBusy(true);
    setError('');
    try {
      const {resumeStrategyCase} = await import('./StrategyDraftPanel');
      const source = await resumeStrategyCase(id);
      if (currentId.current === id) onNavigateTab('SIGNALS',source);
    } catch(error) {
      if (currentId.current === id) setError(error instanceof Error ? error.message : 'Unable to load this strategy.');
    } finally {setBusy(false)}
  };
  const currentId = useRef<string | undefined>(undefined);
  useEffect(() => {
    currentId.current = inspectedJob?.id;
    return () => {currentId.current = undefined};
  },[inspectedJob?.id]);
  const hasActiveFilters = statusFilter !== 'all' || workflowFilter !== 'all' || Boolean(runSearch);

  const inspectedTargetLabel = inspectedJob ? resolveTargetLabel(inspectedJob) : '';

  const draftBlockReasons = useMemo(() => {
    if (!inspectedJob || inspectedJob.status !== 'draft') return [];
    const draftNeedsResearch = ['company-enrichment', 'people-enrichment'].includes(
      inspectedJob.workflow
    );
    const reasons: string[] = [];
    if (!owner) {
      reasons.push('Workspace owner permission is required to start a case.');
    }
    if (!state) {
      reasons.push('Operations Desk readiness status is unavailable.');
    } else {
      if (paused || decisionServiceOn === false) {
        reasons.push(
          'Runs paused — decision service is off (manual runs also require the decision service enabled).'
        );
      }
      if (!state.configured) {
        reasons.push('Operations model is unconfigured.');
      }
      if (!state.installed) {
        reasons.push('Operations runtime is unavailable.');
      }
      if (!state.enabled) {
        reasons.push('Operations worker is off.');
      } else if (!state.worker_healthy) {
        reasons.push('Operations worker is offline.');
      }
      if (draftNeedsResearch && !state.research_configured) {
        reasons.push('Public research connection is not configured in Connections.');
      }
      if (!ready && reasons.length === 0) {
        reasons.push('Run readiness checks have not passed yet.');
      }
    }
    return reasons;
  }, [inspectedJob, owner, state, paused, decisionServiceOn, ready]);

  const statusFilterItems: Array<{
    id: StatusFilter;
    label: string;
    count: number;
    dot?: string;
  }> = [
    { id: 'all', label: 'All', count: grouped.all.length },
    { id: 'draft', label: 'Draft', count: grouped.draft.length, dot: 'od-dot-neutral' },
    { id: 'active', label: 'Active', count: grouped.active.length, dot: 'od-dot-active' },
    { id: 'paused', label: 'Paused', count: grouped.paused.length, dot: 'od-dot-warning' },
    { id: 'completed', label: 'Completed', count: grouped.completed.length, dot: 'od-dot-ready' },
    { id: 'review', label: 'Awaiting review', count: grouped.review.length, dot: 'od-dot-warning' },
    { id: 'failed', label: 'Failed', count: grouped.failed.length, dot: 'od-dot-danger' },
  ];

  return (
    <div className="od-desk" aria-label="Operations Desk workbench">
      <div className="od-shell">
        {/* Compact Linear-style Operations Desk Header */}
        <header className="od-header">
          <div className="od-header-left">
            <h1 className="od-title">Operations desk</h1>
            <span className="od-header-divider" aria-hidden="true" />
            <button
              type="button"
              className="od-readiness-trigger"
              onClick={() => {
                setNewCaseOpen(false);
                setSettingsOpen((v) => !v);
              }}
              aria-expanded={settingsOpen}
              aria-controls="ops-desk-agent-settings"
              title="Inspect readiness checks, automatic decisions, and workspace links"
            >
              <span className={`od-dot ${deskStatusDot}`} aria-hidden="true" />
              <span className={deskStatusTone}>{deskStatusLabel}</span>
            </button>
          </div>

          <div className="od-header-actions">
            <button
              ref={settingsButtonRef}
              type="button"
              className={`od-btn ${settingsOpen ? 'od-btn-active' : ''}`}
              aria-expanded={settingsOpen}
              aria-controls="ops-desk-agent-settings"
              onClick={() => {
                setNewCaseOpen(false);
                setSettingsOpen((v) => !v);
              }}
            >
              <Settings2 size={14} aria-hidden="true" />
              <span>Agent settings</span>
              {state && !ready && !unavailable && (
                <span className="od-attention-dot" aria-label="Setup attention needed" />
              )}
            </button>

            <button
              type="button"
              className="od-btn od-btn-ghost"
              onClick={() => void reloadAll()}
              disabled={loading || busy}
              title="Refresh Operations Desk"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              ref={newCaseButtonRef}
              type="button"
              className="od-btn od-btn-primary"
              aria-expanded={newCaseOpen}
              aria-controls="ops-desk-new-case"
              onClick={() => {
                if (newCaseOpen) {
                  setNewCaseOpen(false);
                } else {
                  openNewCaseDrawer(tab === 'board' ? boardWorkflow : undefined);
                }
              }}
            >
              <Plus size={15} aria-hidden="true" />
              <span>New case</span>
            </button>
          </div>
        </header>

        {/* Contextual Alert / Status Banners */}
        {unavailable && (
          <div role="alert" className="od-banner od-banner-danger">
            <div className="flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0" aria-hidden="true" />
              <span>
                <strong>Operations Desk service is unavailable.</strong>{' '}
                {state
                  ? 'Showing the last loaded snapshot. Automatic retries continue.'
                  : 'Check your workspace session or try refreshing.'}
              </span>
            </div>
            <button
              type="button"
              className="od-btn"
              onClick={() => void reloadAll()}
              disabled={loading}
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Retry
            </button>
          </div>
        )}

        {error && !unavailable && (
          <div role="alert" className="od-banner od-banner-danger">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError('')}
              aria-label="Dismiss error"
              className="od-close-btn"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {notice && (
          <div role="status" className="od-banner od-banner-success">
            <span className="flex items-center gap-2">
              <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
              {notice}
            </span>
            <button
              type="button"
              onClick={() => setNotice('')}
              aria-label="Dismiss notice"
              className="od-close-btn"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* On-Demand New Case Runner Drawer */}
        {newCaseOpen && (
          <section
            ref={newCaseRef}
            id="ops-desk-new-case"
            className="od-drawer"
            aria-labelledby="ops-desk-runner-title"
          >
            <div className="od-drawer-header">
              <div>
                <h2 id="ops-desk-runner-title" className="od-drawer-title">
                  New case
                </h2>
                <p className="od-drawer-subtitle">
                  Start a read-only predefined workflow or save a draft with no model calls.{' '}
                  {activeSkill.text}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <ol
                  className="hidden items-center gap-1.5 text-[12px] text-[#64748b] lg:flex"
                  aria-label="Workflow template sequence"
                >
                  {activeSkill.steps.map((stepLabel, idx) => (
                    <li key={stepLabel} className="inline-flex items-center gap-1">
                      <span className="font-semibold tabular-nums text-[#0f172a]">{idx + 1}.</span>
                      <span>{stepLabel}</span>
                      {idx < activeSkill.steps.length - 1 && (
                        <ArrowRight size={11} className="text-[#94a3b8]" aria-hidden="true" />
                      )}
                    </li>
                  ))}
                </ol>
                <button
                  type="button"
                  className="od-close-btn"
                  aria-label="Close new case runner"
                  onClick={() => {
                    setNewCaseOpen(false);
                    newCaseButtonRef.current?.focus();
                  }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <form onSubmit={handleRunWorkflow} className="mt-3.5 space-y-3">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
                <label className="block md:col-span-3">
                  <span className="block text-[12.5px] font-medium text-[#334155]">Workflow</span>
                  <select
                    ref={workflowSelectRef}
                    className="od-input mt-1 w-full"
                    value={workflow}
                    disabled={busy || !state}
                    onChange={(e) => {
                      setWorkflow(e.target.value);
                      setSelectedSkillId('');
                      setTarget('');
                      setTargetSearch('');
                    }}
                  >
                    {SKILLS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block md:col-span-3">
                  <span className="block text-[12.5px] font-medium text-[#334155]">
                    Workspace skill <span className="font-normal text-[#64748b]">(optional)</span>
                  </span>
                  <select
                    className="od-input mt-1 w-full"
                    value={validSelectedSkillId}
                    disabled={busy || skillsUnavailable || !matchingPublishedSkills.length}
                    aria-label="Published workspace skill for selected workflow"
                    onChange={(e) => setSelectedSkillId(e.target.value)}
                  >
                    {skillsUnavailable ? (
                      <option value="">Skills API unavailable</option>
                    ) : (
                      <>
                        <option value="">
                          {matchingPublishedSkills.length
                            ? 'None (built-in workflow)'
                            : 'No published skills for workflow'}
                        </option>
                        {matchingPublishedSkills.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} (rev {item.revision})
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                </label>

                <label className="block md:col-span-3">
                  <span className="block text-[12.5px] font-medium text-[#334155]">
                    Workspace target
                  </span>
                  <select
                    ref={targetSelectRef}
                    className="od-input mt-1 w-full"
                    value={visibleTarget}
                    onChange={(e) => setTarget(e.target.value)}
                    disabled={busy || !state || !filteredTargets.length}
                  >
                    {filteredTargets.length ? (
                      filteredTargets.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label.replaceAll('_', ' ')}
                        </option>
                      ))
                    ) : (
                      <option value="">
                        {!state
                          ? 'Loading targets…'
                          : targetSearch
                            ? 'No matching targets'
                            : workflow === 'sync-investigation'
                              ? 'No failed delivery jobs'
                              : 'No eligible targets available'}
                      </option>
                    )}
                  </select>
                </label>

                <div className="flex flex-wrap items-center gap-2 md:col-span-3 md:justify-end">
                  <button
                    type="button"
                    className={!ready ? 'od-btn od-btn-primary flex-1 sm:flex-initial' : 'od-btn flex-1 sm:flex-initial'}
                    disabled={!owner || busy || !visibleTarget}
                    onClick={() => void handleSaveDraft()}
                  >
                    Save draft
                  </button>
                  <button
                    type="submit"
                    className={ready ? 'od-btn od-btn-primary flex-1 sm:flex-initial' : 'od-btn flex-1 sm:flex-initial'}
                    disabled={
                      !ready ||
                      !owner ||
                      busy ||
                      !visibleTarget ||
                      (needsResearch && !state?.research_configured)
                    }
                  >
                    {busy ? (
                      <RefreshCw size={14} className="animate-spin" />
                    ) : (
                      <ArrowRight size={14} />
                    )}
                    Start case
                  </button>
                </div>
              </div>

              {targets.length > 8 && (
                <div className="grid grid-cols-1 md:grid-cols-12">
                  <label className="block md:col-span-3 md:col-start-7">
                    <span className="sr-only">Filter workspace targets</span>
                    <input
                      type="search"
                      className="od-input w-full"
                      value={targetSearch}
                      onChange={(e) => setTargetSearch(e.target.value)}
                      placeholder="Filter workspace targets…"
                    />
                  </label>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#64748b]">
                <div className="space-y-0.5">
                  {paused && (
                    <p className="text-[#b45309]">
                      Runs paused — manual runs require the decision service enabled.{' '}
                      <button
                        type="button"
                        className="font-semibold text-[#4338ca] hover:underline"
                        onClick={() => openAgentSettings(true)}
                      >
                        Open Agent settings
                      </button>
                      . Owners can still Save draft with no model calls.
                    </p>
                  )}
                  {state && !ready && !paused && (
                    <p className="text-[#475569]">
                      Setup is pending. Owners can Save draft with no model calls, or inspect status
                      in{' '}
                      <button
                        type="button"
                        className="font-semibold text-[#4338ca] hover:underline"
                        onClick={() => openAgentSettings(false)}
                      >
                        Agent settings
                      </button>
                      .
                    </p>
                  )}
                  {!owner && state && (
                    <p className="text-[#475569]">
                      Workspace owner permission is required to save drafts, start cases, cancel
                      active runs, or edit triggers.
                    </p>
                  )}
                  {state && !targets.length && (
                    <p>
                      {workflow === 'sync-investigation'
                        ? 'There are no failed delivery jobs to investigate right now. Choose another workflow to continue.'
                        : 'This workflow needs eligible workspace records before it can run.'}
                    </p>
                  )}
                  {workflow === 'people-enrichment' && (
                    <p>
                      Only demand units with positive coverage are eligible. Public names and job
                      titles remain candidates for human review.
                    </p>
                  )}
                  {ready && needsResearch && !state?.research_configured && (
                    <p className="text-[#b45309]">
                      Connect the public research service in Connections before running this
                      workflow.
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  className="shrink-0 whitespace-nowrap font-medium text-[#4338ca] hover:underline"
                  onClick={() => {
                    setNewCaseOpen(false);
                    setTab('instructions');
                  }}
                >
                  Edit instructions for {activeSkill.title.toLowerCase()}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* On-Demand Agent Settings Drawer (Readiness, Automatic Decisions, Summary, Links) */}
        {settingsOpen && (
          <section
            id="ops-desk-agent-settings"
            className="od-drawer space-y-4"
            aria-labelledby="ops-desk-settings-title"
          >
            <div className="od-drawer-header">
              <div>
                <h2 id="ops-desk-settings-title" className="od-drawer-title">
                  Agent settings & readiness
                </h2>
                <p className="od-drawer-subtitle">
                  {state?.strategy_model_configured && !state.configured && !unavailable
                    ? 'A separate model supports strategy drafts and warehouse reviews. '
                    : ''}
                  Agents read approved sources and prepare proposals. Publishing remains a separate
                  step.
                </p>
              </div>
              <button
                type="button"
                className="od-close-btn"
                aria-label="Close agent settings"
                onClick={() => {
                  setSettingsOpen(false);
                  settingsButtonRef.current?.focus();
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Setup / Paused Explanation when not ready */}
            {state && !ready && (
              <div role="status" className="od-card od-card-warning flex items-start gap-2.5">
                <KeyRound size={16} className="mt-0.5 shrink-0 text-[#b45309]" aria-hidden="true" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[13.5px] font-semibold text-[#78350f]">
                    {paused
                      ? 'Runs paused — decision service is off.'
                      : 'Setup required before starting new cases.'}
                  </p>
                  <p className="text-[13px] leading-relaxed text-[#92400e]">
                    {paused
                      ? 'Manual runs also require the decision service enabled. Recorded cases, evidence, reports, and workflow instructions remain readable.'
                      : 'Manual runs require the decision service enabled alongside a configured operations model, available runtime, and online worker. No credentials or API keys are entered in this screen.'}
                  </p>
                </div>
              </div>
            )}

            {/* Readiness Diagnostics Grid */}
            {readinessChecks.length > 0 && (
              <div className="od-settings-grid" aria-label="Agent readiness checks">
                {readinessChecks.map((check) => {
                  const isOk = check.ready && !check.unknown && !unavailable;
                  return (
                    <div key={check.id} className="od-settings-cell" title={check.detail}>
                      <div className="od-settings-cell-label">{check.label}</div>
                      <div className="od-settings-cell-value">
                        <span
                          className={`od-dot ${
                            unavailable || check.unknown
                              ? 'od-dot-neutral'
                              : isOk
                                ? 'od-dot-ready'
                                : 'od-dot-warning'
                          }`}
                          aria-hidden="true"
                        />
                        <span
                          className={
                            unavailable || check.unknown
                              ? 'od-tone-muted'
                              : isOk
                                ? 'od-tone-ready'
                                : 'od-tone-warning'
                          }
                        >
                          {unavailable ? 'Unknown' : check.status}
                        </span>
                      </div>
                      <div className="od-settings-cell-detail">{check.detail}</div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Desk Summary Metrics */}
            <div className="od-settings-grid" aria-label="Operations Desk summary">
              <div className="od-settings-cell">
                <div className="od-settings-cell-label">Trigger policy</div>
                <div className={`od-settings-cell-value ${deskStatusTone}`}>
                  {!state ? '—' : state.policy?.enabled ? 'Automatic' : 'Manual'}
                </div>
                <div className="od-settings-cell-detail">
                  {unavailable
                    ? 'Last snapshot shown'
                    : paused
                      ? 'Decision service off'
                      : state?.policy?.enabled
                        ? `${(state.policy.workflows || []).length} automatic triggers on`
                        : 'Manual runs only'}
                </div>
              </div>

              <div className="od-settings-cell">
                <div className="od-settings-cell-label">Awaiting review</div>
                <div
                  className={`od-settings-cell-value ${
                    reviewCount > 0 ? 'od-tone-warning' : ''
                  }`}
                >
                  {state
                    ? `${reviewCount.toLocaleString()} proposal${reviewCount === 1 ? '' : 's'}`
                    : '—'}
                </div>
                <div className="od-settings-cell-detail">Changes never auto-apply</div>
              </div>

              <div className="od-settings-cell">
                <div className="od-settings-cell-label">Failed or held</div>
                <div
                  className={`od-settings-cell-value ${
                    attentionCount > 0 ? 'od-tone-danger' : ''
                  }`}
                >
                  {state
                    ? `${attentionCount.toLocaleString()} case${attentionCount === 1 ? '' : 's'}`
                    : '—'}
                </div>
                <div className="od-settings-cell-detail">Requires operator inspection</div>
              </div>

              <div className="od-settings-cell">
                <div className="od-settings-cell-label">Recent cases</div>
                <div className="od-settings-cell-value">
                  {state ? `${jobs.length.toLocaleString()} recorded` : '—'}
                </div>
                <div className="od-settings-cell-detail">
                  {activeRunCount > 0
                    ? `${activeRunCount} currently active`
                    : 'Bounded Case Inbox history'}
                </div>
              </div>
            </div>

            {/* Automatic Decisions Control */}
            {decisionSettingsSlot && (
              <div
                id="decision-service-settings"
                tabIndex={-1}
                className="scroll-mt-4 outline-none"
              >
                {decisionSettingsSlot}
              </div>
            )}

            {/* Workspace Links */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] pt-3">
              <span className="text-[12.5px] font-medium text-[#64748b]">Related workspace views</span>
              <nav className="od-settings-links" aria-label="Related Operations views">
                <button
                  type="button"
                  className="od-btn"
                  onClick={() => navigateSettings('EMAIL_PILOTS', '#email-test')}
                >
                  Marketo email test <ArrowRight size={13} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="od-btn"
                  onClick={() => navigateSettings('DECISION_OPS', '#decisions')}
                >
                  Decision Inbox
                </button>
                <button
                  type="button"
                  className="od-btn"
                  onClick={() => navigateSettings('SIGNALS', '#playbooks')}
                >
                  Playbooks
                </button>
                <button
                  type="button"
                  className="od-btn"
                  onClick={() => navigateSettings('AUTOMATION', '#automation')}
                >
                  Automation
                </button>
                <button
                  type="button"
                  className="od-btn"
                  onClick={() => navigateSettings('CONNECTORS', '#connections')}
                >
                  Connections
                </button>
              </nav>
            </div>
          </section>
        )}

        {/* Primary Underline Tab Bar */}
        <div className="od-tabs-bar">
          <div className="od-tabs-list" role="tablist" aria-label="Operations Desk views">
            {tabs.map((item, index) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  id={`ops-desk-tab-${item.id}`}
                  aria-selected={active}
                  aria-controls={`ops-desk-panel-${item.id}`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setTab(item.id)}
                  onKeyDown={(event) => {
                    let next = index;
                    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
                    else if (event.key === 'ArrowLeft')
                      next = (index + tabs.length - 1) % tabs.length;
                    else if (event.key === 'Home') next = 0;
                    else if (event.key === 'End') next = tabs.length - 1;
                    else return;
                    event.preventDefault();
                    setTab(tabs[next].id);
                    document.getElementById(`ops-desk-tab-${tabs[next].id}`)?.focus();
                  }}
                  className="od-tab"
                >
                  <span>{item.label}</span>
                  {item.count != null && state ? (
                    <span className="od-tab-count">{item.count.toLocaleString()}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: WORKING CASE INBOX */}
        <div
          role="tabpanel"
          id="ops-desk-panel-inbox"
          aria-labelledby="ops-desk-tab-inbox"
          hidden={tab !== 'inbox'}
        >
          {loading && !state ? (
            <div className="space-y-3 p-6" role="status" aria-label="Loading recorded cases">
              <div className="dm-skeleton h-10 w-full" />
              <div className="dm-skeleton h-12 w-full" />
              <div className="dm-skeleton h-12 w-5/6" />
            </div>
          ) : (
            <>
              {/* Compact Status Filters + Workflow + Search Toolbar */}
              <div className="od-filter-bar">
                <div
                  className="od-status-filters"
                  role="group"
                  aria-label="Filter cases by status"
                >
                  {statusFilterItems.map((item) => {
                    const active = statusFilter === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setStatusFilter(active && item.id !== 'all' ? 'all' : item.id)
                        }
                        className="od-filter-btn"
                      >
                        {item.dot && (
                          <span className={`od-dot ${item.dot}`} aria-hidden="true" />
                        )}
                        <span>{item.label}</span>
                        <span className="od-filter-count">{item.count}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="od-search-controls">
                  <label className="block">
                    <span className="sr-only">Filter cases by workflow</span>
                    <select
                      className="od-input"
                      value={workflowFilter}
                      onChange={(e) => setWorkflowFilter(e.target.value)}
                    >
                      <option value="all">All workflows</option>
                        {jobs.some(j=>j.workflow==='playbook-authoring') && <option value="playbook-authoring">Playbook strategy</option>}
                      {SKILLS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="od-search-wrap block">
                    <span className="sr-only">Search cases</span>
                    <Search size={14} className="od-search-icon" aria-hidden="true" />
                    <input
                      type="search"
                      className="od-input od-search-input"
                      placeholder="Search cases"
                      value={runSearch}
                      onChange={(e) => setRunSearch(e.target.value)}
                    />
                  </label>
                </div>
              </div>

              {!jobs.length ? (
                <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
                  <ListChecks size={26} className="text-[#94a3b8]" aria-hidden="true" />
                  <h2 className="text-[15px] font-semibold text-[#0f172a]">No recorded cases yet</h2>
                  <p className="max-w-md text-[13.5px] leading-relaxed text-[#64748b]">
                    Start a predefined workflow or save a draft case to record checks, timestamped
                    evidence, and proposed changes for review.
                  </p>
                  <button
                    type="button"
                    className="od-btn od-btn-primary mt-1"
                    onClick={() => openNewCaseDrawer()}
                  >
                    <Plus size={15} aria-hidden="true" /> New case
                  </button>
                </div>
              ) : (
                <div className="od-split">
                  {/* Left Pane: Quiet Scannable Case List */}
                  <div ref={listTopRef} className="od-list-pane">
                    <div className="od-list-meta">
                      <span>
                        {filteredJobs.length === 0
                          ? '0 matching cases'
                          : `Showing ${displayedJobs.length} of ${filteredJobs.length} ${
                              filteredJobs.length === 1 ? 'case' : 'cases'
                            }`}
                      </span>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          className="font-semibold text-[#4338ca] hover:underline"
                          onClick={() => {
                            setStatusFilter('all');
                            setWorkflowFilter('all');
                            setRunSearch('');
                          }}
                        >
                          Clear filters
                        </button>
                      )}
                    </div>

                    <div className="od-list-scroll">
                      {displayedJobs.length ? (
                        <ul className="od-list" aria-label="Recorded cases">
                          {displayedJobs.map((job, idx) => {
                            const isSelected = job.id === inspectedJob?.id;
                            const proposalPending = hasPendingProposal(job);
                            const canCancel =
                              owner && ['draft', 'queued', 'running'].includes(job.status);
                            const humanTarget = resolveTargetLabel(job);

                            return (
                              <li
                                key={job.id}
                                className="od-list-item"
                                data-selected={isSelected ? 'true' : 'false'}
                              >
                                <div className="od-list-item-inner">
                                  <button
                                    id={`ops-case-row-${job.id}`}
                                    type="button"
                                    aria-current={isSelected ? 'true' : undefined}
                                    onClick={() => handleSelectRun(job)}
                                    onKeyDown={(e) => handleListKeyDown(e, idx)}
                                    className="od-list-btn"
                                  >
                                    <div className="od-list-row-top">
                                      <span className="od-list-workflow">
                                        {WORKFLOW_NAMES[job.workflow] ||
                                          job.workflow.replaceAll('-', ' ')}
                                      </span>
                                      <span
                                        className={`od-list-status ${statusTextTone(job.status)}`}
                                      >
                                        <span
                                          className={`od-dot ${statusDotClass(job.status)}`}
                                          aria-hidden="true"
                                        />
                                        {formatStatusLabel(job.status)}
                                      </span>
                                    </div>

                                    <p className="od-list-target" title={humanTarget}>
                                      {humanTarget}
                                    </p>

                                    <div className="od-list-sub">
                                      <span>{formatStamp(job.updated_at)}</span>
                                      {job.status === 'draft' && <span>· No model calls</span>}
                                      {proposalPending && (
                                        <span className="font-medium text-[#b45309]">
                                          · Proposal to review
                                        </span>
                                      )}
                                    </div>

                                    {job.last_error && (
                                      <p className="od-list-error">{job.last_error}</p>
                                    )}
                                  </button>

                                  {canCancel && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void act(
                                          () =>
                                            mutate(
                                              `/v1/operations/jobs/${encodeURIComponent(job.id)}/cancel`,
                                              {}
                                            ),
                                          job.status === 'draft'
                                            ? 'Draft case cancelled.'
                                            : 'Cancellation requested for active run.'
                                        )
                                      }
                                      className="od-btn od-btn-danger-text shrink-0"
                                    >
                                      Cancel
                                    </button>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-2 px-5 py-12 text-center">
                          <p className="text-[13.5px] font-medium text-[#334155]">
                            No cases match these filters
                          </p>
                          <p className="text-[12.5px] text-[#64748b]">
                            Adjust the status filter, workflow filter, or search query.
                          </p>
                          {hasActiveFilters && (
                            <button
                              type="button"
                              className="od-btn mt-1"
                              onClick={() => {
                                setStatusFilter('all');
                                setWorkflowFilter('all');
                                setRunSearch('');
                              }}
                            >
                              Reset filters
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {filteredJobs.length > INITIAL_VISIBLE_RUNS && (
                      <div className="border-t border-[#e2e8f0] bg-[#fafbfd] px-3.5 py-2">
                        <button
                          type="button"
                          className="text-[12.5px] font-medium text-[#4338ca] hover:underline"
                          onClick={() => setShowAllRuns((v) => !v)}
                        >
                          {showAllRuns
                            ? `Show latest ${INITIAL_VISIBLE_RUNS} cases`
                            : `Show all ${filteredJobs.length.toLocaleString()} matching cases`}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right Pane: Wider Case Report (Outcome/Error First -> Next Step -> Evidence -> Collapsed IDs) */}
                  <div
                    ref={inspectorRef}
                    className="od-detail-pane"
                    aria-live="polite"
                    aria-label="Selected case report"
                  >
                    {!inspectedJob ? (
                      <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-2 text-center">
                        <p className="text-[14px] font-medium text-[#334155]">
                          {filteredJobs.length === 0
                            ? 'No matching case selected'
                            : 'Select a case to inspect'}
                        </p>
                        <p className="max-w-sm text-[13px] text-[#64748b]">
                          {filteredJobs.length === 0
                            ? 'Clear the active filters to return to your recorded cases.'
                            : 'Choose any case from the list to view its outcome, next step, and recorded checks.'}
                        </p>
                      </div>
                    ) : (
                      <div className="od-detail-stack">
                        {/* Case Header */}
                        <div className="od-detail-header">
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              className="od-btn od-btn-ghost od-mobile-back mb-2 -ml-2"
                              onClick={() =>
                                listTopRef.current?.scrollIntoView({
                                  behavior: 'smooth',
                                  block: 'start',
                                })
                              }
                            >
                              <ArrowLeft size={14} aria-hidden="true" /> Back to cases
                            </button>

                            <div className="flex flex-wrap items-center gap-2.5">
                              <h2 className="od-detail-title">
                                {WORKFLOW_NAMES[inspectedJob.workflow] ||
                                  inspectedJob.workflow.replaceAll('-', ' ')}
                              </h2>
                              <span
                                className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${statusTextTone(
                                  inspectedJob.status
                                )}`}
                              >
                                <span
                                  className={`od-dot ${statusDotClass(inspectedJob.status)}`}
                                  aria-hidden="true"
                                />
                                {formatStatusLabel(inspectedJob.status)}
                              </span>
                            </div>

                            <div className="od-detail-meta">
                              <span>
                                Target <strong>{inspectedTargetLabel}</strong>
                              </span>
                              <span>·</span>
                              <span>Updated {formatStamp(inspectedJob.updated_at)}</span>
                              {inspectedJob.trigger &&
                                ['manual', 'automatic'].includes(
                                  inspectedJob.trigger.toLowerCase()
                                ) && (
                                  <>
                                    <span>·</span>
                                    <span>
                                      {inspectedJob.trigger.toLowerCase() === 'automatic'
                                        ? 'Automatic trigger'
                                        : 'Manual run'}
                                    </span>
                                  </>
                                )}
                              {(inspectedJob.skill_name || inspectedJob.skill_id) && (
                                <>
                                  <span>·</span>
                                  <span>
                                    Skill{' '}
                                    <strong>
                                      {inspectedJob.skill_name || inspectedJob.skill_id}
                                    </strong>
                                    {inspectedJob.skill_revision != null
                                      ? ` (rev ${inspectedJob.skill_revision})`
                                      : ''}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {inspectedJob.status === 'draft' && (
                              <button
                                type="button"
                                className="od-btn od-btn-primary"
                                disabled={
                                  !ready ||
                                  !owner ||
                                  busy ||
                                  (['company-enrichment', 'people-enrichment'].includes(
                                    inspectedJob.workflow
                                  ) &&
                                    !state?.research_configured)
                                }
                                onClick={() => void handleStartDraftCase(inspectedJob)}
                              >
                                {busy ? (
                                  <RefreshCw size={14} className="animate-spin" />
                                ) : (
                                  <ArrowRight size={14} />
                                )}
                                Start case
                              </button>
                            )}
                            {owner &&
                              ['draft', 'queued', 'running'].includes(inspectedJob.status) && (
                                <button
                                  type="button"
                                  className="od-btn"
                                  disabled={busy}
                                  onClick={() =>
                                    void act(
                                      () =>
                                        mutate(
                                          `/v1/operations/jobs/${encodeURIComponent(inspectedJob.id)}/cancel`,
                                          {}
                                        ),
                                      inspectedJob.status === 'draft'
                                        ? 'Draft case cancelled.'
                                        : 'Cancellation requested for this run.'
                                    )
                                  }
                                >
                                  {inspectedJob.status === 'draft' ? 'Cancel draft' : 'Cancel run'}
                                </button>
                              )}
                            {SKILLS.some(s=>s.id===inspectedJob.workflow) && <button
                              type="button"
                              className="od-btn"
                              onClick={() => handleOpenCaseVisualization(inspectedJob)}
                            >
                              <GitBranch size={14} aria-hidden="true" />
                              Workflow view
                            </button>}
                          </div>
                        </div>

                        {/* 1. OUTCOME OR ERROR FIRST */}
                        {inspectedJob.last_error && (
                          <section role="alert" className="od-card od-card-danger">
                            <div className="flex items-start gap-2.5">
                              <AlertTriangle
                                size={16}
                                className="mt-0.5 shrink-0 text-[#b91c1c]"
                                aria-hidden="true"
                              />
                              <div className="min-w-0 flex-1">
                                <h3 className="text-[14px] font-semibold text-[#991b1b]">
                                  Run stopped with an error
                                </h3>
                                <p className="mt-1 break-words text-[13.5px] leading-relaxed text-[#7f1d1d]">
                                  {inspectedJob.last_error}
                                </p>
                              </div>
                            </div>
                          </section>
                        )}

                        {inspectedJob.status === 'draft' ? (
                          <section role="status" className="od-card od-card-subtle">
                            <h3 className="od-section-heading">
                              Draft saved — no model calls made
                            </h3>
                            {draftBlockReasons.length > 0 ? (
                              <div className="mt-2 space-y-1.5 text-[13px] text-[#92400e]">
                                <p className="font-medium text-[#78350f]">
                                  Start case is unavailable until run readiness checks pass:
                                </p>
                                <ul className="list-disc space-y-0.5 pl-4">
                                  {draftBlockReasons.map((reason) => (
                                    <li key={reason}>{reason}</li>
                                  ))}
                                </ul>
                              </div>
                            ) : (
                              <p className="od-prose">
                                Readiness checks pass. Start this case to run read-only checks and
                                record evidence.
                              </p>
                            )}
                          </section>
                        ) : (
                          (!inspectedJob.last_error ||
                            Boolean(inspectedReport?.summary || inspectedReport?.outcome)) && (
                            <section className="od-card" aria-labelledby="od-outcome-heading">
                              <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <h3 id="od-outcome-heading" className="od-section-heading">
                                  {inspectedReport?.outcome ? 'Outcome & findings' : 'Findings summary'}
                                </h3>
                                {inspectedReport?.outcome && (
                                  <span className="text-[13px] font-semibold text-[#0f172a]">
                                    {formatOutcomeLabel(inspectedReport.outcome)}
                                  </span>
                                )}
                              </div>
                              <p className="od-prose">
                                {inspectedReport?.summary ||
                                  (['queued', 'running'].includes(inspectedJob.status)
                                    ? 'Checks are running in the background. A validated summary will appear once checks finish.'
                                    : 'No validated summary was recorded for this run.')}
                              </p>
                            </section>
                          )
                        )}

                        {detailError && (
                          <div role="alert" className="od-card od-card-danger text-[13px] text-[#991b1b]">
                            {detailError}
                          </div>
                        )}

                        {/* 2. PROPOSED CHANGE AWAITING REVIEW / NEXT STEP */}
                        {inspectedHasProposal ? (
                          <section
                            className="od-card od-card-warning"
                            aria-labelledby="ops-desk-proposal-heading"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3
                                id="ops-desk-proposal-heading"
                                className="text-[14px] font-semibold text-[#78350f]"
                              >
                                Next step · Proposed change awaiting review
                              </h3>
                              <span className="text-[12.5px] font-semibold text-[#b45309]">
                                Not applied automatically
                              </span>
                            </div>

                            {inspectedReport?.proposal && (
                              <p className="mt-2 whitespace-pre-line break-words text-[13.5px] leading-relaxed text-[#1e293b]">
                                {inspectedReport.proposal}
                              </p>
                            )}

                            {inspectedReport?.facts && inspectedReport.facts.length > 0 && (
                              <div className="mt-3 space-y-2 border-t border-[#fde68a] pt-3">
                                <p className="text-[12.5px] font-semibold text-[#78350f]">
                                  Extracted candidates requiring review (
                                  {inspectedReport.facts.length})
                                </p>
                                <div className="space-y-2">
                                  {inspectedReport.facts.map((fact, index) => (
                                    <article
                                      key={`${fact.field}-${index}`}
                                      className="rounded-md border border-[#fde68a] bg-white p-3 text-[13px]"
                                    >
                                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                                        <span className="font-semibold capitalize text-[#0f172a]">
                                          {fact.field.replaceAll('_', ' ')}
                                        </span>
                                        <span className="text-[12px] tabular-nums text-[#64748b]">
                                          Evidence #{fact.evidence_sequence}
                                        </span>
                                      </div>
                                      <p className="mt-1 font-medium text-[#0f172a]">{fact.value}</p>
                                      {fact.quote && (
                                        <blockquote className="mt-1.5 border-l-2 border-[#cbd5e1] pl-2.5 text-[12.5px] text-[#475569]">
                                          {fact.quote}
                                        </blockquote>
                                      )}
                                      {fact.source_url && (
                                        <a
                                          href={fact.source_url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#4338ca] hover:underline"
                                        >
                                          Inspect cited source <ArrowRight size={12} />
                                        </a>
                                      )}
                                    </article>
                                  ))}
                                </div>
                              </div>
                            )}

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#fde68a] pt-3 text-[13px]">
                              <span className="text-[#78350f]">
                                Review and apply any policy or destination change in the governed
                                workspace view.
                              </span>
                              <button
                                type="button"
                                className="od-btn od-btn-primary"
                                onClick={handoff} disabled={busy}
                              >
                                {inspectedJob.workflow === 'playbook-authoring' && owner && inspectedJob.status === 'awaiting_review' ? 'Review strategy' : nextHandoff.label} <ArrowRight size={13} aria-hidden="true" />
                              </button>
                            </div>
                          </section>
                        ) : (
                          <section className="od-next-step" aria-label="Next step">
                            <div className="min-w-0 flex-1">
                              <p className="od-section-label">Next step</p>
                              <p className="mt-0.5 text-[13px] text-[#334155]">
                                {inspectedJob.status === 'draft'
                                  ? draftBlockReasons.length > 0
                                    ? 'Resolve readiness checks in Agent settings before starting this draft.'
                                    : 'Start this draft case to collect read-only evidence.'
                                  : inspectedJob.status === 'failed'
                                    ? 'Review the error details below, then re-run this workflow or inspect the target workspace view.'
                                    : ['queued', 'running'].includes(inspectedJob.status)
                                      ? 'Run is active. Evidence and outcome refresh automatically every few seconds.'
                                      : 'Desk runs are read-only. Continue in the governed workspace view if changes are needed.'}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              {inspectedJob.status === 'draft' && draftBlockReasons.length > 0 && (
                                <button
                                  type="button"
                                  className="od-btn"
                                  onClick={() => openAgentSettings(decisionServiceOn === false)}
                                >
                                  {decisionServiceOn === false
                                    ? 'Go to decision settings'
                                    : 'Open Agent settings'}
                                </button>
                              )}
                              {inspectedJob.status === 'failed' && SKILLS.some(s=>s.id===inspectedJob.workflow) &&
                                state?.targets[inspectedJob.workflow]?.some(item=>item.id===inspectedJob.target) && (
                                <button
                                  type="button"
                                  className="od-btn"
                                  onClick={() => {
                                    openNewCaseDrawer(inspectedJob.workflow);
                                    setTarget(inspectedJob.target);
                                  }}
                                >
                                  Run again
                                </button>
                              )}
                              <button
                                type="button"
                                className="od-btn"
                                onClick={handoff} disabled={busy}
                              >
                                {inspectedJob.workflow === 'playbook-authoring' && owner && inspectedJob.status === 'awaiting_review' ? 'Review strategy' : nextHandoff.label} <ArrowRight size={13} aria-hidden="true" />
                              </button>
                            </div>
                          </section>
                        )}

                        {/* 3. EVIDENCE & CHECKS */}
                        <section className="space-y-3" aria-labelledby="od-evidence-heading">
                          <dl className="od-evidence-summary">
                            <div className="od-evidence-cell">
                              <dt>Finished checks</dt>
                              <dd className={statusTextTone(inspectedJob.status)}>
                                {formatStatusLabel(inspectedJob.status)}
                              </dd>
                              <p className="tabular-nums">
                                {inspectedJob.status === 'draft'
                                  ? 'Not started · no model calls'
                                  : detailLoading
                                    ? 'Loading check log…'
                                    : matchedDetail
                                      ? `${inspectedSteps.length} check${inspectedSteps.length === 1 ? '' : 's'} recorded`
                                      : 'Step count unavailable'}
                              </p>
                            </div>

                            <div className="od-evidence-cell">
                              <dt>Proposed actions</dt>
                              <dd
                                className={
                                  inspectedHasProposal ? 'text-[#b45309]' : 'text-[#0f172a]'
                                }
                              >
                                {inspectedHasProposal
                                  ? 'Awaiting review'
                                  : inspectedReport?.summary
                                    ? 'None proposed'
                                    : 'Not submitted'}
                              </dd>
                              <p>
                                {inspectedReport?.facts?.length
                                  ? `${inspectedReport.facts.length} candidate fact${inspectedReport.facts.length === 1 ? '' : 's'}`
                                  : inspectedHasProposal
                                    ? 'Review required before changes'
                                    : 'No configuration or record change'}
                              </p>
                            </div>

                            <div className="od-evidence-cell">
                              <dt>Confirmed provider results</dt>
                              <dd
                                className={
                                  inspectedReceipt?.status === 'confirmed'
                                    ? 'text-[#15803d]'
                                    : 'text-[#475569]'
                                }
                              >
                                {inspectedReceipt?.status
                                  ? formatStatusLabel(inspectedReceipt.status)
                                  : 'No provider write'}
                              </dd>
                              <p>
                                {inspectedReceipt?.summary ||
                                  'Desk runs are read-only; delivery receipts appear in Playbooks.'}
                              </p>
                            </div>
                          </dl>

                          <div className="od-card">
                            <div className="flex items-center justify-between gap-2">
                              <h3 id="od-evidence-heading" className="od-section-heading">
                                Evidence & checks
                              </h3>
                              <span className="text-[12.5px] tabular-nums text-[#64748b]">
                                {detailLoading
                                  ? 'Loading…'
                                  : `${inspectedSteps.length} check${inspectedSteps.length === 1 ? '' : 's'}`}
                              </span>
                            </div>

                            {detailLoading ? (
                              <div className="mt-3 space-y-2" role="status">
                                <div className="dm-skeleton h-9 w-full" />
                                <div className="dm-skeleton h-9 w-full" />
                              </div>
                            ) : inspectedSteps.length > 0 ? (
                              <ol className="mt-3 divide-y divide-[#edf1f5]">
                                {inspectedSteps.map((step) => {
                                  const stepStamp =
                                    step.completed_at ||
                                    step.updated_at ||
                                    step.created_at ||
                                    step.timestamp ||
                                    null;
                                  return (
                                    <li key={step.sequence} className="py-3 first:pt-1 last:pb-0">
                                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
                                        <div className="flex items-center gap-2">
                                          <CheckCircle2
                                            size={14}
                                            className={`shrink-0 ${statusTextTone(step.status)}`}
                                            aria-hidden="true"
                                          />
                                          <span className="font-semibold text-[#0f172a]">
                                            {step.sequence}.{' '}
                                            {STEP_NAMES[step.tool] || 'Operations check'}
                                          </span>
                                          {step.actor && (
                                            <span className="text-[12px] text-[#64748b]">
                                              · {formatActorLabel(step.actor)}
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-2.5 text-[12.5px] tabular-nums">
                                          <span
                                            className={`font-semibold ${statusTextTone(step.status)}`}
                                          >
                                            {formatStatusLabel(step.status)}
                                          </span>
                                          <span className="text-[#64748b]">
                                            {stepStamp ? formatStamp(stepStamp) : 'Time not recorded'}
                                          </span>
                                        </div>
                                      </div>
                                      <details className="mt-2 text-[12.5px]">
                                        <summary className="cursor-pointer font-medium text-[#4338ca] hover:underline">
                                          Inspect recorded check output
                                        </summary>
                                        <pre className="mt-2 max-h-64 overflow-x-auto rounded-md border border-[#e2e8f0] bg-[#f8fafc] p-3 font-mono text-[12px] leading-relaxed text-[#334155]">
                                          {JSON.stringify(step.result, null, 2)}
                                        </pre>
                                      </details>
                                    </li>
                                  );
                                })}
                              </ol>
                            ) : (
                              <p className="mt-2 text-[13px] text-[#64748b]">
                                No individual check steps have been recorded for this run yet.
                              </p>
                            )}
                          </div>

                          {/* Recorded Subagents (only when present in API response) */}
                          {inspectedSubagents.length > 0 && (
                            <div className="od-card">
                              <div className="flex items-center justify-between gap-2">
                                <h4 className="od-section-heading">Recorded subagents</h4>
                                <span className="text-[12.5px] tabular-nums text-[#64748b]">
                                  {inspectedSubagents.length} recorded
                                </span>
                              </div>
                              <ul className="mt-3 divide-y divide-[#edf1f5] text-[13px]">
                                {inspectedSubagents.map((sub, idx) => (
                                  <li
                                    key={sub.id || `${sub.name || 'subagent'}-${idx}`}
                                    className="py-2.5 first:pt-0 last:pb-0"
                                  >
                                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                                      <span className="font-semibold text-[#0f172a]">
                                        {sub.name || sub.role || `Subagent ${idx + 1}`}
                                      </span>
                                      <div className="flex items-center gap-2 text-[12.5px] tabular-nums">
                                        {sub.status && (
                                          <span
                                            className={`font-semibold ${statusTextTone(sub.status)}`}
                                          >
                                            {formatStatusLabel(sub.status)}
                                          </span>
                                        )}
                                        {sub.completed_at && (
                                          <span className="text-[#64748b]">
                                            {formatStamp(sub.completed_at)}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    {sub.summary && (
                                      <p className="mt-1 leading-relaxed text-[#475569]">
                                        {sub.summary}
                                      </p>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </section>

                        {/* 4. COLLAPSED TECHNICAL DETAILS */}
                        {hasTechnicalDetails && (
                          <details className="od-details">
                            <summary>
                              <span>Technical details</span>
                              <ChevronDown size={14} className="text-[#64748b]" aria-hidden="true" />
                            </summary>
                            <dl className="od-details-grid">
                              <div>
                                <dt>Run ID</dt>
                                <dd className="font-mono">{inspectedJob.id}</dd>
                              </div>
                              <div>
                                <dt>Workflow key</dt>
                                <dd className="font-mono">{inspectedJob.workflow}</dd>
                              </div>
                              <div>
                                <dt>Target identifier</dt>
                                <dd className="font-mono">
                                  {inspectedJob.target || 'Not recorded'}
                                </dd>
                              </div>
                              <div>
                                <dt>Last recorded update</dt>
                                <dd>{formatStamp(inspectedJob.updated_at)}</dd>
                              </div>
                              {inspectedReport?.evidence_sequences &&
                                inspectedReport.evidence_sequences.length > 0 && (
                                  <div>
                                    <dt>Evidence sequences cited</dt>
                                    <dd className="font-mono">
                                      {inspectedReport.evidence_sequences.join(', ')}
                                    </dd>
                                  </div>
                                )}
                              {inspectedUsage?.model_calls != null && (
                                <div>
                                  <dt>Evaluation calls</dt>
                                  <dd>{inspectedUsage.model_calls.toLocaleString()}</dd>
                                </div>
                              )}
                              {inspectedUsage?.total_tokens != null && (
                                <div>
                                  <dt>Total tokens</dt>
                                  <dd>{inspectedUsage.total_tokens.toLocaleString()}</dd>
                                </div>
                              )}
                            </dl>
                          </details>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* TAB 2: AGENT BOARD & WORKSPACE SKILLS */}
        <div
          role="tabpanel"
          id="ops-desk-panel-board"
          aria-labelledby="ops-desk-tab-board"
          hidden={tab !== 'board'}
        >
          <OperationsAgentBoard
            selectedWorkflowId={boardWorkflow}
            setSelectedWorkflowId={setBoardWorkflow}
            workflows={SKILLS}
            workflowNames={WORKFLOW_NAMES}
            stateLoaded={Boolean(state)}
            ready={ready}
            paused={paused}
            decisionServiceOn={decisionServiceOn}
            researchConfigured={Boolean(state?.research_configured)}
            automaticWorkflows={state?.automatic_workflows || []}
            policyEnabled={Boolean(state?.policy?.enabled)}
            policyWorkflows={state?.policy?.workflows || []}
            targets={state?.targets || {}}
            workflowSkillsMap={state?.workflow_skills}
            jobs={jobs}
            skills={skills}
            skillsLoading={skillsLoading}
            skillsUnavailable={skillsUnavailable}
            skillsError={skillsError}
            canEditSkills={canEditSkills}
            onReloadSkills={() => loadSkills(true)}
            onSaveSkill={handleSaveSkill}
            onPublishSkill={handlePublishSkill}
            onSelectWorkflowForNewCase={handleSelectWorkflowForNewCase}
            onInspectJobInInbox={handleInspectJobInInbox}
            onFilterInboxByWorkflow={handleFilterInboxByWorkflow}
            onOpenInstructions={(wfId) => {
              setWorkflow(wfId);
              setTab('instructions');
            }}
            onNavigateTab={onNavigateTab}
            fetchJobDetail={(jobId) =>
              read<JobDetailPayload>(`/v1/operations/jobs/${encodeURIComponent(jobId)}`)
            }
            isActive={tab === 'board'}
            externalWorkflowId={vizWorkflowId}
            externalPinnedCaseId={vizPinnedCaseId}
            externalVizMode="recorded"
            externalVizFocusTick={vizFocusTick}
            formatStamp={formatStamp}
            formatStatusLabel={formatStatusLabel}
            statusTextTone={statusTextTone}
            hasPendingProposal={hasPendingProposal}
          />
        </div>

        {/* TAB 3: AUTOMATIC TRIGGERS */}
        <div
          role="tabpanel"
          id="ops-desk-panel-triggers"
          aria-labelledby="ops-desk-tab-triggers"
          hidden={tab !== 'triggers'}
          className="space-y-4 p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-[#0f172a]">Automatic triggers</h2>
              <p className="mt-0.5 text-[13px] text-[#64748b]">
                Authorize event categories to start read-only checks automatically. Each target is
                reviewed at most once per day.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${
                state?.policy?.enabled ? 'text-[#15803d]' : 'text-[#64748b]'
              }`}
            >
              <span
                className={`od-dot ${state?.policy?.enabled ? 'od-dot-ready' : 'od-dot-neutral'}`}
                aria-hidden="true"
              />
              {state?.policy?.enabled ? 'Enabled' : 'Off'}
            </span>
          </div>

          <div className="divide-y divide-[#e2e8f0] rounded-lg border border-[#e2e8f0] bg-white">
            {(state?.automatic_workflows || []).map((id) => (
              <label
                key={id}
                className="flex cursor-pointer items-start gap-3 px-4 py-3.5 text-[13.5px] hover:bg-[#f8fafc]"
              >
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-[#4f46e5]"
                  checked={selectedTriggers.includes(id)}
                  disabled={!owner || busy}
                  onChange={(event) => {
                    setDraftDirty(true);
                    setSelectedTriggers(
                      event.target.checked
                        ? [...selectedTriggers, id]
                        : selectedTriggers.filter((item) => item !== id)
                    );
                  }}
                />
                <span>
                  <strong className="block font-semibold text-[#0f172a]">
                    {SKILLS.find((item) => item.id === id)?.title || id}
                  </strong>
                  <span className="mt-0.5 block text-[13px] text-[#64748b]">
                    {id === 'connector-review'
                      ? 'Review failed PostgreSQL loads or an offline sync worker at most once a day.'
                      : id === 'sync-investigation'
                        ? 'Starts when a delivery job fails.'
                        : id === 'customer-onboarding'
                          ? 'Starts when a historical import finishes or fails.'
                          : 'Starts when a current decision identifies missing company fit evidence.'}
                  </span>
                </span>
              </label>
            ))}
            {state && !(state.automatic_workflows || []).length && (
              <p className="p-4 text-[13px] text-[#64748b]">
                No automatic trigger categories are returned by the service.
              </p>
            )}
          </div>

          <p className="text-[13px] text-[#64748b]">
            Scoring analysis and professional-role research remain explicit owner-initiated runs.
            Findings always require review before records or destinations change.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              className="od-btn od-btn-primary"
              disabled={!ready || !owner || busy || !selectedTriggers.length}
              onClick={() =>
                void act(async () => {
                  await mutate('/v1/operations/policy', {
                    enabled: true,
                    workflows: selectedTriggers,
                    revision: state?.policy?.revision ?? 0,
                  });
                  setDraftDirty(false);
                }, 'Automatic triggers saved.')
              }
            >
              Save automatic triggers
            </button>
            <button
              type="button"
              className="od-btn"
              disabled={!owner || busy || !state?.policy?.enabled}
              onClick={() =>
                void act(async () => {
                  await mutate('/v1/operations/policy', {
                    enabled: false,
                    workflows: [],
                    revision: state?.policy?.revision ?? 0,
                  });
                  setDraftDirty(false);
                }, 'Automatic triggers turned off.')
              }
            >
              Turn off triggers
            </button>
          </div>

          {!owner && state && (
            <p className="text-[13px] text-[#64748b]">
              Workspace owner permission is required to save or disable automatic triggers.
            </p>
          )}
          {!ready && state && (
            <p className="text-[13px] text-[#b45309]">
              Enable Automatic decisions and verify worker health in{' '}
              <button
                type="button"
                className="font-semibold text-[#4338ca] hover:underline"
                onClick={() => openAgentSettings(decisionServiceOn === false)}
              >
                Agent settings
              </button>{' '}
              before activating triggers.
            </p>
          )}
        </div>

        {/* TAB 4: INSTRUCTIONS */}
        <div
          role="tabpanel"
          id="ops-desk-panel-instructions"
          aria-labelledby="ops-desk-tab-instructions"
          hidden={tab !== 'instructions'}
          className="space-y-4 p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-[#0f172a]">Workflow instructions</h2>
              <p className="mt-0.5 text-[13px] text-[#64748b]">
                Choose a workflow to inspect or update its role guidance and review format.
              </p>
            </div>
            <label className="w-full sm:w-72">
              <span className="sr-only">Choose workflow instructions</span>
              <select
                className="od-input w-full"
                value={workflow}
                onChange={(e) => setWorkflow(e.target.value)}
              >
                {SKILLS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {state ? (
            state.instructions?.[workflow] ? (
              <OperationsInstructions
                key={workflow}
                workflow={workflow}
                label={WORKFLOW_NAMES[workflow] || workflow}
                profile={state.instructions?.[workflow]}
                owner={owner}
                light={light}
                expanded
                save={async (body) => {
                  const value = await mutate<{ instructions: InstructionProfile }>(
                    '/v1/operations/instructions',
                    body
                  );
                  await refresh();
                  return value.instructions;
                }}
              />
            ) : (
              <p className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4 text-[13px] text-[#64748b]">
                No editable instruction profile is returned for this workflow.
              </p>
            )
          ) : (
            <p className="text-[13px] text-[#64748b]">Loading workflow instructions…</p>
          )}
        </div>

        {/* Quiet Policy Footer */}
        <footer className="od-footer">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-[#475569]" aria-hidden="true" />
              Changes require human review
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock3 size={14} className="text-[#475569]" aria-hidden="true" />
              2-minute run limit · up to 12 checks
            </span>
          </div>
          <span className={state?.research_configured ? 'font-medium text-[#15803d]' : ''}>
            {state?.research_configured
              ? 'Public research connected'
              : 'Public research not configured'}
          </span>
        </footer>
      </div>
    </div>
  );
}
