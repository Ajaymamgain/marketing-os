import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  Unplug,
  X,
} from 'lucide-react';
import { DEMO_MODE_EVENT, isDemoMode } from '../demo/demoMode';
import './meta-audiences.css';

const BASE_PATH = '/api/v1/meta-audiences';

interface MetaAdAccountOption {
  id: string;
  name: string;
  businessName?: string | null;
}

interface MetaSelectedAdAccount {
  id: string;
  name: string;
}

interface MetaSelectedPage {
  id: string;
  name: string;
  category?: string | null;
  about?: string | null;
  website?: string | null;
  link?: string | null;
}

interface MetaPageOption {
  id: string;
  name: string;
}

interface MetaAudiencesConnection {
  status: string;
  availableAdAccounts: MetaAdAccountOption[];
  selectedAdAccount: MetaSelectedAdAccount | null;
  selectedPage?: MetaSelectedPage | null;
  pageAccessActive?: boolean;
  pageCheckedAt?: string | null;
}

interface MetaConnectionPayload {
  configured: boolean;
  connection: MetaAudiencesConnection | null;
  pageCheckedAt?: string | null;
}

interface MetaApproximateCount {
  lower?: number | null;
  upper?: number | null;
}

interface MetaCustomerAudience {
  id: string;
  name: string;
  subtype?: string | null;
  approximateCount?: MetaApproximateCount | null;
}

const SAMPLE_CONNECTION: MetaAudiencesConnection = {
  status: 'connected',
  availableAdAccounts: [
    {
      id: 'act_000000101',
      name: 'Northwind Sample Demand (Fictional)',
      businessName: 'Northwind Sample Group',
    },
    {
      id: 'act_000000202',
      name: 'Northwind Sample Brand (Fictional)',
      businessName: 'Northwind Sample Group',
    },
  ],
  selectedAdAccount: {
    id: 'act_000000101',
    name: 'Northwind Sample Demand (Fictional)',
  },
  selectedPage: {
    id: '000000000901',
    name: 'Northwind Sample Brand',
    category: 'Software Company',
    about: 'Fictional B2B demand platform Page metadata for local sample verification.',
    website: 'https://northwind.example',
    link: 'https://www.facebook.com/northwindsample',
  },
  pageAccessActive: false,
  pageCheckedAt: '2026-12-20T18:30:00.000Z',
};

const SAMPLE_PAGES: MetaPageOption[] = [
  { id: '000000000901', name: 'Northwind Sample Brand' },
  { id: '000000000902', name: 'Northwind Sample Labs' },
];

const SAMPLE_PAGE_DETAILS: Record<string, MetaSelectedPage> = {
  '000000000901': {
    id: '000000000901',
    name: 'Northwind Sample Brand',
    category: 'Software Company',
    about: 'Fictional B2B demand platform Page metadata for local sample verification.',
    website: 'https://northwind.example',
    link: 'https://www.facebook.com/northwindsample',
  },
  '000000000902': {
    id: '000000000902',
    name: 'Northwind Sample Labs',
    category: 'Research & Development',
    about: 'Fictional product research and community Page for local sample verification.',
    website: 'https://labs.northwind.example',
    link: 'https://www.facebook.com/northwindsamplelabs',
  },
};

const SAMPLE_AUDIENCES: MetaCustomerAudience[] = [
  {
    id: 'sample-aud-1',
    name: 'Pricing Page Visitors · 30d (Sample)',
    subtype: 'WEBSITE',
    approximateCount: { lower: 1200, upper: 1800 },
  },
  {
    id: 'sample-aud-2',
    name: 'CRM Enterprise Prospects (Sample)',
    subtype: 'CUSTOM',
    approximateCount: { lower: 500, upper: null },
  },
  {
    id: 'sample-aud-3',
    name: 'Webinar Engagers · Q4 (Sample)',
    subtype: 'ENGAGEMENT',
    approximateCount: { lower: null, upper: 2500 },
  },
  {
    id: 'sample-aud-4',
    name: 'New Evaluation Segment (Sample)',
    subtype: 'CUSTOM',
    approximateCount: null,
  },
];

