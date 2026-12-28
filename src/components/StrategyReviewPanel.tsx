import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  GitCompareArrows,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DEFAULT_TEMPLATES,
  DEMO_SAMPLE_ACCOUNTS,
  DEMO_SAMPLE_CATALOG,
  KNOWN_TEMPLATE_LABELS,
  buildLocalSamplePreview,
  clampScore,
  fetchStrategyJob,
  fingerprintStrategy,
  formatCodeLabel,
  makeRequestKey,
  postStrategyAction,
  type AuthoringSkillRecord,
  type PublishedStrategyRow,
  type StrategyCatalogResponse,
  type StrategyDraft,
  type StrategyGenerateJob,
  type StrategyPreviewAccount,
  type StrategyPreviewBlockerCount,
  type StrategyPreviewResult,
} from './StrategyDraftPanel';
import './strategy-draft.css';

export type StrategyReviewMode = 'review' | 'propose';

export type StrategyTransition = 'added' | 'dropped' | 'retained' | 'excluded';

export interface StrategyReviewBaseline {
  source_id: string;
  strategy: StrategyDraft;
  preview: StrategyPreviewResult;
}

export interface StrategyFieldChange {
  field: string;
  before: string | number | null;
  after: string | number | null;
}

export interface StrategyComparisonRow {
  domain: string;
  transition: StrategyTransition;
  before: StrategyPreviewAccount | null;
  after: StrategyPreviewAccount | null;
}

export interface StrategyComparisonCounts {
  added: number;
  dropped: number;
  retained: number;
  excluded: number;
}

export interface StrategyComparisonResult {
  baseline: StrategyDraft;
  proposed: StrategyDraft;
  rows: StrategyComparisonRow[];
  counts: StrategyComparisonCounts;
  changes: StrategyFieldChange[];
  token: string;
  can_publish: boolean;
  publish_blocker: string | null;
}

export interface StrategyReviewTarget {
  sourceId: string;
  sourceKind: 'published' | 'draft_job' | 'sample_draft';
  initialMode: StrategyReviewMode;
  initialStrategy?: StrategyDraft;
  label?: string;
  hasLiveDelivery?: boolean;
}

interface StrategyReviewPanelProps {
  target: StrategyReviewTarget | null;
  demo: boolean;
  canManage: boolean;
  canGenerate: boolean;
  generatorNote?: string;
  catalog: StrategyCatalogResponse | null;
  skills?: AuthoringSkillRecord[];
  selectedSkillId?: string;
  onSelectSkillId?: (skillId: string) => void;
  skillsLoading?: boolean;
  skillsError?: string | null;
  onReloadSkills?: () => void;
  onClose: () => void;
  onPublishedRevision: (published: PublishedStrategyRow) => void;
  onOpenMarketoSetup: (strategy: PublishedStrategyRow) => void;
}

const MAX_INTENT_CHARS = 300;
const MAX_NAME_CHARS = 120;
const POLL_INTERVAL_MS = 2500;
const MAX_POLL_ATTEMPTS = 40;

const FIELD_LABELS: Record<string, string> = {
  name: 'Strategy name',
  need_key: 'Buying need',
  template: 'Marketo template',
  min_fit: 'Minimum fit',
  min_intent: 'Minimum intent',
};

const TRANSITION_LABELS: Record<StrategyTransition, string> = {
  added: 'Added',
  dropped: 'Dropped',
  retained: 'Retained',
  excluded: 'Still excluded',
};

function isPendingJobStatus(status: string): boolean {
  const normalized = status.trim().toLowerCase();
  return normalized === 'queued' || normalized === 'running' || normalized === 'pending';
}

function isFailedJobStatus(status: string): boolean {
  const normalized = status.trim().toLowerCase();
  return normalized === 'failed' || normalized === 'error' || normalized === 'cancelled';
}

function isStaleComparisonError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('stale') ||
    lower.includes('outdated') ||
    lower.includes('expired') ||
    lower.includes('preview_token') ||
    lower.includes('preview token') ||
    lower.includes('re-run') ||
    lower.includes('refresh')
  );
}

function normalizeIncomingStrategy(
  raw: Partial<StrategyDraft> | null | undefined,
  fallback: StrategyDraft
): StrategyDraft {
  return {
    name:
      typeof raw?.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, MAX_NAME_CHARS)
        : fallback.name,
    need_key:
      typeof raw?.need_key === 'string' && raw.need_key.trim()
        ? raw.need_key.trim()
        : fallback.need_key,
    template:
      typeof raw?.template === 'string' && raw.template.trim()
        ? raw.template.trim()
        : fallback.template,
    min_fit: clampScore(raw?.min_fit, fallback.min_fit),
    min_intent: clampScore(raw?.min_intent, fallback.min_intent),
  };
}

function buildLocalSampleRevision(
  baseline: StrategyDraft,
  requestText: string
): { draft: StrategyDraft; summary: string } {
  const lower = requestText.toLowerCase();
  const tighter =
    lower.includes('tight') ||
    lower.includes('strict') ||
    lower.includes('higher') ||
    lower.includes('raise') ||
    lower.includes('narrow') ||
    lower.includes('focus');
  const looser =
    lower.includes('broad') ||
    lower.includes('lower') ||
    lower.includes('more') ||
    lower.includes('expand') ||
    lower.includes('relax');

  const deltaFit = tighter ? 10 : looser ? -10 : -5;
  const deltaIntent = tighter ? 10 : looser ? -10 : -5;

  const nextFit = clampScore(baseline.min_fit + deltaFit, baseline.min_fit);
  const nextIntent = clampScore(baseline.min_intent + deltaIntent, baseline.min_intent);
  const suffix = tighter ? 'Focused' : 'Expanded';
  const baseName = baseline.name.replace(/\s*\((Focused|Expanded)\)$/i, '').trim();

  return {
    draft: {
      ...baseline,
      name: `${baseName} (${suffix})`.slice(0, MAX_NAME_CHARS),
      min_fit: nextFit,
      min_intent: nextIntent,
    },
    summary: tighter
      ? `Sample proposal raised thresholds to Fit ≥ ${nextFit} and Intent ≥ ${nextIntent} to focus on higher-readiness accounts.`
      : `Sample proposal adjusted thresholds to Fit ≥ ${nextFit} and Intent ≥ ${nextIntent} to widen eligible account coverage.`,
  };
}

function buildLocalSampleComparison(
  baseline: StrategyDraft,
  proposed: StrategyDraft
): StrategyComparisonResult {
  const beforePreview = buildLocalSamplePreview(baseline);
  const afterPreview = buildLocalSamplePreview(proposed);

  const beforeMap = new Map(beforePreview.accounts.map((row) => [row.domain, row]));
  const afterMap = new Map(afterPreview.accounts.map((row) => [row.domain, row]));
  const allDomains = Array.from(
    new Set([
      ...DEMO_SAMPLE_ACCOUNTS.map((acc) => acc.domain),
      ...beforeMap.keys(),
      ...afterMap.keys(),
    ])
  );

  const counts: StrategyComparisonCounts = {
    added: 0,
    dropped: 0,
    retained: 0,
    excluded: 0,
  };

  const rows: StrategyComparisonRow[] = allDomains.map((domain) => {
    const before = beforeMap.get(domain) || null;
    const after = afterMap.get(domain) || null;
    const wasQual = before?.status === 'qualifies';
    const isQual = after?.status === 'qualifies';

    let transition: StrategyTransition;
    if (!wasQual && isQual) transition = 'added';
    else if (wasQual && !isQual) transition = 'dropped';
    else if (wasQual && isQual) transition = 'retained';
    else transition = 'excluded';

    counts[transition] += 1;
    return { domain, transition, before, after };
  });

  const changes: StrategyFieldChange[] = [];
  const fields: Array<keyof StrategyDraft> = ['name', 'template', 'need_key', 'min_fit', 'min_intent'];
  for (const field of fields) {
    if (baseline[field] !== proposed[field]) {
      changes.push({
        field,
        before: baseline[field],
        after: proposed[field],
      });
    }
  }

  return {
    baseline,
    proposed,
    rows,
    counts,
    changes,
    token: '',
    can_publish: false,
    publish_blocker: 'Publishing revisions is disabled in read-only sample mode.',
  };
}

