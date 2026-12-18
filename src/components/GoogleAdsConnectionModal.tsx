import {ConnectionAccess} from './ConnectionAccess';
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
  GoogleAdsAudience,
  GoogleAdsConnection,
  connectGoogleAds,
  disconnectGoogleAds,
  listGoogleAdsAudiences,
  refreshGoogleAdsAuthorization,
  verifyGoogleAdsAccount,
  verifyGoogleAdsAudience,
} from '../services/api';
import './google-ads-connection.css';

export interface GoogleAdsOAuthNotice {
  tone: 'success' | 'info' | 'error';
  text: string;
}

interface GoogleAdsConnectionModalProps {
  open: boolean;
  demo: boolean;
  owner: boolean;
  loading: boolean;
  accessRestricted: boolean;
  connection: GoogleAdsConnection | null;
  loadError: string;
  oauthNotice: GoogleAdsOAuthNotice | null;
  mcpConnector?: DataConnector;
  docsUrl: string;
  onDismissOAuthNotice: () => void;
  onClose: () => void;
  onReloadStatus: () => Promise<void>;
  onConnectionUpdated: (connection: GoogleAdsConnection) => void;
  onOpenAdvancedMcp: () => void;
}

function formatTimestamp(value?: string | null): string {
  if (!value || Number.isNaN(Date.parse(value))) return 'Not verified yet';
  return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function formatGoogleAdsStatus(connection: GoogleAdsConnection | null, demo: boolean): {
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

export const GoogleAdsConnectionModal: React.FC<GoogleAdsConnectionModalProps> = ({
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
  const [managerIdInput, setManagerIdInput] = useState('');
  const [audiences, setAudiences] = useState<GoogleAdsAudience[]>([]);
  const [audiencesLoaded, setAudiencesLoaded] = useState(false);
  const [selectedAudienceId, setSelectedAudienceId] = useState('');

  const activeConnection = demo ? null : connection;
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
    setManagerIdInput(activeConnection?.manager_customer_id || '');
    setSelectedAudienceId(current => activeConnection?.audience?.id || current);
  }, [
    open,
    activeConnection?.customer_id,
    activeConnection?.manager_customer_id,
    activeConnection?.audience?.id,
  ]);

  // Fetch the selected advertiser only. Never substitute an example on a failed read.
  useEffect(() => {
    if (!open || demo || !owner || accessRestricted || activeConnection?.status!=='connected' || !activeConnection.customer_id) return;
    let current=true;
    setAudiences([]);
    setAudiencesLoaded(false);
    setBusyAction('audiences');
    listGoogleAdsAudiences().then(result=>{
      if(!current || result.connection.customer_id!==activeConnection.customer_id)return;
      setAudiences(result.audiences);
      setAudiencesLoaded(true);
      const saved=result.connection.audience?.id;
      setSelectedAudienceId(result.audiences.find(item=>item.id===saved)?.id || '');
    }).catch(error=>{
      if(current)setActionError(error instanceof Error?error.message:'Unable to read Google Ads audiences.');
    }).finally(()=>{if(current)setBusyAction(null)});
    return ()=>{current=false;setBusyAction(null)};
  },[open,demo,owner,accessRestricted,activeConnection?.status,activeConnection?.customer_id]);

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
  const statusInfo = formatGoogleAdsStatus(activeConnection, demo);
  const status = activeConnection?.status || 'not_connected';
  const isConnected = status === 'connected';
  const isReconnectRequired = status === 'reconnect_required';
  const isSetupRequired = status === 'setup_required' || activeConnection?.configured === false;
  const canRefreshAuth = canOperate && isConnected;
  const canDisconnect = canOperate && (isConnected || isReconnectRequired);
  const canConnect = canOperate && activeConnection?.configured === true;

  const handleClose = () => {
    if (!isBusy || busyAction==='audiences') onClose();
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
          : 'Google Ads request could not complete.';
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
      const result = await connectGoogleAds();
      onConnectionUpdated(result.connection);
      // Redirect same tab exclusively to validated https://accounts.google.com URL
      window.location.assign(result.authorization_url);
    });
  };

  const handleRefreshAuthorization = () => {
    if (!canRefreshAuth) return;
    void runAction('refresh', async () => {
      const result = await refreshGoogleAdsAuthorization();
      onConnectionUpdated(result.connection);
      setActionMessage(result.message || 'Google Ads authorization refreshed.');
    });
  };

  const handleConfirmDisconnect = () => {
    if (!canDisconnect) return;
    void runAction('disconnect', async () => {
      const result = await disconnectGoogleAds();
      onConnectionUpdated(result.connection);
      setConfirmDisconnect(false);
      setAudiences([]);
      setAudiencesLoaded(false);
      setSelectedAudienceId('');
      setCustomerIdInput('');
      setManagerIdInput('');
      setActionMessage(
        result.message ||
          'Google Ads disconnected. Saved authorization, customer ID, and verified audience were cleared.'
      );
    });
  };

  const verifyAccount = (trimmedCustomer: string, trimmedManager: string) => {
    setAudiencesLoaded(false);
    setAudiences([]);
    setSelectedAudienceId('');
    void runAction('account', async () => {
      const result = await verifyGoogleAdsAccount(trimmedCustomer, trimmedManager || null);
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
          : 'Account verified. No eligible audience lists were returned for this advertiser ID.'
      );
    });
  };

  const handleVerifyAccount = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canOperate || !isConnected) return;
    const trimmedCustomer = customerIdInput.trim();
    if (!trimmedCustomer) {
      setActionError('Enter a Google Ads customer ID before verifying.');
      return;
    }
    const trimmedManager = managerIdInput.trim();
    verifyAccount(trimmedCustomer, trimmedManager);
  };

  const handleReloadAudiences = () => {
    if (!canOperate || !isConnected || !activeConnection?.customer_id) return;
    void runAction('audiences', async () => {
      const result = await listGoogleAdsAudiences();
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
            } for advertiser ${result.connection.customer_id || activeConnection.customer_id}.`
          : 'No eligible audience lists were returned for this saved advertiser ID.'
      );
    });
  };

  const handleVerifyAudience = () => {
    if (!canOperate || !isConnected || !selectedAudienceId) return;
    void runAction('verify', async () => {
      const result = await verifyGoogleAdsAudience(selectedAudienceId);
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
        aria-labelledby="gads-dialog-title"
        aria-describedby="gads-dialog-subtitle"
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
            <span className="connections-provider-logo" style={{ color: '#4285f4' }}>
              <img src="/assets/provider-logos/google_ads.png" alt="" width={30} height={30} />
            </span>
            <div>
              <p>Advertising · Ads Data Manager</p>
              <h2 id="gads-dialog-title">Google Ads</h2>
              <p id="gads-dialog-subtitle" className="gads-dialog-subtitle">
                Account, audiences and campaign tools
              </p>
            </div>
          </div>
          <button
            type="button"
            className="gads-close-btn"
            aria-label="Close Google Ads setup"
            onClick={handleClose}
            disabled={isBusy}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>

        <div className="connections-dialog-body gads-body">
          {canOperate && isConnected && <ConnectionAccess provider="google-ads" key={activeConnection?.customer_id} account={activeConnection?.customer_id}/>}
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
                <strong>Read-only sample mode:</strong> Google Ads OAuth redirects and verification
                actions are disabled in sample preview. No customer credentials are stored or
                transmitted.
              </div>
            </div>
          )}

          {!demo && (!owner || accessRestricted) && (
            <div className="gads-notice" role="status">
              <ShieldCheck size={16} aria-hidden="true" />
              <div className="gads-notice-body">
                Workspace owner permission is required to view or manage Google Ads OAuth
                authorization, advertiser IDs, and audience verification.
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

          {canOperate && (
            <>
              {/* Status and Verified Summary */}
              <section className="gads-section" aria-labelledby="gads-status-heading">
                <div className="gads-section-head">
                  <h3 id="gads-status-heading">Connection status</h3>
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
                      Google Ads OAuth client configuration is not yet set on this workspace
                      server. Complete server OAuth setup, then reload status to connect.
                    </div>
                  </div>
                )}

                {isReconnectRequired && !isSetupRequired && !demo && (
                  <div className="gads-notice is-warning" role="status">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <div className="gads-notice-body">
                      Reconnect Google Ads to verify your advertiser account and audience lists.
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
                      <dt>Selected advertiser ID</dt>
                      <dd>
                        {activeConnection?.customer_id ? (
                          <span className="gads-mono">{activeConnection.customer_id}</span>
                        ) : (
                          'Not configured'
                        )}
                        {activeConnection?.manager_customer_id && (
                          <span className="gads-sub-meta">
                            Manager ID:{' '}
                            <span className="gads-mono">{activeConnection.manager_customer_id}</span>
                          </span>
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
                          Redirecting to Google…
                        </>
                      ) : isConnected || isReconnectRequired ? (
                        'Reconnect Google Ads'
                      ) : (
                        'Connect Google Ads'
                      )}
                    </button>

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
                      <strong>Disconnect Google Ads?</strong>
                      <span>
                        This removes the saved OAuth authorization, advertiser ID, and verified
                        audience metadata from this workspace. Nothing in your Google Ads account is
                        deleted.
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

              {/* Step 2: Account & Audience Lists */}
              {isConnected && (
                <section className="gads-section" aria-labelledby="gads-account-heading">
                  <div className="gads-section-head">
                    <h3 id="gads-account-heading">Advertiser account &amp; audiences</h3>
                  </div>
                  {activeConnection?.customer_id && <div className="gads-notice" role="status"><div className="gads-notice-body">
                    <strong>Advertiser {activeConnection.customer_id}</strong>
                    <div>{busyAction==='audiences'?'Checking Google Ads…':audiencesLoaded?audiences.length+' eligible audience'+(audiences.length===1?'':'s'):'Audience status unavailable'}</div>
                  </div></div>}
                  {activeConnection?.discovery===false && <p className="gads-notice">Your Google authorization covers Data Manager. Reconnect under Manage authorization to list other ad accounts.</p>}
                  {canOperate && isConnected && activeConnection?.discovery!==false && (
                    <AdAccountPicker
                      provider="google-ads"
                      selected={activeConnection?.customer_id}
                      disabled={isBusy}
                      onSelect={account => {
                        setCustomerIdInput(account.id);
                        setManagerIdInput(account.manager_id || '');
                        verifyAccount(account.id, account.manager_id || '');
                      }}
                    />
                  )}
                  <details>
                    <summary>Enter account ID manually</summary>
                    <form onSubmit={handleVerifyAccount} noValidate>
                      <div className="gads-field-grid">
                        <label className="gads-field" htmlFor="gads-customer-id">
                          Google Ads customer ID
                          <input
                            id="gads-customer-id"
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={32}
                            required
                            disabled={!canOperate || !isConnected || isBusy}
                            placeholder="e.g. 123-456-7890"
                            value={customerIdInput}
                            onChange={(event) => {
                              setCustomerIdInput(event.target.value);
                              setAudiencesLoaded(false);
                              setSelectedAudienceId('');
                              setActionError('');
                            }}
                          />
                          <span className="gads-field-help">
                            10-digit advertiser account ID. OAuth tokens are never pasted here.
                          </span>
                        </label>

                        <label className="gads-field" htmlFor="gads-manager-id">
                          Manager customer ID (optional)
                          <input
                            id="gads-manager-id"
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={32}
                            disabled={!canOperate || !isConnected || isBusy}
                            placeholder="Optional manager account ID"
                            value={managerIdInput}
                            onChange={(event) => {
                              setManagerIdInput(event.target.value);
                              setAudiencesLoaded(false);
                              setSelectedAudienceId('');
                              setActionError('');
                            }}
                          />
                          <span className="gads-field-help">
                            Include only when accessing this advertiser via a manager (MCC) account.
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
                  {activeConnection?.customer_id && customerIdInput.trim().replaceAll('-', '') === activeConnection.customer_id && managerIdInput.trim().replaceAll('-', '') === (activeConnection.manager_customer_id || '') && (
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
                            No eligible audience lists were returned for advertiser ID{' '}
                            <span className="gads-mono">
                              {activeConnection?.customer_id || customerIdInput.trim()}
                            </span>
                            . Verify the customer ID or manager ID above, or try reloading.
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
                                        name="gads-audience-selection"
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
          <details className="gads-advanced"><summary>Optional external MCP server</summary>
            <div className="gads-advanced-row">
              <div>
                <h3 id="gads-advanced-heading">Google Ads MCP server</h3>
                <p>
                  Optional remote MCP tool endpoint · independent from Ads Data Manager OAuth.
                  Status: <strong>{mcpStateSummary(mcpConnector)}</strong>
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
              Google Ads Data Manager documentation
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
