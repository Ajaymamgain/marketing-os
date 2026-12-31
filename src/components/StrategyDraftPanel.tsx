import {StrategyQuality} from './StrategyQuality';
import { DraftingSkillChoice } from './DraftingSkillChoice';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, RefreshCw, Sparkles, X } from 'lucide-react';
import { workspaceFetch } from '../demo/demoFetch';
import { DEMO_MODE_EVENT, isDemoMode } from '../demo/demoMode';
import { StrategyReviewPanel, type StrategyReviewTarget } from './StrategyReviewPanel';
import './strategy-draft.css';

export interface StrategyNeedOption {
  id: string;
  label: string;
}

export interface StrategyTemplateOption {
  id: string;
  label: string;
}

export interface PublishedStrategyRow {
  id: string;
  name: string;
  need_key: string;
  template: string;
  min_fit: number;
  min_intent: number;
  status: 'published';
  list_id: number | null;
  delivery_enabled: boolean;
}

export interface StrategyCatalogResponse {
  can_manage: boolean;
  can_generate: boolean;
  generator_note: string;
  needs: StrategyNeedOption[];
  templates: StrategyTemplateOption[];
  published: PublishedStrategyRow[];
}

export interface StrategyDraft {
  name: string;
  need_key: string;
  template: string;
  min_fit: number;
  min_intent: number;
}

export interface StrategyGenerateJob {
  id: string;
  status: string;
  draft?: Partial<StrategyDraft> | null;
  error?: string | null;
  summary?: string | null;
  mode?: string | null;
}

export interface StrategyPreviewAccount {
  domain: string;
  need_key: string;
  status: 'qualifies' | 'excluded';
  reason: string;
  contacts: number;
}

export interface StrategyPreviewBlockerCount {
  reason: string;
  count: number;
}

export interface StrategyPreviewResult {
  token: string;
  qualifying: number;
  excluded: number;
  accounts: StrategyPreviewAccount[];
  blocker_counts: StrategyPreviewBlockerCount[];
  can_publish: boolean;
  publish_blocker: string | null;
}

export type StrategyBrief = {goal: string; source?: {id:string; draft:StrategyDraft}};

export async function resumeStrategyCase(id: string): Promise<StrategyBrief> {
  const [{job}, catalog] = await Promise.all([fetchStrategyJob(id), fetchStrategiesCatalog()]);
  const draft = job.draft;
  if (!catalog.can_manage || job.id !== id || job.status !== 'awaiting_review' ||
      !draft?.name?.trim() || !catalog.needs.some(n=>n.id===draft.need_key) ||
      !catalog.templates.some(t=>t.id===draft.template) ||
      ![draft.min_fit,draft.min_intent].every(n=>typeof n==='number' && Number.isFinite(n) && n>=0 && n<=100)) {
    throw new Error('This draft is unavailable or no longer matches the strategy catalog. Review the case before continuing.');
  }
  return {goal:'', source:{id, draft:draft as StrategyDraft}};
}

export interface AuthoringSkillRecord {
  id: string;
  name: string;
  description: string;
  instructions: string;
  status: 'draft' | 'published';
  workflow: string;
  revision: number;
}

export async function fetchPlaybookAuthoringSkills(
  signal?: AbortSignal
): Promise<{ skills: AuthoringSkillRecord[]; can_edit: boolean }> {
  const response = await workspaceFetch('/v1/operations/skills', {
    credentials: 'include',
    signal,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(
      (body && typeof body.error === 'string' && body.error.trim()) ||
        `Could not load skills (${response.status}).`
    );
  }
  const rawSkills: unknown[] = Array.isArray(body?.skills) ? body.skills : [];
  const skills: AuthoringSkillRecord[] = rawSkills
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' ? item.id : '',
      name: typeof item.name === 'string' ? item.name : '',
      description: typeof item.description === 'string' ? item.description : '',
      instructions: typeof item.instructions === 'string' ? item.instructions : '',
      status: (item.status === 'published' ? 'published' : 'draft') as 'draft' | 'published',
      workflow: typeof item.workflow === 'string' ? item.workflow : '',
      revision: typeof item.revision === 'number' ? item.revision : 0,
    }))
    .filter((skill) => skill.id && skill.workflow === 'playbook-authoring');
  return {
    skills,
    can_edit: Boolean(body?.can_edit),
  };
}

interface StrategyDraftPanelProps {
  commandBrief?: StrategyBrief | null;
  open: boolean;
  onClose: () => void;
  showPublished?: boolean;
  skillRequest?: {id:string};
  skillsRefreshKey?: number;
  onOpenMarketoSetup: (strategy: PublishedStrategyRow) => void;
  onPublished?: () => void;
}


const MAX_NAME_CHARS = 120;
const POLL_INTERVAL_MS = 2500;
const MAX_POLL_ATTEMPTS = 40;

export const KNOWN_TEMPLATE_LABELS: Record<string, string> = {
  EVENT_FOLLOW_UP: 'Event follow-up',
  CONTENT_NURTURE: 'Content nurture',
};

export const DEFAULT_TEMPLATES: StrategyTemplateOption[] = [
  { id: 'EVENT_FOLLOW_UP', label: 'Event follow-up' },
  { id: 'CONTENT_NURTURE', label: 'Content nurture' },
];

export const DEMO_SAMPLE_CATALOG: StrategyCatalogResponse = {
  can_manage: false,
  can_generate: true,
  generator_note: '',
  needs: [
    { id: 'cloud_security', label: 'Cloud security' },
    { id: 'data_platform', label: 'Data platform' },
    { id: 'workflow_automation', label: 'Workflow automation' },
  ],
  templates: DEFAULT_TEMPLATES,
  published: [],
};

interface DemoSampleAccount {
  domain: string;
  need_key: string;
  fit: number;
  intent: number;
  recentEvent: boolean;
  recentContent: boolean;
  consentedContacts: number;
}

