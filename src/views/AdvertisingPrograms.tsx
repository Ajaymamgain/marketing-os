import {useEffect,useState} from 'react';
import './playbook-builder.css';
import {connectorPost} from '../services/api';

const endpoint='/v1/playbooks/advertising';
const sample={strategies:[{id:'demo',name:'Enterprise nurture'}],watches:[{domain:'prism.example',name:'Prism Relay'}],
  scans:[{domain:'prism.example',platform:'linkedin',status:'checked',added:3,changed:1}],batches:[],sandbox:false};
type Board = Omit<typeof sample,'batches'> & {batches:{platform:string;id:string;strategy:string;total:number;status:string}[]};
type Preview={id:string;companies:number;total:number;audiences:number;exclusions:Record<string,number>;sample:string[]};
type Batch={config:{platform?:string};sync?:{status:string;added?:number;removed?:number;conversion?:string};id:string;status:string;total:number;offset:number;counts:Record<string,number>;items:{seq:number;copy:string;status:string;targets:string[][];receipt?:{creative?:string;sync?:string;step?:string;conversion?:string}}[]};

export function AdvertisingPrograms({demo,platform='google',mode='drafts',preferred='',create}:{demo:boolean;platform?:string;mode?:'monitor'|'drafts'|'history';preferred?:string;create?:()=>void}){
 const [board,set]=useState<Board|null>(demo?sample:null);
 const [source,choose]=useState(preferred);
 const [size,group]=useState(25);
 const [copy,edit]=useState('');
 const [country,region]=useState('US');
 const [preview,show]=useState<Preview>();
 const [batch,open]=useState<Batch>();
 const [error,warn]=useState('');
 const [busy,wait]=useState(false);
 async function call(action:string,fields:Record<string,unknown>={}){
   if(demo||busy)return;
   wait(true);warn('');
   try{
     const data=await connectorPost(endpoint,{action,...fields});
     if(action==='authorize'){window.location.assign(data.url);return}
     if(action==='preview'){show(data);open(undefined)}
     if(['detail','stage','cancel'].includes(action)){open(data);show(undefined)}
     if(action==='dispatch'||action==='sync')open(await connectorPost(endpoint,{action:'detail',id:fields.id}));
     set(action==='status'?data:await connectorPost(endpoint,{action:'status'}));
   }catch(e){warn(e instanceof Error?e.message:'Could not load this playbook.')}
   finally{wait(false)}
 }
 useEffect(()=>{void call('status')},[demo]);

 const google=platform==='google';
 const inputs={source,size,platform,variants:copy.split('\n').map(x=>x.trim()).filter(Boolean)};
 const stats=preview;
 const items=board?.batches.filter(b=>mode==='history'||b.platform===platform)||[];
 const selected=board?.strategies.find(s=>s.id===source);
 if(mode==='monitor')return <details className="pb-monitor"><summary>Monitor LinkedIn and Meta ads</summary>
 {error&&<p role="alert">{error}</p>}

 <p>Daily public library checks for watched brands. Name matches need review. These counts do not measure performance.</p>
 {!demo&&<button className="dm-button" disabled={busy} onClick={()=>call('status')}>Refresh status</button>}
 <label style={{display:'block',margin:'14px 0'}}>Meta country code<input className="dm-input" style={{width:80,marginLeft:10}} disabled={demo} value={country} maxLength={2} onChange={e=>region(e.target.value.toUpperCase())}/></label>
 {board&&!board.watches.length&&<p>Add a company in Reports → Competitor ads to start.</p>}
 {board?.watches.map(w=><div key={w.domain} style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:16,padding:'14px 0',borderTop:'1px solid #ddd'}}><strong style={{flex:'1 1 200px'}}>{w.name}</strong>
 {['linkedin','meta'].map(platform=>{
 const scan=board.scans.find(s=>s.domain===w.domain&&s.platform===platform);
 return <div key={platform}><button className="dm-button" disabled={demo||busy} onClick={()=>call('monitor',{domain:w.domain,platform,country,enabled:!scan})}>{scan?'Stop':'Start'} {platform==='linkedin'?'LinkedIn':'Meta'}</button>
 {scan&&<p>{scan.status.replaceAll('_',' ')} · {scan.added??'—'} new · {scan.changed??'—'} changed</p>}</div>})}</div>)}
