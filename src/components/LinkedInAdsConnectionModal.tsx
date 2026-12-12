import { AdAccountPicker } from './AdAccountPicker';
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Unplug,
  X,
} from 'lucide-react';
import { DataConnector } from '../types';
import {
  LinkedInAdsAudience,
  LinkedInAdsConnection,
  connectLinkedInAds,
  disconnectLinkedInAds,
  listLinkedInAdsAudiences,
  refreshLinkedInAdsAuthorization,
  verifyLinkedInAdsAccount,
  verifyLinkedInAdsAudience,
} from '../services/api';
import './google-ads-connection.css';

export interface LinkedInAdsOAuthNotice {
  tone: 'success' | 'info' | 'error';
  text: string;
}

interface LinkedInAdsConnectionModalProps {
  open: boolean;
  demo: boolean;
  owner: boolean;
  loading: boolean;
  accessRestricted: boolean;
  connection: LinkedInAdsConnection | null;
  loadError: string;
  oauthNotice: LinkedInAdsOAuthNotice | null;
  mcpConnector?: DataConnector;
  docsUrl: string;
  onDismissOAuthNotice: () => void;
  onClose: () => void;
  onReloadStatus: () => Promise<void>;
  onConnectionUpdated: (connection: LinkedInAdsConnection) => void;
  onOpenAdvancedMcp: () => void;
}

const DEMO_PREVIEW_CONNECTION: LinkedInAdsConnection = {
  configured: false,
  status: 'not_connected',
  customer_id: null,
  audience: null,
  verified_at: null,
  can_refresh: false,
  writes_enabled: false,
};