export const DEMO_SAMPLE_ACCOUNTS: DemoSampleAccount[] = [
  {
    domain: 'atlas-cloud.example',
    need_key: 'cloud_security',
    fit: 84,
    intent: 78,
    recentEvent: true,
    recentContent: true,
    consentedContacts: 4,
  },
  {
    domain: 'copperleaf-labs.example',
    need_key: 'cloud_security',
    fit: 76,
    intent: 64,
    recentEvent: true,
    recentContent: true,
    consentedContacts: 3,
  },
  {
    domain: 'northwind-freight.example',
    need_key: 'data_platform',
    fit: 81,
    intent: 72,
    recentEvent: true,
    recentContent: true,
    consentedContacts: 5,
  },
  {
    domain: 'veridian-bio.example',
    need_key: 'cloud_security',
    fit: 62,
    intent: 74,
    recentEvent: true,
    recentContent: false,
    consentedContacts: 2,
  },
  {
    domain: 'solstice-grid.example',
    need_key: 'workflow_automation',
    fit: 79,
    intent: 58,
    recentEvent: false,
    recentContent: true,
    consentedContacts: 3,
  },
  {
    domain: 'redwood-security.example',
    need_key: 'cloud_security',
    fit: 88,
    intent: 82,
    recentEvent: true,
    recentContent: true,
    consentedContacts: 0,
  },
];

export function clampScore(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function formatCodeLabel(value: string): string {
  return value
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function makeRequestKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function fingerprintStrategy(strategy: StrategyDraft): string {
  return JSON.stringify({
    name: strategy.name.trim(),
    need_key: strategy.need_key,
    template: strategy.template,
    min_fit: strategy.min_fit,
    min_intent: strategy.min_intent,
  });
}

function normalizeStrategy(
  raw: Partial<StrategyDraft> | null | undefined,
  catalog: StrategyCatalogResponse | null,
  fallback: StrategyDraft
): StrategyDraft {
  const templates = catalog?.templates?.length ? catalog.templates : DEFAULT_TEMPLATES;
  const needs = catalog?.needs || [];
  const validTemplate =
    raw?.template && templates.some((item) => item.id === raw.template)
      ? raw.template
      : fallback.template || templates[0]?.id || 'CONTENT_NURTURE';
  const validNeed =
    raw?.need_key && (!needs.length || needs.some((item) => item.id === raw.need_key))
      ? raw.need_key
      : fallback.need_key || needs[0]?.id || '';

  return {
    name:
      typeof raw?.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, MAX_NAME_CHARS)
        : fallback.name,
    need_key: validNeed,
    template: validTemplate,
    min_fit: clampScore(raw?.min_fit, fallback.min_fit),
    min_intent: clampScore(raw?.min_intent, fallback.min_intent),
  };
}

function buildTemplateStarter(
  templateId: string,
  needKey: string,
  needs: StrategyNeedOption[]
): StrategyDraft {
  const chosenNeed = needKey || needs[0]?.id || '';
  const needLabel =
    needs.find((item) => item.id === chosenNeed)?.label ||
    (chosenNeed ? formatCodeLabel(chosenNeed) : 'Target need');
  const isEvent = templateId === 'EVENT_FOLLOW_UP';
  return {
    name: isEvent ? `${needLabel} — Event follow-up` : `${needLabel} — Content nurture`,
    need_key: chosenNeed,
    template: isEvent ? 'EVENT_FOLLOW_UP' : 'CONTENT_NURTURE',
    min_fit: isEvent ? 65 : 60,
    min_intent: isEvent ? 60 : 55,
  };
}

function buildLocalSampleDraft(
  intent: string,
  templateId: string,
  currentNeedKey: string
): StrategyDraft {
  const lower = intent.toLowerCase();
  const isEvent =
    lower.includes('event') ||
    lower.includes('webinar') ||
    lower.includes('conference') ||
    lower.includes('booth')
      ? true
      : lower.includes('content') || lower.includes('whitepaper') || lower.includes('nurture')
        ? false
        : templateId === 'EVENT_FOLLOW_UP';

  const needKey = currentNeedKey || DEMO_SAMPLE_CATALOG.needs[0].id;

  const needLabel =
    DEMO_SAMPLE_CATALOG.needs.find((item) => item.id === needKey)?.label || 'Cloud security';
  const highThreshold = lower.includes('high') || lower.includes('strict') || lower.includes('enterprise');
  return {
    name: isEvent
      ? `${needLabel} — Sample event follow-up`
      : `${needLabel} — Sample content nurture`,
    need_key: needKey,
    template: isEvent ? 'EVENT_FOLLOW_UP' : 'CONTENT_NURTURE',
    min_fit: highThreshold ? 75 : isEvent ? 70 : 65,
    min_intent: highThreshold ? 70 : isEvent ? 60 : 55,
  };
}

export function buildLocalSamplePreview(strategy: StrategyDraft): StrategyPreviewResult {
  const isEvent = strategy.template === 'EVENT_FOLLOW_UP';
  const accounts: StrategyPreviewAccount[] = [];
  const blockerMap = new Map<string, number>();

  for (const acc of DEMO_SAMPLE_ACCOUNTS) {
    let excludedReason: string | null = null;
    if (strategy.need_key && acc.need_key !== strategy.need_key) {
      excludedReason = 'Different buying need';
    } else if (acc.fit < strategy.min_fit) {
      excludedReason = `Fit below ${strategy.min_fit}`;
    } else if (acc.intent < strategy.min_intent) {
      excludedReason = `Intent below ${strategy.min_intent}`;
    } else if (isEvent && !acc.recentEvent) {
      excludedReason = 'No recent event activity';
    } else if (!isEvent && !acc.recentContent) {
      excludedReason = 'No recent content activity';
    } else if (acc.consentedContacts <= 0) {
      excludedReason = 'No consented marketing contacts';
    }

    if (excludedReason) {
      blockerMap.set(excludedReason, (blockerMap.get(excludedReason) || 0) + 1);
      accounts.push({
        domain: acc.domain,
        need_key: acc.need_key,
        status: 'excluded',
        reason: excludedReason,
        contacts: acc.consentedContacts,
      });
    } else {
      accounts.push({
        domain: acc.domain,
        need_key: acc.need_key,
        status: 'qualifies',
        reason: isEvent
          ? 'Meets fit, intent, recent event activity, and consent'
          : 'Meets fit, intent, recent content activity, and consent',
        contacts: acc.consentedContacts,
      });
    }
  }

  const qualifying = accounts.filter((row) => row.status === 'qualifies').length;
  const excluded = accounts.length - qualifying;
  const blocker_counts: StrategyPreviewBlockerCount[] = Array.from(blockerMap.entries())
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);

  return {
    token: 'sample-local-preview',
    qualifying,
    excluded,
    accounts,
    blocker_counts,
    can_publish: false,
    publish_blocker: 'Publishing is unavailable in read-only sample mode.',
  };
}

