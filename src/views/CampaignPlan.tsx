import {Artwork,CampaignImage,initialArt,type Art} from './CampaignImage';
import {Sparkles} from 'lucide-react';
import React,{useEffect,useRef,useState} from 'react';
import {Check,Pause,ArrowRight,X} from 'lucide-react';
import {connectorPost} from '../services/api';
import type {CustomPlaybook} from '../types';
import './campaign-plan.css';

const names: Record<string,string>={linkedin:'LinkedIn',google:'Google Ads',meta:'Meta · read-only'};
const steps=['Audience','Creative','Conversions','Review'];
type Draft={art?:Art;headline:string;message:string;landing:string;source:string;stage:string;outcome:string;targets:Record<string,string>;track:boolean};
type Data={draft:Draft|null;platforms:string[];revision:string;scope:string;matches:number|null;approved:string|null;route:string|null;stale:boolean;
 sources:{id:string;name:string;status:string}[];destinations:{id:string;name:string;platform:string;outcome:string}[];outcomes:string[]};
const base:Draft={art:initialArt,headline:'',message:'',landing:'',source:'',stage:'SQL',outcome:'qualified_lead',targets:{},track:false};
const example:Data={revision:'demo',scope:'demo',platforms:['linkedin','google','meta'],matches:4,approved:null,route:null,stale:false,
 sources:[{id:'crm',name:'Example CRM',status:'active'}],outcomes:['qualified_lead','meeting_held'],
 destinations:['linkedin','google'].map(platform=>({platform,id:platform,name:'Sales qualified lead',outcome:'qualified_lead'})),
 draft:{...base,track:true,source:'crm',targets:{linkedin:'linkedin',google:'google'},headline:'Find your next buyer',message:'See which accounts are ready for a sales conversation. Get a personalized walkthrough.',landing:'https://example.org/demo'}};