function normalizeComparisonPayload(
  raw: Partial<StrategyComparisonResult> | null | undefined,
  baselineFallback: StrategyDraft,
  proposedFallback: StrategyDraft
): StrategyComparisonResult {
  const rows: StrategyComparisonRow[] = Array.isArray(raw?.rows)
    ? raw.rows.map((row) => {
        const t = row?.transition;
        const transition: StrategyTransition =
          t === 'added' || t === 'dropped' || t === 'retained' || t === 'excluded'
            ? t
            : 'excluded';
        return {
          domain: String(row?.domain || ''),
          transition,
          before: row?.before || null,
          after: row?.after || null,
        };
      })
    : [];

  const computedCounts: StrategyComparisonCounts = {
    added: rows.filter((r) => r.transition === 'added').length,
    dropped: rows.filter((r) => r.transition === 'dropped').length,
    retained: rows.filter((r) => r.transition === 'retained').length,
    excluded: rows.filter((r) => r.transition === 'excluded').length,
  };

  const rawCounts = raw?.counts;
  const counts: StrategyComparisonCounts = {
    added: typeof rawCounts?.added === 'number' ? rawCounts.added : computedCounts.added,
    dropped: typeof rawCounts?.dropped === 'number' ? rawCounts.dropped : computedCounts.dropped,
    retained: typeof rawCounts?.retained === 'number' ? rawCounts.retained : computedCounts.retained,
    excluded: typeof rawCounts?.excluded === 'number' ? rawCounts.excluded : computedCounts.excluded,
  };

  const changes: StrategyFieldChange[] = Array.isArray(raw?.changes)
    ? raw.changes.map((item) => ({
        field: String(item?.field || ''),
        before: item?.before ?? null,
        after: item?.after ?? null,
      }))
    : [];

  return {
    baseline: normalizeIncomingStrategy(raw?.baseline, baselineFallback),
    proposed: normalizeIncomingStrategy(raw?.proposed, proposedFallback),
    rows,
    counts,
    changes,
    token: typeof raw?.token === 'string' ? raw.token : '',
    can_publish: Boolean(raw?.can_publish),
    publish_blocker: typeof raw?.publish_blocker === 'string' && raw.publish_blocker.trim()
      ? raw.publish_blocker.trim()
      : null,
  };
}