function isFiniteNum(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function formatAudienceEstimate(estimate?: MetaApproximateCount | null): string {
  const hasLower = isFiniteNum(estimate?.lower);
  const hasUpper = isFiniteNum(estimate?.upper);
  const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

  if (!hasLower && !hasUpper) {
    return 'Estimate unavailable';
  }
  if (hasLower && hasUpper) {
    const low = Math.min(estimate!.lower as number, estimate!.upper as number);
    const high = Math.max(estimate!.lower as number, estimate!.upper as number);
    if (low === high) {
      return `Est. ~${fmt(low)}`;
    }
    return `${fmt(low)}–${fmt(high)} est.`;
  }
  if (hasLower) {
    return `≥ ${fmt(estimate!.lower as number)} est.`;
  }
  return `≤ ${fmt(estimate!.upper as number)} est.`;
}

function formatSubtype(subtype?: string | null): string {
  if (!subtype || !subtype.trim()) return 'Customer audience';
  return subtype
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatCheckedAt(value?: string | null): string {
  if (!value || Number.isNaN(Date.parse(value))) return 'Not checked yet';
  return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function safeExternalUrl(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

class MetaAudienceHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function isPageAccessExpiredError(cause: unknown): boolean {
  if (cause instanceof MetaAudienceHttpError && (cause.status === 401 || cause.status === 403)) {
    return true;
  }
  const text = cause instanceof Error ? cause.message.toLowerCase() : '';
  return (
    text.includes('expired') ||
    text.includes('reconnect') ||
    text.includes('reauthoriz') ||
    text.includes('inactive') ||
    text.includes('page access')
  );
}

function validateFacebookOAuthUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('Authorization URL was missing from server response.');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Authorization URL returned by server was invalid.');
  }
  if (parsed.protocol !== 'https:' || parsed.origin !== 'https://www.facebook.com') {
    throw new Error('Blocked unsafe Meta OAuth redirect outside https://www.facebook.com.');
  }
  return parsed.href;
}

async function readCsrfHeader(): Promise<Record<string, string>> {
  const me = await fetch('/v1/auth/me', { credentials: 'include' });
  if (me.status === 401) {
    throw new Error('Sign in again to manage Meta audiences.');
  }
  if (!me.ok) return {};
  const session = await me.json().catch(() => ({}));
  if (session && typeof session.csrf_token === 'string' && session.csrf_token) {
    return { 'X-CSRF-Token': session.csrf_token };
  }
  return {};
}

async function metaAudienceRequest<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: Record<string, unknown> } = {}
): Promise<T> {
  const method = options.method || 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (method !== 'GET') {
    Object.assign(headers, await readCsrfHeader());
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(`${BASE_PATH}${path}`, {
    method,
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      (payload && typeof payload.error === 'string' && payload.error.trim()) ||
      (payload && typeof payload.message === 'string' && payload.message.trim()) ||
      `Request failed (${response.status})`;
    throw new MetaAudienceHttpError(message, response.status);
  }
  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    throw new Error('Unexpected response format from Meta audiences endpoint.');
  }
  return payload.data as T;
}

function statusBadge(
  demo: boolean,
  loading: boolean,
  configured: boolean,
  connection: MetaAudiencesConnection | null
): { label: string; tone: 'connected' | 'warn' | 'neutral' } {
  if (demo) return { label: 'Sample preview', tone: 'neutral' };
  if (loading) return { label: 'Checking…', tone: 'neutral' };
  if (!configured) return { label: 'Setup required', tone: 'warn' };
  if (connection?.status === 'connected') return { label: 'Connected', tone: 'connected' };
  if (connection?.status === 'reconnect_required') {
    return { label: 'Reconnect required', tone: 'warn' };
  }
  return { label: 'Not connected', tone: 'neutral' };
}

export function MetaAudiences() {
  const [demo, setDemo] = useState<boolean>(() => isDemoMode());

  const [loadingConnection, setLoadingConnection] = useState<boolean>(() => !isDemoMode());
  const [configured, setConfigured] = useState<boolean>(() => isDemoMode());
  const [connection, setConnection] = useState<MetaAudiencesConnection | null>(() =>
    isDemoMode() ? SAMPLE_CONNECTION : null
  );

  const [audiences, setAudiences] = useState<MetaCustomerAudience[]>(() =>
    isDemoMode() ? SAMPLE_AUDIENCES : []
  );
  const [audiencesLoaded, setAudiencesLoaded] = useState<boolean>(() => isDemoMode());
  const [loadingAudiences, setLoadingAudiences] = useState(false);
  const [audienceError, setAudienceError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [pages, setPages] = useState<MetaPageOption[] | null>(null);
  const [loadingPages, setLoadingPages] = useState(false);
  const [pageError, setPageError] = useState('');
  const [pageNotice, setPageNotice] = useState('');

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const mountedRef = useRef(true);
  const connectionSeqRef = useRef(0);
  const audiencesSeqRef = useRef(0);
  const pagesSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const syncDemo = () => {
      const nextDemo = isDemoMode();
      setDemo(nextDemo);
    };
    window.addEventListener(DEMO_MODE_EVENT, syncDemo);
    window.addEventListener('popstate', syncDemo);
    return () => {
      window.removeEventListener(DEMO_MODE_EVENT, syncDemo);
      window.removeEventListener('popstate', syncDemo);
    };
  }, []);

  const loadAudiences = useCallback(
    async (isSample = demo) => {
      if (isSample) {
        setAudiences(SAMPLE_AUDIENCES);
        setAudiencesLoaded(true);
        setAudienceError('');
        setLoadingAudiences(false);
        return;
      }
      const seq = ++audiencesSeqRef.current;
      setLoadingAudiences(true);
      setAudienceError('');
      try {
        const list = await metaAudienceRequest<MetaCustomerAudience[]>('');
        if (!mountedRef.current || seq !== audiencesSeqRef.current) return;
        setAudiences(Array.isArray(list) ? list : []);
        setAudiencesLoaded(true);
      } catch (cause) {
        if (!mountedRef.current || seq !== audiencesSeqRef.current) return;
        setAudiences([]);
        setAudiencesLoaded(false);
        setAudienceError(
          cause instanceof Error && cause.message.trim()
            ? cause.message
            : 'Unable to load Meta customer audiences.'
        );
      } finally {
        if (mountedRef.current && seq === audiencesSeqRef.current) {
          setLoadingAudiences(false);
        }
      }
    },
    [demo]
  );

  const loadConnection = useCallback(
    async (isSample = demo) => {
      if (isSample) {
        setConfigured(true);
        setConnection(SAMPLE_CONNECTION);
        setLoadingConnection(false);
        setError('');
        setMessage('');
        setPages(null);
        setPageError('');
        setPageNotice('');
        setConfirmDisconnect(false);
        setAudiences(SAMPLE_AUDIENCES);
        setAudiencesLoaded(true);
        setAudienceError('');
        return;
      }
      const seq = ++connectionSeqRef.current;
      setLoadingConnection(true);
      setError('');
      try {
        const data = await metaAudienceRequest<MetaConnectionPayload>('/connection');
        if (!mountedRef.current || seq !== connectionSeqRef.current) return;
        const isConfigured = Boolean(data?.configured);
        const rawConnection = data?.connection ?? null;
        const nextConnection: MetaAudiencesConnection | null = rawConnection
          ? {
              ...rawConnection,
              pageAccessActive: Boolean(rawConnection.pageAccessActive),
              pageCheckedAt: rawConnection.pageCheckedAt ?? data?.pageCheckedAt ?? null,
              selectedPage: rawConnection.selectedPage ?? null,
            }
          : null;
        setConfigured(isConfigured);
        setConnection(nextConnection);
        if (!nextConnection?.pageAccessActive) {
          pagesSeqRef.current += 1;
          setPages(null);
          setLoadingPages(false);
        }
        if (!isConfigured || nextConnection?.status !== 'connected') {
          audiencesSeqRef.current += 1;
          pagesSeqRef.current += 1;
          setAudiences([]);
          setAudiencesLoaded(false);
          setAudienceError('');
          setLoadingAudiences(false);
          setPages(null);
          setPageError('');
          setLoadingPages(false);
        }
      } catch (cause) {
        if (!mountedRef.current || seq !== connectionSeqRef.current) return;
        setError(
          cause instanceof Error && cause.message.trim()
            ? cause.message
            : 'Unable to check Meta audiences connection.'
        );
      } finally {
        if (mountedRef.current && seq === connectionSeqRef.current) {
          setLoadingConnection(false);
        }
      }
    },
    [demo]
  );

  useEffect(() => {
    void loadConnection(demo);
  }, [demo, loadConnection]);

  const isConnected = configured && connection?.status === 'connected';
  const selectedAdAccountId = connection?.selectedAdAccount?.id || '';

  useEffect(() => {
    if (demo) return;
    if (!isConnected) return;
    void loadAudiences(false);
  }, [demo, isConnected, selectedAdAccountId, loadAudiences]);

  const handleStartOAuth = async () => {
    if (demo || busyAction) return;
    setBusyAction('connect');
    setError('');
    setMessage('');
    try {
      const data = await metaAudienceRequest<{ authorizationUrl: string }>('/oauth/start', {
        method: 'POST',
      });
      const safeUrl = validateFacebookOAuthUrl(data?.authorizationUrl);
      window.location.assign(safeUrl);
    } catch (cause) {
      if (!mountedRef.current) return;
      setError(
        cause instanceof Error && cause.message.trim()
          ? cause.message
          : 'Unable to start Meta audiences authorization.'
      );
      void loadConnection(false);
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  };

  const handleSelectAdAccount = async (adAccountId: string) => {
    if (demo || !adAccountId || adAccountId === selectedAdAccountId || busyAction) return;
    setBusyAction('ad-account');
    setError('');
    setMessage('');
    setAudienceError('');
    setSearchQuery('');
    audiencesSeqRef.current += 1;
    setAudiences([]);
    setAudiencesLoaded(false);
    try {
      const updated = await metaAudienceRequest<MetaAudiencesConnection>(
        '/connection/ad-account',
        {
          method: 'PUT',
          body: { adAccountId },
        }
      );
      if (!mountedRef.current) return;
      setConnection((prev) => ({
        ...updated,
        selectedPage:
          updated.selectedPage !== undefined ? updated.selectedPage : (prev?.selectedPage ?? null),
        pageAccessActive:
          updated.pageAccessActive !== undefined
            ? Boolean(updated.pageAccessActive)
            : Boolean(prev?.pageAccessActive),
        pageCheckedAt:
          updated.pageCheckedAt !== undefined
            ? updated.pageCheckedAt
            : (prev?.pageCheckedAt ?? null),
      }));
      setMessage(
        updated.selectedAdAccount
          ? `Audience ad account set to ${updated.selectedAdAccount.name}.`
          : 'Audience ad account updated.'
      );
    } catch (cause) {
      if (!mountedRef.current) return;
      setError(
        cause instanceof Error && cause.message.trim()
          ? cause.message
          : 'Unable to save selected ad account.'
      );
      void loadConnection(false);
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  };

  const handleStartPageOAuth = async () => {
    if (busyAction) return;
    setPageError('');
    setPageNotice('');
    if (demo) {
      setConnection((prev) =>
        prev
          ? {
              ...prev,
              pageAccessActive: true,
              pageCheckedAt: new Date().toISOString(),
            }
          : prev
      );
      setPageNotice(
        'Sample simulation: Page access is active locally. No OAuth redirect or network request ran.'
      );
      return;
    }
    setBusyAction('page-connect');
    try {
      const data = await metaAudienceRequest<{ authorizationUrl: string }>(
        '/oauth/start?page=verify',
        { method: 'POST' }
      );
      const safeUrl = validateFacebookOAuthUrl(data?.authorizationUrl);
      window.location.assign(safeUrl);
    } catch (cause) {
      if (!mountedRef.current) return;
      setPageError(
        cause instanceof Error && cause.message.trim()
          ? cause.message
          : 'Unable to start Facebook Page verification.'
      );
      void loadConnection(false);
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  };

  const handleLoadPages = async () => {
    if (loadingPages || busyAction) return;
    setPageError('');
    setPageNotice('');
    if (demo) {
      if (!connection?.pageAccessActive) {
        setPageError('Connect Page access first to simulate loading Business Pages.');
        return;
      }
      setPages(SAMPLE_PAGES);
      return;
    }
    const seq = ++pagesSeqRef.current;
    setLoadingPages(true);
    try {
      const list = await metaAudienceRequest<MetaPageOption[]>('/pages');
      if (!mountedRef.current || seq !== pagesSeqRef.current) return;
      setPages(Array.isArray(list) ? list : []);
    } catch (cause) {
      if (!mountedRef.current || seq !== pagesSeqRef.current) return;
      setPages(null);
      setPageError(
        cause instanceof Error && cause.message.trim()
          ? cause.message
          : 'Unable to load Business Pages.'
      );
      if (isPageAccessExpiredError(cause)) {
        setConnection((prev) => (prev ? { ...prev, pageAccessActive: false } : prev));
        void loadConnection(false);
      }
    } finally {
      if (mountedRef.current && seq === pagesSeqRef.current) {
        setLoadingPages(false);
      }
    }
  };

  const handleSelectPage = async (pageId: string) => {
    if (!pageId || busyAction) return;
    setPageError('');
    setPageNotice('');
    if (demo) {
      const samplePage = SAMPLE_PAGE_DETAILS[pageId];
      if (!samplePage) return;
      setConnection((prev) =>
        prev
          ? {
              ...prev,
              selectedPage: samplePage,
              pageCheckedAt: new Date().toISOString(),
            }
          : prev
      );
      setPages(null);
      setPageNotice(`Sample simulation: Verified details loaded for ${samplePage.name}.`);
      return;
    }
    setBusyAction('page-select');
    try {
      const updated = await metaAudienceRequest<MetaAudiencesConnection>('/connection/page', {
        method: 'PUT',
        body: { pageId },
      });
      if (!mountedRef.current) return;
      setConnection((prev) => ({
        ...updated,
        availableAdAccounts:
          updated.availableAdAccounts ?? prev?.availableAdAccounts ?? [],
        selectedAdAccount:
          updated.selectedAdAccount !== undefined
            ? updated.selectedAdAccount
            : (prev?.selectedAdAccount ?? null),
        pageAccessActive:
          updated.pageAccessActive !== undefined
            ? Boolean(updated.pageAccessActive)
            : Boolean(prev?.pageAccessActive),
        pageCheckedAt:
          updated.pageCheckedAt !== undefined
            ? updated.pageCheckedAt
            : new Date().toISOString(),
      }));
      setPages(null);
      setPageNotice(
        updated.selectedPage
          ? `Business Page verified: ${updated.selectedPage.name}.`
          : 'Business Page details updated.'
      );
    } catch (cause) {
      if (!mountedRef.current) return;
      setPageError(
        cause instanceof Error && cause.message.trim()
          ? cause.message
          : 'Unable to read selected Business Page details.'
      );
      if (isPageAccessExpiredError(cause)) {
        setPages(null);
        setConnection((prev) => (prev ? { ...prev, pageAccessActive: false } : prev));
        void loadConnection(false);
      }
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  };

  const handleConfirmDisconnect = async () => {
    if (demo || busyAction) return;
    setBusyAction('disconnect');
    setError('');
    setMessage('');
    setPageError('');
    setPageNotice('');
    try {
      await metaAudienceRequest<unknown>('/connection', { method: 'DELETE' });
      if (!mountedRef.current) return;
      audiencesSeqRef.current += 1;
      pagesSeqRef.current += 1;
      setConfirmDisconnect(false);
      setConnection(null);
      setAudiences([]);
      setAudiencesLoaded(false);
      setAudienceError('');
      setPages(null);
      setSearchQuery('');
      setMessage(
        'Meta audiences grant disconnected. Your separate Meta reporting access was not changed.'
      );
      void loadConnection(false);
    } catch (cause) {
      if (!mountedRef.current) return;
      setError(
        cause instanceof Error && cause.message.trim()
          ? cause.message
          : 'Unable to disconnect Meta audiences grant.'
      );
      void loadConnection(false);
    } finally {
      if (mountedRef.current) setBusyAction(null);
    }
  };

  const filteredAudiences = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return audiences;
    return audiences.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.subtype || '').toLowerCase().includes(q)
    );
  }, [audiences, searchQuery]);

  const badge = statusBadge(demo, loadingConnection, configured, connection);
  const canDisconnect = !demo && (isConnected || connection?.status === 'reconnect_required');
  const adAccounts = connection?.availableAdAccounts || [];
  const selectedPage = connection?.selectedPage ?? null;
  const pageAccessActive = Boolean(connection?.pageAccessActive);
  const pageCheckedAt = connection?.pageCheckedAt ?? null;
  const pageWebsiteHref = safeExternalUrl(selectedPage?.website);
  const pageLinkHref = safeExternalUrl(selectedPage?.link);
  const isBusy = busyAction !== null;

  return (
    <section className="ma-panel" aria-labelledby="ma-heading">
      <header className="ma-header">
        <div className="ma-heading-group">
          <h3 id="ma-heading">Customer audiences</h3>
          <span className="ma-scope-note">
            Separate audience grant from reporting access · Read only
          </span>
        </div>
        <span
          className={`ma-badge ${
            badge.tone === 'connected'
              ? 'is-connected'
              : badge.tone === 'warn'
                ? 'is-warn'
                : ''
          }`}
        >
          {badge.tone === 'connected' && <CheckCircle2 size={13} aria-hidden="true" />}
          {badge.tone === 'warn' && <AlertTriangle size={13} aria-hidden="true" />}
          {loadingConnection && !demo && <Loader2 size={13} className="ma-spin" aria-hidden="true" />}
          {badge.label}
        </span>
      </header>

      <p>
        Authorize a separate read-only Meta audience grant to inspect customer audiences for your
        selected ad account. No campaign edits or audience uploads.
      </p>

      {demo && (
        <div className="ma-notice" role="status">
          <AlertCircle size={15} aria-hidden="true" />
          <div className="ma-notice-body">
            <strong>Sample preview:</strong> Fictional audience records are shown locally. No live
            Meta API calls or OAuth redirects run in sample mode.
          </div>
        </div>
      )}

      {!demo && !loadingConnection && !configured && (
        <div className="ma-notice is-warning" role="status">
          <AlertTriangle size={15} aria-hidden="true" />
          <div className="ma-notice-body">
            Meta audiences OAuth is not configured on this workspace server. Ask your workspace
            administrator to finish setup, then refresh status.
          </div>
        </div>
      )}

      {!demo && connection?.status === 'reconnect_required' && (
        <div className="ma-notice is-warning" role="status">
          <AlertTriangle size={15} aria-hidden="true" />
          <div className="ma-notice-body">
            Your audience grant needs to be reauthorized before customer audiences can be read.
          </div>
        </div>
      )}

      {message && (
        <div className="ma-notice is-success" role="status" aria-live="polite">
          <CheckCircle2 size={15} aria-hidden="true" />
          <div className="ma-notice-body">{message}</div>
          <button
            type="button"
            className="ma-dismiss"
            aria-label="Dismiss status message"
            onClick={() => setMessage('')}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {error && (
        <div className="ma-notice is-error" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <div className="ma-notice-body">{error}</div>
          <button
            type="button"
            className="ma-dismiss"
            aria-label="Dismiss error message"
            onClick={() => setError('')}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="ma-actions">
        <button
          type="button"
          className="connection-button is-primary"
          disabled={demo || !configured || loadingConnection || isBusy}
          onClick={() => void handleStartOAuth()}
        >
          {busyAction === 'connect' ? (
            <>
              <Loader2 size={14} className="ma-spin" aria-hidden="true" />
              Redirecting to Meta…
            </>
          ) : isConnected || connection?.status === 'reconnect_required' ? (
            'Reconnect audiences'
          ) : (
            'Connect audiences'
          )}
        </button>

        {!demo && (
          <button
            type="button"
            className="connection-button"
            disabled={loadingConnection || isBusy}
            onClick={() => void loadConnection(false)}
          >
            <RefreshCw
              size={14}
              className={loadingConnection ? 'ma-spin' : ''}
              aria-hidden="true"
            />
            Refresh status
          </button>
        )}

        {canDisconnect && (
          <button
            type="button"
            className="connection-button is-danger"
            disabled={isBusy || loadingConnection}
            onClick={() => {
              setError('');
              setConfirmDisconnect(true);
            }}
          >
            <Unplug size={14} aria-hidden="true" />
            Disconnect audiences
          </button>
        )}
      </div>

      {confirmDisconnect && canDisconnect && (
        <div className="ma-confirm" role="region" aria-label="Confirm disconnect audiences">
          <strong>Disconnect Meta audiences grant?</strong>
          <span>
            This removes only the Meta audience connection and selected ad account from this
            workspace. Your separate Meta reporting access and Meta ad accounts remain unchanged.
          </span>
          <div className="ma-actions">
            <button
              type="button"
              className="connection-button is-danger"
              disabled={isBusy}
              onClick={() => void handleConfirmDisconnect()}
            >
              {busyAction === 'disconnect' ? 'Disconnecting…' : 'Confirm disconnect'}
            </button>
            <button
              type="button"
              className="connection-button"
              disabled={isBusy}
              onClick={() => setConfirmDisconnect(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {(isConnected || demo) && (
        <>
          <div className="ma-subpanel">
            <div className="ma-subhead">
              <h4>Audience ad account</h4>
              {connection?.selectedAdAccount && (
                <span className="ma-count-label ma-mono">{connection.selectedAdAccount.id}</span>
              )}
            </div>
            {adAccounts.length === 0 ? (
              <div className="ma-empty">
                No accessible ad accounts were returned for this audience grant. Reconnect to check
                your Meta business permissions.
              </div>
            ) : (
              <label className="ma-field" htmlFor="ma-ad-account-select">
                Selected ad account
                <select
                  id="ma-ad-account-select"
                  className="ma-select"
                  disabled={demo || isBusy || loadingConnection}
                  value={selectedAdAccountId}
                  onChange={(event) => void handleSelectAdAccount(event.target.value)}
                >
                  {!selectedAdAccountId && <option value="">Choose an ad account…</option>}
                  {adAccounts.map((acct) => (
                    <option key={acct.id} value={acct.id}>
                      {acct.name}
                      {acct.businessName ? ` · ${acct.businessName}` : ''} ({acct.id})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="ma-subpanel" aria-labelledby="ma-page-heading">
            <div className="ma-subhead">
              <div className="ma-subhead-title">
                <h4 id="ma-page-heading">Business Page</h4>
                <span className="ma-readonly-tag">Read-only</span>
              </div>
              <span
                className={`ma-page-status ${pageAccessActive ? 'is-active' : selectedPage ? 'is-inactive' : ''}`}
              >
                {pageAccessActive ? (
                  <>
                    <CheckCircle2 size={12} aria-hidden="true" />
                    Access active
                  </>
                ) : selectedPage ? (
                  <>
                    <AlertTriangle size={12} aria-hidden="true" />
                    Access inactive
                  </>
                ) : (
                  'Optional'
                )}
              </span>
            </div>

            <p className="ma-scope-note">
              Independent of advertiser access. Verifies Page identity only—no publishing or
              campaign changes, and never changes the selected ad account.
            </p>

            {selectedPage && (
              <dl className="ma-facts" aria-label="Last verified Business Page">
                <div>
                  <dt>Page name</dt>
                  <dd>
                    <strong>{selectedPage.name}</strong>
                  </dd>
                </div>
                {selectedPage.category && (
                  <div>
                    <dt>Category</dt>
                    <dd>{selectedPage.category}</dd>
                  </div>
                )}
                <div>
                  <dt>Page ID</dt>
                  <dd className="ma-mono">{selectedPage.id}</dd>
                </div>
                <div>
                  <dt>Last checked</dt>
                  <dd>{formatCheckedAt(pageCheckedAt)}</dd>
                </div>
                {selectedPage.about && (
                  <div>
                    <dt>About</dt>
                    <dd>{selectedPage.about}</dd>
                  </div>
                )}
                {selectedPage.website && (
                  <div>
                    <dt>Website</dt>
                    <dd>
                      {pageWebsiteHref ? (
                        <a href={pageWebsiteHref} target="_blank" rel="noopener noreferrer">
                          {selectedPage.website} <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      ) : (
                        selectedPage.website
                      )}
                    </dd>
                  </div>
                )}
                {selectedPage.link && (
                  <div>
                    <dt>Facebook Page</dt>
                    <dd>
                      {pageLinkHref ? (
                        <a href={pageLinkHref} target="_blank" rel="noopener noreferrer">
                          View on Facebook <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      ) : (
                        selectedPage.link
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            )}

            {!selectedPage && (
              <p className="ma-scope-note">
                No Business Page verified yet. Last checked: {formatCheckedAt(pageCheckedAt)}.
              </p>
            )}

            {!pageAccessActive && selectedPage && (
              <div className="ma-notice is-warning" role="status">
                <AlertTriangle size={15} aria-hidden="true" />
                <div className="ma-notice-body">
                  Page access is inactive or expired. Showing the last verified Page identity above.
                  Reconnect Page access to choose a Page or refresh details.
                </div>
              </div>
            )}

            {pageNotice && (
              <div className="ma-notice is-success" role="status" aria-live="polite">
                <CheckCircle2 size={15} aria-hidden="true" />
                <div className="ma-notice-body">{pageNotice}</div>
                <button
                  type="button"
                  className="ma-dismiss"
                  aria-label="Dismiss Page status message"
                  onClick={() => setPageNotice('')}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            )}

            {pageError && (
              <div className="ma-notice is-error" role="alert">
                <AlertTriangle size={15} aria-hidden="true" />
                <div className="ma-notice-body">{pageError}</div>
                <button
                  type="button"
                  className="ma-dismiss"
                  aria-label="Dismiss Page error message"
                  onClick={() => setPageError('')}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="ma-actions">
              <button
                type="button"
                className="connection-button"
                disabled={isBusy || loadingConnection || (!demo && !configured)}
                onClick={() => void handleStartPageOAuth()}
              >
                {busyAction === 'page-connect' ? (
                  <>
                    <Loader2 size={14} className="ma-spin" aria-hidden="true" />
                    Redirecting to Meta…
                  </>
                ) : pageAccessActive ? (
                  'Reconnect Page access'
                ) : selectedPage ? (
                  'Reconnect Page access'
                ) : (
                  'Connect Page access'
                )}
              </button>

              {pageAccessActive && (
                <button
                  type="button"
                  className="ma-inline-btn"
                  disabled={loadingPages || isBusy}
                  onClick={() => void handleLoadPages()}
                >
                  {loadingPages ? (
                    <Loader2 size={13} className="ma-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw size={13} aria-hidden="true" />
                  )}
                  {pages !== null ? 'Refresh Pages' : 'Choose business Page'}
                </button>
              )}
            </div>

            {pageAccessActive &&
              pages !== null &&
              (pages.length === 0 ? (
                <div className="ma-empty" role="status">
                  No Business Pages were returned for this Page access grant. Confirm your Meta
                  account manages a Page and approved Page read access, then refresh.
                </div>
              ) : (
                <div className="ma-list" role="group" aria-label="Choose a Facebook Business Page">
                  {pages.map((page) => {
                    const isSelected = selectedPage?.id === page.id;
                    return (
                      <button
                        key={page.id}
                        type="button"
                        className={`ma-page-option ${isSelected ? 'is-selected' : ''}`}
                        aria-pressed={isSelected}
                        disabled={isBusy}
                        onClick={() => void handleSelectPage(page.id)}
                      >
                        <span className="ma-page-copy">
                          <span>{page.name}</span>
                          <small className="ma-mono">ID {page.id}</small>
                        </span>
                        <span className="ma-page-action">
                          {isSelected ? 'Verified' : busyAction === 'page-select' ? 'Reading…' : 'Read details'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
          </div>

          <div className="ma-subpanel">
            <div className="ma-subhead">
              <h4>Customer audiences</h4>
              <div className="ma-subhead-meta">
                {audiencesLoaded && (
                  <span className="ma-count-label">
                    {searchQuery.trim()
                      ? `${filteredAudiences.length} of ${audiences.length}`
                      : `${audiences.length} available`}
                  </span>
                )}
                <button
                  type="button"
                  className="ma-inline-btn"
                  disabled={loadingAudiences || isBusy}
                  onClick={() => void loadAudiences(demo)}
                >
                  <RefreshCw
                    size={13}
                    className={loadingAudiences ? 'ma-spin' : ''}
                    aria-hidden="true"
                  />
                  Refresh
                </button>
              </div>
            </div>

            <label className="ma-search" aria-label="Search customer audiences">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search audiences by name, ID, or type"
                disabled={loadingAudiences && !audiences.length}
              />
            </label>

            {audienceError && (
              <div className="ma-notice is-error" role="alert">
                <AlertTriangle size={15} aria-hidden="true" />
                <div className="ma-notice-body">{audienceError}</div>
              </div>
            )}

            {loadingAudiences && audiences.length === 0 ? (
              <div className="ma-empty" role="status">
                Loading customer audiences…
              </div>
            ) : !audienceError && audiences.length === 0 ? (
              <div className="ma-empty" role="status">
                {selectedAdAccountId
                  ? 'No customer audiences were returned for this ad account. Verify account permissions or click Refresh.'
                  : 'Select an ad account above to load its customer audiences.'}
              </div>
            ) : !audienceError && filteredAudiences.length === 0 ? (
              <div className="ma-empty" role="status">
                No customer audiences match “{searchQuery.trim()}”.
              </div>
            ) : audiences.length > 0 ? (
              <>
                <div className="ma-list" role="list" aria-label="Meta customer audiences">
                  {filteredAudiences.map((aud) => (
                    <div key={aud.id} className="ma-audience-row" role="listitem">
                      <div className="ma-audience-main">
                        <strong>{aud.name}</strong>
                        <div className="ma-audience-meta">
                          <span>{formatSubtype(aud.subtype)}</span>
                          <span className="ma-mono">ID {aud.id}</span>
                        </div>
                      </div>
                      <span className="ma-estimate" title="Meta provides approximate range or bound estimates, not exact counts">
                        {formatAudienceEstimate(aud.approximateCount)}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="ma-scope-note">
                  Audience sizes are Meta approximate ranges or bounds only, never exact counts.
                </p>
              </>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
