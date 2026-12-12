import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronUp,
  Plus,
  RefreshCw,
} from 'lucide-react';
import {
  createPlaybookLiftPilot,
  fetchPlaybookLiftPilots,
  launchPlaybookLiftPilot,
  type PlaybookLiftPilot,
  type PlaybookLiftPilotMode,
  type PlaybookLiftPilotsResponse,
  type PlaybookLiftPilotStatus,
} from '../services/api';
import { buildWorkspaceHref, DEMO_MODE_EVENT, isDemoMode } from '../demo/demoMode';

const POLL_INTERVAL_MS = 45_000;
const MAX_LABEL_LENGTH = 120;
const MIN_COHORT_ROWS = 2;
const MAX_COHORT_ROWS = 300;
const SALESFORCE_ACCOUNT_ID_RE = /^001[A-Za-z0-9]{15}$/;
const DOMAIN_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

const DRY_RUN_EXAMPLE_COHORT = [
  'atlas-cloud.example',
  'copperleaf-labs.example',
  'northwind-freight.example',
  'veridian-bio.example',
  'solstice-grid.example',
  'redwood-security.example',
].join('\n');

const STATUS_META: Record<
  PlaybookLiftPilotStatus,
  { label: string; toneClass: string }
> = {
  draft: { label: 'Draft', toneClass: 'text-[#475569]' },
  queued: { label: 'Queued', toneClass: 'text-[#1d4ed8]' },
  dispatching: { label: 'Dispatching', toneClass: 'text-[#1d4ed8]' },
  observing: { label: 'Observing', toneClass: 'text-[#15803d]' },
  needs_review: { label: 'Needs review', toneClass: 'text-[#b45309]' },
  completed: { label: 'Completed', toneClass: 'text-[#15803d]' },
  rehearsal: { label: 'Rehearsal', toneClass: 'text-[#475569]' },
};

function formatDateTime(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value;
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(parsed));
}

function formatDateOnly(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  const normalized = value.length === 10 ? `${value}T00:00:00Z` : value;
  const parsed = Date.parse(normalized);
  if (Number.isNaN(parsed)) return value;
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(parsed));
}

function formatCount(value: unknown): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString()
    : '0';
}

function isPositiveInt(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return false;
  const num = Number(trimmed);
  return Number.isSafeInteger(num) && num > 0;
}

function parseCohortInput(
  raw: string,
  mode: PlaybookLiftPilotMode
):
  | { ok: true; rows: Array<{ domain: string; crm_account_id?: string }> }
  | { ok: false; error: string } {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      ok: false,
      error:
        mode === 'dry_run'
          ? `Enter ${MIN_COHORT_ROWS}–${MAX_COHORT_ROWS} distinct .example domains (or click Fill example cohort).`
          : `Enter ${MIN_COHORT_ROWS}–${MAX_COHORT_ROWS} distinct account rows as account-domain,Salesforce-AccountId (no header row).`,
    };
  }

  const firstLower = lines[0].toLowerCase().replace(/\s+/g, '');
  if (
    firstLower.startsWith('domain,') ||
    firstLower.startsWith('account_domain,') ||
    firstLower.startsWith('account-domain,')
  ) {
    return {
      ok: false,
      error:
        'Remove the header row. Enter one account per line as account-domain,Salesforce-AccountId.',
    };
  }

  if (lines.length < MIN_COHORT_ROWS) {
    return {
      ok: false,
      error: `Enter at least ${MIN_COHORT_ROWS} distinct accounts (${MIN_COHORT_ROWS}–${MAX_COHORT_ROWS} allowed).`,
    };
  }

  if (lines.length > MAX_COHORT_ROWS) {
    return {
      ok: false,
      error: `Enter at most ${MAX_COHORT_ROWS} distinct accounts (currently ${lines.length}).`,
    };
  }

  const rows: Array<{ domain: string; crm_account_id?: string }> = [];
  const seenDomains = new Set<string>();
  const seenCrmIds = new Set<string>();

  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(',').map((part) => part.trim());
    if (parts.length > 2) {
      return {
        ok: false,
        error: `Line ${i + 1} has too many columns. Use account-domain,Salesforce-AccountId.`,
      };
    }
    const domain = (parts[0] || '').toLowerCase();
    const crmAccountId = parts[1] || '';

    if (!domain || !DOMAIN_RE.test(domain)) {
      return {
        ok: false,
        error: `Line ${i + 1} needs a valid domain name.`,
      };
    }

    if (seenDomains.has(domain)) {
      return {
        ok: false,
        error: `Duplicate domain "${domain}" on line ${i + 1}. Each account may appear once.`,
      };
    }
    seenDomains.add(domain);

    if (mode === 'dry_run') {
      if (!domain.endsWith('.example')) {
        return {
          ok: false,
          error: `Line ${i + 1}: dry-run rehearsals only accept .example domains (for example, atlas-cloud.example).`,
        };
      }
      rows.push({ domain });
    } else {
      if (domain.endsWith('.example')) {
        return {
          ok: false,
          error: `Line ${i + 1}: live pilots require a non-.example account domain.`,
        };
      }
      if (!SALESFORCE_ACCOUNT_ID_RE.test(crmAccountId)) {
        return {
          ok: false,
          error: `Line ${i + 1}: live pilots require an 18-character Salesforce Account ID starting with 001 (format: company.com,001XXXXXXXXXXXXXXX).`,
        };
      }
      const crmKey = crmAccountId.toLowerCase();
      if (seenCrmIds.has(crmKey)) {
        return {
          ok: false,
          error: `Duplicate Salesforce Account ID "${crmAccountId}" on line ${i + 1}. Each account must have a unique ID.`,
        };
      }
      seenCrmIds.add(crmKey);
      rows.push({ domain, crm_account_id: crmAccountId });
    }
  }

  return { ok: true, rows };
}