export async function fetchStrategiesCatalog(signal?: AbortSignal): Promise<StrategyCatalogResponse> {
  const response = await workspaceFetch('/v1/playbook-strategies', {
    credentials: 'include',
    signal,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error('Your workspace session is unavailable. Sign in to load strategies.');
    }
    throw new Error(
      (body && typeof body.error === 'string' && body.error.trim()) ||
        `Could not load playbook strategies (${response.status}).`
    );
  }
  return {
    can_manage: Boolean(body?.can_manage),
    can_generate: Boolean(body?.can_generate),
    generator_note: typeof body?.generator_note === 'string' ? body.generator_note : '',
    needs: Array.isArray(body?.needs) ? body.needs : [],
    templates: Array.isArray(body?.templates) && body.templates.length > 0 ? body.templates : DEFAULT_TEMPLATES,
    published: Array.isArray(body?.published) ? body.published : [],
  };
}

export async function fetchStrategyJob(
  jobId: string,
  signal?: AbortSignal
): Promise<{ job: StrategyGenerateJob }> {
  const response = await workspaceFetch(
    `/v1/playbook-strategies?${new URLSearchParams({ job: jobId })}`,
    { credentials: 'include', signal }
  );
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.job) {
    throw new Error(
      (body && typeof body.error === 'string' && body.error.trim()) ||
        `Could not check draft status (${response.status}).`
    );
  }
  return { job: body.job as StrategyGenerateJob };
}

