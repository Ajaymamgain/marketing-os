import React, {useEffect, useState} from 'react';
import {ArrowRight, Database, GitBranch, Pause, Play, RefreshCw, ShieldCheck, Workflow} from 'lucide-react';
import {BridgeStatus, bridgeReport, changeBridge, getBridges, reviewBridges} from '../services/api';
import './sync-bridges.css';

export function SyncBridges(){
  const [data,setData]=useState<BridgeStatus>();
  const [selected,select]=useState('operations_steps');
  const [error,fail]=useState('');
  const [busy,setBusy]=useState(false);
  const [report,show]=useState('');
  const [job,setJob]=useState('');
  const [refresh,reload]=useState(0);
  useEffect(()=>{
    let active=true;
    const fetchData=async()=>{
      try{
        const response=await getBridges();
        if(active){setData(response);fail('')}
      }catch{if(active){setData(undefined);fail('Unable to load sync status. Check workspace access and retry.')}}
    };
    void fetchData();
    const timer=setInterval(fetchData,20000);
    return ()=>{active=false;clearInterval(timer)};
  },[refresh]);
  useEffect(()=>{
    if(!job)return;
    let active=true;
    let timer:number;
    const poll=async()=>{
      try{
        const {job:record}=await bridgeReport(job);
        if(!active)return;
        if(['queued','running'].includes(record.status)){timer=window.setTimeout(poll,2500);return}
        show(record.result?.report?.summary || 'No verified report was returned. Check the case in Operations Desk.');
        setJob('');reload(v=>v+1);
      }catch{if(active){setJob('');show('Report unavailable. Open Operations Desk to check the case.')}}
    };
    void poll();
    return ()=>{active=false;clearTimeout(timer)};
  },[job]);
  const routes=data?.routes||[];
  const route=routes.find(r=>r.source===selected)||routes[0];
  const action=async(review:boolean)=>{
    setBusy(true);fail('');show('');
    try{
      if(review){const result=await reviewBridges();setJob(result.job.id)}
      else {await changeBridge(route.source,!route.enabled);reload(v=>v+1)}
    }catch(e){fail(e instanceof Error?e.message:'Could not complete this request.')}
    finally{setBusy(false)}
  };
  return <section className="bridge" aria-label="Data bridges">
    <header>
      <h2><Workflow size={19}/> Sync destinations</h2>
      <span className="bridge-state" data-ok={!!data?.online}>{!data?'Status unknown':!route?'Setup required':data.online?'Sync service online':'Sync service offline'}</span>
      <button className="connection-button" aria-label="Refresh bridges" onClick={()=>reload(v=>v+1)}><RefreshCw size={15}/></button>
    </header>
    {error && <p role="alert">{error}</p>}
    {data && !route && <p>Connect a PostgreSQL destination on the workspace server to start syncing approved records.</p>}
    {route && <>
      <div className="bridge-flow">
        <label>Source
          <select value={route.source} onChange={e=>select(e.target.value)} disabled={busy}>
            {routes.map(r=><option key={r.source} value={r.source}>{r.name}{r.failure?' · Check sync':!r.enabled?' · Paused':''}</option>)}
          </select>
        </label>
        <ArrowRight size={18}/>
        <details><summary>{route.fields.length} mapped fields</summary>
          <div>{route.fields.map(field=><code key={field}>{field}</code>)}</div>
        </details>
        <ArrowRight size={18}/>
        <div><span>Destination</span><strong><Database size={17}/>PostgreSQL</strong><code>{route.source}</code></div>
      </div>
      <div className="bridge-results">
        <div><span>Verified events</span><strong>{route.verified.toLocaleString()}</strong></div>
        <div><span>Queued</span><strong>{route.pending.toLocaleString()}</strong></div>
        <div><span>Last verified load</span><strong>{route.last_verified?new Date(route.last_verified).toLocaleString():'No load yet'}</strong></div>
        <button className="connection-button" disabled={busy} onClick={()=>void action(false)}>
          {route.enabled?<Pause size={14}/>:<Play size={14}/>}{route.enabled?'Pause sync':'Resume sync'}
        </button>
      </div>
      {route.failure && <p role="alert">{route.failure}</p>}
      {!route.enabled && <p>Paused. Queued records are retained. An in-progress batch may still finish.</p>}
      <footer><ShieldCheck size={16}/><span>{data?.sample ? 'Sample workspace · ' : ''}Reporting only. No audience or campaign changes.</span>
        <button disabled={!data?.can_review||!!job||busy} className="connection-button" onClick={()=>void action(true)}>
          <GitBranch size={15}/>{job?'Reviewing…':'Review all bridges'}
        </button>
      </footer>
      {!data?.can_review && <p>Enable automatic decisions and configure the operations worker and model to review sync health.</p>}
      {report && <p role="status">{report}</p>}
    </>}
  </section>
}
