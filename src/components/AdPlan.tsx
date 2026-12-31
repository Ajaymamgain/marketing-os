import {StrategyQuality} from './StrategyQuality';
import React,{useEffect,useRef,useState} from 'react';
import {ArrowRight, Sparkles, X} from 'lucide-react';
import {fetchPlaybookAuthoringSkills,fetchStrategyJob,postStrategyAction,type AuthoringSkillRecord} from './StrategyDraftPanel';
import {DraftingSkillChoice} from './DraftingSkillChoice';
import {buildWorkspaceHref,isDemoMode} from '../demo/demoMode';
import type {CustomPlaybook} from '../types';
import './dm-audience-planner.css';

const labels:Record<string,string>={linkedin_audience:'LinkedIn',google_audience:'Google Ads',meta_audience:'Meta'};
const actions={draft:'Draft with Pi',review:'Review rule',revise:'Propose changes'};
type Mode=keyof typeof actions;
type Plan=Pick<CustomPlaybook,'name'|'lane'|'min_fit'|'min_intent'|'noul_operator'|'noul_threshold'> & {
 channels:string[];mode:Mode;qualifying:number;excluded:number;transitions:{added:number;dropped:number;retained:number};blocker_counts:{reason:string;count:number}[];
};
type Job={id:string;status:string;error?:string;ad_plan?:Plan};
export type PlanRequest={rule?:CustomPlaybook;channels?:string[];skill?:string;jobId?:string};
export function AdPlan({request,close,apply}:{request:PlanRequest;close:()=>void;apply:(plan:Plan)=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const demo=isDemoMode();
 const {rule}=request;
 const [mode,choose]=useState<Mode>(rule?'review':'draft');
 const [channels,setChannels]=useState((request.channels||[]).filter(c=>labels[c]));
 const [skill,select]=useState(request.skill||'');
 const [skills,load]=useState<AuthoringSkillRecord[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,fail]=useState('');
 const [intent,write]=useState('');
 const [sending,send]=useState(false);
 const [job,update]=useState<Job|undefined>(request.jobId?{id:request.jobId,status:'queued'}:undefined);
 const plan=job?.ad_plan;
 const sourceName=rule?.name|| (request.jobId?'Audience preview':'Plan an ad audience');
 const pending=job&&['queued','running'].includes(job.status);
 const busy=!!pending||sending;
 useEffect(()=>{
  const d=dialog.current!; d.showModal();
  const ctrl=new AbortController();
  fetchPlaybookAuthoringSkills(ctrl.signal).then(data=>load(data.skills)).catch(()=>fail('Saved skills unavailable. You can still use built-in instructions.')).finally(()=>setLoading(false));
  return ()=>{ctrl.abort();d.close()};
 },[]);
 useEffect(()=>{
  if(!pending||!job)return;
  const ctrl=new AbortController();
  let timer=0;
  const poll=async()=>{
   try{
    const data=await fetchStrategyJob(job.id,ctrl.signal);
    if(!ctrl.signal.aborted)update(data.job as Job);
   }catch(e){if(!ctrl.signal.aborted){fail((e as Error).message);update({...job,status:'interrupted'})}}
  };
  timer=window.setTimeout(poll,demo?10:1800);
  return ()=>{clearTimeout(timer);ctrl.abort()};
 },[job,pending,demo]);
 async function submit(){
  if(demo||busy)return;
  fail('');send(true);update(undefined);
  try{
   const result=await postStrategyAction<{job:Job}>({action:'ad_plan',mode,channels,source_id:rule?.id,skill_id:skill||undefined,intent:intent.trim(),request_key:crypto.randomUUID()});
   update(result.job);
  }catch(e){fail((e as Error).message)}finally{send(false)}
 }
 return <dialog ref={dialog} className="dm-audience-planner" aria-labelledby="ad-title" onCancel={close}>
  <header><Sparkles size={17}/><h2 id="ad-title">{sourceName}</h2><button aria-label="Close plan" onClick={close}><X size={18}/></button></header>
  <div className="dm-planner-content">
   {rule&&<><div className="dm-planner-modes">{(['review','revise'] as const).map(m=><button key={m} disabled={busy} aria-pressed={mode===m} onClick={()=>{choose(m);update(undefined);write('');fail('')}}>{actions[m]}</button>)}</div>
    <p>Current rule · Fit ≥ {rule.min_fit} · Intent ≥ {rule.min_intent} · Progress {rule.noul_operator} {Math.round(rule.noul_threshold*100)}%</p></>}
   {!request.jobId&&<fieldset disabled={busy}>
    <legend>Platforms to include</legend>
    <div className="dm-planner-options">{Object.entries(labels).map(([key,name])=><label key={key}><input type="checkbox" checked={channels.includes(key)} onChange={e=>{update(undefined);setChannels(e.target.checked?[...channels,key]:channels.filter(c=>c!==key))}}/>{name}</label>)}</div>
    <label>{mode==='draft'?'Who should qualify?':mode==='review'?'Review focus (optional)':'What should change?'}
     <textarea rows={2} maxLength={200} value={intent} placeholder={mode==='revise'?'Raise fit to 80. Keep intent unchanged.':mode==='review'?'Check the main reasons for exclusion.':'Reach high-fit accounts showing strong buying intent.'} onChange={e=>{update(undefined);write(e.target.value)}}/>
    </label>
    <DraftingSkillChoice id="ad-skill" skills={skills} loading={loading} busy={busy} value={skill} onChange={v=>{update(undefined);select(v)}}/>
   </fieldset>}
   {demo&&!plan&&<p>This sample is read-only. <a style={{color:'#0867b5',textDecoration:'underline'}} href={buildWorkspaceHref({hash:'playbooks',params:{ad_job:'sample-paid'}})}>View a sample proposal and its tool calls</a></p>}
   {demo&&plan&&<p>Sample proposal · No live calls or uploads.</p>}
   {busy&&<p role="status">{sending?'Submitting brief…':job?.status==='queued'?'Waiting for Pi…':'Pi is checking your audience…'} Keep this window open for verification.</p>}
   {request.jobId&&!pending&&!plan&&!error&&!job?.error&&<p role="alert">This run has no audience preview.</p>}
   {(error||job?.error)&&<p role="alert">{error||job?.error}</p>}
   {plan&&<section aria-live="polite"><small>{plan.channels.map(c=>labels[c]).join(' · ')}</small><h3>{plan.name}</h3>
    <p>Fit ≥ {plan.min_fit} · Intent ≥ {plan.min_intent} · Progress {plan.noul_operator} {Math.round(plan.noul_threshold*100)}% · {plan.lane.replaceAll('_',' ').toLowerCase()}</p>
    <strong>{plan.qualifying} matching demand units · {plan.excluded} excluded</strong>
    {plan.mode==='revise'&&<p>{plan.transitions.added} added · {plan.transitions.dropped} dropped · {plan.transitions.retained} retained</p>}
    <StrategyQuality evidence={{qualifying:plan.qualifying,excluded:plan.excluded,platforms:plan.channels,...(plan.mode==='revise'?plan.transitions:{})}}/>
    {plan.blocker_counts.map(b=><p key={b.reason}>{b.reason} ({b.count})</p>)}
    {!plan.qualifying&&!plan.excluded&&<p>No demand units yet. You can save the rule before accounts arrive.</p>}
   </section>}
   <p>Planning only. Campaigns stay paused. Meta is read-only. Audience matching and consent are checked separately before delivery.</p>
  </div>
  <footer>{job&&!pending&&<a href={buildWorkspaceHref({hash:'operations-desk',params:{desk:'board',trace_job:job.id}})}>View tool calls ↗</a>}
  {plan&&plan.mode!=='review'?<button className="dm-button dm-button-primary" onClick={()=>apply(plan)}>Review paused copy <ArrowRight size={15}/></button>:!request.jobId&&<button className="dm-button dm-button-primary" disabled={busy||demo||!channels.length||(!intent.trim()&&mode!=='review')||!!skill&&!skills.some(s=>s.id===skill&&s.status==='published')} onClick={submit}>{actions[mode]}</button>}</footer>
 </dialog>
}