export const StrategyReviewPanel: React.FC<StrategyReviewPanelProps> = ({
  target,
  demo,
  canManage,
  canGenerate,
  generatorNote,
  catalog,
  skills = [],
  selectedSkillId = '',
  onSelectSkillId,
  skillsLoading = false,
  skillsError = null,
  onReloadSkills,
  onClose,
  onPublishedRevision,
  onOpenMarketoSetup,
}) => {
  const [mode, setMode] = useState<StrategyReviewMode>(target?.initialMode || 'review');

  // Baseline inspection state
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [baseline, setBaseline] = useState<StrategyReviewBaseline | null>(null);

  // Baseline account evidence filters (Review mode)
  const [baseStatusFilter, setBaseStatusFilter] = useState<'all' | 'qualifies' | 'excluded'>('all');
  const [baseReasonFilter, setBaseReasonFilter] = useState<string | null>(null);
  const [baseSearch, setBaseSearch] = useState('');

  // Pi Review job state
  const [reviewQuestion, setReviewQuestion] = useState('');
  const [reviewRunning, setReviewRunning] = useState(false);
  const [reviewStatus, setReviewStatus] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSummary, setReviewSummary] = useState<string | null>(null);
  const [reviewSuggestedDraft, setReviewSuggestedDraft] = useState<StrategyDraft | null>(null);

  // Propose revision job + editable proposed fields
  const [revisionIntent, setRevisionIntent] = useState('');
  const [revising, setRevising] = useState(false);
  const [reviseStatus, setReviseStatus] = useState<string | null>(null);
  const [reviseError, setReviseError] = useState<string | null>(null);
  const [reviseSummary, setReviseSummary] = useState<string | null>(null);
  const [proposed, setProposed] = useState<StrategyDraft | null>(null);

  // Comparison state
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<StrategyComparisonResult | null>(null);
  const [comparisonFingerprint, setComparisonFingerprint] = useState<string | null>(null);
  const [transitionFilter, setTransitionFilter] = useState<'all' | StrategyTransition>('all');
  const [compareSearch, setCompareSearch] = useState('');

  // Publish revision state
  const [confirmRevision, setConfirmRevision] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishedResult, setPublishedResult] = useState<PublishedStrategyRow | null>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const pollTimerRef = useRef<number | null>(null);
  const pollAbortRef = useRef<AbortController | null>(null);
  const proposedNameRef = useRef<HTMLInputElement>(null);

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

  const templates = catalog?.templates?.length ? catalog.templates : DEFAULT_TEMPLATES;
  const needs = catalog?.needs?.length ? catalog.needs : demo ? DEMO_SAMPLE_CATALOG.needs : [];

  const templateLabel = useCallback(
    (id: string) =>
      templates.find((item) => item.id === id)?.label ||
      KNOWN_TEMPLATE_LABELS[id] ||
      formatCodeLabel(id),
    [templates]
  );

  const needLabel = useCallback(
    (id: string) => needs.find((item) => item.id === id)?.label || formatCodeLabel(id),
    [needs]
  );

  const formatChangeValue = useCallback(
    (field: string, value: string | number | null): string => {
      if (value === null || value === undefined || value === '') return '—';
      if (field === 'template') return templateLabel(String(value));
      if (field === 'need_key') return needLabel(String(value));
      if (field === 'min_fit' || field === 'min_intent') return `${value} / 100`;
      return String(value);
    },
    [templateLabel, needLabel]
  );

  const loadBaseline = useCallback(
    async (activeTarget: StrategyReviewTarget) => {
      setInspectLoading(true);
      setInspectError(null);

      if (demo || activeTarget.sourceKind === 'sample_draft') {
        const sampleStrategy: StrategyDraft = activeTarget.initialStrategy || {
          name: activeTarget.label || 'Cloud security — Sample event follow-up',
          need_key: DEMO_SAMPLE_CATALOG.needs[0].id,
          template: 'EVENT_FOLLOW_UP',
          min_fit: 70,
          min_intent: 60,
        };
        const samplePreview = buildLocalSamplePreview(sampleStrategy);
        setBaseline({
          source_id: activeTarget.sourceId,
          strategy: sampleStrategy,
          preview: samplePreview,
        });
        setProposed((prev) => prev || sampleStrategy);
        setInspectLoading(false);
        return;
      }

      try {
        const data = await postStrategyAction<{
          review?: {
            source_id?: string;
            strategy?: Partial<StrategyDraft>;
            preview?: StrategyPreviewResult;
          };
        }>({
          action: 'inspect',
          source_id: activeTarget.sourceId,
        });

        const reviewData = data?.review;
        if (!reviewData?.strategy || !reviewData?.preview) {
          throw new Error('Strategy inspection returned an incomplete baseline.');
        }

        const fallbackStrategy: StrategyDraft = activeTarget.initialStrategy || {
          name: activeTarget.label || 'Untitled strategy',
          need_key: '',
          template: 'EVENT_FOLLOW_UP',
          min_fit: 60,
          min_intent: 55,
        };
        const normalizedStrategy = normalizeIncomingStrategy(reviewData.strategy, fallbackStrategy);
        const normalizedPreview: StrategyPreviewResult = {
          token: typeof reviewData.preview.token === 'string' ? reviewData.preview.token : '',
          qualifying: Number(reviewData.preview.qualifying || 0),
          excluded: Number(reviewData.preview.excluded || 0),
          accounts: Array.isArray(reviewData.preview.accounts) ? reviewData.preview.accounts : [],
          blocker_counts: Array.isArray(reviewData.preview.blocker_counts)
            ? reviewData.preview.blocker_counts
            : [],
          can_publish: Boolean(reviewData.preview.can_publish),
          publish_blocker:
            typeof reviewData.preview.publish_blocker === 'string'
              ? reviewData.preview.publish_blocker
              : null,
        };

        setBaseline({
          source_id: reviewData.source_id || activeTarget.sourceId,
          strategy: normalizedStrategy,
          preview: normalizedPreview,
        });
        setProposed((prev) => prev || normalizedStrategy);
      } catch (err) {
        setInspectError(
          err instanceof Error ? err.message : 'Could not inspect baseline strategy.'
        );
      } finally {
        setInspectLoading(false);
      }
    },
    [demo]
  );

  // Reset per-target state and open dialog cleanly
  useEffect(() => {
    if (!target) {
      stopPolling();
      setReviewRunning(false);
      setRevising(false);
      return;
    }

    setMode(target.initialMode);
    setBaseline(null);
    setInspectError(null);
    setBaseStatusFilter('all');
    setBaseReasonFilter(null);
    setBaseSearch('');

    setReviewQuestion('');
    setReviewRunning(false);
    setReviewStatus(null);
    setReviewError(null);
    setReviewSummary(null);
    setReviewSuggestedDraft(null);

    setRevisionIntent('');
    setRevising(false);
    setReviseStatus(null);
    setReviseError(null);
    setReviseSummary(null);
    setProposed(target.initialStrategy || null);

    setComparing(false);
    setCompareError(null);
    setComparison(null);
    setComparisonFingerprint(null);
    setTransitionFilter('all');
    setCompareSearch('');

    setConfirmRevision(false);
    setPublishing(false);
    setPublishError(null);
    setPublishedResult(null);

    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    void loadBaseline(target);

    return () => {
      stopPolling();
      if (dialog?.open) dialog.close();
    };
  }, [target, loadBaseline, stopPolling]);

  const runCompare = useCallback(
    async (candidateStrategy: StrategyDraft) => {
      if (!target || !baseline) return;
      const normalized: StrategyDraft = {
        name: candidateStrategy.name.trim(),
        need_key: candidateStrategy.need_key,
        template: candidateStrategy.template,
        min_fit: clampScore(candidateStrategy.min_fit, baseline.strategy.min_fit),
        min_intent: clampScore(candidateStrategy.min_intent, baseline.strategy.min_intent),
      };
      if (!normalized.name || !normalized.need_key || !normalized.template) {
        setCompareError('Enter a strategy name before comparing against the baseline.');
        return;
      }

      const fp = fingerprintStrategy(normalized);
      setCompareError(null);
      setPublishError(null);
      setConfirmRevision(false);

      if (demo || target.sourceKind === 'sample_draft') {
        const localComparison = buildLocalSampleComparison(baseline.strategy, normalized);
        setComparison(localComparison);
        setComparisonFingerprint(fp);
        setTransitionFilter('all');
        setCompareSearch('');
        return;
      }

      setComparing(true);
      try {
        const data = await postStrategyAction<{
          comparison?: Partial<StrategyComparisonResult>;
        }>({
          action: 'compare',
          source_id: baseline.source_id || target.sourceId,
          strategy: normalized,
        });
        if (!data?.comparison) {
          throw new Error('Comparison returned an empty response.');
        }
        const normalizedComparison = normalizeComparisonPayload(
          data.comparison,
          baseline.strategy,
          normalized
        );
        setComparison(normalizedComparison);
        setComparisonFingerprint(fp);
        setTransitionFilter('all');
        setCompareSearch('');
      } catch (err) {
        setComparison(null);
        setComparisonFingerprint(null);
        setCompareError(
          err instanceof Error ? err.message : 'Could not compare proposed changes.'
        );
      } finally {
        setComparing(false);
      }
    },
    [target, baseline, demo]
  );

  const pollStrategyJob = useCallback(
    (
      jobId: string,
      onUpdate: (job: StrategyGenerateJob) => boolean,
      onFail: (message: string) => void
    ) => {
      let attempts = 0;
      const pollOnce = () => {
        attempts += 1;
        if (attempts > MAX_POLL_ATTEMPTS) {
          stopPolling();
          onFail('Request timed out while waiting for the strategy assistant. Try again.');
          return;
        }
        const controller = new AbortController();
        pollAbortRef.current = controller;
        void fetchStrategyJob(jobId, controller.signal)
          .then(({ job }) => {
            if (controller.signal.aborted) return;
            if (!onUpdate(job)) {
              pollTimerRef.current = window.setTimeout(pollOnce, POLL_INTERVAL_MS);
            }
          })
          .catch((err) => {
            if (controller.signal.aborted) return;
            stopPolling();
            onFail(err instanceof Error ? err.message : 'Could not check assistant job status.');
          });
      };
      pollTimerRef.current = window.setTimeout(pollOnce, POLL_INTERVAL_MS);
    },
    [stopPolling]
  );

  const handleRunReview = async () => {
    if (!target || !baseline) return;
    const trimmed = reviewQuestion.trim();
    if (trimmed.length > MAX_INTENT_CHARS) {
      setReviewError(`Keep the question under ${MAX_INTENT_CHARS} characters.`);
      return;
    }

    stopPolling();
    setReviewError(null);
    setReviewStatus(null);
    setReviewSummary(null);
    setReviewSuggestedDraft(null);

    if (demo || target.sourceKind === 'sample_draft') {
      const topBlocker = baseline.preview.blocker_counts[0];
      const note = topBlocker
        ? `Sample review: ${baseline.preview.qualifying} accounts currently qualify and ${baseline.preview.excluded} are excluded. Most common blocker: "${topBlocker.reason}" (${topBlocker.count}).`
        : `Sample review: ${baseline.preview.qualifying} accounts currently qualify under Fit ≥ ${baseline.strategy.min_fit} and Intent ≥ ${baseline.strategy.min_intent}.`;
      setReviewSummary(
        trimmed
          ? `${note} Question noted locally ("${trimmed}") — no external review call was made in sample mode.`
          : `${note} Read-only sample inspection only.`
      );
      return;
    }

    if (!canManage || !canGenerate) {
      setReviewError(
        generatorNote || 'Strategy review assistant is currently unavailable for this workspace.'
      );
      return;
    }

    setReviewRunning(true);
    setReviewStatus('Running strategy review…');

    try {
      const started = await postStrategyAction<{ job?: StrategyGenerateJob }>({
        action: 'review',
        source_id: baseline.source_id || target.sourceId,
        intent: trimmed,
        request_key: makeRequestKey(),
        ...(selectedSkillId ? { skill_id: selectedSkillId } : {}),
      });

      const handleJob = (job: StrategyGenerateJob): boolean => {
        const status = (job.status || '').toLowerCase();
        if (isPendingJobStatus(status)) {
          setReviewStatus(
            status === 'queued'
              ? 'Queued for strategy review…'
              : 'Analyzing baseline strategy and account eligibility…'
          );
          return false;
        }
        stopPolling();
        setReviewRunning(false);
        if (job.error || isFailedJobStatus(status)) {
          setReviewStatus(null);
          setReviewError(job.error || 'Strategy review failed. Baseline evidence remains below.');
          return true;
        }
        setReviewStatus('Review complete.');
        if (typeof job.summary === 'string' && job.summary.trim()) {
          setReviewSummary(job.summary.trim());
        } else {
          setReviewSummary(null);
        }
        if (job.draft) {
          setReviewSuggestedDraft(normalizeIncomingStrategy(job.draft, baseline.strategy));
        }
        return true;
      };

      if (!started?.job?.id) {
        setReviewRunning(false);
        setReviewStatus(null);
        setReviewError('Strategy review did not return a job reference.');
        return;
      }

      if (handleJob(started.job)) return;

      pollStrategyJob(started.job.id, handleJob, (message) => {
        setReviewRunning(false);
        setReviewStatus(null);
        setReviewError(message);
      });
    } catch (err) {
      stopPolling();
      setReviewRunning(false);
      setReviewStatus(null);
      setReviewError(err instanceof Error ? err.message : 'Could not start strategy review.');
    }
  };

  const handleGenerateRevision = async () => {
    if (!target || !baseline) return;
    const trimmed = revisionIntent.trim();
    if (!trimmed) {
      setReviseError('Enter a concise description of the changes you want to propose.');
      return;
    }
    if (trimmed.length > MAX_INTENT_CHARS) {
      setReviseError(`Keep the request under ${MAX_INTENT_CHARS} characters.`);
      return;
    }

    stopPolling();
    setReviseError(null);
    setReviseStatus(null);
    setReviseSummary(null);
    setPublishError(null);
    setPublishedResult(null);
    setConfirmRevision(false);

    if (demo || target.sourceKind === 'sample_draft') {
      const sample = buildLocalSampleRevision(baseline.strategy, trimmed);
      setProposed(sample.draft);
      setReviseSummary(sample.summary);
      setReviseStatus('Sample revision generated locally. Review the comparison below.');
      void runCompare(sample.draft);
      return;
    }

    if (!canManage || !canGenerate) {
      setReviseError(
        generatorNote || 'Revision assistant is currently unavailable. Edit the fields below and compare manually.'
      );
      return;
    }

    setRevising(true);
    setReviseStatus('Generating proposed revision…');

    try {
      const started = await postStrategyAction<{ job?: StrategyGenerateJob }>({
        action: 'revise',
        source_id: baseline.source_id || target.sourceId,
        intent: trimmed,
        request_key: makeRequestKey(),
        ...(selectedSkillId ? { skill_id: selectedSkillId } : {}),
      });

      const handleJob = (job: StrategyGenerateJob): boolean => {
        const status = (job.status || '').toLowerCase();
        if (isPendingJobStatus(status)) {
          setReviseStatus(
            status === 'queued'
              ? 'Queued for strategy revision…'
              : 'Drafting proposed strategy adjustments…'
          );
          return false;
        }
        stopPolling();
        setRevising(false);
        if (job.error || isFailedJobStatus(status)) {
          setReviseStatus(null);
          setReviseError(
            job.error || 'Could not generate a revision. You can still adjust fields below.'
          );
          return true;
        }
        if (typeof job.summary === 'string' && job.summary.trim()) {
          setReviseSummary(job.summary.trim());
        }
        const nextProposed = normalizeIncomingStrategy(job.draft, baseline.strategy);
        setProposed(nextProposed);
        setComparison(null);
        setComparisonFingerprint(null);
        setReviseStatus('Revision ready. Compare against the baseline before publishing.');
        void runCompare(nextProposed);
        window.requestAnimationFrame(() => proposedNameRef.current?.focus());
        return true;
      };

      if (!started?.job?.id) {
        setRevising(false);
        setReviseStatus(null);
        setReviseError('Revision request did not return a job reference.');
        return;
      }

      if (handleJob(started.job)) return;

      pollStrategyJob(started.job.id, handleJob, (message) => {
        setRevising(false);
        setReviseStatus(null);
        setReviseError(message);
      });
    } catch (err) {
      stopPolling();
      setRevising(false);
      setReviseStatus(null);
      setReviseError(err instanceof Error ? err.message : 'Could not start strategy revision.');
    }
  };

  const updateProposed = (patch: Partial<StrategyDraft>) => {
    setProposed((prev) => {
      const base = prev || baseline?.strategy;
      if (!base) return prev;
      return {
        ...base,
        ...patch,
        min_fit: patch.min_fit !== undefined ? clampScore(patch.min_fit, base.min_fit) : base.min_fit,
        min_intent:
          patch.min_intent !== undefined
            ? clampScore(patch.min_intent, base.min_intent)
            : base.min_intent,
      };
    });
    // Reset preview token and confirmation immediately whenever fields are edited
    setComparison((prev) => (prev ? { ...prev, token: '' } : null));
    setComparisonFingerprint(null);
    setConfirmRevision(false);
    setPublishError(null);
    setPublishedResult(null);
  };

  const proposedFingerprint = useMemo(
    () => (proposed ? fingerprintStrategy(proposed) : null),
    [proposed]
  );
  const comparisonIsFresh = Boolean(
    comparison &&
      proposedFingerprint &&
      comparisonFingerprint === proposedFingerprint &&
      !compareError
  );
  const comparisonIsStale = Boolean(
    comparison && proposedFingerprint && comparisonFingerprint !== proposedFingerprint
  );
  const proposedValid = Boolean(
    proposed && proposed.name.trim() && proposed.need_key && proposed.template
  );

  const canPublishRevision = Boolean(
    !demo &&
      target?.sourceKind !== 'sample_draft' &&
      canManage &&
      baseline &&
      proposedValid &&
      comparisonIsFresh &&
      comparison?.can_publish &&
      Boolean(comparison?.token) &&
      confirmRevision &&
      !publishing &&
      !comparing
  );

  const handlePublishRevision = async () => {
    if (!canPublishRevision || !target || !baseline || !proposed || !comparison) return;

    const normalized: StrategyDraft = {
      name: proposed.name.trim(),
      need_key: proposed.need_key,
      template: proposed.template,
      min_fit: proposed.min_fit,
      min_intent: proposed.min_intent,
    };

    setPublishing(true);
    setPublishError(null);
    setPublishedResult(null);

    try {
      const data = await postStrategyAction<{ published?: PublishedStrategyRow }>({
        action: 'publish_revision',
        source_id: baseline.source_id || target.sourceId,
        strategy: normalized,
        preview_token: comparison.token,
      });
      if (!data?.published) {
        throw new Error('Publish revision response did not include the updated strategy.');
      }
      setPublishedResult(data.published);
      setComparison(null);
      setComparisonFingerprint(null);
      setConfirmRevision(false);
      onPublishedRevision(data.published);
      // Refresh baseline to reflect the newly published revision
      await loadBaseline({
        ...target,
        sourceId: data.published.id || target.sourceId,
        label: data.published.name,
        hasLiveDelivery: Boolean(data.published.list_id && data.published.delivery_enabled),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not publish strategy revision.';
      setPublishError(message);
      if (isStaleComparisonError(message)) {
        setComparison((prev) => (prev ? { ...prev, token: '' } : null));
        setComparisonFingerprint(null);
        setConfirmRevision(false);
        void runCompare(normalized);
      }
    } finally {
      setPublishing(false);
    }
  };

  // Filtered baseline accounts for Review mode
  const filteredBaselineAccounts = useMemo(() => {
    const accounts = baseline?.preview.accounts || [];
    const term = baseSearch.trim().toLowerCase();
    return accounts.filter((row) => {
      if (baseStatusFilter !== 'all' && row.status !== baseStatusFilter) return false;
      if (baseReasonFilter && row.reason !== baseReasonFilter) return false;
      if (term && !row.domain.toLowerCase().includes(term) && !row.reason.toLowerCase().includes(term)) {
        return false;
      }
      return true;
    });
  }, [baseline, baseStatusFilter, baseReasonFilter, baseSearch]);

  const baselineQualifyingContacts = useMemo(() => {
    const accounts = baseline?.preview.accounts || [];
    return accounts.reduce(
      (sum, row) => sum + (row.status === 'qualifies' ? Math.max(0, row.contacts || 0) : 0),
      0
    );
  }, [baseline]);

  // Filtered comparison accounts for Propose mode
  const filteredComparisonRows = useMemo(() => {
    const rows = comparison?.rows || [];
    const term = compareSearch.trim().toLowerCase();
    return rows.filter((row) => {
      if (transitionFilter !== 'all' && row.transition !== transitionFilter) return false;
      if (term) {
        const hay = `${row.domain} ${row.before?.reason || ''} ${row.after?.reason || ''} ${
          TRANSITION_LABELS[row.transition]
        }`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [comparison, transitionFilter, compareSearch]);

  if (!target) return null;

  const isSample = demo || target.sourceKind === 'sample_draft';
  const assistantAvailable = isSample || (canManage && canGenerate);

  return (
    <dialog
      ref={dialogRef}
      className="sd-dialog sr-dialog"
      aria-labelledby="sr-dialog-title"
      aria-describedby="sr-dialog-subtitle"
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
            <h2 id="sr-dialog-title">
              {mode === 'review' ? 'Review strategy' : 'Propose strategy revision'}
            </h2>
            <p id="sr-dialog-subtitle">
              {baseline?.strategy.name || target.label || 'Inspect current eligibility and compare proposed changes before publishing.'}
            </p>
          </div>
          <div className="sr-header-right">
            <div className="sr-mode-switch" role="group" aria-label="Strategy review mode">
              <button
                type="button"
                aria-pressed={mode === 'review'}
                onClick={() => setMode('review')}
              >
                Review strategy
              </button>
              <button
                type="button"
                aria-pressed={mode === 'propose'}
                onClick={() => {
                  setMode('propose');
                  if (!proposed && baseline) setProposed(baseline.strategy);
                }}
              >
                Propose changes
              </button>
            </div>
            <button
              type="button"
              className="dm-button dm-button-secondary sd-close-btn"
              aria-label="Close strategy review"
              onClick={onClose}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="sd-dialog-body sr-dialog-body">
          {isSample && (
            <div className="dm-notice" role="status">
              <strong>Read-only sample mode:</strong> Inspecting and comparing local fictional{' '}
              <code>.example</code> accounts. No workspace API calls or strategy publications occur
              in sample mode.
            </div>
          )}

          {!isSample && !canManage && (
            <div className="dm-notice" role="status">
              Workspace owner permissions are required to run strategy review, generate revisions,
              or publish updates.
            </div>
          )}

          {inspectError && (
            <div className="dm-notice dm-notice-warning" role="alert">
              <div className="sd-actions-row">
                <span>{inspectError}</span>
                <button
                  type="button"
                  className="dm-button dm-button-secondary"
                  onClick={() => void loadBaseline(target)}
                >
                  Retry inspection
                </button>
              </div>
            </div>
          )}

          {publishedResult && (
            <div className="dm-notice" role="status">
              <div className="sd-actions-row">
                <span>
                  <CheckCircle2
                    size={15}
                    aria-hidden="true"
                    className="sr-inline-icon"
                  />
                  Published revision <strong>{publishedResult.name}</strong>. Marketo list
                  reconciliation remains separate in Marketo setup.
                </span>
                <button
                  type="button"
                  className="dm-button dm-button-primary"
                  onClick={() => {
                    onOpenMarketoSetup(publishedResult);
                    onClose();
                  }}
                >
                  Open Marketo setup <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {inspectLoading && !baseline ? (
            <section className="sd-section" role="status" aria-live="polite">
              <p className="sd-section-sub">
                <RefreshCw size={15} className="animate-spin sr-inline-icon" aria-hidden="true" />
                Loading strategy baseline and current account eligibility…
              </p>
            </section>
          ) : baseline ? (
            <div className="sr-layout">
              {/* Left master column: Baseline facts + Mode controls */}
              <aside className="sr-sidebar" aria-label="Strategy baseline and controls">
                <section className="sd-section sd-section-muted" aria-labelledby="sr-baseline-heading">
                  <div className="sd-section-head">
                    <h3 id="sr-baseline-heading">Baseline strategy</h3>
                    <span className="sd-state">
                      {target.sourceKind === 'published'
                        ? 'Published'
                        : target.sourceKind === 'draft_job'
                          ? 'Assistant draft'
                          : 'Sample draft'}
                    </span>
                  </div>

                  <dl className="sr-baseline-facts">
                    <div>
                      <dt>Name</dt>
                      <dd>{baseline.strategy.name}</dd>
                    </div>
                    <div>
                      <dt>Marketo template</dt>
                      <dd>{templateLabel(baseline.strategy.template)}</dd>
                    </div>
                    <div>
                      <dt>Buying need</dt>
                      <dd>{needLabel(baseline.strategy.need_key)}</dd>
                    </div>
                    <div className="sr-baseline-scores">
                      <div>
                        <dt>Minimum fit</dt>
                        <dd>{baseline.strategy.min_fit} / 100</dd>
                      </div>
                      <div>
                        <dt>Minimum intent</dt>
                        <dd>{baseline.strategy.min_intent} / 100</dd>
                      </div>
                    </div>
                  </dl>

                  <div className="sr-baseline-kpis" aria-label="Current eligibility totals">
                    <div>
                      <span>Qualifying</span>
                      <strong>{baseline.preview.qualifying}</strong>
                    </div>
                    <div>
                      <span>Excluded</span>
                      <strong>{baseline.preview.excluded}</strong>
                    </div>
                    <div>
                      <span>Contacts</span>
                      <strong>{baselineQualifyingContacts}</strong>
                    </div>
                  </div>
                </section>

                {mode === 'review' ? (
                  <section className="sd-section" aria-labelledby="sr-review-ask-heading">
                    <div className="sd-section-head">
                      <h3 id="sr-review-ask-heading">Ask about this strategy</h3>
                      <span className="sd-char-count">
                        {reviewQuestion.length} / {MAX_INTENT_CHARS}
                      </span>
                    </div>
                    <p className="sd-section-sub">
                      Optional plain-language question about eligibility, exclusions, or threshold
                      balance. Account evidence stays visible on the right.
                    </p>

                    {!isSample && canManage && !canGenerate && (
                      <div className="dm-notice dm-notice-warning" role="status">
                        {generatorNote ||
                          'Strategy review assistant is unavailable. Current account eligibility evidence remains available.'}
                      </div>
                    )}

                    <label className="sd-field" htmlFor="sr-review-skill">
                      Authoring skill (optional)
                      <select
                        id="sr-review-skill"
                        value={selectedSkillId}
                        disabled={reviewRunning || skillsLoading}
                        onChange={(event) => onSelectSkillId?.(event.target.value)}
                      >
                        <option value="">
                          {skillsLoading ? 'Loading published skills…' : 'None (default instructions)'}
                        </option>
                        {skills.map((skill) => (
                          <option key={skill.id} value={skill.id}>
                            {skill.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p className="sd-section-sub">
                      Skills guide drafting and inherit allowed MCP tools. They do not grant
                      delivery; the playbook sets eligibility and destination.
                    </p>
                    {skillsError && (
                      <p className="sd-section-sub" role="alert">
                        {skillsError}{' '}
                        {onReloadSkills && (
                          <button
                            type="button"
                            className="dm-button dm-button-secondary"
                            onClick={onReloadSkills}
                          >
                            Retry
                          </button>
                        )}
                      </p>
                    )}

                    <label className="sd-field" htmlFor="sr-review-question">
                      Review question (optional)
                      <textarea
                        id="sr-review-question"
                        rows={3}
                        maxLength={MAX_INTENT_CHARS}
                        placeholder="e.g. Are fit or intent cutoffs excluding high-intent accounts?"
                        value={reviewQuestion}
                        disabled={reviewRunning}
                        onChange={(event) => {
                          setReviewQuestion(event.target.value.slice(0, MAX_INTENT_CHARS));
                          setReviewError(null);
                        }}
                      />
                    </label>

                    <div className="sd-actions-row">
                      <button
                        type="button"
                        className="dm-button dm-button-primary"
                        disabled={reviewRunning || !assistantAvailable}
                        onClick={() => void handleRunReview()}
                      >
                        {reviewRunning ? (
                          <>
                            <RefreshCw size={15} className="animate-spin" aria-hidden="true" />{' '}
                            Running review…
                          </>
                        ) : (
                          <>
                            <Sparkles size={15} aria-hidden="true" /> Run review
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        className="dm-button dm-button-secondary"
                        onClick={() => {
                          if (!proposed) setProposed(baseline.strategy);
                          setMode('propose');
                        }}
                      >
                        Propose changes
                      </button>
                    </div>

                    {reviewStatus && (
                      <p className="sd-section-sub" role="status" aria-live="polite">
                        {reviewStatus}
                      </p>
                    )}
                    {reviewError && (
                      <div className="dm-notice dm-notice-warning" role="alert">
                        {reviewError}
                      </div>
                    )}
                  </section>
                ) : (
                  <>
                    <section className="sd-section" aria-labelledby="sr-propose-ask-heading">
                      <div className="sd-section-head">
                        <h3 id="sr-propose-ask-heading">Request a revision</h3>
                        <span className="sd-char-count">
                          {revisionIntent.length} / {MAX_INTENT_CHARS}
                        </span>
                      </div>
                      <p className="sd-section-sub">
                        Describe the change you want to test against the current baseline.
                      </p>

                      {!isSample && canManage && !canGenerate && (
                        <div className="dm-notice dm-notice-warning" role="status">
                          {generatorNote ||
                            'Assistant revision is unavailable. Edit the fields below and run Compare with baseline.'}
                        </div>
                      )}

                      <label className="sd-field" htmlFor="sr-revise-skill">
                        Authoring skill (optional)
                        <select
                          id="sr-revise-skill"
                          value={selectedSkillId}
                          disabled={revising || skillsLoading}
                          onChange={(event) => onSelectSkillId?.(event.target.value)}
                        >
                          <option value="">
                            {skillsLoading ? 'Loading published skills…' : 'None (default instructions)'}
                          </option>
                          {skills.map((skill) => (
                            <option key={skill.id} value={skill.id}>
                              {skill.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <p className="sd-section-sub">
                        Skills guide drafting and inherit allowed MCP tools. They do not grant
                        delivery; the playbook sets eligibility and destination.
                      </p>
                      {skillsError && (
                        <p className="sd-section-sub" role="alert">
                          {skillsError}{' '}
                          {onReloadSkills && (
                            <button
                              type="button"
                              className="dm-button dm-button-secondary"
                              onClick={onReloadSkills}
                            >
                              Retry
                            </button>
                          )}
                        </p>
                      )}

                      <label className="sd-field" htmlFor="sr-revision-intent">
                        Revision request
                        <textarea
                          id="sr-revision-intent"
                          rows={2}
                          maxLength={MAX_INTENT_CHARS}
                          placeholder="e.g. Focus on stronger buying intent and tighten fit threshold."
                          value={revisionIntent}
                          disabled={revising}
                          onChange={(event) => {
                            setRevisionIntent(event.target.value.slice(0, MAX_INTENT_CHARS));
                            setReviseError(null);
                          }}
                        />
                      </label>

                      <div className="sd-actions-row">
                        <button
                          type="button"
                          className="dm-button dm-button-primary"
                          disabled={revising || !assistantAvailable || !revisionIntent.trim()}
                          onClick={() => void handleGenerateRevision()}
                        >
                          {revising ? (
                            <>
                              <RefreshCw size={15} className="animate-spin" aria-hidden="true" />{' '}
                              Generating…
                            </>
                          ) : (
                            <>
                              <Sparkles size={15} aria-hidden="true" /> Generate revision
                            </>
                          )}
                        </button>
                      </div>

                      {reviseStatus && (
                        <p className="sd-section-sub" role="status" aria-live="polite">
                          {reviseStatus}
                        </p>
                      )}
                      {reviseError && (
                        <div className="dm-notice dm-notice-warning" role="alert">
                          {reviseError}
                        </div>
                      )}
                    </section>

                    {proposed && (
                      <section className="sd-section" aria-labelledby="sr-edit-proposed-heading">
                        <div className="sd-section-head">
                          <h3 id="sr-edit-proposed-heading">Proposed fields</h3>
                          {comparisonIsStale && (
                            <span className="sd-state is-warn">Edited · refresh compare</span>
                          )}
                        </div>

                        <label className="sd-field" htmlFor="sr-proposed-name">
                          Proposed name
                          <input
                            ref={proposedNameRef}
                            id="sr-proposed-name"
                            type="text"
                            maxLength={MAX_NAME_CHARS}
                            value={proposed.name}
                            onChange={(event) => updateProposed({ name: event.target.value })}
                          />
                        </label>

                        <label className="sd-field" htmlFor="sr-proposed-fit">
                          <span className="sd-field-head">
                            <span>Proposed minimum fit</span>
                            <strong>{proposed.min_fit} / 100</strong>
                          </span>
                          <input
                            id="sr-proposed-fit"
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={proposed.min_fit}
                            onChange={(event) =>
                              updateProposed({ min_fit: Number(event.target.value) })
                            }
                          />
                        </label>

                        <label className="sd-field" htmlFor="sr-proposed-intent">
                          <span className="sd-field-head">
                            <span>Proposed minimum intent</span>
                            <strong>{proposed.min_intent} / 100</strong>
                          </span>
                          <input
                            id="sr-proposed-intent"
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={proposed.min_intent}
                            onChange={(event) =>
                              updateProposed({ min_intent: Number(event.target.value) })
                            }
                          />
                        </label>

                        <div className="sd-actions-row">
                          <button
                            type="button"
                            className="dm-button dm-button-primary"
                            disabled={comparing || !proposedValid || (!isSample && !canManage)}
                            onClick={() => void runCompare(proposed)}
                          >
                            {comparing ? (
                              <>
                                <RefreshCw size={15} className="animate-spin" aria-hidden="true" />{' '}
                                Comparing…
                              </>
                            ) : comparisonIsStale ? (
                              <>
                                <GitCompareArrows size={15} aria-hidden="true" /> Refresh comparison
                              </>
                            ) : (
                              <>
                                <GitCompareArrows size={15} aria-hidden="true" /> Compare with baseline
                              </>
                            )}
                          </button>
                        </div>

                        {compareError && (
                          <div className="dm-notice dm-notice-warning" role="alert">
                            {compareError}
                          </div>
                        )}
                      </section>
                    )}
                  </>
                )}
              </aside>

              {/* Right detail column: Current evidence (Review) or Diff & Account Transitions (Propose) */}
              <div className="sr-detail">
                {mode === 'review' ? (
                  <>
                    {reviewSummary && (
                      <section className="sd-section sd-section-muted" aria-labelledby="sr-summary-heading" aria-live="polite">
                        <div className="sd-section-head">
                          <h3 id="sr-summary-heading">Review summary</h3>
                        </div>
                        <p className="sr-summary-text">{reviewSummary}</p>
                        {reviewSuggestedDraft && (
                          <div className="sd-actions-row">
                            <button
                              type="button"
                              className="dm-button dm-button-secondary"
                              onClick={() => {
                                setProposed(reviewSuggestedDraft);
                                setComparison(null);
                                setComparisonFingerprint(null);
                                setMode('propose');
                                void runCompare(reviewSuggestedDraft);
                              }}
                            >
                              Compare suggested changes <ArrowRight size={14} aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </section>
                    )}

                    <section className="sd-section" aria-labelledby="sr-evidence-heading">
                      <div className="sd-section-head">
                        <h3 id="sr-evidence-heading">Current eligibility and account reasons</h3>
                        <span className="sd-char-count">
                          {filteredBaselineAccounts.length} of {baseline.preview.accounts.length}{' '}
                          accounts
                        </span>
                      </div>

                      {baseline.preview.blocker_counts.length > 0 && (
                        <div>
                          <p className="sd-section-sub sr-filter-caption">
                            Exclusion reasons (select to filter):
                          </p>
                          <div
                            className="sd-reason-groups"
                            role="group"
                            aria-label="Filter baseline accounts by exclusion reason"
                          >
                            {baseline.preview.blocker_counts.map((item: StrategyPreviewBlockerCount) => {
                              const active = baseReasonFilter === item.reason;
                              return (
                                <button
                                  key={item.reason}
                                  type="button"
                                  className="sd-reason-btn sr-filter-btn"
                                  aria-pressed={active}
                                  onClick={() => {
                                    setBaseReasonFilter(active ? null : item.reason);
                                    if (!active) setBaseStatusFilter('excluded');
                                  }}
                                >
                                  <span>{item.reason}</span>
                                  <strong>({item.count})</strong>
                                </button>
                              );
                            })}
                            {baseReasonFilter && (
                              <button
                                type="button"
                                className="sd-reason-btn sr-filter-btn"
                                onClick={() => setBaseReasonFilter(null)}
                              >
                                Clear reason
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="sd-filter-bar">
                        <div
                          className="sd-status-tabs sr-status-tabs"
                          role="group"
                          aria-label="Filter baseline accounts by status"
                        >
                          <button
                            type="button"
                            aria-pressed={baseStatusFilter === 'all'}
                            onClick={() => {
                              setBaseStatusFilter('all');
                              setBaseReasonFilter(null);
                            }}
                          >
                            All ({baseline.preview.accounts.length})
                          </button>
                          <button
                            type="button"
                            aria-pressed={baseStatusFilter === 'qualifies'}
                            onClick={() => {
                              setBaseStatusFilter('qualifies');
                              setBaseReasonFilter(null);
                            }}
                          >
                            Qualifying ({baseline.preview.qualifying})
                          </button>
                          <button
                            type="button"
                            aria-pressed={baseStatusFilter === 'excluded'}
                            onClick={() => setBaseStatusFilter('excluded')}
                          >
                            Excluded ({baseline.preview.excluded})
                          </button>
                        </div>

                        <label className="sd-field sr-search-field">
                          <span className="sr-only">Search baseline accounts</span>
                          <div className="sr-search-input-wrap">
                            <Search size={15} aria-hidden="true" />
                            <input
                              type="search"
                              placeholder="Search domain or reason…"
                              value={baseSearch}
                              onChange={(event) => setBaseSearch(event.target.value)}
                            />
                          </div>
                        </label>
                      </div>

                      {filteredBaselineAccounts.length === 0 ? (
                        <p className="sd-section-sub">
                          {baseline.preview.accounts.length === 0
                            ? 'No accounts were returned for this strategy baseline.'
                            : 'No accounts match the active filter.'}
                        </p>
                      ) : (
                        <div className="sd-table-wrap sr-table-wrap">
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
                              {filteredBaselineAccounts.map((row) => (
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
                  </>
                ) : (
                  <>
                    {reviseSummary && (
                      <section className="sd-section sd-section-muted" aria-labelledby="sr-revise-summary-heading">
                        <div className="sd-section-head">
                          <h3 id="sr-revise-summary-heading">Proposed revision note</h3>
                        </div>
                        <p className="sr-summary-text">{reviseSummary}</p>
                      </section>
                    )}

                    {!comparison ? (
                      <section className="sd-section" aria-live="polite">
                        <div className="sd-section-head">
                          <h3>Baseline comparison</h3>
                        </div>
                        <p className="sd-section-sub">
                          {comparing
                            ? 'Comparing proposed criteria against the current strategy baseline…'
                            : 'Generate a revision or adjust the proposed name, fit, and intent on the left, then select Compare with baseline to inspect Added, Dropped, Retained, and Still excluded accounts.'}
                        </p>
                      </section>
                    ) : (
                      <>
                        <section className="sd-section" aria-labelledby="sr-diff-summary-heading" aria-live="polite">
                          <div className="sd-section-head">
                            <h3 id="sr-diff-summary-heading">Account changes vs. baseline</h3>
                            {comparisonIsStale && (
                              <span className="sd-state is-warn">
                                Stale comparison · refresh before publishing
                              </span>
                            )}
                          </div>

                          <div className="sr-transition-counts" aria-label="Account transition summary">
                            <div className="sr-count-card is-added">
                              <span>Added</span>
                              <strong>{comparison.counts.added}</strong>
                            </div>
                            <div className="sr-count-card is-dropped">
                              <span>Dropped</span>
                              <strong>{comparison.counts.dropped}</strong>
                            </div>
                            <div className="sr-count-card is-retained">
                              <span>Retained</span>
                              <strong>{comparison.counts.retained}</strong>
                            </div>
                            <div className="sr-count-card is-excluded">
                              <span>Still excluded</span>
                              <strong>{comparison.counts.excluded}</strong>
                            </div>
                          </div>

                          <div className="sr-field-changes">
                            <h4>Strategy field changes</h4>
                            {comparison.changes.length === 0 ? (
                              <p className="sd-section-sub">
                                Proposed fields match the baseline strategy.
                              </p>
                            ) : (
                              <ul className="sr-change-list">
                                {comparison.changes.map((change) => (
                                  <li key={change.field}>
                                    <span className="sr-change-field">
                                      {FIELD_LABELS[change.field] || formatCodeLabel(change.field)}
                                    </span>
                                    <span className="sr-change-values">
                                      <span className="sr-change-before">
                                        {formatChangeValue(change.field, change.before)}
                                      </span>
                                      <ArrowRight size={13} aria-hidden="true" />
                                      <strong className="sr-change-after">
                                        {formatChangeValue(change.field, change.after)}
                                      </strong>
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          {comparison.publish_blocker && (
                            <div className="dm-notice dm-notice-warning" role="status">
                              {comparison.publish_blocker}
                            </div>
                          )}

                          {target.hasLiveDelivery && !isSample && (
                            <div className="dm-notice" role="status">
                              This strategy has an active Marketo delivery mapping. Live mappings
                              may need to be paused in Marketo setup before publishing a revision.
                            </div>
                          )}
                        </section>

                        <section className="sd-section" aria-labelledby="sr-compare-table-heading">
                          <div className="sd-section-head">
                            <h3 id="sr-compare-table-heading">Before and after account status</h3>
                            <span className="sd-char-count">
                              {filteredComparisonRows.length} of {comparison.rows.length} accounts
                            </span>
                          </div>

                          <div className="sd-filter-bar">
                            <div
                              className="sr-transition-filters"
                              role="group"
                              aria-label="Filter accounts by transition"
                            >
                              <button
                                type="button"
                                aria-pressed={transitionFilter === 'all'}
                                onClick={() => setTransitionFilter('all')}
                              >
                                All ({comparison.rows.length})
                              </button>
                              <button
                                type="button"
                                aria-pressed={transitionFilter === 'added'}
                                onClick={() => setTransitionFilter('added')}
                              >
                                Added ({comparison.counts.added})
                              </button>
                              <button
                                type="button"
                                aria-pressed={transitionFilter === 'dropped'}
                                onClick={() => setTransitionFilter('dropped')}
                              >
                                Dropped ({comparison.counts.dropped})
                              </button>
                              <button
                                type="button"
                                aria-pressed={transitionFilter === 'retained'}
                                onClick={() => setTransitionFilter('retained')}
                              >
                                Retained ({comparison.counts.retained})
                              </button>
                              <button
                                type="button"
                                aria-pressed={transitionFilter === 'excluded'}
                                onClick={() => setTransitionFilter('excluded')}
                              >
                                Still excluded ({comparison.counts.excluded})
                              </button>
                            </div>

                            <label className="sd-field sr-search-field">
                              <span className="sr-only">Search compared accounts</span>
                              <div className="sr-search-input-wrap">
                                <Search size={15} aria-hidden="true" />
                                <input
                                  type="search"
                                  placeholder="Search domain or reason…"
                                  value={compareSearch}
                                  onChange={(event) => setCompareSearch(event.target.value)}
                                />
                              </div>
                            </label>
                          </div>

                          {filteredComparisonRows.length === 0 ? (
                            <p className="sd-section-sub">
                              No accounts match the selected transition or search filter.
                            </p>
                          ) : (
                            <div className="sd-table-wrap sr-table-wrap">
                              <table className="sd-table sr-compare-table">
                                <thead>
                                  <tr>
                                    <th scope="col">Account</th>
                                    <th scope="col">Change</th>
                                    <th scope="col">Before</th>
                                    <th scope="col">After</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {filteredComparisonRows.map((row) => (
                                    <tr key={row.domain}>
                                      <td>
                                        <strong>{row.domain}</strong>
                                      </td>
                                      <td>
                                        <span className={`sr-transition-label is-${row.transition}`}>
                                          {TRANSITION_LABELS[row.transition]}
                                        </span>
                                      </td>
                                      <td>
                                        {row.before ? (
                                          <div className="sr-cell-stack">
                                            <span
                                              className={`sd-row-status ${
                                                row.before.status === 'qualifies'
                                                  ? 'is-qualifies'
                                                  : 'is-excluded'
                                              }`}
                                            >
                                              {row.before.status === 'qualifies'
                                                ? 'Qualifies'
                                                : 'Excluded'}
                                            </span>
                                            <span className="sr-cell-reason">
                                              {row.before.reason}
                                            </span>
                                          </div>
                                        ) : (
                                          <span className="sr-cell-reason">—</span>
                                        )}
                                      </td>
                                      <td>
                                        {row.after ? (
                                          <div className="sr-cell-stack">
                                            <span
                                              className={`sd-row-status ${
                                                row.after.status === 'qualifies'
                                                  ? 'is-qualifies'
                                                  : 'is-excluded'
                                              }`}
                                            >
                                              {row.after.status === 'qualifies'
                                                ? 'Qualifies'
                                                : 'Excluded'}
                                            </span>
                                            <span className="sr-cell-reason">
                                              {row.after.reason}
                                            </span>
                                          </div>
                                        ) : (
                                          <span className="sr-cell-reason">—</span>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </section>
                      </>
                    )}

                    {publishError && (
                      <div className="dm-notice dm-notice-warning" role="alert">
                        <div className="sd-actions-row">
                          <span>{publishError}</span>
                          {proposed && (
                            <button
                              type="button"
                              className="dm-button dm-button-secondary"
                              disabled={comparing}
                              onClick={() => void runCompare(proposed)}
                            >
                              Refresh comparison
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ) : null}
        </div>

        <div className="sd-dialog-footer sr-dialog-footer">
          {mode === 'propose' ? (
            <>
              <div className="sr-confirm-block">
                {!isSample && canManage && comparisonIsFresh && comparison?.can_publish ? (
                  <label className="sr-confirm-check" htmlFor="sr-confirm-revision">
                    <input
                      id="sr-confirm-revision"
                      type="checkbox"
                      checked={confirmRevision}
                      disabled={publishing}
                      onChange={(event) => setConfirmRevision(event.target.checked)}
                    />
                    <span>
                      Confirm workspace revision: replace the current strategy criteria after this
                      fresh comparison.
                    </span>
                  </label>
                ) : (
                  <p className="sd-footer-note">
                    {isSample
                      ? 'Publishing revisions is disabled in read-only sample mode.'
                      : comparisonIsStale
                        ? 'Criteria were edited — refresh comparison before publishing this revision.'
                        : 'The current published rule remains active until you run a fresh comparison and publish this revision.'}
                  </p>
                )}
              </div>
              <div className="sd-actions-row">
                <button
                  type="button"
                  className="dm-button dm-button-secondary"
                  onClick={onClose}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="dm-button dm-button-primary"
                  disabled={!canPublishRevision}
                  onClick={() => void handlePublishRevision()}
                >
                  {publishing ? 'Publishing revision…' : 'Publish revision'}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="sd-footer-note">
                Reviewing inspects the saved baseline without modifying workspace rules or Marketo
                lists.
              </p>
              <div className="sd-actions-row">
                <button
                  type="button"
                  className="dm-button dm-button-secondary"
                  onClick={onClose}
                >
                  Close
                </button>
                {baseline && (
                  <button
                    type="button"
                    className="dm-button dm-button-primary"
                    onClick={() => {
                      if (!proposed) setProposed(baseline.strategy);
                      setMode('propose');
                    }}
                  >
                    Propose changes <ArrowRight size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
};