</details>;
 if(mode==="history"&&!items.length&&!error)return null;
 return <section className="pb-build">
 {error&&<p role="alert">{error}</p>}
 {mode==="drafts"?<>
 <header><img alt="" src={'/assets/provider-logos/'+platform+'_ads.png'}/><h2>{google?'Google Search':'LinkedIn image ads'}</h2></header>
 <p>{google?'Pair each approved Customer Match list and keyword with a headline.':'Group companies by location and create one draft per message and group.'} Drafts stay in Dual Motion. Nothing is published.</p>
 {board&&!board.strategies.length?<div className="pb-resolve">Start with a marketing audience rule. <button onClick={create}>Create audience</button></div>:
 <fieldset className="pb-fields" disabled={busy||!board}>
 <label>Audience rule<select className="dm-input" value={selected?.id||''} onChange={e=>{choose(e.target.value);show(undefined);open(undefined)}}><option value="">Select an audience</option>{board?.strategies.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
 {!google&&<label>Companies per group<input className="dm-input" type="number" min={1} max={100} value={size} onChange={e=>{group(+e.target.value);show(undefined);open(undefined);warn("")}}/></label>}
 <label>{google?'Headlines · 30 characters each':'Messages'} · one per line<textarea className="dm-input" rows={3} style={{height:'auto'}} placeholder={google?'Explore cloud operations':'See how your buying group is changing.'} value={copy} onChange={e=>{edit(e.target.value);show(undefined);open(undefined);warn("")}}/></label>
 <button className="dm-button dm-button-primary" disabled={!selected||(!google&&(size<1||size>100||!Number.isInteger(size)))} onClick={()=>{
 if(!demo){void call('preview',inputs);return}
 const messages=inputs.variants.length?inputs.variants:[google?'Explore cloud operations':'See how your buying group is changing.'];
 if(messages.some(v=>v.length>(google?30:300))||messages.length>100||new Set(messages.map(v=>v.toLowerCase())).size!==messages.length){warn('Use up to 100 distinct messages within the character limit.');return}
 warn('');const audiences=google?4:Math.ceil(94/size);
 show({id:'sample',total:audiences*messages.length,companies:google?1:94,audiences,sample:messages.slice(0,3),exclusions:{'Lift holdout':8}})
 }}>{demo?'Preview sample':'Check eligibility'}</button>
 </fieldset>}
 {stats&&<div style={{padding:16,background:'#eef6ff',color:'#183550',borderRadius:10}}>
 <strong>{stats.total.toLocaleString()} {stats.total===1?'draft':'drafts'} · {stats.companies} {stats.companies===1?(google?'list':'company'):(google?'lists':'companies')} · {stats.audiences} {stats.audiences===1?(google?'keyword pair':'audience'):(google?'keyword pairs':'audiences')}</strong>
 <p>Review only · Conversion tracking is configured separately</p>
 {Object.entries(stats.exclusions).map(([label,n])=><p key={label}>{label} · {n}</p>)}
 {stats.sample.map(x=><p key={x}>{x}</p>)}
 {!demo&&<button className="dm-button" disabled={busy} onClick={()=>call('stage',{...inputs,proof:stats.id})}>Save paused drafts</button>}</div>}
</>:<h2>Campaign draft history</h2>}
 {items.map(b=><button key={b.id} className="pb-history-row" disabled={busy} onClick={()=>call('detail',{id:b.id})}><strong>{b.platform==='google'?'Google Ads':'LinkedIn'} · {board?.strategies.find(s=>s.id===b.strategy)?.name||'Saved campaign'}</strong><span>{b.total} drafts · {b.status} · {b.id.slice(0,8)} →</span></button>)}
 {batch&&<div><h3>Campaign {batch.id.slice(0,8)}</h3>
 <p>{Object.entries(batch.counts).map(([k,v])=>v+' '+k).join(' · ')}</p>
 <p>Audience changes since preview · {batch.sync?.status??'pending'} · {batch.sync?.added??'—'} newly eligible · {batch.sync?.removed??'—'} no longer eligible · Conversion route {batch.sync?.conversion??'not verified'}</p>
 <button className="dm-button" disabled={busy} onClick={()=>call('sync',{id:batch.id})}>Check audience and conversion route</button>
 <fieldset disabled={busy} style={{display:'flex',gap:10,flexWrap:'wrap'}}>
 {['Previous','Refresh','Next'].map((label,i)=>{const offset=batch.offset+(i-1)*25;return <button className="dm-button" key={label} disabled={offset<0||offset>=batch.total} onClick={()=>call('detail',{id:batch.id,offset})}>{label}</button>})}
 {batch.status==='paused'&&<button className="dm-button" onClick={()=>call('cancel',{id:batch.id})}>Cancel pending drafts</button>}
 {board?.sandbox&&board.batches.some(b=>b.id===batch.id&&b.strategy&&!b.strategy.startsWith('library:'))&&batch.status==='paused'&&<><button className="dm-button" onClick={()=>call('authorize',{id:batch.id})}>Authorize test batch</button><button className="dm-button" onClick={()=>call('dispatch',{id:batch.id})}>Create test drafts only</button></>}
 </fieldset>
 {batch.items.map(i=><details key={i.seq} style={{padding:'12px 0',borderBottom:'1px solid #ddd'}}><summary>#{i.seq} · {i.status} · {i.copy}</summary>
 <p>{batch.config.platform==='google'?'Customer Match list':'Employer IDs'} {i.targets.map(t=>t[0]).join(', ')} · {batch.config.platform==='google'?'Exact keyword':'Location'} {i.targets[0][1]}</p>
 <p>{i.receipt?.creative||i.receipt?.step||'No provider receipt'} · Conversion {i.receipt?.conversion||'pending'} · Sync {i.receipt?.sync||'not verified'}</p></details>)}</div>}
 </section>
}