export function PlanSteps({step,go}:{step:number;go?:(n:number)=>void}){
 return <nav className="cp-steps" aria-label="Playbook steps">{steps.map((s,i)=><button key={s} type="button" disabled={!go} aria-current={i===step?'step':undefined} onClick={()=>go?.(i)}><span>{i+1}</span>{s}</button>)}</nav>;
}
export function CampaignPlan({rule,demo,close,channels,start=0}:{rule:CustomPlaybook;channels:string[];demo:boolean;close:()=>void;start?:number}){
 const ref=useRef<HTMLDialogElement>(null);
 const [data,set]=useState<Data>(),[draft,edit]=useState<Draft>(base),[step,go]=useState(start);
 const [busy,wait]=useState(false),[error,fail]=useState(''),[message,announce]=useState('');
 const dirty=!!data&&JSON.stringify(data.draft||base)!==JSON.stringify(draft);
 const locked=!!data?.approved;
 const writable=data?.platforms.filter(p=>p!=='meta')||[];
 const update=(v:Partial<Draft>)=>{edit({...draft,...v});announce('');fail('')};
 const exit=()=>{if(!busy&&(!dirty||demo||window.confirm('Discard unsaved changes to the playbook?')))close()};
 async function call(action:'read'|'save'|'approve'){
  wait(true);fail('');announce('');
  try{
   const platforms=channels.length?channels.map(c=>c.replace('_audience','')).filter(p=>names[p]):example.platforms;
   const targets=Object.fromEntries(platforms.filter(p=>p!=='meta').map(p=>[p,p]));
   const d:Data=demo?{...example,platforms,draft:{...example.draft!,targets,track:!!Object.keys(targets).length},matches:rule.matched_units_count??rule.matched_units?.length??null}:await connectorPost('/v1/playbooks/advertising',{
    action:'campaign_'+action,code:rule.id,scope:data?.scope,revision:data?.revision,
    ...(action==='save'?{draft}:action==='approve'?{confirm:'APPROVE_PAUSED'}:{})});
   set(d);edit(d.draft&&!d.draft.art&&!d.approved?{...d.draft,art:initialArt}:d.draft||base);
   if(action==='save')announce('Draft saved. Delivery is paused.');
   if(d.approved||action==='approve')go(3);
  }catch(e){fail(e instanceof Error?e.message:'Could not load this plan.')}
  finally{wait(false)}
 }
 useEffect(()=>{const d=ref.current!;d.showModal();void call('read');return ()=>d.close()},[]);
 useEffect(()=>{ref.current?.scrollTo(0,0);ref.current?.querySelector('.cp-content')?.scrollTo(0,0)},[step]);
 const missing=!data?'':!data.platforms.length?'Choose audience platforms under Destinations first.':
 !draft.headline.trim()||!draft.message.trim()||!/^https:\/\/[^\s/]+/.test(draft.landing)?'Finish the headline, message and HTTPS landing page.':
 draft.track&&(!data.sources.some(s=>s.id===draft.source&&s.status==='active')||!draft.stage.trim())?'Select an active CRM source and stage.':
 draft.track&&(!writable.length||writable.some(p=>!data.destinations.some(d=>d.id===draft.targets[p]&&d.platform===p&&d.outcome===draft.outcome)))?'Choose a conversion action for each platform or leave tracking off.':'';
 const summary=data?.platforms.map(p=>names[p]).join(' · ')||'No platforms selected';
 const source=data?.sources.find(s=>s.id===draft.source);
 const [brief,setBrief]=useState('');
 async function generate(){
  if(!data||busy||locked||demo)return;
  wait(true);fail('');announce('');
  try{
   const idea=await connectorPost('/v1/playbooks/advertising',{action:'campaign_art',code:rule.id,scope:data.scope,revision:data.revision,brief});
   update({art:idea.art,headline:idea.headline,message:idea.message});
   announce('Pi prepared a new image and copy. Check each preview before saving.');
  }catch(e){fail(e instanceof Error?e.message:'Could not generate an image.')}
  finally{wait(false)}
 }
 const preview=locked&&!draft.art?<div className="cp-proof"><strong>{draft.headline}</strong>{draft.message}<small>{draft.landing}</small></div>:<CampaignImage platforms={data?.platforms||[]} draft={draft}/>;
 return <dialog ref={ref} aria-labelledby="cp-title" className="cp-plan" onCancel={e=>{e.preventDefault();exit()}}>
  <header><div><small>{demo?'Sample playbook':locked?'Approved plan':'Campaign playbook'}</small><h2 id="cp-title">{rule.name}</h2></div>
   <span><Pause size={12}/>Delivery paused</span><button onClick={exit} aria-label="Close playbook"><X size={18}/></button></header>
  <PlanSteps step={step} go={data&&!busy?go:undefined}/>
  <div className="cp-content">
   {data&&<fieldset disabled={busy||(locked&&step===2)}>
    {step===0&&<><h3>Who qualifies?</h3><p>{summary}</p>
     <div className="cp-facts">{[['Minimum fit',rule.min_fit],['Minimum intent',rule.min_intent],['Progress',rule.noul_operator+' '+Math.round(rule.noul_threshold*100)+'%'],['Matching units',data.matches??'Not evaluated']].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
     <p>{rule.lane.replaceAll('_',' ').toLowerCase()} · Verified buying group and current decision required. {data.matches===0?'You can prepare this plan before accounts arrive.':''}</p>
     <p>To change platforms, close this plan and open Destinations on the audience rule.</p></>}
    {step===1&&<div className="cp-split"><fieldset disabled={locked}>
     {!demo&&!locked&&<><label>Creative direction <small>Optional</small><input placeholder="Offer a cloud security assessment" value={brief} maxLength={500} onChange={e=>setBrief(e.target.value)}/></label>
     <button type="button" className="cp-create" disabled={!data.platforms.length||busy} onClick={generate}><Sparkles size={15}/>{busy?'Working…':'Generate with Pi'}</button>
     <small>Uses the audience rule and strategy. Replaces the image and copy in this draft.</small></>}
     {demo&&<p>Sample artwork · Switch styles or edit the copy to preview changes.</p>}
     {step===1&&error&&<p role="alert">{error}</p>}
     <Artwork art={draft.art||initialArt} update={art=>update({art})}/>
     <label>Headline <small>{draft.headline.length}/30</small><input value={draft.headline} maxLength={30} placeholder="Find your next buyer" onChange={e=>update({headline:e.target.value})}/></label>
     <label>Message <small>{draft.message.length}/300</small><textarea value={draft.message} maxLength={300} rows={4} onChange={e=>update({message:e.target.value.replace(/[\r\n]+/g,' ')})}/></label>
     <label>Landing page<input type="url" placeholder="https://…" maxLength={500} value={draft.landing} onChange={e=>update({landing:e.target.value})}/></label></fieldset>
     {preview}</div>}
    {step===2&&<>
      <h3>What counts as a conversion?</h3>
      <label className="cp-check"><input type="checkbox" disabled={!writable.length&&!draft.track} checked={draft.track} onChange={e=>update({track:e.target.checked,targets:{}})}/> Prepare a paused CRM sync</label>
      <p>Meta is read-only. No events go to Meta. {writable.length?'Only the selected Google Ads and LinkedIn actions can be mapped.':'Add Google Ads or LinkedIn to map conversions.'}</p>
      {draft.track&&<>
        <div className="cp-fields"><label>CRM source<select value={draft.source} onChange={e=>update({source:e.target.value})}><option value="">Choose a source</option>{data.sources.filter(s=>s.status==='active').map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>CRM stage<input value={draft.stage} maxLength={80} placeholder="SQL" onChange={e=>update({stage:e.target.value})}/></label>
        <label>Outcome<select value={draft.outcome} onChange={e=>update({outcome:e.target.value,targets:{}})}>{data.outcomes.map(o=><option key={o} value={o}>{o.replaceAll('_',' ')}</option>)}</select></label></div>
        {writable.map(p=><label key={p}>{names[p]} conversion action<select value={draft.targets[p]||''} onChange={e=>{const targets={...draft.targets};if(e.target.value)targets[p]=e.target.value;else delete targets[p];update({targets})}}>
         <option value="">Choose a matching action</option>{data.destinations.filter(d=>d.platform===p&&d.outcome===draft.outcome).map(d=><option value={d.id} key={d.id}>{d.name}</option>)}</select></label>)}
        {!demo&&<p>Missing an option? Save the draft, then check <a href={location.pathname+'#connections'} target="_blank" rel="noreferrer">Connections</a> and <a href={location.pathname+'#ad-delivery'} target="_blank" rel="noreferrer">Ad delivery</a>.</p>}
      </>}
    </>}
    {step===3&&<>
     <h3>{locked?'Approved for planning':'Check before approval'}</h3>
     <p>{summary} · {data.matches==null?'Audience preview unavailable in this sample':data.matches+' matching demand units'} · Fit ≥ {rule.min_fit} · Intent ≥ {rule.min_intent}</p>
     {preview}
     <p style={{overflowWrap:"anywhere"}}>Landing page · {draft.landing||"Missing"}</p>
     <h3>Conversion sync · {data.route|| (draft.track?'Planned':'Off')}</h3>
     {draft.track&&<><p>{source?.name||'Source needed'} → {draft.stage} → {draft.outcome.replaceAll('_',' ')}</p>
       {writable.map(p=><p key={p}>{names[p]} · {data.destinations.find(d=>d.id===draft.targets[p])?.name||'Action needed'}</p>)}</>}
     <p>{locked?'This version is locked.':'Approval locks the saved version.'} Campaigns remain paused. No audiences or conversions are sent.</p>
     {!locked&&missing&&<p className="cp-warn">{missing}</p>}
    </>}
   </fieldset>}
   {data?.stale&&<p className="cp-warn">The audience has changed since this version was saved. {locked?'Review a new copy.':'Save again before approval.'}</p>}
   {error&&(!data||step!==1)&&<p role="alert">{error} {!data&&<button onClick={()=>call('read')}>Retry</button>}</p>}
   {message&&<p role="status">{message}</p>}
  </div>
  <footer><small>{demo?'Sample only · Changes are temporary':busy?'Working…':dirty?'Unsaved changes':locked?'Approved · Delivery paused':data?.revision?'Draft saved':'Audience saved'}</small>
   {step>0&&<button className="dm-button" disabled={busy} onClick={()=>go(step-1)}>Back</button>}
   {!locked&&!demo&&data&&<button className="dm-button" disabled={busy||(!dirty&&!data.stale&&!!data.revision)} onClick={()=>call('save')}>Save draft</button>}
   {step<3?<button className="dm-button dm-button-primary" disabled={!data||busy} onClick={()=>go(step+1)}>Next <ArrowRight size={14}/></button>:
    locked||demo?<button className="dm-button dm-button-primary" onClick={exit}>Done</button>:
    <button className="dm-button dm-button-primary" disabled={busy||!!missing||dirty||data?.stale||!data?.revision} onClick={()=>call('approve')}><Check size={14}/>Approve paused plan</button>}
  </footer>
 </dialog>
}
