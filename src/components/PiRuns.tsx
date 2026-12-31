import {StrategyQuality,PiBenchmark} from './StrategyQuality';
import React,{useEffect,useState} from 'react';
import {ChevronRight,RefreshCw,Search,AlertCircle,CheckCircle2,Clock3,Workflow} from 'lucide-react';
import {buildWorkspaceHref,isDemoMode} from '../demo/demoMode';
import {workspaceFetch} from '../demo/demoFetch';
import './pi-runs.css';

type Values=Record<string,string|number|boolean|number[]>;
type Step={tool:string;actor?:string;created_at:string;completed_at?:string;sequence:number;status:string;failure?:string;inputs?:Values;outputs?:Values;mcp_tool?:string};
type Run={platforms?:string[];id:string;workflow:string;source?:string;playbook?:string;template?:string;mode?:string;status:string;skill?:string;skill_id?:string;revision?:number;allowed?:string[];usage?:Values;created_at:string;updated_at:string;steps:Step[];failure?:string};
const label=(s:string)=>s.replace(/[-_]/g,' ');
const failed=(s:string)=>['blocked','failed','interrupted'].includes(s);
const tasks:Record<string,string>={
 dm_operation_context:'Read the playbook and workspace rules',dm_strategy_preview:'Check audience eligibility',
 dm_operation_submit:'Record findings for review',dm_connector_inspect:'Check the connection',
 dm_analyze_data:'Check data quality',dm_research_company:'Research the company',dm_research_people:'Check buying roles',
 dm_extract_sources:'Check source evidence',dm_configuration_preview:'Preview scoring changes',dm_mcp_read:'Read from a connected service'
};
const task=(s:Step)=>tasks[s.tool]||label(s.tool.replace(/^dm_/,''));
function outcome(run:Run){
 const problem=run.steps.find(s=>failed(s.status));
 if(failed(run.status))return problem?task(problem)+' · '+(problem.failure||run.failure||'Check the failed step.'):(run.failure||'Review the last recorded step.');
 if(run.status==='cancelled')return 'Cancelled. Earlier steps remain available for review.';
 if(run.status==='running'||run.status==='queued')return run.status==='queued'?'Waiting for Pi to start.':'Pi is working. This view updates automatically.';
 const proof=[...run.steps].reverse().find(s=>s.status==='completed'&&s.tool==='dm_strategy_preview')?.outputs;
 if(proof&&typeof proof.qualifying==='number'&&typeof proof.excluded==='number'){
  const changes=run.mode==='revise'&&proof.added!=null&&proof.dropped!=null?' '+proof.added+' added, '+proof.dropped+' dropped.':'';
  return (proof.qualifying+proof.excluded===0?'No demand units yet. You can still plan your audience.':proof.qualifying+' matched · '+proof.excluded+' excluded.'+changes)+' No delivery started.';
 }
 return run.status==='awaiting_review'?'Pi has prepared findings. Review them before taking action.':run.status==='succeeded'?'Pi finished the investigation. Check the results below.':'Review the recorded activity below.';
}
function Icon({status}:{status:string}){
 const Shape=failed(status)?AlertCircle:['completed','succeeded'].includes(status)?CheckCircle2:Clock3;
 return <Shape size={15} color={failed(status)?'#bb392b':Shape===Clock3?'#775317':'#138559'} aria-hidden/>;
}
function ValuesView({title,data}:{title:string;data?:Values}){
 return <div className="pr-data"><h4>{title}</h4>{data&&Object.keys(data).length?<dl>{Object.entries(data).map(([k,v])=><div key={k}><dt>{label(k)}</dt><dd>{Array.isArray(v)?v.join(', ')||'None':String(v)}</dd></div>)}</dl>:<p>No recorded {title.toLowerCase()}.</p>}</div>
}
function duration(ms:number){return ms>=1000?(ms/1000).toFixed(2)+' s':ms+' ms'}
function Inspector({run,open}:{run:Run;open?:()=>void}){
 const [selected,select]=useState<number>();
 const [notice,notify]=useState('');
 useEffect(()=>{if(notice==='Run link copied'){
   const id=window.setTimeout(()=>notify(''),2400);
   return ()=>clearTimeout(id)
 }},[notice]);
 async function copy(){
   const url=new URL(location.pathname,location.origin);
   url.hash='operations-desk';
   url.searchParams.set('desk','board');
   url.searchParams.set('trace_job',run.id);
   if(isDemoMode())url.searchParams.set('demo','1');
   try{await navigator.clipboard.writeText(url.href);notify('Run link copied')}
   catch{notify(url.href)}
 }
 const step=run.steps.find(t=>t.sequence===selected)??run.steps.find(t=>failed(t.status))??run.steps.find(t=>t.tool==='dm_strategy_preview')??run.steps.at(-1);
 const zero=Date.parse(run.created_at);
 const end=Math.max(Date.parse(run.updated_at),...run.steps.map(t=>Date.parse(t.completed_at||t.created_at)));
 const range=Math.max(1,end-zero);
 return <article className="pr-inspector">
 <header><div><small>{new Date(zero).toLocaleString()}</small><h3>{run.playbook||label(run.workflow)}</h3></div>
 <div className="pr-controls"><button onClick={copy}>Copy run link</button>{open&&<button onClick={open}>Open case <ChevronRight size={14}/></button>}</div></header>
 {notice&&<p role="status">{notice}</p>}
 <div className="pr-status"><Icon status={run.status}/>{label(run.status)} · {run.mode||label(run.workflow)} · {run.steps.length} steps</div>
 <div className="pr-result" role="status">{outcome(run)}</div>
 {(()=>{const evidence=[...run.steps].reverse().find(s=>s.status==='completed'&&s.tool==='dm_strategy_preview')?.outputs;
 return evidence?<StrategyQuality evidence={{qualifying:evidence.qualifying,excluded:evidence.excluded,platforms:run.platforms,...(run.mode==='revise'?{added:evidence.added,dropped:evidence.dropped,retained:evidence.retained}:{})}}/>:null})()}
 {run.platforms&&<div className="pr-status">{run.platforms.join(' · ')} · Planning only {run.status==='awaiting_review'&&<a className="pr-reuse" href={buildWorkspaceHref({hash:'playbooks',params:{ad_job:run.id}})}>Open preview ↗</a>}</div>}
 {run.skill_id && run.workflow==='playbook-authoring' && <a className="pr-reuse" href={location.pathname+'?'+new URLSearchParams({...(isDemoMode()?{demo:'1'}:{}),[run.platforms?'ad_skill':'draft_skill']:run.skill_id})+'#playbooks'}>Use this skill in a new draft <ChevronRight size={13}/></a>}

 <details><summary>Run details · {run.skill||'Not recorded'} {run.revision!=null?' · v'+run.revision:''}</summary>
 <p>Run {run.id} · {run.usage?.model_calls??'—'} model calls · {run.usage?.total_tokens??'—'} tokens</p>
 <p>Allowed tools for this run</p>{run.allowed?.length?run.allowed.map(t=><code key={t}>{t}</code>):'No tool list recorded.'}</details>
 <div className="pr-heading"><strong>What Pi did</strong><span>{end>zero?'Recorded window · '+duration(end-zero):'Timing unavailable'}</span></div>
 {run.steps.map(t=>{
 const start=Date.parse(t.created_at);
 const elapsed=t.completed_at?Date.parse(t.completed_at)-start:null;
 return <button className="pr-step" key={t.sequence} aria-pressed={step===t} onClick={()=>select(t.sequence)}>
 <Icon status={t.status}/><span>{t.sequence}. {task(t)}<small>{label(t.status)}{t.mcp_tool&&' · '+t.mcp_tool}</small></span>
 <i>{elapsed!==null&&elapsed>=0&&<b style={{marginLeft:100*(start-zero)/range+'%',width:100*elapsed/range+'%',background:failed(t.status)?'#de6c55':'#36a8de'}}/>}</i>
 <small>{elapsed!==null&&elapsed>=0?duration(elapsed):'—'}</small></button>
 })}
 {!step?<p>No tool calls recorded. This run may have stopped before the first call.</p>:<div className="pr-detail" key={step.sequence}>
 <div className="pr-heading"><strong>{task(step)}</strong><span>Step {step.sequence}</span></div>
 {step.failure&&step.failure!==run.failure&&<p role="alert">{step.failure}</p>}
 {step.status==='interrupted'&&<p role="alert">The run ended before this tool returned a receipt.</p>}
 {step.mcp_tool&&<p>Connected MCP tool · {step.mcp_tool}</p>}
 <details><summary>{step.mcp_tool?'MCP call':'Tool call'} · {step.tool}</summary>
 <p>Called by {step.actor||'Pi'}</p>
 <div className="pr-pair"><ValuesView title="Inputs" data={step.inputs}/><ValuesView title="Outputs" data={step.outputs}/></div>
 <p>Only selected fields are shown. Raw prompts, credentials and customer records are omitted.</p></details>
 </div>}
 </article>
}
export function PiRuns({names,open,caseIds,pinned}:{names:Record<string,string>;open:(id:string)=>void;caseIds:string[];pinned?:string|null}){
 const link=new URL(location.pathname,location.origin);
 link.hash='playbooks';
 if(isDemoMode())link.searchParams.set('demo','1');
 const [runs,set]=useState<Run[]>([]);
 const [error,fail]=useState('');
 const [updated,stamp]=useState("");
 const [loading,wait]=useState(true);
 const [tick,refresh]=useState(0);
 const [filter,filterBy]=useState('all');
 const [workflow,choose]=useState('');
 const [query,search]=useState('');
 const [skill,filterSkill]=useState(()=>new URLSearchParams(location.search).get('trace_skill')||'');
 const scoped=runs.find(run=>run.skill_id===skill);
 const [source,setSource]=useState(()=>new URLSearchParams(location.search).get('trace_source')||'');
 const [requested,setRequested]=useState(pinned||new URLSearchParams(location.search).get('trace_job'));
 const [id,pick]=useState(requested||'');
 const [template,limit]=useState(()=>new URLSearchParams(location.search).get('trace_template')||'');
 useEffect(()=>{
   let current=true,timer:number;
   const abort=new AbortController();
   async function load(){
    try{
      const response=await workspaceFetch('/v1/operations/traces',{credentials:'include',signal:abort.signal});
      if(!response.ok)throw new Error(response.status===403?'Workspace owner access is required.':'Run history unavailable. Retry in a moment.');
      const data=await response.json();
      if(!Array.isArray(data.runs))throw new Error('Run history unavailable.');
      if(current){set(data.runs);stamp(new Date().toLocaleTimeString());fail('')}
    }catch(e){if(current){set([]);fail(e instanceof Error?e.message:'Run history unavailable.')}}
    finally{if(current){wait(false);timer=window.setTimeout(load,document.hidden?30000:8000)}}
   }
   void load();
   return ()=>{current=false;abort.abort();clearTimeout(timer)}
 },[tick]);
 const visible=runs.filter(r=>(!skill||r.skill_id===skill)&&(!source||r.source===source)&&(!template||r.template===template)&&(!workflow||r.workflow===workflow)&&
    (filter==='all'||(filter==='issues'?(failed(r.status)||r.steps.some(t=>failed(t.status))):r.status===filter))&&
    [r.platforms?.join(" "),r.playbook,r.steps.map(task).join(" "),r.skill,r.id,names[r.workflow],...r.steps.flatMap(s=>[s.tool,s.mcp_tool,s.inputs?.mcp_tool])].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 function selectRun(value:string){
   const url=new URL(location.href);
   if(value)url.searchParams.set('trace_job',value);
   else url.searchParams.delete('trace_job');
   history.replaceState(history.state,'',url);
   pick(value);setRequested(value);
 }
 function reset(){
   search('');filterBy('all');choose('');limit('');setSource('');filterSkill('');
   const url=new URL(location.href);
   for(const key of ['trace_skill','trace_template','trace_source'])url.searchParams.delete(key);
   history.replaceState(history.state,'',url);
   selectRun('');
 }
 const missing=!!requested&&!runs.some(r=>r.id===requested);
 const selected=visible.find(r=>r.id===id)||(missing?undefined:visible[0]);
 useEffect(()=>{
   if(!selected||selected.id===id||loading||error)return;
   selectRun(selected.id);
 },[selected?.id,id,loading,error]);
 return <section className="pr" aria-label="Pi runs">
 <PiBenchmark/>
 <div className="pr-tools">
 <label><Search size={15}/><input placeholder="Find a playbook, skill or step" aria-label="Search runs" type="search" value={query} onChange={e=>search(e.target.value)}/></label>
 <select aria-label="Workflow" value={workflow} onChange={e=>choose(e.target.value)}><option value="">All workflows</option>{Object.entries(names).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select>
 <select aria-label="Run status" value={filter} onChange={e=>filterBy(e.target.value)}><option value="all">All statuses</option><option value="issues">Errors & blocks</option><option value="running">Running</option><option value="awaiting_review">Awaiting review</option><option value="succeeded">Succeeded</option></select>
 {skill&&<button aria-label="Clear skill filter" onClick={()=>{filterSkill('');const url=new URL(location.href);url.searchParams.delete('trace_skill');history.replaceState(history.state,'',url)}}>{scoped?.skill||'Selected skill'}{scoped?.revision!=null?' · v'+scoped.revision:''} ×</button>}
 {source&&<button onClick={()=>{setSource('');const url=new URL(location.href);url.searchParams.delete('trace_source');history.replaceState(history.state,'',url)}}>Selected rule ×</button>}
 {template&&<button onClick={()=>{limit('');const url=new URL(location.href);url.searchParams.delete('trace_template');history.replaceState(history.state,'',url)}}>{label(template)} ×</button>}
 {(query||filter!=='all'||workflow||skill||source||template)&&<button onClick={reset}>Clear filters</button>}
 {updated&&!error&&<small>Updated {updated}</small>}
 <button aria-label="Refresh traces" disabled={loading} onClick={()=>{wait(true);refresh(t=>t+1)}}><RefreshCw size={15}/></button>
 </div>
 {error||loading?<p role="status">{error||'Loading run history…'} {error&&<button className="dm-button" onClick={()=>{wait(true);refresh(t=>t+1)}}>Retry run history</button>}</p>:<>

 <div className="pr-split">
 <div className="pr-list" aria-label="Run list" role="group" onKeyDown={e=>{
   if(e.ctrlKey||e.metaKey||e.altKey)return;
   const list=Array.from(e.currentTarget.querySelectorAll('button'));
   const i=list.indexOf(e.target as HTMLButtonElement);
   if(i<0)return;
   const n=({ArrowDown:i+1,ArrowUp:i-1,Home:0,End:list.length-1} as Record<string,number>)[e.key];
   if(n!==undefined){e.preventDefault();if(list[n]){list[n].focus();selectRun(visible[n].id)}}
 }}><div className="pr-heading"><strong>Pi runs · {visible.length}</strong><span>Latest 50</span></div>
 {visible.map(r=><button key={r.id} aria-pressed={r===selected} onClick={()=>selectRun(r.id)}>
 <Icon status={r.status}/><span><strong>{r.playbook||names[r.workflow]||label(r.workflow)}</strong>
 {r.platforms&&<small>{r.platforms.join(' · ')} · {r.mode}</small>}
 {r.skill_id && <small>{r.skill} · v{r.revision}</small>}
 <small>{label(r.status)} · {r.steps.length} steps</small><small>{new Date(r.created_at).toLocaleString()}</small></span><ChevronRight size={14}/></button>)}
 {!visible.length&&<p>No matching runs.</p>}</div>
 {selected?<Inspector key={selected.id} run={selected} open={caseIds.includes(selected.id)?()=>open(selected.id):undefined}/>:missing?<div className="pr-blank" role="status"><h3>Run unavailable</h3><p>This run is outside the latest 50 or unavailable to this workspace.</p><button onClick={reset} className="dm-button">Show recent runs</button></div>:<div className="pr-blank"><Workflow size={26}/><h3>{skill&&!scoped?'No recent runs for this skill':runs.length?'No matching activity':'No recorded runs yet'}</h3><p>{skill&&!scoped?'This skill does not appear in the latest 50 runs. Use it in a draft or clear the skill filter.':runs.length?'Change the filters or clear the search.':'Start a case or draft a strategy in Playbooks. Recorded steps will appear here.'}</p><a href={link.href} className="dm-button">Open Playbooks</a></div>}
 </div></>}
 </section>
}
