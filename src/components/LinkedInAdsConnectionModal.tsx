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
  LinkedInAdsAudience,
  LinkedInAdsConnection,
  connectLinkedInAds, checkAdsMcp, checkLinkedInCampaigns,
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
  if (!connector?.mcpConfigured) return 'No additional server';
  if (connector.mcpProbe?.ok) {
    return `Connected · ${connector.mcpProbe.tool_count ?? 0} verified tools`;
  }
  return 'Endpoint saved · not verified';
}

function LinkedInTools({account}:{account:string}){
  const [revision,refresh]=useState(0);
  const [health,setHealth]=useState('Checking');
  const [result,setResult]=useState<Awaited<ReturnType<typeof checkLinkedInCampaigns>>>();
  const [note,setNote]=useState('');
  useEffect(()=>{
    let current=true;
    setHealth('Checking');setResult(undefined);setNote('');
    const timer=setTimeout(async()=>{
      try{
        const available=await checkAdsMcp();
        if(!current)return;
        setHealth(available?'Online':'Tool unavailable');
        if(!available || !account)return;
        setNote('Reading campaign status…');
        try{
          const data=await checkLinkedInCampaigns();
          if(!current)return;
          if(!account.endsWith(data.account))throw Error();
          setResult(data);
          setNote('Checked '+new Date().toLocaleTimeString());
        }catch{if(current)setNote('Could not verify the selected test campaign.')}
      }catch{if(current)setHealth('Check failed')}
    },120);
    return ()=>{current=false;clearTimeout(timer)};
  },[account,revision]);
  const ads=result?.objects.filter(o=>o.kind==='creatives')||[];
  const image=ads.find(o=>o.imageVerified);
  return <section className="li-health" aria-label="LinkedIn tools">
    <div className="li-health-row"><h3>Dual Motion MCP</h3>
    <span role="status" className={health==='Online'?'ok':''}>{health}</span>
    <button type="button" className="connection-button" disabled={health==='Checking'||note.includes('…')} onClick={()=>refresh(revision+1)}><RefreshCw size={14}/>Check now</button></div>
    <p>{note || 'Built-in tools use your LinkedIn connection.'}</p>
    {result&&<div className="li-live">
      <div><small>Test account</small><b>•••• {result.account}</b></div>
      <div><small>Creatives</small><b>{ads.length} ads · {ads.filter(o=>o.state==='DRAFT').length} drafts</b></div>
      <div><small>Reporting</small><b>{result.reporting==='no_data'?'No rows yet':result.reporting==='available'?'Available':'Check access'}</b></div>
    </div>}
    {image&&<a href="/#ad-delivery" className="li-art"><img width="68" height="68" src="/assets/dual-motion-intent.png" alt=""/><div><small>LinkedIn · Image verified</small><b>{image.headline}</b><span>View campaign and ads →</span></div></a>}
    {result&&<a className="connection-button" href="/?conversion_view=destinations#ad-delivery">Conversion rules and sync →</a>}
  </section>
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
  const [browse, setBrowse] = useState(false);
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
      setBrowse(false);
      setConfirmDisconnect(false);
      setActionError('');
      setActionMessage('');
      setAudiences([]);
      setAudiencesLoaded(false);
      setSelectedAudienceId('');
      return;
    }
    setCustomerIdInput(activeConnection?.customer_id || '');
    if (activeConnection?.status !== 'connected') {setBrowse(false);setAudiencesLoaded(false);setAudiences([]);}
    setSelectedAudienceId(current => activeConnection?.audience?.id || current);
  }, [open, activeConnection?.customer_id, activeConnection?.audience?.id, activeConnection?.status]);

  // Focus management for accessible modal
  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    const first = dialogRef.current?.querySelector<HTMLElement>(
      'summary, button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]'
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
      setBrowse(false);
      setAudiences(result.audiences);
      setAudiencesLoaded(true);
      const verifiedId = result.connection.audience?.id || '';
      const stillPresent = result.audiences.some((item) => item.id === verifiedId);
      setSelectedAudienceId(stillPresent ? verifiedId : '');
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
    setAudiencesLoaded(false);
    setAudiences([]);
    setSelectedAudienceId('');
    void runAction('audiences', async () => {
      const result = await listLinkedInAdsAudiences();
      onConnectionUpdated(result.connection);
      setBrowse(false);
      setAudiences(result.audiences);
      setAudiencesLoaded(true);
      const verifiedId = result.connection.audience?.id || '';
      const stillPresent = result.audiences.some((item) => item.id === verifiedId);
      setSelectedAudienceId(stillPresent ? verifiedId : '');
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
        className="connections-dialog gads-dialog li-window"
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
            ).filter(item=>item.getClientRects().length>0);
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
              <p>Advertising</p>
              <h2 id="liads-dialog-title">LinkedIn Ads</h2>
              <p id="liads-dialog-subtitle" className="gads-dialog-subtitle">
                Account, audiences and campaign tools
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
          {canOperate && isConnected && <ConnectionAccess provider="linkedin-ads" key={activeConnection?.customer_id} account={activeConnection?.customer_id}/>}
          {canOperate && isConnected && activeConnection?.customer_id && <details><summary>Test campaign diagnostics</summary><LinkedInTools key={activeConnection?.customer_id} account={activeConnection?.customer_id||''}/></details> }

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
                        ? 'Refresh your access or reconnect to check this account and its audiences.'
                        : 'LinkedIn access is no longer valid. Reconnect to check this account and its audiences.'}
                    </div>
                  </div>
                )}

                <details key={status} open={!isConnected}>
                  <summary>{isConnected ? 'Manage authorization' : 'Authorization'}</summary>
                  <p className="li-helper">{isConnected ? 'Reconnect if your access changes. Disconnecting clears the selected account and audience.' : 'Sign in with the LinkedIn profile that has access to your ad account.'}</p>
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
                    <h3 id="liads-account-heading">Ad account</h3>
                  </div>
                  <div className="li-selection">
                    <div><small>Selected advertiser</small><b>{activeConnection?.customer_id ? 'Account '+activeConnection.customer_id : 'Choose an account'}</b></div>
                    <button className="connection-button" disabled={isBusy||!canOperate} aria-expanded={browse} onClick={()=>{
                      setBrowse(!browse);setCustomerIdInput(activeConnection?.customer_id||'');
                    }}>{browse?'Close list':activeConnection?.customer_id?'Change account':'Browse accounts'}</button>
                  </div>
                  {canOperate && isConnected && browse && (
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
                  {activeConnection?.customer_id && <div className="li-selection li-audience">
                    <div><small>Matched Audience</small><b>{activeConnection.audience?.name || 'No audience selected'}</b>
                    {activeConnection.audience && <small>Verified {formatTimestamp(activeConnection.verified_at)} · ID {activeConnection.audience.id}</small>}</div>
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
                      {audiencesLoaded?'Refresh list':'View audiences'}
                    </button>
                  )}</div>}

                  {/* Backend-provided Audience List Selection */}
                  {!demo && isConnected && (
                    <>
                      {audiencesLoaded ? (
                        audiences.length === 0 ? (
                          <div className="gads-empty-box" role="status">
                            No Matched Audiences were returned for this account. Check your permissions or refresh after a list is available.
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
                <h3 id="liads-advanced-heading">Additional LinkedIn server</h3>
                <p>
                  Built-in tools work without this server. {' '}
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
              LinkedIn documentation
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
