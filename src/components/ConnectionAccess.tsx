import React, {useEffect, useState} from 'react';
import {CheckCircle2, CircleAlert, RefreshCw, ShieldCheck} from 'lucide-react';
import {connectorPost} from '../services/api';
import {MetaAudiences} from './MetaAudiences';
import './connection-access.css';

type Checks = {checks: Record<string,boolean>, issues?:Record<string,string>,checked_at?:string};
export function ConnectionAccess({provider,account}:{provider:string,account?:string|null}){
  const [report,setReport]=useState<Checks>();
  const [revision,retry]=useState(0);
  const [error,setError]=useState(false);
  useEffect(()=>{
    if(!account)return;
    let current=true;
    setReport(undefined);setError(false);
    const timer=setTimeout(async()=>{
      try{
        const path='/v1/connections/'+provider;
        const tools=await connectorPost('/mcp',{jsonrpc:'2.0',id:5,method:'tools/list',params:{}});
        if(!current)return;
        if(!tools.result?.tools?.some((t:{name:string})=>t.name==='dm_connected_read'))throw Error();
        let response=await connectorPost(path,{action:revision?'check-tools':'tools'});
        if(!revision && current && !response.tools?.checked_at)response=await connectorPost(path,{action:'check-tools'});
        if(response.connection.customer_id!==account || !response.tools?.checked_at)throw Error();
        if(current)setReport(response.tools);
      }catch{if(current)setError(true)}
    },100);
    return ()=>{current=false;clearTimeout(timer)};
  },[provider,account,revision]);
  const checking=!!account&&!report&&!error;
  return <section className="access-panel" aria-label="Connected tools">
    <div className="access-title"><ShieldCheck size={18}/><strong>Built-in MCP tools</strong>
      {account&&<button type="button" disabled={checking} onClick={()=>retry(n=>n+1)}><RefreshCw size={14}/> Recheck</button>}</div>
    <p role="status">{!account?'Select an advertiser to check access automatically.':error?'Unable to verify tools. Check your connection and retry.':checking?'Checking read access…': 'Read only · Checked '+new Date(report!.checked_at!).toLocaleString()}</p>
    {report&&<div className="access-grid">{['campaigns','audiences'].map(resource=>{
      const ok=report.checks[resource];
      const limited=provider==='google-ads'&&resource==='campaigns'&&ok===undefined;
      if(limited)return <div key={resource}><b>Campaigns</b><span>Outside Data Manager access</span></div>;
      return <div key={resource}><b>{resource==='campaigns'?'Campaigns':'Audiences'}</b>
        <span className={ok?'access-ok':'access-warning'}>{ok?<CheckCircle2 size={14}/>:<CircleAlert size={14}/>}{ok?'Verified':'Check permissions'}</span></div>
    })}</div>}
    {report?.issues && Object.entries(report.issues).map(([key,text])=><p key={key}>{text}</p>)}
  </section>
}
export function MetaAccess({initial,onChange}:{initial:any,onChange:(v:any)=>void}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [accounts,setAccounts]=useState<{id:string,name:string}[]>();
  const [confirm,setConfirm]=useState(false);
  async function act(action:string,id?:string){
    setError('');setBusy(true);
    try{
      const res=await connectorPost('/v1/connections/meta-ads',{action,customer_id:id});
      if(action==='connect'){
        const dest=new URL(res.authorization_url);
        if(dest.origin!=='https://www.facebook.com')throw Error('Invalid authorization link');
        window.location.assign(dest.href);return;
      }
      setAccounts(res.accounts);onChange(res.connection);setConfirm(false);
    }catch(e){setError(e instanceof Error?e.message:'Connection failed')}
    finally{setBusy(false)}
  }
  const connected=initial?.status==='connected';
  return <div className="mk-hub">
    <section><header><h3>Facebook &amp; Instagram · Reporting</h3><span>{connected?'Connected':'Read only'}</span></header>
    <p>Connect Meta once to read campaigns and reporting access. Separate from the custom audiences grant below. No ad edits or audience uploads.</p>
    {initial?.status==='setup_required'?<p>Ask your workspace administrator to configure the Meta app and OAuth callback.</p>:
    <div className="connections-dialog-actions">
      <button className="connection-button is-primary" disabled={busy} onClick={()=>act('connect')}>{connected?'Reconnect':'Connect Meta Ads'}</button>
      {(connected||initial?.status==='reconnect_required')&&<button className="connection-button is-danger" disabled={busy} onClick={()=>confirm?act('disconnect'):setConfirm(true)}>{confirm?'Confirm disconnect':'Disconnect'}</button>}
      {confirm&&<button className="connection-button" onClick={()=>setConfirm(false)}>Cancel</button>}
    </div>}</section>
    {connected&&<><section><header><h3>{initial.customer_id?'Account '+initial.customer_id:'Select advertiser'}</h3>
      <button className="connection-button" disabled={busy} onClick={()=>act('accounts')}>{initial.customer_id?'Change':'Browse accounts'}</button></header>
      {accounts?.map(a=><button className="access-choice" disabled={busy} key={a.id} onClick={()=>act('account',a.id)}>{a.name} · {a.id}</button>)}
      {accounts?.length===0&&<p>No accessible advertisers found.</p>}</section>
      <ConnectionAccess key={initial.customer_id} account={initial.customer_id} provider="meta-ads"/></>}
    {error&&<p role="alert">{error}</p>}
    <MetaAudiences/>
  </div>
}