export async function postStrategyAction<T>(body: Record<string, unknown>): Promise<T> {
  const me = await workspaceFetch('/v1/auth/me', { credentials: 'include' });
  if (!me.ok) {
    throw new Error('Sign in again to manage playbook strategies.');
  }
  const session = await me.json().catch(() => ({}));
  const response = await workspaceFetch('/v1/playbook-strategies', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(session?.csrf_token ? { 'X-CSRF-Token': session.csrf_token } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.success === false) {
    throw new Error(
      (typeof data?.error === 'string' && data.error.trim()) ||
        `Strategy request failed (${response.status}).`
    );
  }
  return data as T;
}

export const StrategyDraftPanel: React.FC<StrategyDraftPanelProps> = ({
  open,
  onClose,
  commandBrief,
  showPublished = false,
  skillRequest,
  skillsRefreshKey = 0,
  onOpenMarketoSetup,
  onPublished,
}) => {
  const [demo, setDemo] = useState<boolean>(() => isDemoMode());
  const [authoringSkills, setAuthoringSkills] = useState<AuthoringSkillRecord[]>([]);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [skillsError, setSkillsError] = useState<string | null>(null);
  const [selectedSkillId, setSelectedSkillId] = useState(()=>new URLSearchParams(location.search).get('draft_skill')||'');
  useEffect(()=>{if(skillRequest)setSelectedSkillId(skillRequest.id)},[skillRequest]);
  const chosenSkill = authoringSkills.find(item=>item.id===selectedSkillId);
  const unavailable = !!selectedSkillId && (!chosenSkill || !!skillsError);
  const [runId,setRunId]=useState('');
  function traceLink(key:string,value:string){
    const url=new URL(location.pathname,location.origin);
    if(demo)url.searchParams.set('demo','1');
    url.searchParams.set('desk','board');
    url.searchParams.set(key,value);
    url.hash='operations-desk';
    return url.href;
  }
  const [skillsReloadTick, setSkillsReloadTick] = useState(0);
  const [catalog, setCatalog] = useState<StrategyCatalogResponse | null>(() =>
    isDemoMode() ? DEMO_SAMPLE_CATALOG : null
  );
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [brief, setBrief] = useState('');
  useEffect(() => {
    if (commandBrief) setBrief(commandBrief.goal);
  }, [commandBrief]);
  const [draft, setDraft] = useState<StrategyDraft>(() =>
    commandBrief?.source?.draft ?? buildTemplateStarter(
      'EVENT_FOLLOW_UP',
      isDemoMode() ? DEMO_SAMPLE_CATALOG.needs[0].id : '',
      isDemoMode() ? DEMO_SAMPLE_CATALOG.needs : []
    )
  );
  const draftInitializedRef = useRef<boolean>(isDemoMode() || !!commandBrief?.source);

  const [generating, setGenerating] = useState(false);
  const [generateStatus, setGenerateStatus] = useState<string | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [preview, setPreview] = useState<StrategyPreviewResult | null>(null);
  const [previewFingerprint, setPreviewFingerprint] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | 'qualifies' | 'excluded'>('all');
  const [reasonFilter, setReasonFilter] = useState<string | null>(null);
  const [domainFilter, setDomainFilter] = useState('');

  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishedFeedback, setPublishedFeedback] = useState<PublishedStrategyRow | null>(null);

  const [lastGeneratedJobId, setLastGeneratedJobId] = useState<string | null>(commandBrief?.source?.id ?? null);
  const [sampleDraftGenerated, setSampleDraftGenerated] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<StrategyReviewTarget | null>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const pollTimerRef = useRef<number | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (pollAbortRef.current) {
      pollAbortRef.current.abort();
      pollAbortRef.current = null;
    }
  }, []);

  useEffect(() => {
    const syncDemo = () => {
      const nextDemo = isDemoMode();
      setDemo(nextDemo);
      if (nextDemo) {
        stopPolling();
        setCatalog(DEMO_SAMPLE_CATALOG);
        setCatalogError(null);
        setCatalogLoading(false);
      }
    };
    window.addEventListener(DEMO_MODE_EVENT, syncDemo);
    return () => window.removeEventListener(DEMO_MODE_EVENT, syncDemo);
  }, [stopPolling]);

  const loadCatalog = useCallback(
    async (signal?: AbortSignal) => {
      if (demo) {
        setCatalog(DEMO_SAMPLE_CATALOG);
        setCatalogError(null);
        setCatalogLoading(false);
        return;
      }
      setCatalogLoading(true);
      setCatalogError(null);
      try {
        const next = await fetchStrategiesCatalog(signal);
        if (signal?.aborted) return;
        setCatalog(next);
        setDraft((prev) => {
          if (commandBrief?.source && draftInitializedRef.current) return prev;
          if (draftInitializedRef.current && prev.need_key && next.needs.some((n) => n.id === prev.need_key)) {
            return prev;
          }
          const initialTemplate = next.templates[0]?.id || 'EVENT_FOLLOW_UP';
          const initialNeed = next.needs[0]?.id || '';
          return buildTemplateStarter(initialTemplate, initialNeed, next.needs);
        });
        draftInitializedRef.current = true;
      } catch (err) {
        if (!signal?.aborted) {
          setCatalogError(err instanceof Error ? err.message : 'Could not load strategies.');
        }
      } finally {
        if (!signal?.aborted) setCatalogLoading(false);
      }
    },
    [demo,commandBrief?.source]
  );

  useEffect(() => {
    if (demo) {
      setCatalog(DEMO_SAMPLE_CATALOG);
      return;
    }
    const controller = new AbortController();
    void loadCatalog(controller.signal);
    return () => controller.abort();
  }, [demo, loadCatalog]);

  useEffect(() => {
    if (!open) {
      stopPolling();
      setGenerating(false);
      return;
    }
    setReviewTarget(null);
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      stopPolling();
      if (dialog?.open) dialog.close();
    };
  }, [open, stopPolling]);

  useEffect(() => {
    if (open && !demo && !catalog && !catalogLoading) {
      void loadCatalog();
    }
  }, [open, demo, catalog, catalogLoading, loadCatalog]);

  useEffect(() => {
    if (!open && !reviewTarget) return;
    const controller = new AbortController();
    setSkillsLoading(true);
    setSkillsError(null);
    fetchPlaybookAuthoringSkills(controller.signal)
      .then(({ skills }) => {
        if (controller.signal.aborted) return;
        const published = skills.filter((item) => item.status === 'published');
        setAuthoringSkills(published);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setSkillsError(err instanceof Error ? err.message : 'Could not load authoring skills.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setSkillsLoading(false);
      });
    return () => controller.abort();
  }, [open, reviewTarget, demo, skillsRefreshKey, skillsReloadTick]);

  const templates = catalog?.templates?.length ? catalog.templates : DEFAULT_TEMPLATES;
  const needs = catalog?.needs || [];
  const canManage = !demo && Boolean(catalog?.can_manage);
  const canUseAssistant = demo || Boolean(catalog?.can_manage && catalog?.can_generate);

  const currentFingerprint = useMemo(() => fingerprintStrategy(draft), [draft]);
  const previewIsStale = Boolean(preview && previewFingerprint !== currentFingerprint);
  const previewIsFresh = Boolean(preview && previewFingerprint === currentFingerprint);
  const draftValid = Boolean(draft.name.trim() && draft.need_key && draft.template);

  const updateDraft = (patch: Partial<StrategyDraft>) => {
    setDraft((prev) => ({
      ...prev,
      ...patch,
      min_fit: patch.min_fit !== undefined ? clampScore(patch.min_fit, prev.min_fit) : prev.min_fit,
      min_intent:
        patch.min_intent !== undefined ? clampScore(patch.min_intent, prev.min_intent) : prev.min_intent,
    }));
    setPublishError(null);
  };

  const handleStartWithTemplate = () => {
    stopPolling();
    setGenerating(false);
    setGenerateError(null);
    setLastGeneratedJobId(null);setRunId("");
    setSampleDraftGenerated(false);
    const starter = buildTemplateStarter(draft.template, draft.need_key, needs);
    setDraft(starter);
    setGenerateStatus(
      demo
        ? 'Sample template loaded locally. Adjust criteria and run an eligibility preview.'
        : 'Template loaded. Review the criteria and run an eligibility preview.'
    );
    setPublishedFeedback(null);
    setPublishError(null);
    window.requestAnimationFrame(() => nameInputRef.current?.focus());
  };

  const needPrefix = 'Buying need: ' + draft.need_key + '\n';
  const MAX_BRIEF_CHARS = Math.max(0, 300 - needPrefix.length);
  const showPreview = () => requestAnimationFrame(()=>{
    const heading = dialogRef.current?.querySelector<HTMLElement>('#sd-preview-heading');
    if(dialogRef.current?.open && heading){
      heading.focus({preventScroll:true});
      const body = heading.closest<HTMLElement>('.sd-dialog-body');
      if(body)body.scrollTop += heading.getBoundingClientRect().top - body.getBoundingClientRect().top - 22;
    }
  });
  const handleDraftFromGoal = async () => {
    if(skillsLoading || unavailable)return;
    const trimmedBrief = brief.trim();
    if (!trimmedBrief) {
      setGenerateError('Enter a short goal describing who you want this strategy to reach.');
      return;
    }
    if (trimmedBrief.length > MAX_BRIEF_CHARS) {
      setGenerateError(`Keep the goal under ${MAX_BRIEF_CHARS} characters.`);
      return;
    }

    stopPolling();
    setGenerateError(null);
    setGenerateStatus(null);
    setPublishError(null);
    setPublishedFeedback(null);
    setLastGeneratedJobId(null);setRunId("");
    setSampleDraftGenerated(false);

    if (demo) {
      const sampleDraft = buildLocalSampleDraft(trimmedBrief, draft.template, draft.need_key);
      if(selectedSkillId==='sample-enterprise'||selectedSkillId==='sample-event'){
        const event = selectedSkillId==='sample-event';
        Object.assign(sampleDraft,buildLocalSampleDraft(event?'webinar':'enterprise nurture',draft.template,draft.need_key));
      }
      setDraft(sampleDraft);
      setSampleDraftGenerated(true);
      setGenerateStatus(chosenSkill ? 'Local example using '+chosenSkill.name+' · v'+chosenSkill.revision+'. Preview eligibility below.' : 'Sample draft created locally from your goal. Run a sample eligibility preview below.');
      return;
    }

    if (!canUseAssistant) {
      setGenerateError(
        catalog?.generator_note || 'Strategy assistant is currently unavailable. Start with a template instead.'
      );
      return;
    }

    setGenerating(true);
    setGenerateStatus('Drafting strategy from your goal…');

    try {
      const started = await postStrategyAction<{ job: StrategyGenerateJob }>({
        action: 'generate',
        intent: needPrefix + trimmedBrief,
        request_key: makeRequestKey(),
        ...(selectedSkillId ? { skill_id: selectedSkillId } : {}),
      });

      const applyCompletedJob = (job: StrategyGenerateJob): boolean => {
        const status = (job.status || '').toLowerCase();
        if (status === 'queued' || status === 'running') {
          setGenerateStatus(
            status === 'queued'
              ? 'Queued in strategy assistant…'
              : 'Building strategy draft from your goal…'
          );
          return false;
        }
        stopPolling();
        setGenerating(false);
        if (job.error || status === 'failed' || status === 'error' || status === 'cancelled') {
          setGenerateStatus(null);
          setGenerateError(job.error || 'Could not draft a strategy from this goal. Start with a template instead.');
          return true;
        }
        if (job.draft && job.draft.need_key !== draft.need_key) {
          setGenerateStatus(null);
          setGenerateError('The draft targeted a different buying need. Your current strategy was kept. Check the goal or start from a template.');
          return true;
        }
        if (job.draft) {
          setDraft((prev) => normalizeStrategy(job.draft, catalog, prev));
          if (job.id) {
            setLastGeneratedJobId(job.id);
          }
          setGenerateStatus('Draft ready. Review the fields below and run an eligibility preview.');
          window.requestAnimationFrame(() => nameInputRef.current?.focus());
          return true;
        }
        setGenerateStatus(null);
        setGenerateError('Strategy assistant finished without returning a draft. Start with a template instead.');
        return true;
      };

      if (!started?.job?.id) {
        setGenerating(false);
        setGenerateStatus(null);
        setGenerateError('Strategy assistant did not return a job reference.');
        return;
      }

      setRunId(started.job.id);
      if (applyCompletedJob(started.job)) return;

      const jobId = started.job.id;
      let attempts = 0;

      const pollOnce = () => {
        attempts += 1;
        if (attempts > MAX_POLL_ATTEMPTS) {
          stopPolling();
          setGenerating(false);
          setGenerateStatus(null);
          setGenerateError('Drafting timed out. Try again or start with a template.');
          return;
        }
        const controller = new AbortController();
        pollAbortRef.current = controller;
        void fetchStrategyJob(jobId, controller.signal)
          .then(({ job }) => {
            if (controller.signal.aborted) return;
            if (!applyCompletedJob(job)) {
              pollTimerRef.current = window.setTimeout(pollOnce, POLL_INTERVAL_MS);
            }
          })
          .catch((err) => {
            if (controller.signal.aborted) return;
            stopPolling();
            setGenerating(false);
            setGenerateStatus(null);
            setGenerateError(
              err instanceof Error
                ? err.message
                : 'Could not check draft progress. Start with a template instead.'
            );
          });
      };

      pollTimerRef.current = window.setTimeout(pollOnce, POLL_INTERVAL_MS);
    } catch (err) {
      stopPolling();
      setGenerating(false);
      setGenerateStatus(null);
      setGenerateError(
        err instanceof Error ? err.message : 'Could not start strategy assistant.'
      );
    }
  };

  const handleRunPreview = async () => {
    if (!draftValid) {
      setPreviewError('Provide a strategy name, template, and buying need before previewing.');
      return;
    }
    setPreviewError(null);
    setPublishError(null);
    setPublishedFeedback(null);

    const normalized: StrategyDraft = {
      name: draft.name.trim(),
      need_key: draft.need_key,
      template: draft.template,
      min_fit: draft.min_fit,
      min_intent: draft.min_intent,
    };
    const fp = fingerprintStrategy(normalized);

    if (demo) {
      const samplePreview = buildLocalSamplePreview(normalized);
      setPreview(samplePreview);
      setPreviewFingerprint(fp);
      showPreview();
      setStatusFilter('all');
      setReasonFilter(null);
      setDomainFilter('');
      return;
    }

    setPreviewing(true);
    try {
      const response = await postStrategyAction<{ preview: StrategyPreviewResult }>({
        action: 'preview',
        strategy: normalized,
      });
      if (!response?.preview) {
        throw new Error('Eligibility preview returned an empty response.');
      }
      setPreview(response.preview);
      setPreviewFingerprint(fp);
      showPreview();
      setStatusFilter('all');
      setReasonFilter(null);
      setDomainFilter('');
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : 'Could not run eligibility preview.'
      );
    } finally {
      setPreviewing(false);
    }
  };

  const handlePublish = async () => {
    if (demo || !canManage || !preview || !previewIsFresh || !preview.can_publish || !draftValid) {
      return;
    }
    setPublishing(true);
    setPublishError(null);
    setPublishedFeedback(null);

    const normalized: StrategyDraft = {
      name: draft.name.trim(),
      need_key: draft.need_key,
      template: draft.template,
      min_fit: draft.min_fit,
      min_intent: draft.min_intent,
    };

    try {
      const response = await postStrategyAction<{ published: PublishedStrategyRow }>({
        action: 'publish',
        strategy: normalized,
        preview_token: preview.token,
      });
      if (!response?.published) {
        throw new Error('Publish response did not include the saved strategy.');
      }
      setPublishedFeedback(response.published);
      await loadCatalog();
      onPublished?.();
    } catch (err) {
      setPublishError(
        err instanceof Error ? err.message : 'Could not publish strategy.'
      );
    } finally {
      setPublishing(false);
    }
  };

  const filteredPreviewAccounts = useMemo(() => {
    if (!preview) return [];
    const term = domainFilter.trim().toLowerCase();
    return preview.accounts.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (reasonFilter && row.reason !== reasonFilter) return false;
      if (term && !row.domain.toLowerCase().includes(term) && !row.reason.toLowerCase().includes(term)) {
        return false;
      }
      return true;
    });
  }, [preview, statusFilter, reasonFilter, domainFilter]);

  const qualifyingContactTotal = useMemo(() => {
    if (!preview) return 0;
    return preview.accounts.reduce(
      (sum, row) => sum + (row.status === 'qualifies' ? Math.max(0, row.contacts || 0) : 0),
      0
    );
  }, [preview]);

  const templateLabel = (id: string) =>
    templates.find((item) => item.id === id)?.label ||
    KNOWN_TEMPLATE_LABELS[id] ||
    formatCodeLabel(id);

  const needLabel = (id: string) =>
    needs.find((item) => item.id === id)?.label || formatCodeLabel(id);

  const publishedRows = !demo && catalog?.published ? catalog.published : [];

  const openReviewPanel = (nextTarget: StrategyReviewTarget) => {
    if (open) onClose();
    setReviewTarget(nextTarget);
  };

  return (
    <>
      {showPublished && publishedRows.length > 0 && (
        <details className="dm-panel sd-published" open>
          <summary className="sd-published-head">
            <strong>Published strategies ({publishedRows.length})</strong>
            <span>Review, revise or map a list</span>
          </summary>
          <ul className="sd-published-list">
            {publishedRows.map((row) => {
              const hasList = row.list_id !== null && row.list_id !== undefined;
              const setupLabel = hasList
                ? row.delivery_enabled
                  ? `List #${row.list_id} · Delivery enabled`
                  : `List #${row.list_id} · Delivery paused`
                : 'Marketo list mapping needed';
              const setupTone = hasList
                ? row.delivery_enabled
                  ? 'is-ready'
                  : ''
                : 'is-warn';
              const rowStrategy: StrategyDraft = {
                name: row.name,
                need_key: row.need_key,
                template: row.template,
                min_fit: row.min_fit,
                min_intent: row.min_intent,
              };
              return (
                <li key={row.id} className="sd-published-row">
                  <div className="sd-published-main">
                    <strong>{row.name}</strong>
                    <div className="sd-published-meta">
                      <span>{templateLabel(row.template)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{needLabel(row.need_key)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Fit ≥ {row.min_fit} / Intent ≥ {row.min_intent}
                      </span>
                    </div>
                  </div>
                  <div className="sd-published-right">
                    <span className={`sd-state ${setupTone}`}>{setupLabel}</span>
                    <div className="sd-published-actions">
                      {!demo&&catalog?.can_manage&&<a className="dm-button" href={traceLink('trace_source',row.id)} target="_blank" rel="noopener">Review runs ↗</a>}
                      <button
                        type="button"
                        className="dm-button dm-button-secondary"
                        onClick={() =>
                          openReviewPanel({
                            sourceId: row.id,
                            sourceKind: 'published',
                            initialMode: 'review',
                            label: row.name,
                            initialStrategy: rowStrategy,
                            hasLiveDelivery: hasList && row.delivery_enabled,
                          })
                        }
                      >
                        Review strategy
                      </button>
                      <button
                        type="button"
                        className="dm-button dm-button-secondary"
                        onClick={() =>
                          openReviewPanel({
                            sourceId: row.id,
                            sourceKind: 'published',
                            initialMode: 'propose',
                            label: row.name,
                            initialStrategy: rowStrategy,
                            hasLiveDelivery: hasList && row.delivery_enabled,
                          })
                        }
                      >
                        Propose changes
                      </button>
                      <button
                        type="button"
                        className="dm-button dm-button-secondary"
                        onClick={() => onOpenMarketoSetup(row)}
                      >
                        Marketo setup <ArrowRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {open && (
        <dialog
          ref={dialogRef}
          className="sd-dialog"
          aria-labelledby="sd-dialog-title"
          aria-describedby="sd-dialog-subtitle"
          onCancel={(event) => {
            event.preventDefault();
            onClose();
          }}
          onClick={(event) => {
            if (event.target === dialogRef.current) onClose();
          }}
        >
          <div className="sd-dialog-shell">
            <div className="sd-dialog-header">
              <div>
                <h2 id="sd-dialog-title">Draft strategy</h2>
                <p id="sd-dialog-subtitle">
                  Set the audience rules and preview who qualifies. Publishing a rule does not send email.
                </p>
              </div>
              <button
                type="button"
                className="dm-button dm-button-secondary sd-close-btn"
                aria-label="Close draft strategy"
                onClick={onClose}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="sd-dialog-body">
              {demo && (
                <div className="dm-notice" role="status">
                  <span>Read-only demo · Drafts and previews use sample accounts. No live agent or delivery.</span>
                </div>
              )}

              {!demo && catalogError && (
                <div className="dm-notice dm-notice-warning" role="alert">
                  {catalogError}{' '}
                  <button
                    type="button"
                    className="dm-button dm-button-secondary"
                    onClick={() => void loadCatalog()}
                  >
                    Retry
                  </button>
                </div>
              )}

              {!demo && catalog && !catalog.can_manage && (
                <div className="dm-notice" role="status">
                  Workspace owner permissions are required to draft or publish strategies.
                </div>
              )}

              {publishedFeedback && (
                <div className="dm-notice" role="status">
                  <div className="sd-actions-row">
                    <span>
                      <CheckCircle2
                        size={15}
                        aria-hidden="true"
                        style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }}
                      />
                      Published rule <strong>{publishedFeedback.name}</strong>. Marketo list
                      mapping and delivery remain separate and paused until explicitly enabled.
                    </span>
                    <button
                      type="button"
                      className="dm-button dm-button-primary"
                      onClick={() => {
                        onOpenMarketoSetup(publishedFeedback);
                        onClose();
                      }}
                    >
                      Open Marketo setup <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {/* Step 1: Strategy assistant or template start */}
              <section className="sd-section sd-section-muted" aria-labelledby="sd-assistant-heading">
                <div className="sd-section-head">
                  <h3 id="sd-assistant-heading">Strategy assistant</h3>
                  <span className="sd-char-count">
                    {brief.length} / {MAX_BRIEF_CHARS}
                  </span>
                </div>
                <p className="sd-section-sub">
                  Describe the audience goal in one or two sentences to draft starting criteria, or
                  start directly from a Marketo template.
                </p>

                {!demo && catalog && !catalog.can_generate && (
                  <div className="dm-notice dm-notice-warning" role="status">
                    {catalog.generator_note ||
                      'Strategy assistant is currently unavailable. You can still start with a template below.'}
                  </div>
                )}

                  <label className="sd-field" htmlFor="sd-need">
                    Buying need
                    <select
                      id="sd-need"
                      value={draft.need_key}
                      disabled={generating || !needs.length}
                      onChange={(event) => updateDraft({ need_key: event.target.value })}
                    >
                      {needs.length === 0 ? (
                        <option value="">
                          {catalogLoading ? 'Loading needs…' : 'No buying needs available'}
                        </option>
                      ) : (
                        needs.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.label}
                          </option>
                        ))
                      )}
                    </select>
                  </label>
                <DraftingSkillChoice id="sd-authoring-skill" skills={authoringSkills} value={selectedSkillId}
                  onChange={setSelectedSkillId} loading={skillsLoading} busy={generating} error={skillsError}/>
                {skillsError && (
                  <p className="sd-section-sub" role="alert">
                    {skillsError}{' '}
                    <button
                      type="button"
                      className="dm-button dm-button-secondary"
                      onClick={() => setSkillsReloadTick((v) => v + 1)}
                    >
                      Retry
                    </button>
                  </p>
                )}

                <label className="sd-field" htmlFor="sd-goal-brief">
                  Goal for the draft
                  <textarea
                    id="sd-goal-brief"
                    rows={2}
                    maxLength={MAX_BRIEF_CHARS}
                    placeholder="e.g. Follow up with cloud security accounts that attended a recent event and show strong buying fit."
                    value={brief}
                    disabled={generating}
                    onChange={(event) => {
                      setBrief(event.target.value.slice(0, MAX_BRIEF_CHARS));
                      setGenerateError(null);
                    }}
                  />
                </label>

                <div className="sd-actions-row">
                  <button
                    type="button"
                    className="dm-button dm-button-primary"
                    disabled={generating || skillsLoading || unavailable || !canUseAssistant || !brief.trim() || !draft.need_key}
                    onClick={() => void handleDraftFromGoal()}
                  >
                    {generating ? (
                      <>
                        <RefreshCw size={15} className="animate-spin" aria-hidden="true" />{' '}
                        Drafting…
                      </>
                    ) : (
                      <>
                        <Sparkles size={15} aria-hidden="true" /> Draft from goal
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="dm-button dm-button-secondary"
                    disabled={generating || (!demo && catalogLoading)}
                    onClick={handleStartWithTemplate}
                  >
                    Start with template
                  </button>
                </div>

                {generateStatus && (
                  <p className="sd-section-sub" role="status" aria-live="polite">
                    {generateStatus}
                  </p>
                )}
                {((!demo && lastGeneratedJobId) || (demo && sampleDraftGenerated)) && !generating && (
                  <div className="sd-actions-row">
                    <button
                      type="button"
                      className="dm-button dm-button-secondary"
                      onClick={() =>
                        openReviewPanel({
                          sourceId: demo ? 'sample-draft' : lastGeneratedJobId || 'draft',
                          sourceKind: demo ? 'sample_draft' : 'draft_job',
                          initialMode: 'review',
                          label: draft.name,
                          initialStrategy: draft,
                        })
                      }
                    >
                      Review strategy
                    </button>
                    <button
                      type="button"
                      className="dm-button dm-button-secondary"
                      onClick={() =>
                        openReviewPanel({
                          sourceId: demo ? 'sample-draft' : lastGeneratedJobId || 'draft',
                          sourceKind: demo ? 'sample_draft' : 'draft_job',
                          initialMode: 'propose',
                          label: draft.name,
                          initialStrategy: draft,
                        })
                      }
                    >
                      Propose changes
                    </button>
                  </div>
                )}
                {runId&&<a className="dm-button" href={traceLink('trace_job',runId)} target="_blank" rel="noopener">Inspect run ↗</a>}
                {generateError && (
                  <div className="dm-notice dm-notice-warning" role="alert">
                    {generateError}
                  </div>
                )}
              </section>

              {/* Step 2: Editable strategy criteria + fixed workflow */}
              <section className="sd-section" aria-labelledby="sd-fields-heading">
                <div className="sd-section-head">
                  <h3 id="sd-fields-heading">Strategy criteria</h3>
                </div>

                <label className="sd-field" htmlFor="sd-name">
                  Strategy name
                  <input
                    ref={nameInputRef}
                    id="sd-name"
                    type="text"
                    maxLength={MAX_NAME_CHARS}
                    placeholder="e.g. Cloud security — Event follow-up"
                    value={draft.name}
                    onChange={(event) => updateDraft({ name: event.target.value })}
                  />
                </label>

                <div className="sd-field-grid">
                  <label className="sd-field" htmlFor="sd-template">
                    Marketo template
                    <select
                      id="sd-template"
                      value={draft.template}
                      onChange={(event) => updateDraft({ template: event.target.value })}
                    >
                      {templates.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>


                </div>

                <div className="sd-field-grid">
                  <label className="sd-field" htmlFor="sd-min-fit">
                    <span className="sd-field-head">
                      <span>Minimum fit</span>
                      <strong>{draft.min_fit} / 100</strong>
                    </span>
                    <input
                      id="sd-min-fit"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={draft.min_fit}
                      onChange={(event) => updateDraft({ min_fit: Number(event.target.value) })}
                    />
                  </label>

                  <label className="sd-field" htmlFor="sd-min-intent">
                    <span className="sd-field-head">
                      <span>Minimum intent</span>
                      <strong>{draft.min_intent} / 100</strong>
                    </span>
                    <input
                      id="sd-min-intent"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={draft.min_intent}
                      onChange={(event) => updateDraft({ min_intent: Number(event.target.value) })}
                    />
                  </label>
                </div>

                <dl className="sd-fixed-workflow" aria-label="Fixed strategy workflow">
                  <div>
                    <dt>Workflow lane</dt>
                    <dd>Marketing nurture</dd>
                  </div>
                  <div>
                    <dt>Eligibility checks</dt>
                    <dd>Recent activity and consent</dd>
                  </div>
                  <div>
                    <dt>Marketo scope</dt>
                    <dd>Marketo static-list membership</dd>
                  </div>
                </dl>

                <div className="sd-actions-row">
                  <button
                    type="button"
                    className="dm-button dm-button-primary"
                    disabled={previewing || !draftValid || (!demo && !canManage)}
                    onClick={() => void handleRunPreview()}
                  >
                    {previewing ? (
                      <>
                        <RefreshCw size={15} className="animate-spin" aria-hidden="true" />{' '}
                        Checking eligibility…
                      </>
                    ) : previewIsStale ? (
                      'Refresh eligibility preview'
                    ) : (
                      'Preview eligibility'
                    )}
                  </button>
                  {previewIsStale && (
                    <span className="sd-section-sub" role="status">
                      Criteria changed — run a fresh preview before publishing.
                    </span>
                  )}
                </div>

                {previewError && (
                  <div className="dm-notice dm-notice-warning" role="alert">
                    {previewError}
                  </div>
                )}
              </section>

              {/* Step 3: Eligibility preview results */}
              {preview && (
                <section className="sd-section" aria-labelledby="sd-preview-heading" aria-live="polite">
                  <div className="sd-section-head">
                    <h3 id="sd-preview-heading" tabIndex={-1} style={{scrollMarginTop:20}}>
                      {demo ? 'Sample eligibility preview' : 'Eligibility preview'}
                    </h3>
                    {previewIsStale && (
                      <span className="sd-state is-warn">Outdated · re-run preview</span>
                    )}
                  </div>

                  <div className="sd-totals">
                    <div>
                      <span>Qualifying accounts</span>
                      <strong>{preview.qualifying}</strong>
                    </div>
                    <div>
                      <span>Excluded accounts</span>
                      <strong>{preview.excluded}</strong>
                    </div>
                    <div>
                      <span>Qualifying contacts (count)</span>
                      <strong>{qualifyingContactTotal}</strong>
                    </div>
                  </div>

                  {previewIsFresh && <StrategyQuality evidence={{qualifying:preview.qualifying,excluded:preview.excluded,contacts:qualifyingContactTotal,blocked:preview.publish_blocker}}/>}
                  {previewIsFresh && preview.qualifying === 0 && (
                    <p
                      role="status"
                      className={
                        preview.accounts.length === 0
                          ? 'dm-notice'
                          : 'dm-notice dm-notice-warning'
                      }
                    >
                      {preview.accounts.length === 0
                        ? 'Zero accounts currently exist to match this rule. It is ready for future matches as accounts are scored. Publishing saves the rule only; Marketo delivery stays paused until a static list is mapped and enabled.'
                        : 'No current accounts qualify. You can still adjust the criteria or publish this rule for future matches; publishing does not enable Marketo delivery.'}
                    </p>
                  )}
                  {preview.publish_blocker && (
                    <div className="dm-notice dm-notice-warning" role="status">
                      {preview.publish_blocker}
                    </div>
                  )}

                  {preview.blocker_counts.length > 0 && (
                    <div>
                      <p className="sd-section-sub" style={{ marginBottom: 8 }}>
                        Exclusion reasons (select to filter):
                      </p>
                      <div className="sd-reason-groups" role="group" aria-label="Filter by exclusion reason">
                        {preview.blocker_counts.map((item) => {
                          const active = reasonFilter === item.reason;
                          return (
                            <button
                              key={item.reason}
                              type="button"
                              className="sd-reason-btn"
                              aria-pressed={active}
                              onClick={() => {
                                setReasonFilter(active ? null : item.reason);
                                if (!active) setStatusFilter('excluded');
                              }}
                            >
                              <span>{item.reason}</span>
                              <strong>({item.count})</strong>
                            </button>
                          );
                        })}
                        {reasonFilter && (
                          <button
                            type="button"
                            className="sd-reason-btn"
                            onClick={() => setReasonFilter(null)}
                          >
                            Clear reason
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="sd-filter-bar">
                    <div className="sd-status-tabs" role="group" aria-label="Filter accounts by status">
                      <button
                        type="button"
                        aria-pressed={statusFilter === 'all'}
                        onClick={() => {
                          setStatusFilter('all');
                          setReasonFilter(null);
                        }}
                      >
                        All ({preview.accounts.length})
                      </button>
                      <button
                        type="button"
                        aria-pressed={statusFilter === 'qualifies'}
                        onClick={() => {
                          setStatusFilter('qualifies');
                          setReasonFilter(null);
                        }}
                      >
                        Qualifying ({preview.qualifying})
                      </button>
                      <button
                        type="button"
                        aria-pressed={statusFilter === 'excluded'}
                        onClick={() => setStatusFilter('excluded')}
                      >
                        Excluded ({preview.excluded})
                      </button>
                    </div>

                    <label className="sd-field" style={{ flex: '1 1 200px', maxWidth: 260 }}>
                      <span className="sr-only">Filter preview accounts</span>
                      <input
                        type="search"
                        placeholder="Filter domain or reason…"
                        value={domainFilter}
                        onChange={(event) => setDomainFilter(event.target.value)}
                      />
                    </label>
                  </div>

                  {filteredPreviewAccounts.length === 0 ? (
                    <p className="sd-section-sub">
                      {preview.accounts.length === 0
                        ? 'No accounts exist yet to evaluate. Future accounts matching these criteria will appear here once scored.'
                        : 'No accounts match the active filter.'}
                    </p>
                  ) : (
                    <div className="sd-table-wrap">
                      <table className="sd-table">
                        <thead>
                          <tr>
                            <th scope="col">Account</th>
                            <th scope="col">Status</th>
                            <th scope="col">Reason</th>
                            <th scope="col">Contacts</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredPreviewAccounts.map((row) => (
                            <tr key={`${row.domain}:${row.need_key}`}>
                              <td>
                                <strong>{row.domain}</strong>
                              </td>
                              <td>
                                <span
                                  className={`sd-row-status ${
                                    row.status === 'qualifies' ? 'is-qualifies' : 'is-excluded'
                                  }`}
                                >
                                  {row.status === 'qualifies' ? 'Qualifies' : 'Excluded'}
                                </span>
                              </td>
                              <td>{row.reason}</td>
                              <td>
                                {row.contacts} {row.contacts === 1 ? 'contact' : 'contacts'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {publishError && (
                <div className="dm-notice dm-notice-warning" role="alert">
                  {publishError}
                </div>
              )}
            </div>

            <div className="sd-dialog-footer">
              <p className="sd-footer-note">
                {demo
                  ? 'Publishing is disabled in read-only sample mode.'
                  : 'Publishing saves this nurture rule only. Marketo list mapping and delivery remain separate and paused until explicitly enabled.'}
              </p>
              <div className="sd-actions-row">
                <button type="button" className="dm-button dm-button-secondary" onClick={onClose}>
                  Close
                </button>
                <button
                  type="button"
                  className="dm-button dm-button-primary"
                  disabled={
                    demo ||
                    !canManage ||
                    publishing ||
                    !draftValid ||
                    !previewIsFresh ||
                    !preview?.can_publish
                  }
                  onClick={() => void handlePublish()}
                >
                  {publishing ? 'Publishing…' : 'Publish strategy'}
                </button>
              </div>
            </div>
          </div>
        </dialog>
      )}

      <StrategyReviewPanel
        target={reviewTarget}
        demo={demo}
        canManage={canManage}
        canGenerate={Boolean(catalog?.can_generate)}
        generatorNote={catalog?.generator_note}
        catalog={catalog}
        skills={authoringSkills}
        selectedSkillId={selectedSkillId}
        onSelectSkillId={setSelectedSkillId}
        skillsLoading={skillsLoading}
        skillsError={skillsError}
        onReloadSkills={() => setSkillsReloadTick((v) => v + 1)}
        onClose={() => setReviewTarget(null)}
        onPublishedRevision={() => {
          void loadCatalog();
          onPublished?.();
        }}
        onOpenMarketoSetup={(row) => {
          onOpenMarketoSetup(row);
          setReviewTarget(null);
        }}
      />
    </>
  );
};
