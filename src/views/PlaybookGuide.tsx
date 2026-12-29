import React,{useEffect,useState} from 'react';
import {ArrowRight,CheckCircle2,Circle,Compass} from 'lucide-react';
import {connectorPost,fetchGoogleAdsConnection,fetchLinkedInAdsConnection} from '../services/api';
import './playbook-builder.css';

type Setup={active_source:boolean;units:number;coverage:number};
type Plan={play_code:string;approved:string|null;name:string};
export function PlaybookGuide({go,rules}:{go:(step:string,code?:string)=>void;rules:{id:string;name:string}[]}){
 const [info,set]=useState<{setup:Setup;platforms:string[];plans:Plan[];unavailable:boolean}>();
 const [failed,fail]=useState(false);
 const [version,retry]=useState(0);
 useEffect(()=>{
  let current=true;
  async function connections(){
   const results=await Promise.allSettled([fetchGoogleAdsConnection().then(c=>c.status==='connected'&&c.customer_id?'Google Ads':''),
    fetchLinkedInAdsConnection().then(c=>c.status==='connected'&&c.customer_id?'LinkedIn':''),
    fetch('/api/v1/meta-audiences/connection',{credentials:'include',cache:'no-store'}).then(async r=>{
     if(!r.ok)throw Error();
     return (await r.json()).data?.connection?.selectedAdAccount?.id?'Meta (read-only)':'';
    })]);
   return {platforms:results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]),unavailable:results.some(r=>r.status==='rejected')};
  }
  const check=()=>Promise.all([connectorPost('/v1/playbooks/advertising',{action:'setup'}),connectorPost('/v1/playbooks/advertising',{action:'campaign_index'}),connections()])
   .then(([setup,index,status])=>{if(current){set({setup,plans:index.plans,...status});fail(false)}}).catch(()=>{if(current)fail(true)});
  void check();window.addEventListener('focus',check);
  return ()=>{current=false;window.removeEventListener('focus',check)};
 },[version]);
 if(failed)return <p role="status">Setup unavailable. <button onClick={()=>retry(v=>v+1)}>Retry</button></p>;
 if(!info)return <p role="status">Checking workspace setup…</p>;
 const {platforms,plans,setup}=info;
 const latest=plans[0];
 const rule=rules.find(r=>r.id===latest?.play_code)||rules[0];
 const connected=!!platforms.length;
 const tasks=[
  {label:'Connect an advertiser',hint:platforms.join(', ')||(info.unavailable?'Check account access':'Google Ads, LinkedIn or Meta'),done:connected,id:'connections'},
  {label:'Choose an audience',hint:rule?.name||'Create a rule before accounts arrive',done:!!rule,id:rule?'resume':'audience'},
  {label:'Prepare your campaign',hint:latest?'Saved in the library':'Add copy and tracking',done:!!latest,id:rule?'resume':'audience'},
  {label:'Review and approve',hint:latest?.approved?'Approved · Delivery paused':'Check the saved version',done:!!latest?.approved,id:rule?'review':'audience'}
 ];
 const next=tasks.find(t=>!t.done);
 return <details className="pb-guide cp-guide" open={!!next}>
  <summary><Compass size={17}/>{next?next.label:'Your first campaign plan is ready'}<small>{tasks.filter(t=>t.done).length} of 4</small></summary>
  <div>{tasks.map(t=><button type="button" key={t.label} onClick={()=>go(t.id,rule?.id)} data-next={t===next}>
    {t.done?<CheckCircle2 color="#137258" size={16}/>:t===next?<ArrowRight size={16}/>:<Circle size={15}/>}<span>{t.label}<small>{t.hint}</small></span>
  </button>)}</div>
  <p>{setup.units?setup.coverage+' marketing units with verified coverage.':'No accounts yet. You can still draft.'} {setup.active_source?'CRM source connected.':<button type="button" onClick={()=>go('imports')}>Connect CRM data for conversion sync →</button>}</p>
 </details>
}