function formatTimestamp(value?: string | null): string {
  if (!value || Number.isNaN(Date.parse(value))) return 'Not verified yet';
  return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function formatLinkedInAdsStatus(connection: LinkedInAdsConnection | null, demo: boolean): {
  label: string;
  tone: 'connected' | 'warn' | 'neutral';
} {
  if (demo) {
    return { label: 'Read-only sample preview', tone: 'neutral' };
  }
  if (!connection) {
    return { label: 'Status unavailable', tone: 'neutral' };
  }
  if (connection.status === 'connected') {
    return connection.audience
      ? { label: 'Connected · Audience verified', tone: 'connected' }
      : { label: 'Connected', tone: 'connected' };
  }
  if (connection.status === 'reconnect_required') {
    return { label: 'Reconnect required', tone: 'warn' };
  }
  if (connection.status === 'setup_required') {
    return { label: 'Workspace setup required', tone: 'warn' };
  }
  return { label: 'Not connected', tone: 'neutral' };
}

function mcpStateSummary(connector?: DataConnector): string {
  if (!connector?.mcpConfigured) return 'Not configured';
  if (connector.mcpProbe?.ok) {
    return `Connected · ${connector.mcpProbe.tool_count ?? 0} verified tools`;
  }
  return 'Endpoint saved · not verified';
}

export const LinkedInAdsConnectionModal: React.FC<LinkedInAdsConnectionModalProps> = ({
  open,
  demo,
  owner,
  loading,
  accessRestricted,
  connection,
  loadError,
  oauthNotice,
  mcpConnector,
  docsUrl,
  onDismissOAuthNotice,
  onClose,
  onReloadStatus,
  onConnectionUpdated,
  onOpenAdvancedMcp,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const [customerIdInput, setCustomerIdInput] = useState('');
  const [audiences, setAudiences] = useState<LinkedInAdsAudience[]>([]);
  const [audiencesLoaded, setAudiencesLoaded] = useState(false);
  const [selectedAudienceId, setSelectedAudienceId] = useState('');

  const activeConnection = demo ? DEMO_PREVIEW_CONNECTION : connection;
  const isBusy = busyAction !== null;

  // Sync saved IDs when modal opens or connection updates
  useEffect(() => {
    if (!open) {
      setConfirmDisconnect(false);
      setActionError('');
      setActionMessage('');
      setAudiences([]);
      setAudiencesLoaded(false);
      setSelectedAudienceId('');
      return;
    }
    setCustomerIdInput(activeConnection?.customer_id || '');
    setSelectedAudienceId(current => activeConnection?.audience?.id || current);
  }, [open, activeConnection?.customer_id, activeConnection?.audience?.id]);

  // Focus management for accessible modal
  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    const first = dialogRef.current?.querySelector<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]'
    );
    first?.focus();
    return () => {
      returnFocusRef.current?.focus();
    };
  }, [open]);

  if (!open) return null;

  const canOperate = owner && !demo && !accessRestricted;
  const statusInfo = formatLinkedInAdsStatus(activeConnection, demo);
  const status = activeConnection?.status || 'not_connected';
  const isConnected = status === 'connected';
  const isReconnectRequired = status === 'reconnect_required';
  const isSetupRequired = status === 'setup_required' || activeConnection?.configured === false;
  const showRefreshButton = Boolean(activeConnection?.can_refresh) && (isConnected || isReconnectRequired);
  const canRefreshAuth = canOperate && showRefreshButton;
  const canDisconnect = canOperate && (isConnected || isReconnectRequired);
  const canConnect = canOperate && activeConnection?.configured === true;

  const handleClose = () => {
    if (!isBusy) onClose();
  };

  async function runAction(actionKey: string, task: () => Promise<void>) {
    if (!canOperate) return;
    setBusyAction(actionKey);
    setActionError('');
    setActionMessage('');
    try {
      await task();
    } catch (cause) {
      const message =
        cause instanceof Error && cause.message.trim()
          ? cause.message
          : 'LinkedIn Ads request could not complete.';
      setActionError(message);
      // Reload backend status after a failed operation so UI stays accurate for retry
      await onReloadStatus().catch(() => {});
    } finally {
      setBusyAction(null);
    }
  }

  const handleConnect = () => {
    if (!canConnect) return;
    void runAction('connect', async () => {
      const result = await connectLinkedInAds();
      onConnectionUpdated(result.connection);
      // Redirect same tab exclusively to validated https://www.linkedin.com/oauth/v2/authorization URL
      window.location.assign(result.authorization_url);
    });
  };

  const handleRefreshAuthorization = () => {
    if (!canRefreshAuth) return;
    void runAction('refresh', async () => {
      const result = await refreshLinkedInAdsAuthorization();
      onConnectionUpdated(result.connection);
      setActionMessage(result.message || 'LinkedIn Ads authorization refreshed.');
    });
  };

  const handleConfirmDisconnect = () => {
    if (!canDisconnect) return;
    void runAction('disconnect', async () => {
      const result = await disconnectLinkedInAds();
      onConnectionUpdated(result.connection);
      setConfirmDisconnect(false);
      setAudiences([]);
      setAudiencesLoaded(false);
      setSelectedAudienceId('');
      setCustomerIdInput('');
      setActionMessage(
        result.message ||
          'LinkedIn Ads disconnected. Saved authorization, ad account ID, and verified audience were cleared.'
      );
    });
  };

  const verifyAccount = (trimmedCustomer: string) => {
    setAudiencesLoaded(false);
    setAudiences([]);
    setSelectedAudienceId('');
    void runAction('account', async () => {
      const result = await verifyLinkedInAdsAccount(trimmedCustomer);
      onConnectionUpdated(result.connection);
      setAudiences(result.audiences);
      setAudiencesLoaded(true);
      const verifiedId = result.connection.audience?.id || '';
      const stillPresent = result.audiences.some((item) => item.id === verifiedId);
      setSelectedAudienceId(stillPresent ? verifiedId : result.audiences[0]?.id || '');
      setActionMessage(
        result.audiences.length > 0
          ? `Account verified. ${result.audiences.length} audience ${
              result.audiences.length === 1 ? 'list' : 'lists'
            } returned.`
          : 'Account verified. No eligible audience lists were returned for this ad account ID.'
      );
    });
  };

  const handleVerifyAccount = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canOperate || !isConnected) return;
    const trimmedCustomer = customerIdInput.trim();
    if (!trimmedCustomer) {
      setActionError('Enter a LinkedIn Ad Account ID before verifying.');
      return;
    }
    verifyAccount(trimmedCustomer);
  };

  const handleReloadAudiences = () => {
    if (!canOperate || !isConnected || !activeConnection?.customer_id) return;
    void runAction('audiences', async () => {
      const result = await listLinkedInAdsAudiences();
      onConnectionUpdated(result.connection);
      setAudiences(result.audiences);
      setAudiencesLoaded(true);
      const verifiedId = result.connection.audience?.id || '';
      const stillPresent = result.audiences.some((item) => item.id === verifiedId);
      setSelectedAudienceId(stillPresent ? verifiedId : result.audiences[0]?.id || '');
      setActionMessage(
        result.audiences.length > 0
          ? `Loaded ${result.audiences.length} audience ${
              result.audiences.length === 1 ? 'list' : 'lists'
            } for ad account ${result.connection.customer_id || activeConnection.customer_id}.`
          : 'No eligible audience lists were returned for this saved ad account ID.'
      );
    });
  };

  const handleVerifyAudience = () => {
    if (!canOperate || !isConnected || !selectedAudienceId) return;
    void runAction('verify', async () => {
      const result = await verifyLinkedInAdsAudience(selectedAudienceId);
      onConnectionUpdated(result.connection);
      setActionMessage(
        result.message ||
          (result.connection.audience
            ? `Audience verified: ${result.connection.audience.name}.`
            : 'Audience verified.')
      );
    });
  };

  const displayedError = actionError || (!demo && !accessRestricted ? loadError : '');

  return (
    <div
      className="connections-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="liads-dialog-title"
        aria-describedby="liads-dialog-subtitle"
        className="connections-dialog gads-dialog"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            handleClose();
          }
          if (event.key === 'Tab') {
            const focusables = Array.from(
              dialogRef.current?.querySelectorAll<HTMLElement>(
                'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href]'
              ) || []
            );
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <div className="connections-dialog-header">
          <div className="gads-dialog-header-left">
            <span className="connections-provider-logo" style={{ color: '#0a66c2' }}>
              <img src="/assets/provider-logos/linkedin_ads.png" alt="" width={30} height={30} />
            </span>
            <div>
              <p>Advertising · LinkedIn Marketing</p>
              <h2 id="liads-dialog-title">LinkedIn Ads</h2>
              <p id="liads-dialog-subtitle" className="gads-dialog-subtitle">
                OAuth connection and read-only audience verification
              </p>
            </div>
          </div>
          <button
            type="button"
            className="gads-close-btn"
            aria-label="Close LinkedIn Ads setup"
            onClick={handleClose}
            disabled={isBusy}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>

        <div className="connections-dialog-body gads-body">
          <div className="gads-readonly-banner" role="note">
            <ShieldCheck size={17} aria-hidden="true" />
            <div>
              <strong>Read-only access in Dual Motion.</strong> Verify the account and choose an existing audience. This connection cannot send data or change membership.
            </div>
          </div>

          {demo && (
            <div className="gads-notice" role="status">
              <AlertCircle size={16} aria-hidden="true" />
              <div className="gads-notice-body">
                <strong>Read-only sample mode:</strong> LinkedIn Ads OAuth redirects and
                verification actions are disabled in sample preview. No credentials are stored or
                transmitted.
              </div>
            </div>
          )}

          {!demo && (!owner || accessRestricted) && (
            <div className="gads-notice" role="status">
              <ShieldCheck size={16} aria-hidden="true" />
              <div className="gads-notice-body">
                Workspace owner permission is required to view or manage LinkedIn Ads OAuth
                authorization, ad account IDs, and audience verification.
              </div>
            </div>
          )}

          {oauthNotice && (
            <div
              className={`gads-notice ${
                oauthNotice.tone === 'error'
                  ? 'is-error'
                  : oauthNotice.tone === 'success'
                    ? 'is-success'
                    : ''
              }`}
              role={oauthNotice.tone === 'error' ? 'alert' : 'status'}
              aria-live="polite"
            >
              {oauthNotice.tone === 'error' ? (
                <AlertTriangle size={16} aria-hidden="true" />
              ) : (
                <CheckCircle2 size={16} aria-hidden="true" />
              )}
              <div className="gads-notice-body">{oauthNotice.text}</div>
              <button
                type="button"
                className="gads-dismiss-btn"
                aria-label="Dismiss OAuth status message"
                onClick={onDismissOAuthNotice}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          )}

          {actionMessage && (
            <div className="gads-notice is-success" role="status" aria-live="polite">
              <CheckCircle2 size={16} aria-hidden="true" />
              <div className="gads-notice-body">{actionMessage}</div>
              <button
                type="button"
                className="gads-dismiss-btn"
                aria-label="Dismiss status message"
                onClick={() => setActionMessage('')}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          )}

          {displayedError && (
            <div className="gads-notice is-error" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <div className="gads-notice-body">
                <span>{displayedError}</span>
                {canOperate && (
                  <div className="gads-notice-actions">
                    <button
                      type="button"
                      className="connection-button"
                      disabled={isBusy || loading}
                      onClick={() => {
                        setActionError('');
                        void onReloadStatus();
                      }}
                    >
                      <RefreshCw
                        size={14}
                        className={loading ? 'animate-spin' : ''}
                        aria-hidden="true"
                      />
                      Reload status
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {(canOperate || demo) && (
            <>
              {/* Status and Verified Summary */}
              <section className="gads-section" aria-labelledby="liads-status-heading">
                <div className="gads-section-head">
                  <h3 id="liads-status-heading">Connection status</h3>
                  <span
                    className={`gads-status-text ${
                      statusInfo.tone === 'connected'
                        ? 'is-connected'
                        : statusInfo.tone === 'warn'
                          ? 'is-warn'
                          : ''
                    }`}
                  >
                    {loading && !demo ? (
                      <>
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                        Checking…
                      </>
                    ) : (
                      <>
                        {statusInfo.tone === 'connected' ? (
                          <CheckCircle2 size={14} aria-hidden="true" />
                        ) : statusInfo.tone === 'warn' ? (
                          <AlertTriangle size={14} aria-hidden="true" />
                        ) : null}
                        {statusInfo.label}
                      </>
                    )}
                  </span>
                </div>

                {isSetupRequired && !demo && (
                  <div className="gads-notice is-warning" role="status">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <div className="gads-notice-body">
                      LinkedIn Ads OAuth client configuration is not yet set on this workspace
                      server. Complete server OAuth setup, then reload status to connect.
                    </div>
                  </div>
                )}

                {isReconnectRequired && !isSetupRequired && !demo && (
                  <div className="gads-notice is-warning" role="status">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <div className="gads-notice-body">
                      {showRefreshButton
                        ? 'Authorization needs to be refreshed or reconnected before verifying your ad account and audience lists.'
                        : 'Authorization has expired. Reconnect LinkedIn Ads to verify your ad account and audience lists.'}
                    </div>
                  </div>
                )}

                <details key={status} open={!isConnected}>
                  <summary>{isConnected ? 'Manage authorization and view verification' : 'Authorization'}</summary>
                  <dl className="gads-facts">
                    <div>
                      <dt>Connection mode</dt>
                      <dd>Read only</dd>
                    </div>
                    <div>
                      <dt>Selected ad account ID</dt>
                      <dd>
                        {activeConnection?.customer_id ? (
                          <span className="gads-mono">{activeConnection.customer_id}</span>
                        ) : (
                          'Not configured'
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Verified audience</dt>
                      <dd>
                        {activeConnection?.audience ? (
                          <>
                            <strong>{activeConnection.audience.name}</strong>
                            <span className="gads-sub-meta">
                              ID: <span className="gads-mono">{activeConnection.audience.id}</span>
                            </span>
                          </>
                        ) : (
                          'Not verified'
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Last verification</dt>
                      <dd>{formatTimestamp(activeConnection?.verified_at)}</dd>
                    </div>
                  </dl>

                  <div className="gads-actions">
                    <button
                      type="button"
                      className="connection-button is-primary"
                      disabled={!canConnect || isBusy || loading}
                      onClick={handleConnect}
                    >
                      {busyAction === 'connect' ? (
                        <>
                          <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                          Redirecting to LinkedIn…
                        </>
                      ) : isConnected || isReconnectRequired ? (
                        'Reconnect LinkedIn Ads'
                      ) : (
                        'Connect LinkedIn Ads'
                      )}
                    </button>

                    {showRefreshButton && (
                      <button
                        type="button"
                        className="connection-button"
                        disabled={!canRefreshAuth || isBusy || loading}
                        onClick={handleRefreshAuthorization}
                      >
                        {busyAction === 'refresh' ? (
                          <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <RefreshCw size={15} aria-hidden="true" />
                        )}
                        Refresh authorization
                      </button>
                    )}

                    <button
                      type="button"
                      className="connection-button is-danger"
                      disabled={!canDisconnect || isBusy || loading}
                      onClick={() => {
                        setActionError('');
                        setConfirmDisconnect(true);
                      }}
                    >
                      <Unplug size={15} aria-hidden="true" />
                      Disconnect
                    </button>
                  </div>

                  {confirmDisconnect && canDisconnect && (
                    <div className="gads-confirm-box" role="region" aria-label="Confirm disconnect">
                      <strong>Disconnect LinkedIn Ads?</strong>
                      <span>
                        This removes the saved OAuth authorization, ad account ID, and verified
                        audience metadata from this workspace. Nothing in your LinkedIn Campaign
                        Manager account is modified.
                      </span>
                      <div className="gads-actions">
                        <button
                          type="button"
                          className="connection-button is-danger"
                          disabled={isBusy}
                          onClick={handleConfirmDisconnect}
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
                </details>
              </section>

              {/* Step 2: Ad Account & Audience Lists */}
              {(isConnected || demo) && (
                <section className="gads-section" aria-labelledby="liads-account-heading">
                  <div className="gads-section-head">
                    <h3 id="liads-account-heading">Ad account &amp; audiences</h3>
                  </div>
                  {canOperate && isConnected && (
                    <AdAccountPicker
                      provider="linkedin-ads"
                      selected={activeConnection?.customer_id}
                      disabled={isBusy}
                      onSelect={account => {
                        setCustomerIdInput(account.id);
                        verifyAccount(account.id);
                      }}
                    />
                  )}
                  <details open={demo || undefined}>
                    <summary>Enter account ID manually</summary>
                    <form onSubmit={handleVerifyAccount} noValidate>
                      <div className="gads-field-single">
                        <label className="gads-field" htmlFor="liads-customer-id">
                          LinkedIn Ad Account ID
                          <input
                            id="liads-customer-id"
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={64}
                            required
                            disabled={!canOperate || !isConnected || isBusy}
                            placeholder="e.g. 509123456"
                            value={customerIdInput}
                            onChange={(event) => {
                              setCustomerIdInput(event.target.value);
                              setAudiencesLoaded(false);
                              setSelectedAudienceId('');
                              setActionError('');
                            }}
                          />
                          <span className="gads-field-help">
                            Numeric ad account ID from Campaign Manager. OAuth tokens are never
                            pasted here.
                          </span>
                        </label>
                      </div>

                      <div className="gads-actions">
                        <button
                          type="submit"
                          className="connection-button is-primary"
                          disabled={!canOperate || !isConnected || isBusy || !customerIdInput.trim()}
                        >
                          {busyAction === 'account' ? (
                            <>
                              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                              Verifying account…
                            </>
                          ) : (
                            'Verify account and list audiences'
                          )}
                        </button>

                      </div>
                    </form>
                  </details>
                  {activeConnection?.customer_id && customerIdInput.trim().replaceAll('-', '') === activeConnection.customer_id && (
                    <button
                      type="button"
                      className="connection-button"
                      disabled={!canOperate || !isConnected || isBusy}
                      onClick={handleReloadAudiences}
                    >
                      {busyAction === 'audiences' ? (
                        <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <RefreshCw size={15} aria-hidden="true" />
                      )}
                      Reload audiences
                    </button>
                  )}

                  {/* Backend-provided Audience List Selection */}
                  {!demo && isConnected && (
                    <>
                      {audiencesLoaded ? (
                        audiences.length === 0 ? (
                          <div className="gads-empty-box" role="status">
                            No eligible audience lists were returned for ad account ID{' '}
                            <span className="gads-mono">
                              {activeConnection?.customer_id || customerIdInput.trim()}
                            </span>
                            . Verify the ad account ID above, or try reloading.
                          </div>
                        ) : (
                          <>
                            <fieldset className="gads-audience-fieldset">
                              <legend>
                                Choose an audience ({audiences.length} available)
                              </legend>
                              <div className="gads-audience-list">
                                {audiences.map((item) => {
                                  const checked = selectedAudienceId === item.id;
                                  const isVerified = activeConnection?.audience?.id === item.id;
                                  return (
                                    <label
                                      key={item.id}
                                      className={`gads-audience-option ${
                                        checked ? 'is-selected' : ''
                                      }`}
                                    >
                                      <input
                                        type="radio"
                                        name="liads-audience-selection"
                                        value={item.id}
                                        checked={checked}
                                        disabled={isBusy}
                                        onChange={() => {
                                          setSelectedAudienceId(item.id);
                                          setActionError('');
                                        }}
                                      />
                                      <span className="gads-audience-copy">
                                        <strong>{item.name}</strong>
                                        <small className="gads-mono">ID: {item.id}</small>
                                      </span>
                                      {isVerified && (
                                        <span className="gads-verified-tag">Verified</span>
                                      )}
                                    </label>
                                  );
                                })}
                              </div>
                            </fieldset>

                            <div className="gads-actions">
                              <button
                                type="button"
                                className="connection-button is-primary"
                                disabled={!selectedAudienceId || isBusy}
                                onClick={handleVerifyAudience}
                              >
                                {busyAction === 'verify' ? (
                                  <>
                                    <Loader2
                                      size={15}
                                      className="animate-spin"
                                      aria-hidden="true"
                                    />
                                    Verifying audience…
                                  </>
                                ) : (
                                  'Verify audience'
                                )}
                              </button>
                            </div>
                          </>
                        )
                      ) : activeConnection?.customer_id ? (
                        <div className="gads-empty-box">
                          Select <strong>Reload audiences</strong> to load current
                          audience lists for{' '}
                          <span className="gads-mono">{activeConnection.customer_id}</span>.
                        </div>
                      ) : null}
                    </>
                  )}
                </section>
              )}
            </>
          )}

          {/* Independent Advanced MCP Action */}
          <details className="gads-advanced"><summary>Advanced MCP settings</summary>
            <div className="gads-advanced-row">
              <div>
                <h3 id="liads-advanced-heading">LinkedIn Ads MCP server</h3>
                <p>
                  Optional remote MCP tool endpoint · independent from LinkedIn Ads OAuth. Status:{' '}
                  <strong>{mcpStateSummary(mcpConnector)}</strong>
                </p>
              </div>
              <button
                type="button"
                className="connection-button"
                disabled={isBusy}
                onClick={onOpenAdvancedMcp}
              >
                {!canOperate
                  ? 'View MCP details'
                  : mcpConnector?.mcpConfigured
                    ? 'Manage MCP server'
                    : 'Configure MCP server'}
              </button>
            </div>
          </details>

          <div className="gads-footer">
            <a
              className="connections-link"
              href={docsUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              LinkedIn Marketing API documentation
              <ExternalLink size={14} aria-hidden="true" />
            </a>
            <button
              type="button"
              className="connection-button"
              disabled={isBusy}
              onClick={handleClose}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
