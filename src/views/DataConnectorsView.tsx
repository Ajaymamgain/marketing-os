import {MetaAccess} from '../components/ConnectionAccess';
import {MetaAudiences} from '../components/MetaAudiences';
import {connectorPost} from '../services/api';
import './provider-workspace.css';
import { IntakeSources } from '../components/IntakeSources';
import { SyncBridges } from '../components/SyncBridges';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpRight, CheckCircle2, ChevronRight, Clock3, ExternalLink, Loader2, Plug, Plus, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import { GoogleAdsConnectionModal, GoogleAdsOAuthNotice } from '../components/GoogleAdsConnectionModal';
import { LinkedInAdsConnectionModal, LinkedInAdsOAuthNotice } from '../components/LinkedInAdsConnectionModal';
import { DEMO_MODE_EVENT, isDemoMode } from '../demo/demoMode';
import { ActiveNavTab, DataConnector } from '../types';
import {
  GoogleAdsConnection,
  LinkedInAdsConnection,
  McpToolDefinition,
  WorkspacePermissionError,
  approveMcpReadTools,
  configureMarketo, disconnectMarketo,
  connectMcpConnector,

  disconnectMcpConnector,
  fetchGoogleAdsConnection,
  fetchLinkedInAdsConnection,
  fetchMcpTools,
  fetchWorkspaceAccess,
  getConnectorInventory,
  saveMcpConnector,
  saveMcpJson,
  saveMcpServer,
  syncMarketo,
  validateMcpJson,
} from '../services/api';

interface Props { connectors: DataConnector[]; onApplied?: () => void; onNavigateTab?: (tab: ActiveNavTab) => void }
const MARKETO_HEADERS = ['X-Marketo-Client-Id','X-Marketo-Client-Secret','X-Marketo-Munchkin-Id'];
const MARKETO_FORM = { instance:'', client_id: '', client_secret: '' };
const ENDPOINT_FORM = { server_url: '', header_name: 'Authorization', header_value: '', documentation_url: '' };
const Logo = ({id}:{id:string}) => id==='parallel' ? <img src="/assets/provider-logos/parallel.svg" alt="" width={30} height={30}/> : id.startsWith("custom") ? <Plug size={23}/> : <img src={`/assets/provider-logos/${id}.png`} alt="" width={30} height={30} />;
const knownProviders = [
  { id:'parallel',name:'Parallel AI',category:'Research',monogram:'P',color:'#21353a',description:'Cited public company research and professional-role evidence.',detail:'Search MCP discovers official company sources. Extraction returns supporting passages for reviewed enrichment. This service is configured on the backend; research does not automatically verify people or change scores. Automatic decisions must be on and the operations worker ready to run enrichment workflows.',docs:'https://docs.parallel.ai/integrations/mcp/search-mcp' },
  { id: 'marketo', name: 'Marketo Engage', category: 'Marketing', monogram: 'm', color: '#6c43ab', description: 'Leads, programs, lists and identified activity for demand scoring.', detail: 'The Marketo adapter imports mapped lead activity and records sync outcomes. Program mappings are required to connect that activity to a business need.', docs: 'https://experienceleague.adobe.com/en/docs/marketo-developer/marketo/mcp-server' },
  { id: 'salesforce', name: 'Salesforce', category: 'CRM', monogram: 'sf', color: '#087eaa', description: 'Account, contact and opportunity context for your buying groups.', detail: 'A remote tool endpoint can be saved and tested. The native Salesforce ingestion adapter is planned; endpoint verification does not establish a running data sync.', docs: 'https://developer.salesforce.com/docs' },
  { id: 'google_ads', name: 'Google Ads', category: 'Advertising', monogram: 'G', color: '#4285f4', description: 'Ads Data Manager OAuth and read-only audience verification.', detail: 'Native Google Ads OAuth verifies advertiser access and audience lists in read-only mode. Optional Google Ads MCP server tooling remains available separately as an advanced action.', docs: 'https://developers.google.com/google-ads/api/docs/first-app/overview' },
  { id: 'meta_ads', name: 'Meta Ads', category: 'Advertising', monogram: '∞', color: '#0866ff', description: 'Facebook and Instagram campaign and audience reporting.', detail: 'Connect with Meta to verify read access for campaigns and custom audiences.', docs: 'https://developers.facebook.com/docs/marketing-apis' },
  { id: 'linkedin_ads', name: 'LinkedIn Ads', category: 'Advertising', monogram: 'in', color: '#0a66c2', description: 'LinkedIn Marketing OAuth and read-only audience verification.', detail: 'Native LinkedIn Ads OAuth verifies ad account access and Matched Audience lists in read-only mode. Optional LinkedIn Ads MCP server tooling remains available separately as an advanced action.', docs: 'https://learn.microsoft.com/en-us/linkedin/marketing' },
];
const categories = ['All providers', 'Marketing', 'CRM', 'Advertising', 'Research'];
const dateLabel = (value?: string) => value && !Number.isNaN(Date.parse(value)) ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Not recorded';

const GOOGLE_ADS_OAUTH_MESSAGES: Record<'connected' | 'cancelled' | 'failed', GoogleAdsOAuthNotice> = {
  connected: {
    tone: 'success',
    text: 'Google connected. Select the advertiser and review available audiences.',
  },
  cancelled: {
    tone: 'info',
    text: 'Google Ads authorization was cancelled. Your workspace connection was not modified.',
  },
  failed: {
    tone: 'error',
    text: 'Google Ads authorization failed. Confirm account permissions and try connecting again.',
  },
};

const LINKEDIN_ADS_OAUTH_MESSAGES: Record<'connected' | 'cancelled' | 'failed', LinkedInAdsOAuthNotice> = {
  connected: {
    tone: 'success',
    text: 'LinkedIn authorization complete. Review your selected account and check its audiences.',
  },
  cancelled: {
    tone: 'info',
    text: 'LinkedIn Ads authorization was cancelled. Your workspace connection was not modified.',
  },
  failed: {
    tone: 'error',
    text: 'LinkedIn Ads authorization failed. Confirm account permissions and try connecting again.',
  },
};

