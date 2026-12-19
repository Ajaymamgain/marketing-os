import {fetchStrategiesCatalog,fetchStrategyJob,makeRequestKey} from '../components/StrategyDraftPanel';
import {useEffect,useState,useRef} from 'react';
import {ArrowUpRight,CheckCircle2,RefreshCw} from 'lucide-react';
import {connectorPost} from '../services/api';
import {SAMPLE_UNITS,nurtureExclusion} from '../demo/demoFixtures';
import './linkedin-play.css';

type Plan={routes?:{stage:string;mode:string;test:boolean}[];options:{id:string;name:string}[];name?:string;fit?:number;intent?:number;proof?:string;source?:string;page?:boolean;account?:string;copy?:string;rule?:string;targetCount:number;url?:string;rows:{domain:string;status:string;reason:string}[];blockers:string[];receipt?:{verified:boolean;step:string;creative?:string;adCampaignGroups?:string;adCampaigns?:string;sync?:string;http?:number}};
function example(id:string):Plan {
 const options=[{id:'lead_routing',name:'Lead routing • Operations webinar'},{id:'platform_consolidation',name:'Cloud platform • Content nurture'},{id:'access_governance',name:'Security • Evaluation follow-up'}];
 const item=options.find(o=>o.id===id)||options[0];
 const fit=item===options[0]?65:69,intent=item===options[1]?42:35;
 const rows=SAMPLE_UNITS.filter(u=>u.needKey===item.id).map(u=>{
   const reason=nurtureExclusion(u)||(u.fit<fit?'Fit below '+fit:u.intent<intent?'Intent below '+intent:'');
   return {domain:u.domain,status:reason?'excluded':'qualifies',reason:reason||'Fit '+u.fit+' · Intent '+u.intent+' · Verified coverage and consent'};
 });
 rows.sort((a,b)=>Number(b.status==='qualifies')-Number(a.status==='qualifies'));
 return {options,rows,routes:[{stage:'SQL',mode:'paused',test:true}],source:item.id,name:item.name,fit,intent,rule:'SQL · Sample',account:'Sample advertiser',page:true,blockers:[],targetCount:rows.filter(r=>r.status==='qualifies').length,
 copy:['Your webinar is over. Who needs a sales call, and who needs more time? Turn buying signals into the right follow-up.','Your cloud buyers are comparing options. See which accounts are ready for a technical conversation.','Security reviews involve a whole committee. See when to bring sales into the conversation.'][options.indexOf(item)]};
}
async function invoke(args:Record<string,string|undefined>){
 const r=await connectorPost('/mcp',{jsonrpc:'2.0',id:11,method:'tools/call',params:{name:'dm_linkedin_playbook',arguments:args}});
 if(r.error||r.result?.isError)throw Error();
 return JSON.parse(r.result.content[0].text);
}
export function LinkedInPlaybook({demo}:{demo:boolean}){
 const [p,set]=useState<Plan|undefined>(demo?example(''):undefined),[busy,loading]=useState(false),[error,fail]=useState(''),[filter,show]=useState('all');
 const path=demo?'/?demo=1&':'/?demo=0&';
 const [needs,setNeeds]=useState<{id:string;label:string}[]>([]),[need,choose]=useState(''),[goal,describe]=useState(''),[progress,report]=useState('');
 const [ready,enable]=useState(false),[note,notify]=useState('');
 const [saved,message]=useState('');
 const epoch=useRef(0);
 async function load(source='',confirm?:string){
  if(demo){set(example(source));choose(source);return}
  const id=++epoch.current;
  loading(true);fail('');message('');report('Checking strategy, targeting and the test advertiser…');
  try{
   const [catalog,plan]=await Promise.all([fetchStrategiesCatalog(),invoke({source:source||undefined,confirm})]);
   if(epoch.current!==id)return;
   setNeeds(catalog.needs);choose(n=>catalog.needs.some(x=>x.id===n)?n:catalog.needs[0]?.id||'');
   enable(catalog.can_generate);notify(catalog.generator_note);set(plan);
  }catch{if(epoch.current===id){set(undefined);fail('Campaign checks are unavailable. Sign in as the test workspace owner and verify LinkedIn access.')}}
  finally{if(epoch.current===id)loading(false)}
 }
 useEffect(()=>{
  if(demo){set(example(''));choose('lead_routing');loading(false);fail('')}
  else{set(undefined);void load()}
  return ()=>{++epoch.current}
 },[demo]);
 async function create(){
  if(demo||!ready||!need||!goal.trim()||busy||!p?.account)return;
  const id=++epoch.current;
  loading(true);fail('');message('');report('Pi is choosing score thresholds and checking eligibility…');
  try{
   const {job}=await invoke({need,goal:goal.trim(),request_key:makeRequestKey()});
   for(let i=0;i<100&&epoch.current===id;i++){
    await new Promise(done=>setTimeout(done,1500));
    if(epoch.current!==id)return;
    const {job:next}=await fetchStrategyJob(job.id);
    if(epoch.current!==id)return;
    if(next.draft){
     report('Verifying exact companies, Page, permissions and conversion settings…');
     let plan:Plan=await invoke({source:job.id});
     if(epoch.current!==id)return;
     if(plan.source!==job.id||plan.account!==p.account) throw Error();
     set(plan);show('all');
     if(!plan.blockers.length&&plan.proof&&!plan.receipt){
      report('Saving and verifying the non-serving campaign and paused sync…');
      plan=await invoke({source:job.id,confirm:plan.proof});
      if(epoch.current===id)set(plan);
     }
     if(epoch.current===id){
      message(plan.receipt?.verified?'LinkedIn draft verified. Conversion sync paused.':plan.receipt?'Check the partial receipt before making changes.':'Strategy saved. No ad created. '+plan.blockers.join(' '));
      describe('');
     }
     return;
    }
    if(['blocked','failed','cancelled'].includes(next.status))throw Error();
   }
   throw Error();
  }catch{if(epoch.current===id)fail('Could not verify completion. Recheck the saved strategy and receipt before retrying.')}
  finally{if(epoch.current===id)loading(false)}
 }
 const list=p?.rows.filter(r=>filter==='all'||(filter==='in')===(r.status==='qualifies'))||[];
 return <section className="lp" aria-label="LinkedIn campaign playbook">
  <header><div><small>{demo?'Sample campaign · Read only':'Test advertiser · Draft only'}</small><h2>LinkedIn single image ad</h2></div>
  {!demo&&<button className="dm-button" disabled={busy} onClick={()=>load(p?.source)}><RefreshCw size={14}/> Recheck</button>}</header>
  {error&&<p role="alert">{error} <a href="/?demo=0&provider=linkedin-ads#connections">Check connection</a></p>}
  {p&&<section className="lp-author">
    <div><small>{demo?'Preview a sample strategy':'Create strategy · LinkedIn Ads'}</small>
    <h3>{demo?'Explore targeting by buying need':'What should this campaign achieve?'}</h3>
    {!demo&&<textarea className="dm-input" aria-label="Campaign goal" maxLength={180} value={goal} disabled={busy} onChange={e=>describe(e.target.value)} placeholder="Follow up with high-fit webinar attendees showing strong intent. Skip accounts already with sales."/>}
    <p>{demo?'Sample scenarios only. No agent runs or account changes.':'Pi selects eligibility criteria and a creative template. Only approved companies qualify. No matching accounts means no ad.'}</p></div>
    <div><label>Buying need<select className="dm-input" value={need} disabled={busy} onChange={e=>{choose(e.target.value);if(demo){show('all');set(example(e.target.value))}}}>
      {demo? p.options.map(o=><option key={o.id} value={o.id}>{o.name}</option>):needs.map(n=><option key={n.id} value={n.id}>{n.label}</option>)}
    </select></label>
    {!demo&&<><p>Test account {p.account} · One draft image ad · Paused SQL sync only · No spend</p>
    <button className="dm-button dm-button-primary" disabled={busy||!ready||!need||!goal.trim()} onClick={create}>Create paused strategy</button>
    {!ready&&<p>{note||'Pi is unavailable.'}</p>}</>}</div>
  </section>}
  {busy&&<p role="status">{progress}</p>}
  {!busy&&saved&&<p className="lp-block" role="status">{saved}</p>}
  {p&&<div className="lp-layout">
    <div className="lp-steps">
      <section><small>01 · Strategy</small>
       {p.options.length?<select className="dm-input" aria-label="Campaign strategy" value={p.source} disabled={busy} onChange={e=>{show('all');void load(e.target.value)}}>{p.options.map(o=><option value={o.id} key={o.id}>{o.name}</option>)}</select>:<a href={path+'playbook_view=library#playbooks'}>Browse playbooks <ArrowUpRight size={15}/></a>}
       {p.source&&<p>Fit ≥ {p.fit} · Intent ≥ {p.intent} · Marketing lane · Verified coverage, approval and consent</p>}
      </section>
      <section><small>02 · Account targeting</small>
       <div className="lp-kpis">{[['all','Reviewed',p.rows.length],['in','Targeted',p.targetCount],['out','Excluded',p.rows.filter(r=>r.status!=='qualifies').length]].map(([id,label,n])=><button key={id} aria-pressed={filter===id} onClick={()=>show(String(id))}>{label}<b>{n}</b></button>)}</div>
       <p>Targeting uses approved employers and locations directly in the campaign. No contact upload or audience expansion.</p>
       <div className="lp-list" key={filter+(p.source||'')}>{list.map(r=><div key={r.domain}><span className={r.status==='qualifies'?'lp-in':''}>{r.status==='qualifies'?'In':'Out'}</span><div><b>{r.domain}</b><p>{r.reason}</p></div></div>)}{!list.length&&<p>No accounts in this group.</p>}</div>
      </section>
      <section><small>03 · Conversion strategy</small><h3>CRM qualification → LinkedIn</h3>
       <p>{p.rule?'Qualified lead · '+p.rule:'Create or reuse a qualified lead action with the draft.'} · 30-day click / 7-day view</p>
       {p.routes?.length?p.routes.map((r,i)=><p className="lp-in" key={i}>{r.stage.toUpperCase()} · {r.mode==='automatic'?'Automatic':r.mode==='review'?'Review only':'Paused'}{r.test?' · Test only':''}</p>):<p>No CRM route is linked yet. A verified source is required to save a paused SQL sync.</p>}
       <a href={path+'playbook_view=sync#playbooks'}>Review source, stage and delivery rules →</a>
      </section>
    </div>
    <div><article className="lp-ad">
      <header><img src="/assets/provider-logos/linkedin_ads.png" alt="LinkedIn" width="36" height="36"/><div><strong>Dual Motion</strong><p>Sponsored · Creative preview</p></div></header>
      <p>{p.copy||'See how fit, intent and buying-group coverage shape your next follow-up.'}</p>
      <img className="lp-image" src="/assets/sales-handoff.png" alt="Who needs sales? Who needs time? Use fit, intent and buying signals to choose your next move."/>
      <footer><strong>Choose your next sales handoff</strong>{p.url?<a href={p.url} rel="noreferrer" target="_blank">Learn more</a>:<span>Learn more</span>}</footer>
    </article>
    <section><small>04 · Campaign review</small><h3>{p.account}</h3>
      <p>Website visits · 7 days · $20/day · $3 CPC bid</p>
      {!!p.blockers.length&&<h3>Needs attention</h3>}
      {p.blockers.map(b=><div className="lp-block" key={b}>{b}</div>)}
      {!demo&&p.blockers.some(b=>b.includes('reconnect'))&&<p><a href="/v1/test-ads/linkedin">Authorize the test advertiser →</a></p>}
      {p.receipt&&<p>Group {p.receipt.adCampaignGroups||'—'} · Campaign {p.receipt.adCampaigns||'—'} · Sync {p.receipt.sync||'unverified'}</p>}
      {p.receipt&&<p role="status">{p.receipt.verified?'Verified draft · '+p.receipt.creative:'Review required at '+p.receipt.step+(p.receipt.http?' · HTTP '+p.receipt.http:'')}</p>}
      {demo?<p className="lp-in"><CheckCircle2 size={15}/> Sample preview only. No spend or provider writes.</p>:<button className="dm-button dm-button-primary" disabled={busy||!!p.blockers.length||!p.proof||!!p.receipt} onClick={()=>{if(window.confirm('Create one draft campaign, image ad and conversion association in this test account? No activation or event sends.'))void load(p.source,p.proof)}}>Save paused draft</button>}
    </section></div>
   </div>}
 </section>
}