function navigateWorkspaceHref(
  event: React.MouseEvent<HTMLAnchorElement>,
  href: string
): void {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }
  event.preventDefault();
  window.history.pushState(null, '', href);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export const MarketoEmailPilotsPanel: React.FC = () => {
  const [data, setData] = useState<PlaybookLiftPilotsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(() => isDemoMode());

  // Collapsible owner-only form state
  const [formOpen, setFormOpen] = useState(false);
  const [mode, setMode] = useState<PlaybookLiftPilotMode>('dry_run');
  const [label, setLabel] = useState('');
  const [cohortText, setCohortText] = useState('');
  const [listId, setListId] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [emailId, setEmailId] = useState('');
  const [salesforceTool, setSalesforceTool] = useState('');
  const [qualifiedStage, setQualifiedStage] = useState('Qualified');
  const [attested, setAttested] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Per-pilot launch confirmation state
  const [confirmLaunchId, setConfirmLaunchId] = useState<string | null>(null);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<{
    id: string;
    message: string;
  } | null>(null);

  const pollTimerRef = useRef<number | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const loadPilots = useCallback(async (background = false) => {
    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    if (background) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const next = await fetchPlaybookLiftPilots(controller.signal);
      if (!mountedRef.current || controller.signal.aborted) return;
      setData(next);
      setError(null);
      setSalesforceTool((prev) => {
        if (prev && next.salesforce_tools.includes(prev)) return prev;
        return next.salesforce_tools[0] || '';
      });
    } catch (cause) {
      if (!mountedRef.current || controller.signal.aborted) return;
      setError(
        cause instanceof Error
          ? cause.message
          : 'Marketo email pilots could not load.'
      );
    } finally {
      if (mountedRef.current && !controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  // Initial fetch + non-overlapping ~45s polling with cleanup
  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    const clearPollTimer = () => {
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };

    const scheduleNext = () => {
      clearPollTimer();
      if (cancelled) return;
      pollTimerRef.current = window.setTimeout(() => {
        if (cancelled) return;
        if (document.visibilityState === 'visible') {
          void loadPilots(true).finally(() => {
            if (!cancelled) scheduleNext();
          });
        } else {
          scheduleNext();
        }
      }, POLL_INTERVAL_MS);
    };

    void loadPilots(false).finally(() => {
      if (!cancelled) scheduleNext();
    });

    const onDemoChange = () => {
      setDemoMode(isDemoMode());
      setFormOpen(false);
      setConfirmLaunchId(null);
      setActionNotice(null);
      setFormError(null);
      setLaunchError(null);
      void loadPilots(false);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        void loadPilots(true);
      }
    };

    window.addEventListener(DEMO_MODE_EVENT, onDemoChange);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      mountedRef.current = false;
      clearPollTimer();
      activeAbortRef.current?.abort();
      window.removeEventListener(DEMO_MODE_EVENT, onDemoChange);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [loadPilots]);

  const canManage = Boolean(data?.can_manage) && !demoMode;
  const liveEnabled = Boolean(data?.live_enabled) && !demoMode;
  const salesforceTools = data?.salesforce_tools || [];
  const pilots = data?.pilots || [];
  const liftHref = buildWorkspaceHref({
    hash: 'playbooks',
    params: { playbook_view: 'lift' },
  });

  const handleFillExample = () => {
    if (mode !== 'dry_run') return;
    setFormError(null);
    setCohortText(DRY_RUN_EXAMPLE_COHORT);
    setLabel((prev) =>
      prev.trim() ? prev : 'Q4 nurture dry-run rehearsal'
    );
    setListId((prev) => (prev.trim() ? prev : '4102'));
    setCampaignId((prev) => (prev.trim() ? prev : '9101'));
    setEmailId((prev) => (prev.trim() ? prev : '5201'));
  };

  const handleCreateSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canManage || submitting) return;

    setFormError(null);
    setActionNotice(null);

    const trimmedLabel = label.trim();
    if (!trimmedLabel) {
      setFormError('Enter a pilot label.');
      return;
    }
    if (trimmedLabel.length > MAX_LABEL_LENGTH) {
      setFormError(`Pilot label must be at most ${MAX_LABEL_LENGTH} characters.`);
      return;
    }

    const parsedCohort = parseCohortInput(cohortText, mode);
    if (!parsedCohort.ok) {
      setFormError(parsedCohort.error);
      return;
    }

    const listNumeric = listId.trim() ? Number(listId.trim()) : 0;
    const campaignNumeric = campaignId.trim() ? Number(campaignId.trim()) : 0;
    const emailNumeric = emailId.trim() ? Number(emailId.trim()) : 0;

    if (mode === 'live') {
      if (!isPositiveInt(listId)) {
        setFormError('Enter a valid numeric Marketo static list ID.');
        return;
      }
      if (!isPositiveInt(campaignId)) {
        setFormError('Enter a valid numeric Marketo campaign ID.');
        return;
      }
      if (!isPositiveInt(emailId)) {
        setFormError('Enter a valid numeric Marketo email ID.');
        return;
      }
      if (!salesforceTool || !salesforceTools.includes(salesforceTool)) {
        setFormError('Select an approved Salesforce query tool for live outcome sync.');
        return;
      }
      if (!qualifiedStage.trim()) {
        setFormError('Enter the CRM qualified opportunity stage name.');
        return;
      }
      if (!attested) {
        setFormError('Confirm the Marketo campaign setup attestation before saving a live pilot draft.');
        return;
      }
    } else {
      if (
        (listId.trim() && !isPositiveInt(listId)) ||
        (campaignId.trim() && !isPositiveInt(campaignId)) ||
        (emailId.trim() && !isPositiveInt(emailId))
      ) {
        setFormError('Marketo list, campaign, and email IDs must be positive whole numbers.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const { pilot } = await createPlaybookLiftPilot({
        mode,
        label: trimmedLabel,
        cohort: parsedCohort.rows,
        marketo_list_id: listNumeric,
        marketo_campaign_id: campaignNumeric,
        marketo_email_id: emailNumeric,
        salesforce_query_tool: mode === 'live' ? salesforceTool : salesforceTool || '',
        qualified_stage: qualifiedStage.trim() || 'Qualified',
        campaign_attested: mode === 'live' ? attested : Boolean(attested),
      });

      setData((prev) => {
        if (!prev) return prev;
        const remaining = prev.pilots.filter((item) => item.id !== pilot.id);
        return { ...prev, pilots: [pilot, ...remaining] };
      });

      setActionNotice(
        mode === 'dry_run'
          ? `Dry-run rehearsal "${pilot.label}" created. No external provider writes were made.`
          : `Live pilot draft "${pilot.label}" saved. No emails were sent and no Marketo list writes were made.`
      );
      setLabel('');
      setCohortText('');
      setAttested(false);
      setFormOpen(false);
    } catch (cause) {
      setFormError(
        cause instanceof Error
          ? cause.message
          : 'Could not save the pilot configuration.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmLaunch = async (pilot: PlaybookLiftPilot) => {
    if (!canManage || !liveEnabled || launchingId) return;

    setLaunchingId(pilot.id);
    setLaunchError(null);
    setActionNotice(null);

    try {
      const { pilot: updated } = await launchPlaybookLiftPilot(pilot.id);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          pilots: prev.pilots.map((item) =>
            item.id === updated.id ? updated : item
          ),
        };
      });
      setConfirmLaunchId(null);
      setActionNotice(
        `Pilot "${updated.label}" launch requested. Treatment enrollment will sync into Playbook Lift as delivery and CRM outcomes arrive.`
      );
    } catch (cause) {
      setLaunchError({
        id: pilot.id,
        message:
          cause instanceof Error
            ? cause.message
            : 'Could not launch the pilot.',
      });
    } finally {
      setLaunchingId(null);
    }
  };

  return (
    <section
      id="marketo-email-pilots"
      className="dm-card scroll-mt-4"
      aria-labelledby="marketo-email-pilots-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e2e8f0] pb-4">
        <div className="min-w-0 flex-[1_1_320px] space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748b]">
            <h2
              id="marketo-email-pilots-heading"
              className="text-base font-semibold text-[#0f172a]"
            >
              Marketo email pilots
            </h2>
            {data && !error && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {pilots.length} {pilots.length === 1 ? 'pilot' : 'pilots'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {demoMode
                    ? 'Sample rehearsal (read-only)'
                    : liveEnabled
                      ? 'Live launch enabled'
                      : 'Live launch disabled'}
                </span>
              </>
            )}
          </div>
          <p className="max-w-3xl text-xs leading-relaxed text-[#475569]">
            Manage randomized account-level Marketo nurture pilots, track enrollment and email
            delivery, and observe CRM qualified opportunities across control and treatment arms.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={liftHref}
            onClick={(event) => navigateWorkspaceHref(event, liftHref)}
            className="dm-button whitespace-nowrap"
          >
            Playbook Lift <ArrowUpRight size={14} aria-hidden="true" />
          </a>

          <button
            type="button"
            className="dm-button whitespace-nowrap"
            onClick={() => void loadPilots(Boolean(data))}
            disabled={loading || refreshing}
            aria-label="Refresh Marketo email pilots"
          >
            <RefreshCw
              size={14}
              aria-hidden="true"
              className={loading || refreshing ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          {canManage && (
            <button
              type="button"
              className="dm-button dm-button-primary whitespace-nowrap"
              aria-expanded={formOpen}
              aria-controls="mep-create-form"
              onClick={() => {
                setFormOpen((open) => !open);
                setFormError(null);
              }}
            >
              {formOpen ? (
                <ChevronUp size={15} aria-hidden="true" />
              ) : (
                <Plus size={15} aria-hidden="true" />
              )}
              {formOpen ? 'Close pilot form' : 'New pilot or rehearsal'}
            </button>
          )}
        </div>
      </div>

      {/* Inline status notice from recent create / launch */}
      {actionNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#bbf7d0] bg-[#f0fdf4] px-3.5 py-2.5 text-sm text-[#166534]"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 size={15} aria-hidden="true" className="shrink-0" />
            {actionNotice}
          </span>
          <button
            type="button"
            className="text-xs font-medium text-[#166534] underline hover:text-[#14532d]"
            onClick={() => setActionNotice(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Owner-only collapsible create draft / rehearsal form */}
      {canManage && formOpen && (
        <form
          id="mep-create-form"
          className="mt-4 space-y-4 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-4"
          onSubmit={(event) => void handleCreateSubmit(event)}
          noValidate
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-[#0f172a]">
                Create pilot draft or dry-run rehearsal
              </h3>
              <p className="text-xs text-[#475569]">
                Draft creation and dry-run rehearsals make no external Marketo or Salesforce writes.
              </p>
            </div>

            <div
              className="inline-flex items-center gap-1 rounded-lg border border-[#e2e8f0] bg-white p-1"
              role="group"
              aria-label="Pilot creation mode"
            >
              <button
                type="button"
                aria-pressed={mode === 'dry_run'}
                onClick={() => {
                  setMode('dry_run');
                  setFormError(null);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  mode === 'dry_run'
                    ? 'bg-[#0f172a] text-white'
                    : 'text-[#475569] hover:text-[#0f172a]'
                }`}
              >
                Dry-run rehearsal
              </button>
              <button
                type="button"
                aria-pressed={mode === 'live'}
                onClick={() => {
                  setMode('live');
                  setFormError(null);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  mode === 'live'
                    ? 'bg-[#0f172a] text-white'
                    : 'text-[#475569] hover:text-[#0f172a]'
                }`}
              >
                Live pilot draft
              </button>
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-sm text-[#991b1b]"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label
                htmlFor="mep-label"
                className="block text-xs font-semibold text-[#334155]"
              >
                Pilot label
              </label>
              <input
                id="mep-label"
                type="text"
                required
                maxLength={MAX_LABEL_LENGTH}
                className="dm-input mt-1 w-full bg-white text-sm"
                placeholder={
                  mode === 'dry_run'
                    ? 'e.g. Q4 nurture dry-run rehearsal'
                    : 'e.g. Q4 enterprise nurture holdout pilot'
                }
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>

            <div className="md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="mep-cohort"
                  className="block text-xs font-semibold text-[#334155]"
                >
                  Account cohort (<code>account-domain,Salesforce-AccountId</code>, no headers)
                </label>
                {mode === 'dry_run' && (
                  <button
                    type="button"
                    className="dm-text-button text-xs"
                    onClick={handleFillExample}
                  >
                    Fill example cohort
                  </button>
                )}
              </div>
              <textarea
                id="mep-cohort"
                rows={4}
                className="dm-input mt-1 w-full bg-white font-mono text-xs leading-relaxed"
                aria-describedby="mep-cohort-help"
                placeholder={
                  mode === 'dry_run'
                    ? 'atlas-cloud.example\ncopperleaf-labs.example'
                    : 'acme-corp.com,0015g00000A1B2C3D4\nnorthwind-ops.com,0015g00000E5F6G7H8'
                }
                value={cohortText}
                onChange={(e) => setCohortText(e.target.value)}
              />
              <p id="mep-cohort-help" className="mt-1 text-xs text-[#64748b]">
                {mode === 'dry_run'
                  ? 'Enter 2–300 distinct .example domains, one per line with no header row. No Salesforce Account ID is required for rehearsal.'
                  : 'Enter 2–300 distinct non-.example account domains paired with a unique 18-character Salesforce Account ID starting with 001, one per line with no header row.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="mep-list-id"
                className="block text-xs font-semibold text-[#334155]"
              >
                Marketo static list ID{mode === 'live' ? '' : ' (optional for rehearsal)'}
              </label>
              <input
                id="mep-list-id"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                required={mode === 'live'}
                className="dm-input mt-1 w-full bg-white text-sm tabular-nums"
                placeholder="e.g. 4102"
                value={listId}
                onChange={(e) => setListId(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="mep-campaign-id"
                className="block text-xs font-semibold text-[#334155]"
              >
                Marketo campaign ID{mode === 'live' ? '' : ' (optional for rehearsal)'}
              </label>
              <input
                id="mep-campaign-id"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                required={mode === 'live'}
                className="dm-input mt-1 w-full bg-white text-sm tabular-nums"
                placeholder="e.g. 9101"
                value={campaignId}
                onChange={(e) => setCampaignId(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="mep-email-id"
                className="block text-xs font-semibold text-[#334155]"
              >
                Marketo email ID{mode === 'live' ? '' : ' (optional for rehearsal)'}
              </label>
              <input
                id="mep-email-id"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                required={mode === 'live'}
                className="dm-input mt-1 w-full bg-white text-sm tabular-nums"
                placeholder="e.g. 5201"
                value={emailId}
                onChange={(e) => setEmailId(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mep-sf-tool"
                className="block text-xs font-semibold text-[#334155]"
              >
                Approved Salesforce query tool
              </label>
              <select
                id="mep-sf-tool"
                className="dm-input mt-1 w-full bg-white text-sm"
                required={mode === 'live'}
                disabled={salesforceTools.length === 0}
                value={salesforceTool}
                onChange={(e) => setSalesforceTool(e.target.value)}
              >
                {salesforceTools.length === 0 ? (
                  <option value="">No approved Salesforce query tools available</option>
                ) : (
                  salesforceTools.map((tool) => (
                    <option key={tool} value={tool}>
                      {tool}
                    </option>
                  ))
                )}
              </select>
              {mode === 'live' && salesforceTools.length === 0 && (
                <p className="mt-1 text-xs text-[#b45309]">
                  Approve a read-only Salesforce query tool in Connections before saving a live
                  pilot draft.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="mep-qualified-stage"
                className="block text-xs font-semibold text-[#334155]"
              >
                CRM qualified opportunity stage
              </label>
              <input
                id="mep-qualified-stage"
                type="text"
                required={mode === 'live'}
                className="dm-input mt-1 w-full bg-white text-sm"
                placeholder="e.g. Qualified"
                value={qualifiedStage}
                onChange={(e) => setQualifiedStage(e.target.value)}
              />
            </div>
          </div>

          {mode === 'live' && (
            <div className="rounded-lg border border-[#e2e8f0] bg-white p-3.5">
              <label
                htmlFor="mep-attestation"
                className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#1e293b]"
              >
                <input
                  id="mep-attestation"
                  type="checkbox"
                  checked={attested}
                  onChange={(e) => setAttested(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#cbd5e1] text-[#1d4ed8] focus:ring-[#1d4ed8]"
                />
                <span>
                  <strong>Campaign setup attestation:</strong> I confirm this pilot uses a
                  dedicated empty Marketo static list, an active <em>Added to List</em> trigger
                  narrowed to only this list, one additional approved marketing email, one send
                  per person, and keeps base nurture equal for control and treatment accounts.
                </span>
              </label>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] pt-3">
            <span className="text-xs text-[#64748b]">
              {mode === 'dry_run'
                ? 'Rehearsals assign accounts locally without calling Marketo or Salesforce.'
                : 'Saving a draft writes no contacts and sends no email until an owner explicitly launches it.'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="dm-button"
                onClick={() => {
                  setFormOpen(false);
                  setFormError(null);
                }}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="dm-button dm-button-primary"
                disabled={
                  submitting ||
                  (mode === 'live' && (salesforceTools.length === 0 || !attested))
                }
              >
                {submitting ? (
                  <>
                    <RefreshCw size={14} aria-hidden="true" className="animate-spin" />
                    Saving…
                  </>
                ) : mode === 'dry_run' ? (
                  'Run dry-run rehearsal'
                ) : (
                  'Save live pilot draft'
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Initial loading state (never render empty results as live while loading) */}
      {loading && !data && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-4 py-5 text-sm text-[#475569]"
        >
          Loading Marketo email pilots…
        </div>
      )}

      {/* Unavailable error state when no snapshot is loaded */}
      {error && !data && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-4 py-3.5 text-sm text-[#991b1b]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Marketo email pilots are unavailable</p>
              <p className="mt-0.5 text-xs text-[#991b1b]">{error}</p>
            </div>
          </div>
          <button
            type="button"
            className="dm-button"
            onClick={() => void loadPilots(false)}
            disabled={loading}
          >
            <RefreshCw size={14} aria-hidden="true" className={loading ? 'animate-spin' : ''} />
            Retry
          </button>
        </div>
      )}

      {/* Stale snapshot error banner */}
      {error && data && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-xs text-[#991b1b]"
        >
          <span>
            <strong>Could not refresh pilot status:</strong> {error}. Showing the last loaded
            snapshot.
          </span>
          <button
            type="button"
            className="dm-button"
            onClick={() => void loadPilots(true)}
            disabled={refreshing}
          >
            Retry
          </button>
        </div>
      )}

      {/* Loaded state */}
      {data && (
        <div className="mt-4 space-y-4">
          {!canManage && (
            <p className="text-xs text-[#64748b]">
              {demoMode
                ? 'Read-only sample workspace: showing a synthetic dry-run rehearsal with zero observed Marketo or CRM delivery metrics. Creating and launching pilots are disabled.'
                : 'Workspace owner permission is required to create pilot drafts, run dry-run rehearsals, or launch live enrollment.'}
            </p>
          )}

          {pilots.length === 0 ? (
            <div className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-4 py-5 text-sm text-[#475569]">
              <p className="font-medium text-[#0f172a]">No Marketo email pilots yet</p>
              <p className="mt-1 text-xs leading-relaxed text-[#64748b]">
                {canManage
                  ? 'Use "New pilot or rehearsal" above to test assignment with a dry-run rehearsal or save a live pilot draft. Drafts make no external writes until explicitly launched.'
                  : 'Once a workspace owner creates a rehearsal or live pilot draft, cohort assignment, Marketo delivery, and CRM qualified counts will appear here.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#e2e8f0] rounded-lg border border-[#e2e8f0] bg-white">
              {pilots.map((pilot) => {
                const statusInfo = STATUS_META[pilot.status] || {
                  label: pilot.status.replaceAll('_', ' '),
                  toneClass: 'text-[#475569]',
                };
                const isLiveDraft = pilot.mode === 'live' && pilot.status === 'draft';
                const isConfirming = confirmLaunchId === pilot.id;
                const isLaunching = launchingId === pilot.id;
                const pilotLaunchErr =
                  launchError && launchError.id === pilot.id ? launchError.message : null;

                return (
                  <article
                    key={pilot.id}
                    className="space-y-3 p-4"
                    aria-label={`Marketo email pilot: ${pilot.label}`}
                  >
                    {/* Pilot heading, mode/status metadata, and launch trigger */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <h3 className="text-sm font-semibold text-[#0f172a]">{pilot.label}</h3>
                          <span aria-hidden="true" className="text-xs text-[#94a3b8]">
                            ·
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              pilot.mode === 'live' ? 'text-[#1d4ed8]' : 'text-[#475569]'
                            }`}
                          >
                            {pilot.mode === 'live' ? 'Live pilot' : 'Dry-run rehearsal'}
                          </span>
                          <span aria-hidden="true" className="text-xs text-[#94a3b8]">
                            ·
                          </span>
                          <span className={`text-xs font-semibold ${statusInfo.toneClass}`}>
                            {statusInfo.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748b] tabular-nums">
                          <span>
                            Assigned {formatDateTime(pilot.assigned_at, 'Not assigned')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Last sync {formatDateTime(pilot.last_sync, 'Not synced yet')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Observed through {formatDateOnly(pilot.observed_through, 'Pending')}
                          </span>
                          {(pilot.marketo_list_id ||
                            pilot.marketo_campaign_id ||
                            pilot.marketo_email_id) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                Marketo list #{pilot.marketo_list_id ?? '—'} / campaign #
                                {pilot.marketo_campaign_id ?? '—'} / email #
                                {pilot.marketo_email_id ?? '—'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {isLiveDraft && canManage && (
                        <div className="flex flex-col items-end gap-1">
                          <button
                            type="button"
                            className={
                              liveEnabled
                                ? 'dm-button dm-button-primary whitespace-nowrap'
                                : 'dm-button whitespace-nowrap'
                            }
                            disabled={!liveEnabled || Boolean(launchingId)}
                            aria-expanded={isConfirming}
                            aria-controls={`mep-launch-confirm-${pilot.id}`}
                            onClick={() => {
                              setLaunchError(null);
                              setConfirmLaunchId((prev) =>
                                prev === pilot.id ? null : pilot.id
                              );
                            }}
                          >
                            Launch pilot
                          </button>
                          {!liveEnabled && (
                            <span className="text-[11px] text-[#64748b]">
                              Live launch is disabled on this workspace.
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Inline launch confirmation dialog (no window.confirm) */}
                    {isLiveDraft && canManage && isConfirming && (
                      <div
                        id={`mep-launch-confirm-${pilot.id}`}
                        role="region"
                        aria-label={`Confirm launch for ${pilot.label}`}
                        className="rounded-lg border border-[#fde68a] bg-[#fffbeb] p-3.5 text-xs text-[#78350f]"
                      >
                        <p className="font-semibold text-[#78350f]">
                          Confirm real email enrollment for treatment accounts only
                        </p>
                        <p className="mt-1 leading-relaxed text-[#92400e]">
                          Launching enrolls the{' '}
                          <strong className="tabular-nums">
                            {formatCount(pilot.counts.treatment)}
                          </strong>{' '}
                          treatment accounts into Marketo static list #
                          {pilot.marketo_list_id ?? '—'} and sends one real marketing email{' '}
                          <strong>only to treatment accounts</strong>. The{' '}
                          <strong className="tabular-nums">
                            {formatCount(pilot.counts.control)}
                          </strong>{' '}
                          control accounts stay on normal nurture and receive no extra email.
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            className="dm-button dm-button-primary"
                            disabled={!liveEnabled || isLaunching}
                            onClick={() => void handleConfirmLaunch(pilot)}
                          >
                            {isLaunching ? (
                              <>
                                <RefreshCw
                                  size={14}
                                  aria-hidden="true"
                                  className="animate-spin"
                                />
                                Launching…
                              </>
                            ) : (
                              'Confirm launch (treatment only)'
                            )}
                          </button>
                          <button
                            type="button"
                            className="dm-button"
                            disabled={isLaunching}
                            onClick={() => setConfirmLaunchId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Per-pilot launch error or recorded pilot error */}
                    {(pilotLaunchErr || pilot.error) && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-xs text-[#991b1b]"
                      >
                        <AlertTriangle
                          size={14}
                          aria-hidden="true"
                          className="mt-0.5 shrink-0"
                        />
                        <span>{pilotLaunchErr || pilot.error}</span>
                      </div>
                    )}

                    {/* Compact 3-step count ledger (Assigned -> Marketo delivery -> Qualified CRM) */}
                    <div className="grid grid-cols-1 divide-y divide-[#e2e8f0] rounded-lg border border-[#e2e8f0] bg-[#f8fafc] md:grid-cols-3 md:divide-x md:divide-y-0">
                      <div className="px-3.5 py-2.5 tabular-nums">
                        <p className="text-[11px] font-semibold text-[#475569]">
                          01. Assigned cohort
                        </p>
                        <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                          <div>
                            <dt className="text-[11px] text-[#64748b]">Control</dt>
                            <dd className="font-semibold text-[#0f172a]">
                              {formatCount(pilot.counts.control)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-[#64748b]">Treatment</dt>
                            <dd className="font-semibold text-[#0f172a]">
                              {formatCount(pilot.counts.treatment)}
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <div className="px-3.5 py-2.5 tabular-nums">
                        <p className="text-[11px] font-semibold text-[#475569]">
                          02. Marketo delivery
                        </p>
                        <dl className="mt-1.5 grid grid-cols-4 gap-x-2 gap-y-1 text-xs">
                          <div>
                            <dt className="text-[11px] text-[#64748b]">Enrolled</dt>
                            <dd className="font-semibold text-[#0f172a]">
                              {formatCount(pilot.counts.enrolled)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-[#64748b]">Sent</dt>
                            <dd className="font-semibold text-[#0f172a]">
                              {formatCount(pilot.counts.sent)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-[#64748b]">Delivered</dt>
                            <dd className="font-semibold text-[#0f172a]">
                              {formatCount(pilot.counts.delivered)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-[#64748b]">Bounced</dt>
                            <dd className="font-semibold text-[#0f172a]">
                              {formatCount(pilot.counts.bounced)}
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <div className="px-3.5 py-2.5 tabular-nums">
                        <p className="text-[11px] font-semibold text-[#475569]">
                          03. Qualified CRM by group
                        </p>
                        <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                          <div>
                            <dt className="text-[11px] text-[#64748b]">Control</dt>
                            <dd className="font-semibold text-[#0f172a]">
                              {formatCount(pilot.counts.qualified_control)}{' '}
                              <span className="font-normal text-[#64748b]">
                                ({formatCount(pilot.counts.opt_out_control)} opt-out)
                              </span>
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-[#64748b]">Treatment</dt>
                            <dd className="font-semibold text-[#0f172a]">
                              {formatCount(pilot.counts.qualified_treatment)}{' '}
                              <span className="font-normal text-[#64748b]">
                                ({formatCount(pilot.counts.opt_out_treatment)} opt-out)
                              </span>
                            </dd>
                          </div>
                        </dl>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