export const DataConnectorsView: React.FC<Props> = ({ connectors: initial, onApplied, onNavigateTab }) => {
  const [connectors, setConnectors] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [owner, setOwner] = useState(false);
  const [demo, setDemo] = useState<boolean>(() => isDemoMode());
  const [showSync, setShowSync] = useState(false);
  const [query, setQuery] = useState('');
  const [health, setHealth]=useState('all');
  const [reload,setReload]=useState(0);
  const [category, setCategory] = useState('All providers');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [modal, setModal] = useState<'details'|'marketo'|'endpoint'|'add'|'disconnect'|'tools'|null>(null);
  const [selected, setSelected] = useState('marketo');
  const [meta,setMeta]=useState<any>();
  useEffect(()=>{
    if(!owner||demo)return;
    let current=true;
    const url=new URL(location.href);
    if(url.searchParams.has('meta_ads_oauth')||url.searchParams.get('provider')==='meta-ads'){
      setSelected('meta_ads');setModal('details');
      if(url.searchParams.get('meta_ads_oauth')==='failed')setError('Meta authorization failed. Please retry.');
      url.searchParams.delete('meta_ads_oauth');url.searchParams.delete('provider');history.replaceState(history.state,'',url);
    }
    connectorPost('/v1/connections/meta-ads',{action:'tools'}).then(r=>{if(current)setMeta(r.connection)}).catch(()=>{if(current)setMeta({status:'unavailable'})});
    return ()=>{current=false};
  },[owner,demo,reload]);
  const [marketoForm, setMarketoForm] = useState(MARKETO_FORM);
  const [endpointForm, setEndpointForm] = useState(ENDPOINT_FORM);
  const [headers,setHeaders]=useState([{name:'Authorization',value:''}]);
  const [customHeaders,setCustomHeaders]=useState(false);
  const standardMarketo = selected==='marketo' && !customHeaders && headers.length===3 && headers.every((h,i)=>h.name===MARKETO_HEADERS[i]);
  const [entryMode,setEntryMode]=useState<'fields'|'json'>('fields');
  const [jsonConfig,setJsonConfig]=useState('');
  const [jsonValidated,setJsonValidated]=useState('');
  const [jsonResult,setJsonResult]=useState<{tool_count:number;server_url:string;header_names:string[]}|null>(null);
  const [customName,setCustomName]=useState('');
  const [tools,setTools]=useState<McpToolDefinition[]>([]);
  const [approved,setApproved]=useState<string[]>([]);

  // Native Google Ads Ads Data Manager OAuth state (independent from MCP state)
  const [googleAdsModalOpen, setGoogleAdsModalOpen] = useState(false);
  const [googleAdsConnection, setGoogleAdsConnection] = useState<GoogleAdsConnection | null>(null);
  const [googleAdsLoading, setGoogleAdsLoading] = useState(false);
  const [googleAdsError, setGoogleAdsError] = useState('');
  const [googleAdsAccessRestricted, setGoogleAdsAccessRestricted] = useState(false);
  const [googleAdsOAuthNotice, setGoogleAdsOAuthNotice] = useState<GoogleAdsOAuthNotice | null>(null);

  // Native LinkedIn Ads OAuth state (independent from MCP state)
  const [linkedinAdsModalOpen, setLinkedinAdsModalOpen] = useState(false);
  const [linkedinAdsConnection, setLinkedinAdsConnection] = useState<LinkedInAdsConnection | null>(null);
  const [linkedinAdsLoading, setLinkedinAdsLoading] = useState(false);
  const [linkedinAdsError, setLinkedinAdsError] = useState('');
  const [linkedinAdsAccessRestricted, setLinkedinAdsAccessRestricted] = useState(false);
  const [linkedinAdsOAuthNotice, setLinkedinAdsOAuthNotice] = useState<LinkedInAdsOAuthNotice | null>(null);

  const providers=[...knownProviders,...connectors.filter(c=>c.id.startsWith('custom_')).map(c=>({id:c.id,name:c.name,category:'MCP',monogram:'',color:'#51627c',description:'Workspace MCP server for approved operations tools.',detail:'Tools are discovered by verifying the saved endpoint. Only owner-approved read tools are available in Operations Desk.',docs:''}))];
  const dialog = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement|null>(null);

  const loadGoogleAdsStatus = useCallback(async (isOwnerAccount: boolean, inDemo: boolean) => {
    if (inDemo) {
      setGoogleAdsConnection(null);
      setGoogleAdsError('');
      setGoogleAdsAccessRestricted(false);
      setGoogleAdsLoading(false);
      return;
    }
    if (!isOwnerAccount) {
      setGoogleAdsConnection(null);
      setGoogleAdsError('');
      setGoogleAdsAccessRestricted(true);
      setGoogleAdsLoading(false);
      return;
    }
    setGoogleAdsLoading(true);
    setGoogleAdsError('');
    setGoogleAdsAccessRestricted(false);
    try {
      const conn = await fetchGoogleAdsConnection();
      setGoogleAdsConnection(conn);
    } catch (cause) {
      if (cause instanceof WorkspacePermissionError) {
        setGoogleAdsConnection(null);
        setGoogleAdsAccessRestricted(true);
        setGoogleAdsError('');
      } else {
        setGoogleAdsError(
          cause instanceof Error ? cause.message : 'Google Ads connection status could not load.'
        );
      }
    } finally {
      setGoogleAdsLoading(false);
    }
  }, []);

  const loadLinkedInAdsStatus = useCallback(async (isOwnerAccount: boolean, inDemo: boolean) => {
    if (inDemo) {
      setLinkedinAdsConnection(null);
      setLinkedinAdsError('');
      setLinkedinAdsAccessRestricted(false);
      setLinkedinAdsLoading(false);
      return;
    }
    if (!isOwnerAccount) {
      setLinkedinAdsConnection(null);
      setLinkedinAdsError('');
      setLinkedinAdsAccessRestricted(true);
      setLinkedinAdsLoading(false);
      return;
    }
    setLinkedinAdsLoading(true);
    setLinkedinAdsError('');
    setLinkedinAdsAccessRestricted(false);
    try {
      const conn = await fetchLinkedInAdsConnection();
      setLinkedinAdsConnection(conn);
    } catch (cause) {
      if (cause instanceof WorkspacePermissionError) {
        setLinkedinAdsConnection(null);
        setLinkedinAdsAccessRestricted(true);
        setLinkedinAdsError('');
      } else {
        setLinkedinAdsError(
          cause instanceof Error ? cause.message : 'LinkedIn Ads connection status could not load.'
        );
      }
    } finally {
      setLinkedinAdsLoading(false);
    }
  }, []);

  useEffect(() => { setConnectors(initial); }, [initial]);

  useEffect(() => {
    const syncDemo = () => {
      setDemo(isDemoMode());
    };
    window.addEventListener(DEMO_MODE_EVENT, syncDemo);
    window.addEventListener('popstate', syncDemo);
    return () => {
      window.removeEventListener(DEMO_MODE_EVENT, syncDemo);
      window.removeEventListener('popstate', syncDemo);
    };
  }, []);

  // Detect Google Ads or LinkedIn Ads OAuth callback query parameter, announce result, open setup, and remove only that query key
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('provider') === 'google-ads' && !isDemoMode()) {
      setGoogleAdsModalOpen(true);
    }
    if (url.searchParams.get('provider') === 'linkedin-ads') setLinkedinAdsModalOpen(true);
    if (url.searchParams.get('provider') === 'marketo') showMarketo();
    const googleOAuthResult = url.searchParams.get('google_ads_oauth');
    const linkedinOAuthResult = url.searchParams.get('linkedin_ads_oauth');
    let mutated = false;

    if (
      googleOAuthResult === 'connected' ||
      googleOAuthResult === 'cancelled' ||
      googleOAuthResult === 'failed'
    ) {
      if (!isDemoMode()) {
        setGoogleAdsOAuthNotice(GOOGLE_ADS_OAUTH_MESSAGES[googleOAuthResult]);
      }
      setModal(null);
      setLinkedinAdsModalOpen(false);
      setGoogleAdsModalOpen(true);
      url.searchParams.delete('google_ads_oauth');
      mutated = true;
    } else if (
      linkedinOAuthResult === 'connected' ||
      linkedinOAuthResult === 'cancelled' ||
      linkedinOAuthResult === 'failed'
    ) {
      if (!isDemoMode()) {
        setLinkedinAdsOAuthNotice(LINKEDIN_ADS_OAUTH_MESSAGES[linkedinOAuthResult]);
      }
      setModal(null);
      setGoogleAdsModalOpen(false);
      setLinkedinAdsModalOpen(true);
      url.searchParams.delete('linkedin_ads_oauth');
      mutated = true;
    }

    if (mutated) {
      window.history.replaceState(window.history.state, '', url);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const inDemo = demo;
    setLoading(true);
    Promise.all([fetchWorkspaceAccess(), getConnectorInventory()])
      .then(([access, inventory]) => {
        if (!active) return;
        const isOwnerAccount = access.role === 'owner';
        setOwner(isOwnerAccount);
        setConnectors(inventory);
        void loadGoogleAdsStatus(isOwnerAccount, inDemo);
        void loadLinkedInAdsStatus(isOwnerAccount, inDemo);
      })
      .catch((cause) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Connections could not load.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [demo, loadGoogleAdsStatus, loadLinkedInAdsStatus,reload]);

  useEffect(() => { setCustomHeaders(false); setEntryMode('fields'); setJsonConfig(''); setJsonValidated(''); setJsonResult(null); }, [selected]);
  function clearProvider() {
    const url=new URL(location.href);
    if (!url.searchParams.has('provider')) return;
    url.searchParams.delete('provider');
    history.replaceState(history.state,'',url);
  }
  const close = () => { if (!busy) { clearProvider(); setModal(null); setMarketoForm(MARKETO_FORM); setEndpointForm(ENDPOINT_FORM);setHeaders([{name:'Authorization',value:''}]);setJsonConfig('');setJsonValidated('');setJsonResult(null);setEntryMode('fields'); } };
  useEffect(() => {
    if (!modal) return;
    returnFocus.current = document.activeElement as HTMLElement;
    const first = dialog.current?.querySelector<HTMLElement>('button, input, textarea, select, a[href]');
    first?.focus();
    return () => returnFocus.current?.focus();
  }, [modal]);
  async function act(action: () => Promise<string>, dismiss = false) {
    setBusy(true); setError(''); setMessage('');
    try { const text = await action(); setConnectors(await getConnectorInventory()); setMessage(text); if (dismiss) { clearProvider(); setModal(null); setMarketoForm(MARKETO_FORM); setEndpointForm(ENDPOINT_FORM); setEntryMode('fields');setJsonConfig('');setJsonValidated('');setJsonResult(null);setHeaders([{name:'Authorization',value:''}]); } onApplied?.(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'The request could not complete.'); }
    finally { setBusy(false); }
  }
  const provider = providers.find(p => p.id === selected) || {id:'custom',name:'Custom MCP server',category:'MCP',monogram:'',color:'#51627c',description:'Workspace MCP server',detail:'Verified remote tools for workspace operations.',docs:''};
  const connection = connectors.find(c => c.id === selected);
  const googleAdsMcpConnector = connectors.find(c => c.id === 'google_ads');
  const googleAdsProvider = knownProviders.find(p => p.id === 'google_ads')!;
  const linkedinAdsMcpConnector = connectors.find(c => c.id === 'linkedin_ads');
  const linkedinAdsProvider = knownProviders.find(p => p.id === 'linkedin_ads')!;
  const configured = (c?: DataConnector) => Boolean(c?.mcpConfigured);
  const marketo = connectors.find(c => c.id === 'marketo');
  const hasApi = marketo?.status === 'configured';
  const hasTools = Boolean(marketo?.mcpConfigured && marketo?.mcpProbe?.ok);
  const marketoLabel = loading ? 'Checking' : !marketo ? 'Unavailable' : hasTools && hasApi ? 'Sync and tools' : hasTools ? 'Tools verified' : hasApi ? 'Sync configured' : marketo.mcpConfigured ? 'Verify tools' : 'Not connected';
  function showMarketo() {
    setSelected('marketo'); setError(''); setMessage(''); setModal('details');
    setMarketoForm(MARKETO_FORM); setHeaders([{name:'Authorization',value:''}]); setCustomHeaders(false);
    setEntryMode('fields'); setJsonConfig(''); setJsonValidated(''); setJsonResult(null);
  }
  function editMarketoMcp() {
    setHeaders((marketo?.mcpHeaderNames?.length ? marketo.mcpHeaderNames : ['X-Marketo-Client-Id','X-Marketo-Client-Secret','X-Marketo-Munchkin-Id']).map(name=>({name,value:''})));
    setEndpointForm({...ENDPOINT_FORM,server_url:marketo?.mcpServerUrl || '',documentation_url:provider.docs});
    setModal('endpoint');
  }
  function openSetup(id: string) {
    setError(''); setSelected(id);
    const item = connectors.find(c => c.id === id);
    if (id === 'marketo') { const rest = item?.restUrl || ''; setMarketoForm({ ...MARKETO_FORM, instance:rest.split('//').pop()?.split('.')[0]||'' }); setModal('marketo'); }
    else { setHeaders((item?.mcpHeaderNames?.length?item.mcpHeaderNames:['Authorization']).map(name=>({name,value:''})));setEndpointForm({ ...ENDPOINT_FORM, server_url: item?.mcpServerUrl || '', header_name: item?.mcpHeaderNames?.[0] || 'Authorization', documentation_url: item?.mcpDocumentation || providers.find(p => p.id === id)!.docs }); setModal('endpoint'); }
  }
  function openGoogleAdsSetup() {
    setError('');
    setModal(null);
    setLinkedinAdsModalOpen(false);
    setGoogleAdsModalOpen(true);
    if (owner && !demo && !googleAdsConnection && !googleAdsLoading) {
      void loadGoogleAdsStatus(owner, demo);
    }
  }
  function openLinkedInAdsSetup() {
    setError('');
    setModal(null);
    setGoogleAdsModalOpen(false);
    setLinkedinAdsModalOpen(true);
    if (owner && !demo && !linkedinAdsConnection && !linkedinAdsLoading) {
      void loadLinkedInAdsStatus(owner, demo);
    }
  }
  function stateLabel(c?: DataConnector) {
    if (loading) return 'Checking';
    if (!c) return 'Unavailable';
    return c.mcpConfigured ? c.mcpProbe?.ok ? 'Connected' : c.id==='parallel' ? 'Research configured' : 'Verify tools' : 'Not connected';
  }
  function oauthCardState(
    conn: { status: string; audience: { id: string; name: string } | null } | null,
    isLoadingState: boolean,
    isRestricted: boolean,
    errText: string
  ): { label: string; className: string; icon: 'check' | 'warn' | 'clock' | null } {
    if (demo) return { label: 'Sample preview', className: '', icon: 'clock' };
    if (loading || isLoadingState) return { label: 'Checking', className: '', icon: null };
    if (!owner || isRestricted) return { label: 'Owner setup', className: '', icon: 'clock' };
    if (errText) return { label: 'Status error', className: 'is-warning', icon: 'warn' };
    const status = conn?.status;
    if (status === 'connected') {
      return {
        label: conn?.audience ? 'Audience verified' : 'Connected',
        className: 'is-configured',
        icon: 'check',
      };
    }
    if (status === 'reconnect_required') {
      return { label: 'Reconnect required', className: 'is-warning', icon: 'warn' };
    }
    if (status === 'setup_required') {
      return { label: 'Setup required', className: 'is-warning', icon: 'warn' };
    }
    return { label: 'Not connected', className: '', icon: 'clock' };
  }
  function oauthActionLabel(
    conn: { status: string } | null,
    isRestricted: boolean
  ): string {
    if (demo) return 'Preview';
    if (!owner || isRestricted) return 'View';
    if (conn?.status === 'setup_required') return 'View setup';
    if (conn?.status === 'connected') return 'Manage';
    if (conn?.status === 'reconnect_required') return 'Reconnect';
    return 'Connect';
  }

  // Prioritize existing connections that need a fix, then configured providers.
  function providerRank(id: string) {
    const item = connectors.find(c => c.id === id);
    const status = id === 'google_ads' ? googleAdsConnection?.status
      : id === 'linkedin_ads' ? linkedinAdsConnection?.status
      : id === 'meta_ads' ? meta?.status : undefined;
    if (status === 'reconnect_required' || status === 'unavailable' ||
        (item?.mcpConfigured && item.mcpProbe?.ok === false)) return 0;
    return status === 'connected' || configured(item) || (id === 'marketo' && hasApi) ? 1 : 2;
  }
  function healthFor(id:string){
    if(id==='google_ads'||id==='linkedin_ads'||id==='meta_ads'){
      const conn=id==='google_ads'?googleAdsConnection:id==='linkedin_ads'?linkedinAdsConnection:meta;
      if((id==='google_ads'&&googleAdsError)||(id==='linkedin_ads'&&linkedinAdsError)||
        ['reconnect_required','unavailable','setup_required'].includes(conn?.status))return 'issues';
      if(conn?.status==='connected')return conn.customer_id?'connected':'issues';
      return 'available';
    }
    const c=connectors.find(item=>item.id===id);
    if(c?.mcpConfigured&&c.mcpProbe?.ok===false)return 'issues';
    return configured(c)||(id==='marketo'&&hasApi)?'connected':'available';
  }
  const showHealth=owner&&!demo&&!loading&&!googleAdsLoading&&!linkedinAdsLoading;
  const visible = providers
    .filter(p=>!showHealth||health==='all'||healthFor(p.id)===health)
    .filter(p => (category === 'All providers' || p.category === category) &&
      `${p.name} ${p.description} ${p.category}`.toLowerCase().includes(query.toLowerCase().trim()))
    .sort((a,b) => providerRank(a.id) - providerRank(b.id) || a.name.localeCompare(b.name));
  const title = modal === 'add' ? 'Add a connection' : modal === 'disconnect' ? `Disconnect ${provider.name}?` : modal === 'marketo' ? 'Marketo data sync' : modal === 'tools' ? `${provider.name} tools` : modal === 'endpoint' ? selected==='custom' ? 'Add custom MCP server' : `${provider.name} MCP server` : selected === 'google_ads' ? 'Google Ads MCP server' : selected === 'linkedin_ads' ? 'LinkedIn Ads MCP server' : provider.name;
  return <div className="dm-connections provider-workspace">
    <header className="dm-page-heading">
      <div>
        <h1>Connections</h1>
        <p>Manage account access, audience selection and automation tools.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!demo&&<button type="button" className="dm-button" disabled={loading||busy} onClick={()=>{setError('');setReload(n=>n+1)}}>Refresh status</button>}
        {owner && !demo && <button className="dm-button" onClick={() => {setError('');setModal('add')}} disabled={busy}>
          <Plus size={15}/>Add custom connection
        </button>}
      </div>
    </header>
    {message && <div className="connections-message" role="status"><CheckCircle2 size={16}/><span>{message}</span><button aria-label="Dismiss message" onClick={() => setMessage('')}><X size={15}/></button></div>}
    {error && !modal && !googleAdsModalOpen && !linkedinAdsModalOpen && <div className="connections-message is-error" role="alert"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError('')}><X size={15}/></button></div>}
    {!owner && !loading && !demo && <p className="connections-footnote" role="status"><ShieldCheck size={16}/>Workspace owner permission is required to add connections, save credentials, or approve read tools.</p>}
    <section aria-label="Providers" className="provider-directory">
      {showHealth&&<div className="provider-health" role="group" aria-label="Connection status">
        {[['all','All tools'],['connected','Connected'],['issues','Needs attention'],['available','Not connected']].map(([key,text])=>
          <button key={key} type="button" aria-pressed={health===key} onClick={()=>setHealth(key)}>{text} <span>{providers.filter(p=>key==='all'||healthFor(p.id)===key).length}</span></button>)}
      </div>}
      <div className="connections-filters">
        <label className="connections-search">
          <Search size={16}/><input type="search" aria-label="Search providers" placeholder="Search providers" value={query} onChange={e => setQuery(e.target.value)}/>
        </label>
        <div className="work-filters provider-categories" role="group" aria-label="Provider categories">
          {categories.map(item => <button key={item} aria-pressed={category===item}
            onClick={() => setCategory(item)}>{item === 'All providers' ? 'All' : item}</button>)}
        </div>
      </div>
      <div className="connections-providers">{visible.map(p => {
        const item = connectors.find(c => c.id === p.id);
        if (p.id === 'marketo') {
          return <article key={p.id} className="connections-provider">
            <button className="connections-provider-info" onClick={showMarketo} aria-label="View Marketo Engage details">
              <span className="connections-provider-logo"><Logo id={p.id}/></span>
              <span><strong>Marketo Engage</strong><span>{hasApi && item?.lastSync ? 'Last sync · '+ dateLabel(item.lastSync) : 'Import lead activity and manage nurture programs.'}</span></span>
            </button>
            <div className="connections-provider-action">
              <span className={'connections-state '+(hasTools || hasApi ? 'is-configured':'')}>{(hasTools || hasApi) && <CheckCircle2 size={14}/>}{marketoLabel}</span>
              <button className="connection-button" disabled={busy || loading} onClick={showMarketo}>{!owner || demo?'View':hasApi || item?.mcpConfigured?'Manage':'Set up'}<ChevronRight size={14}/></button>
            </div>
          </article>;
        }
        if (p.id === 'google_ads') {
          const gadsState = oauthCardState(
            googleAdsConnection,
            googleAdsLoading,
            googleAdsAccessRestricted,
            googleAdsError
          );
          return <article key={p.id} className="connections-provider">
            <button className="connections-provider-info" onClick={openGoogleAdsSetup} aria-label="Open Google Ads setup">
              <span className="connections-provider-logo" style={{ color: p.color }}><Logo id={p.id}/></span>
              <span>
                <strong>{p.name}</strong>
                <span>{!demo && googleAdsConnection?.customer_id
                  ? `Google ${googleAdsConnection.discovery?'Ads':'Data Manager'} · ${googleAdsConnection.customer_id} · ${googleAdsConnection.audience?.name || 'Select a Customer Match list'}`
                  : 'Choose an ad account and Customer Match list.'}</span>
              </span>
            </button>
            <div className="connections-provider-action">
              <span className={`connections-state ${gadsState.className}`}>
                {gadsState.icon === 'check' ? <CheckCircle2 size={13}/> : gadsState.icon === 'warn' ? <AlertTriangle size={13}/> : gadsState.icon === 'clock' ? <Clock3 size={13}/> : null}
                {gadsState.label}
              </span>
              <button className="connection-button" disabled={busy || loading} onClick={openGoogleAdsSetup}>
                {oauthActionLabel(googleAdsConnection, googleAdsAccessRestricted)}
                <ChevronRight size={14}/>
              </button>
            </div>
          </article>;
        }
        if (p.id === 'linkedin_ads') {
          const liState = oauthCardState(
            linkedinAdsConnection,
            linkedinAdsLoading,
            linkedinAdsAccessRestricted,
            linkedinAdsError
          );
          return <article key={p.id} className="connections-provider">
            <button className="connections-provider-info" onClick={openLinkedInAdsSetup} aria-label="Open LinkedIn Ads setup">
              <span className="connections-provider-logo" style={{ color: p.color }}><Logo id={p.id}/></span>
              <span>
                <strong>{p.name}</strong>
                <span>{!demo && linkedinAdsConnection?.customer_id
                  ? `Account ${linkedinAdsConnection.customer_id} · ${linkedinAdsConnection.audience?.name || 'No audience selected'}`
                  : 'Choose an ad account and Matched Audience.'}</span>
              </span>
            </button>
            <div className="connections-provider-action">
              <span className={`connections-state ${liState.className}`}>
                {liState.icon === 'check' ? <CheckCircle2 size={13}/> : liState.icon === 'warn' ? <AlertTriangle size={13}/> : liState.icon === 'clock' ? <Clock3 size={13}/> : null}
                {liState.label}
              </span>
              <button className="connection-button" disabled={busy || loading} onClick={openLinkedInAdsSetup}>
                {oauthActionLabel(linkedinAdsConnection, linkedinAdsAccessRestricted)}
                <ChevronRight size={14}/>
              </button>
            </div>
          </article>;
        }
        if(p.id==='meta_ads' && owner && !demo){
          const open=()=>{setSelected(p.id);setModal('details');setError('')};
          const linked=meta?.status==='connected';
          return <article key={p.id} className="connections-provider">
            <button className="connections-provider-info" onClick={open}>
              <span className="connections-provider-logo" style={{color:p.color}}><Logo id={p.id}/></span>
              <span><strong>Meta Ads</strong><span>{meta?.customer_id?'Account '+meta.customer_id+' · Read-only':p.description}</span></span>
            </button>
            <div className="connections-provider-action">
              <span className={'connections-state '+(linked?'is-configured':'')}>{linked?'Connected':meta?.status==='setup_required'?'Setup required':meta?.status==='reconnect_required'?'Reconnect':meta?.status==='unavailable'?'Unavailable':meta?'Not connected':'Checking…'}</span>
              <button className="connection-button" disabled={!meta} onClick={open}>{linked?'Manage':'Set up'}<ChevronRight size={14}/></button>
            </div>
          </article>
        }
        return <article key={p.id} className="connections-provider"><button className="connections-provider-info" onClick={() => { setSelected(p.id); setError(''); setModal('details'); }} aria-label={`View ${p.name} details`}><span className="connections-provider-logo" style={{ color:p.color }}><Logo id={p.id}/></span><span><strong>{p.name}</strong><span>{p.description}</span></span></button><div className="connections-provider-action"><span className={`connections-state ${configured(item) ? 'is-configured' : ''}`}>{configured(item) ? <CheckCircle2 size={13}/> : <Clock3 size={13}/>}{stateLabel(item)}</span>{owner && <button className="connection-button" disabled={busy || loading} onClick={() => !configured(item)&&p.id!=='parallel' ? (setSelected(p.id),setError(''),setHeaders((item?.mcpHeaderNames?.length?item.mcpHeaderNames:p.id==='marketo'?MARKETO_HEADERS:['Authorization']).map(name=>({name,value:''}))),setEndpointForm({...ENDPOINT_FORM,server_url:item?.mcpServerUrl||'',documentation_url:p.docs}),setModal('endpoint')) : (setSelected(p.id),setError(''),setModal('details'))}>{p.id==='parallel'?'View service':configured(item) ? 'Manage' : 'Connect'}<ChevronRight size={14}/></button>}</div></article>;
      })}</div>
      {!visible.length && <div className="connections-empty"><Search size={23}/><h3>No providers found</h3><p>Try another name or category.</p><button className="connection-button" onClick={() => { setQuery(''); setCategory('All providers'); setHealth('all'); }}>Clear filters</button></div>}
    </section>
    {owner && !demo && (
      <details className="work-disclosure dm-card !p-0" onToggle={event => setShowSync(event.currentTarget.open)}>
        <summary>Sync history and destinations <span>Check recent imports and field mappings</span></summary>
        {showSync && <div className="px-4 pb-4"><IntakeSources /><SyncBridges /></div>}
      </details>
    )}
    <p className="connections-footnote"><ShieldCheck size={16}/>Connecting a provider does not start a campaign. Audience changes require consent and eligibility checks.</p>
    <GoogleAdsConnectionModal
      open={googleAdsModalOpen}
      demo={demo}
      owner={owner}
      loading={googleAdsLoading}
      accessRestricted={googleAdsAccessRestricted}
      connection={googleAdsConnection}
      loadError={googleAdsError}
      oauthNotice={googleAdsOAuthNotice}
      mcpConnector={googleAdsMcpConnector}
      docsUrl={googleAdsProvider.docs}
      onDismissOAuthNotice={() => setGoogleAdsOAuthNotice(null)}
      onClose={() => {
        setGoogleAdsModalOpen(false);
        const url=new URL(location.href);
        url.searchParams.delete('provider');
        history.replaceState(history.state,'',url);
      }}
      onReloadStatus={() => loadGoogleAdsStatus(owner, demo)}
      onConnectionUpdated={(next) => {
        setGoogleAdsConnection(next);
        setGoogleAdsError('');
        onApplied?.();
      }}
      onOpenAdvancedMcp={() => {
        setGoogleAdsModalOpen(false);
        setSelected('google_ads');
        setError('');
        setModal('details');
      }}
    />

    <LinkedInAdsConnectionModal
      open={linkedinAdsModalOpen}
      demo={demo}
      owner={owner}
      loading={linkedinAdsLoading}
      accessRestricted={linkedinAdsAccessRestricted}
      connection={linkedinAdsConnection}
      loadError={linkedinAdsError}
      oauthNotice={linkedinAdsOAuthNotice}
      mcpConnector={linkedinAdsMcpConnector}
      docsUrl={linkedinAdsProvider.docs}
      onDismissOAuthNotice={() => setLinkedinAdsOAuthNotice(null)}
      onClose={() => {setLinkedinAdsModalOpen(false);clearProvider();}}
      onReloadStatus={() => loadLinkedInAdsStatus(owner, demo)}
      onConnectionUpdated={(next) => {
        setLinkedinAdsConnection(next);
        setLinkedinAdsError('');
        onApplied?.();
      }}
      onOpenAdvancedMcp={() => {
        setLinkedinAdsModalOpen(false);
        setSelected('linkedin_ads');
        setError('');
        setModal('details');
      }}
    />

    {modal && <div className="connections-overlay" onClick={e => { if (e.target===e.currentTarget) close(); }}><div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="connection-dialog-title" className={`connections-dialog ${selected==="marketo" && modal!=="add"?"mk-window":""}`} onKeyDown={event => {
      if (event.key==='Escape') { event.stopPropagation(); close(); }
      if (event.key==='Tab') { const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href]') || []); const first=items[0], last=items.at(-1); if (event.shiftKey && document.activeElement===first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement===last) { event.preventDefault(); first?.focus(); } }
    }}><div className="connections-dialog-header">{selected==='marketo' && modal!=='add' && <span className="connections-provider-logo"><Logo id="marketo"/></span>}<div><p>{modal === 'add'  ? 'Data providers' : provider.category}</p><h2 id="connection-dialog-title">{title}</h2></div><button className="connection-icon-button" aria-label="Close connection details" onClick={close} disabled={busy}><X size={19}/></button></div><div className="connections-dialog-body">
      {selected==='marketo' && (modal==='marketo'||modal==='endpoint'||modal==='tools') && <button type="button" className="mk-back" disabled={busy} onClick={showMarketo}>← Back to Marketo</button>}
      {error && <p className="connections-dialog-error" role="alert">{error}</p>}
      {modal==='add' && <><p>Add the MCP URL and authentication header supplied by your provider. Verification discovers tools; it does not automatically grant writes or import records.</p><div className="connections-add-list">{providers.filter(p=>p.id!=='parallel' && !p.id.startsWith('custom_')).map(p => <button key={p.id} onClick={() => { setSelected(p.id); setEndpointForm({ ...ENDPOINT_FORM,server_url:connectors.find(c=>c.id===p.id)?.mcpServerUrl || '',documentation_url:p.docs }); setHeaders((connectors.find(c=>c.id===p.id)?.mcpHeaderNames?.length?connectors.find(c=>c.id===p.id)!.mcpHeaderNames:p.id==='marketo'?MARKETO_HEADERS:['Authorization'])!.map(name=>({name,value:''})));setModal('endpoint'); }}><span className="connections-provider-logo" style={{ color:p.color }}><Logo id={p.id}/></span><span><strong>{p.name}</strong><small>{'MCP server'}</small></span><ChevronRight size={16}/></button>)}<button className="connections-custom-button" onClick={()=>{setSelected('custom');setCustomName('');setHeaders([{name:'Authorization',value:''}]);setEndpointForm(ENDPOINT_FORM);setModal('endpoint');}}><Plus size={17}/>Add custom MCP server</button></div></>}
      {modal==='details' && selected==='meta_ads' && demo ? <MetaAudiences/> : modal==='details' && selected==='meta_ads' && owner && !demo ? <><MetaAccess initial={meta} onChange={setMeta}/><details><summary>Optional external MCP server</summary><button className="connection-button" onClick={()=>openSetup('meta_ads')}>Custom settings</button></details></> : modal==='details' && selected==='marketo' ? <div className="mk-hub">
        <p>Connect once for data sync and Adobe MCP. Choose which tools may read workspace data.</p>
        {message && <div role="status" className="mk-feedback">{message}</div>}
        <section>
          <header><h3>Data sync</h3><span>{loading?'Checking':!marketo?'Unavailable':hasApi?'API configured':'Not set up'}</span></header>
          <p>Import leads, programs, lists and activity for scoring through the REST API.</p>
          {hasApi && <dl>
            {marketo?.restUrl && <div><dt>Instance</dt><dd>{marketo.restUrl.replace(/^https?:\/\//,'').split('/')[0]}</dd></div>}
            <div><dt>Last sync</dt><dd>{dateLabel(marketo?.lastSync)}</dd></div>
            {marketo?.lastSyncStatus && <div><dt>Outcome</dt><dd>{marketo.lastSyncStatus.replaceAll('_',' ')}</dd></div>}
            {marketo?.lastSyncRecords!=null && <div><dt>Imported</dt><dd>{marketo.lastSyncRecords.toLocaleString()} records</dd></div>}
          </dl>}
          {owner && !demo && <footer>
            {hasApi && <button className="connection-button is-primary" disabled={busy} onClick={()=>void act(async()=>{const result=await syncMarketo();return result.ingested_records == null ? 'Sync recorded. Check the latest outcome.' : 'Sync recorded · '+result.ingested_records+' imported.';})}><RefreshCw size={14}/>Sync now</button>}
            <button className={'connection-button '+(hasApi?'':'is-primary')} disabled={loading||busy} onClick={()=>openSetup('marketo')}>{hasApi?'Update credentials':'Connect Marketo'}</button>
          </footer>}
        </section>
        <section>
          <header><h3>Playbook tools</h3><span>{loading?'Checking':!marketo?'Unavailable':hasTools?'MCP verified':marketo.mcpConfigured?'Saved':'Not set up'}</span></header>
          <p>Tool discovery runs after authorization. Review access before using tools in playbooks.</p>
          {marketo?.mcpConfigured && <dl><div><dt>Endpoint</dt><dd>{marketo.mcpServerUrl}</dd></div>
            {hasTools && <div><dt>Tools</dt><dd>{marketo.mcpProbe?.tool_count ?? 'Unknown'} · {dateLabel(marketo.mcpProbe?.checked_at)}</dd></div>}</dl>}
          {marketo?.mcpProbe?.skills?.map(skill=><p key={skill.uri}><b>{skill.name}</b> {skill.description}</p>)}
          {owner && !demo && <footer>
            {marketo?.mcpConfigured && <button disabled={busy} className="connection-button" onClick={()=>void act(async()=>{const result=await connectMcpConnector('marketo',provider.docs);return 'Verified · '+(result.probe?.tool_count??0)+' tools';})}>Verify connection</button>}
            {hasTools && <button className="connection-button" disabled={busy} onClick={()=>void act(async()=>{const data=await fetchMcpTools('marketo');setTools(data.tools);setApproved(data.tools.filter(t=>t.approved).map(t=>t.name));setModal('tools');return 'Verified tool permissions loaded.';})}>Manage read tools</button>}
            <button className="connection-button" disabled={loading||busy} onClick={editMarketoMcp}>{marketo?.mcpConfigured?'Advanced settings':'Use a custom server'}</button>
          </footer>}
        </section>
        <footer><a href="#playbooks" className="connections-link" onClick={close}>Open Playbooks<ArrowUpRight size={14}/></a><a className="connections-link" href={provider.docs} target="_blank" rel="noopener noreferrer">Marketo docs<ExternalLink size={13}/></a>
          {owner && !demo && marketo?.mcpConfigured && <button className="connection-button is-danger" disabled={busy} onClick={()=>setModal('disconnect')}>{marketo?.mcpManaged?'Disconnect Marketo':'Disconnect MCP'}</button>}</footer>
      </div> : modal==='details' && <><div className="connections-detail-intro"><span className="connections-provider-logo" style={{ color:provider.color }}><Logo id={provider.id}/></span><div><strong>{stateLabel(connection)}</strong><p>{provider.description}</p></div></div><p>{provider.detail}</p><dl className="connections-facts"><div><dt>Connection type</dt><dd>{connection?.mcpConfigured ? 'MCP server' : 'MCP server · not configured'}</dd></div><div><dt>Saved MCP endpoint</dt><dd>{connection?.mcpServerUrl || 'Not configured'}</dd></div><div><dt>Endpoint verification</dt><dd>{connection?.mcpConfigured && connection?.mcpProbe?.ok ? `${connection.mcpProbe.tool_count ?? 0} tools · checked ${dateLabel(connection.mcpProbe.checked_at)}` : 'Not verified'}</dd></div></dl>{Boolean(connection?.mcpProbe?.skills?.length) && <section>
        <h3>Published skills</h3><ul>{connection?.mcpProbe?.skills?.map(skill=><li key={skill.uri}><strong>{skill.name}</strong><p>{skill.description}</p></li>)}</ul>
      </section>}{provider.docs && <a className="connections-link" href={provider.docs} target="_blank" rel="noopener noreferrer">Provider documentation<ExternalLink size={14}/></a>}{owner && <div className="connections-dialog-actions">{selected==='google_ads' && <button className="connection-button" disabled={busy} onClick={() => { setModal(null); openGoogleAdsSetup(); }}>Back to Ads Data Manager OAuth</button>}{selected==='linkedin_ads' && <button className="connection-button" disabled={busy} onClick={() => { setModal(null); openLinkedInAdsSetup(); }}>Back to LinkedIn Ads OAuth</button>}{selected!=='parallel'&&<button className="connection-button" disabled={busy} onClick={()=>openSetup(selected)}>Configure MCP server</button>}{selected==='parallel'&&<button className="connection-button" disabled={busy||!connection?.mcpConfigured} onClick={()=>void act(async()=>{const result=await connectMcpConnector('parallel',provider.docs);return `Research connection verified: ${result.tool_count??0} research tools. Enrichment runs through scoped Operations Desk workflows.`;})}><RefreshCw size={15}/>Verify research connection</button>}{selected==='parallel'&&<p className="connections-footnote">Configured by workspace server settings; research credentials stay private on the backend.</p>}{selected!=='parallel'&&connection?.mcpConfigured && <button className="connection-button" disabled={busy} onClick={()=>void act(async()=>{
        const result=await connectMcpConnector(selected, provider.docs);
        return `MCP verified · ${result.probe?.tool_count ?? 0} tools · ${result.probe?.skills?.length ?? 0} published skills`;
      })}><RefreshCw size={15}/>Verify MCP</button>}
      {selected!=='parallel'&&connection?.mcpConfigured && connection?.mcpProbe?.ok && <button className="connection-button" disabled={busy} onClick={()=>void act(async()=>{const data=await fetchMcpTools(selected);setTools(data.tools);setApproved(data.tools.filter(t=>t.approved).map(t=>t.name));setModal('tools');return 'Verified tool permissions loaded.';})}>Manage read tools</button>}{selected!=='parallel'&&configured(connection) && <button className="connection-button is-danger" disabled={busy} onClick={() => setModal('disconnect')}>Disconnect</button>}</div>}</>}
      {modal==='marketo' && <form onSubmit={event => { event.preventDefault(); if (owner && !demo) void act(async () => (await configureMarketo(marketoForm)).message,true); }}>
      <p>Use the OAuth credentials from Marketo Admin → LaunchPoint. Find your instance ID in Web Services. We’ll verify the grant and discover Adobe MCP tools automatically.</p>
      <label>Instance ID<input required placeholder="123-ABC-456" value={marketoForm.instance} onChange={e=>setMarketoForm({...marketoForm,instance:e.target.value})}/></label><label>Client ID<input required autoComplete="off" value={marketoForm.client_id} onChange={e => setMarketoForm({ ...marketoForm,client_id:e.target.value })}/></label><label>Client secret<input type="password" required autoComplete="new-password" value={marketoForm.client_secret} onChange={e => setMarketoForm({ ...marketoForm,client_secret:e.target.value })}/></label><div className="connections-dialog-actions"><button type="submit" className="connection-button is-primary" disabled={busy}>{busy ? 'Verifying…' : 'Connect and verify'}</button><button type="button" className="connection-button" onClick={close} disabled={busy}>Cancel</button></div></form>}
      {modal==='endpoint' && <form onSubmit={event => { event.preventDefault(); if (owner) void act(async () => { const saved=entryMode==='json'?await saveMcpJson(selected,jsonConfig,selected==='custom'?customName:undefined):await saveMcpServer(selected,endpointForm.server_url,headers,selected==='custom'?customName:undefined);if(saved.connector_id)setSelected(saved.connector_id);setHeaders([{name:'Authorization',value:''}]);setJsonConfig('');setJsonValidated('');setJsonResult(null);return 'Remote endpoint saved. Test its connection before using its tools. Saving does not start native data sync.'; },true); }}><p>Use a provider-approved MCP endpoint. Saving it does not activate campaign delivery or native data ingestion.</p>{selected==='custom' && <label>Connector name<input required={entryMode==='fields'} maxLength={80} value={customName} placeholder="Your MCP server" onChange={e=>setCustomName(e.target.value)}/></label>}<div className="connections-entry-tabs" role="tablist" aria-label="MCP configuration format"><button type="button" role="tab" aria-selected={entryMode==='fields'} onClick={()=>setEntryMode('fields')}>Connection fields</button><button type="button" role="tab" aria-selected={entryMode==='json'} onClick={()=>setEntryMode('json')}>Paste JSON</button></div>{entryMode==='json'?<div className="connections-json-entry"><label>MCP configuration JSON<textarea required rows={10} autoComplete="off" spellCheck={false} value={jsonConfig} placeholder={'{\n  "mcpServers": {\n    "my-server": {\n      "url": "https://provider.example/mcp",\n      "headers": {"Authorization": "Bearer YOUR_TOKEN"}\n    }\n  }\n}'} onChange={e=>{setJsonConfig(e.target.value);setJsonValidated('');setJsonResult(null);}}/></label><p className="connections-help">Add one HTTPS MCP server. A direct URL-and-headers object also works. Local command and stdio configurations are not supported.</p><button type="button" className="connection-button" disabled={busy||!jsonConfig.trim()} onClick={()=>void act(async()=>{let parsed;try{parsed=JSON.parse(jsonConfig);}catch{throw new Error('Invalid JSON. Check quotes, commas and braces.');}if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('MCP configuration must be a JSON object.');const result=await validateMcpJson(jsonConfig);if(selected==='custom'&&!customName.trim()&&result.name)setCustomName(result.name);setJsonValidated(jsonConfig);setJsonResult(result);return `Configuration validated: ${result.tool_count} tools found. Nothing saved. No model calls.`;})}>{busy?'Validating…':'Validate'}</button>{jsonResult&&jsonValidated===jsonConfig&&<p className="connections-json-valid" role="status"><CheckCircle2 size={15}/>Valid MCP connection · {jsonResult.tool_count} tools<br/>{jsonResult.server_url}<br/>Headers: {jsonResult.header_names.join(', ')}</p>}</div>:<><label>Server URL<input type="url" required placeholder="https://provider.example/mcp" value={endpointForm.server_url} onChange={e => setEndpointForm({ ...endpointForm,server_url:e.target.value })}/></label>{standardMarketo ? <div className="mk-credentials">
            {headers.map((header,index)=><label key={header.name}>{['Client ID','Client secret','Munchkin ID'][index]}
              <input required autoComplete="new-password" spellCheck={false} type={index===1?'password':'text'} value={header.value}
                onChange={e=>setHeaders(headers.map((h,i)=>i===index?{...h,value:e.target.value}:h))}/>
            </label>)}
            <button className="mk-back" type="button" onClick={()=>setCustomHeaders(true)}>Edit custom headers</button>
          </div> : <div className="connections-auth-headers">{headers.map((header,index)=><div key={index}><label>Header name {index+1}<input required maxLength={80} value={header.name} onChange={e=>setHeaders(headers.map((h,i)=>i===index?{...h,name:e.target.value}:h))}/></label><label>Header value {index+1}<input required type="password" autoComplete="new-password" value={header.value} onChange={e=>setHeaders(headers.map((h,i)=>i===index?{...h,value:e.target.value}:h))}/></label>{headers.length>1 && <button type="button" className="connection-icon-button" aria-label={`Remove header ${index+1}`} onClick={()=>setHeaders(headers.filter((_,i)=>i!==index))}><X size={15}/></button>}</div>)}<button type="button" className="connection-button" disabled={headers.length>=4} onClick={()=>setHeaders([...headers,{name:'',value:''}])}><Plus size={14}/>Add header</button></div>}</>}<label>Provider documentation URL<input type="url" value={endpointForm.documentation_url} onChange={e => setEndpointForm({ ...endpointForm,documentation_url:e.target.value })}/></label><p className="connections-help">Test uses the saved endpoint and saved credentials. Save changed values before testing.</p><div className="connections-dialog-actions"><button type="submit" className="connection-button is-primary" disabled={busy||(entryMode==='json'&&(!jsonValidated||jsonValidated!==jsonConfig))}>{busy ? 'Working…' : 'Save endpoint'}</button><button type="button" className="connection-button" disabled={busy || !connection?.mcpConfigured} onClick={() => void act(async () => { const result=await connectMcpConnector(selected,endpointForm.documentation_url); return `Endpoint verified: ${result.probe?.tool_count ?? 0} tools discovered. No records were imported.`; })}>Test saved connection</button><button type="button" className="connection-button" onClick={close} disabled={busy}>Cancel</button></div></form>}
      {modal==='tools' && <><p>Allow Operations Desk workflows to use verified read tools. Review their descriptions before granting access. Provider writes continue through governed Playbooks actions.</p><div className="connections-tool-list">{tools.map(tool=><label key={tool.name}><input type="checkbox" disabled={!tool.read_candidate||busy} checked={approved.includes(tool.name)} onChange={e=>setApproved(e.target.checked?[...approved,tool.name]:approved.filter(name=>name!==tool.name))}/><span><strong>{tool.name}</strong><small>{tool.read_candidate?tool.description||'Read tool': 'Not available for direct read workflows'}</small></span></label>)}</div><div className="connections-dialog-actions"><button className="connection-button is-primary" disabled={busy} onClick={()=>void act(async()=>{await approveMcpReadTools(selected,approved);return 'Read tool permissions saved.';},true)}>Save permissions</button><a className="connection-button" href="#operations-desk" onClick={e => { close(); if (onNavigateTab) { e.preventDefault(); onNavigateTab('OPERATIONS_DESK'); } }}>Review in Operations Desk<ArrowUpRight size={14}/></a></div></>}
      {modal==='disconnect' && <><p>{selected==='marketo' && marketo?.mcpManaged?'Remove Marketo credentials and disconnect the managed Adobe tools. Imported records remain available.':'Remove the saved MCP endpoint and credentials. Imported records and optional API adapter settings remain available.'}</p><div className="connections-dialog-actions"><button className="connection-button is-danger" disabled={busy} onClick={() => void act(async () => { if(selected==='marketo' && marketo?.mcpManaged)await disconnectMarketo();else await disconnectMcpConnector(selected); return `${provider.name} disconnected.`; },true)}>{busy ? 'Disconnecting…' : 'Disconnect'}</button><button className="connection-button" disabled={busy} onClick={close}>Keep connection</button></div></>}
    </div></div></div>}
  </div>;
};

