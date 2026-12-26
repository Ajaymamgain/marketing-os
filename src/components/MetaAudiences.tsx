import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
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

interface MetaAudiencesConnection {
  status: string;
  availableAdAccounts: MetaAdAccountOption[];
  selectedAdAccount: MetaSelectedAdAccount | null;
}

interface MetaConnectionPayload {
  configured: boolean;
  connection: MetaAudiencesConnection | null;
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
    throw new Error(message);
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

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const mountedRef = useRef(true);
  const connectionSeqRef = useRef(0);
  const audiencesSeqRef = useRef(0);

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
        const nextConnection = data?.connection ?? null;
        setConfigured(isConfigured);
        setConnection(nextConnection);
        if (!isConfigured || nextConnection?.status !== 'connected') {
          audiencesSeqRef.current += 1;
          setAudiences([]);
          setAudiencesLoaded(false);
          setAudienceError('');
          setLoadingAudiences(false);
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
      setConnection(updated);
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

  const handleConfirmDisconnect = async () => {
    if (demo || busyAction) return;
    setBusyAction('disconnect');
    setError('');
    setMessage('');
    try {
      await metaAudienceRequest<unknown>('/connection', { method: 'DELETE' });
      if (!mountedRef.current) return;
      audiencesSeqRef.current += 1;
      setConfirmDisconnect(false);
      setConnection(null);
      setAudiences([]);
      setAudiencesLoaded(false);
      setAudienceError('');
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
