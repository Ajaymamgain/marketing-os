import {useEffect,useState} from 'react';
import {connectorPost} from '../services/api';

const endpoint='/v1/playbooks/advertising';
const sample={strategies:[{id:'demo',name:'Enterprise nurture'}],watches:[{domain:'prism.example',name:'Prism Relay'}],
  scans:[{domain:'prism.example',platform:'linkedin',status:'checked',added:3,changed:1}],batches:[],sandbox:false};
type Board = Omit<typeof sample,'batches'> & {batches:{platform:string;id:string;strategy:string;total:number;status:string}[]};
type Preview={id:string;companies:number;total:number;audiences:number;exclusions:Record<string,number>;sample:string[]};
type Batch={config:{platform?:string};sync?:{status:string;added?:number;removed?:number;conversion?:string};id:string;status:string;total:number;offset:number;counts:Record<string,number>;items:{seq:number;copy:string;status:string;targets:string[][];receipt?:{creative?:string;sync?:string;step?:string;conversion?:string}}[]};

export function AdvertisingPrograms({demo}:{demo:boolean}){
 const [board,set]=useState<Board|null>(demo?sample:null);
 const [source,choose]=useState('');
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
 const [platform,selectPlatform]=useState('linkedin');
 const google=platform==='google';
 const inputs={source,size,platform,variants:copy.split('\n').map(x=>x.trim()).filter(Boolean)};
 const stats=demo&&google?{id:"demo",total:12,companies:1,audiences:4,sample:["Explore cloud operations"],exclusions:{"Lift holdout":8}}:demo?{id:"demo",total:12,companies:94,audiences:4,sample:['See how your buying group is changing.'],exclusions:{'Lift holdout':8}}:preview;
 return <div style={{display:'grid',gap:18}}>
 {error&&<p role="alert" style={{color:'#962310'}}>{error}</p>}
 <section className="dm-card" style={{padding:24}}>
 <div role="group" aria-label="Advertising platform" style={{display:'flex',gap:8,marginBottom:18,flexWrap:'wrap'}}>
 {['linkedin','google'].map(p=><button key={p} className="dm-button" type="button" disabled={busy} aria-pressed={platform===p} onClick={()=>{selectPlatform(p);show(undefined);edit('');open(undefined)}}>{platform===p?'✓ ':''}{p==='google'?'Google Ads':'LinkedIn'}</button>)}
 </div>
 <h2>{google?'Google Search drafts':'LinkedIn image drafts'}</h2>
 <p>{google?'One paused ad per approved Customer Match list, exact keyword and headline.':'One draft per audience and message. Each audience stays within one location.'} Up to 10,000 drafts per batch.</p>
 <fieldset disabled={busy||demo} style={{display:'flex',gap:16,flexWrap:'wrap',margin:'18px 0',alignItems:'end'}}>
 <label>Strategy<select className="dm-input" value={source} onChange={e=>{choose(e.target.value);show(undefined)}}><option value="">Select a strategy</option>{board?.strategies.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
 {!google&&<label>Companies per audience<input className="dm-input" type="number" min={1} max={100} value={size} onChange={e=>{group(+e.target.value);show(undefined)}}/></label>}
 <label style={{flex:'1 1 260px'}}>{google?'Headlines (30 characters)':'Messages'} · one per line<textarea className="dm-input" rows={2} style={{height:'auto'}} placeholder="Use strategy copy" value={copy} onChange={e=>{edit(e.target.value);show(undefined)}}/></label>
 <button className="dm-button" disabled={!source} onClick={()=>call('preview',inputs)}>Check audience</button>
 </fieldset>
 {board&&!board.strategies.length&&<p>Publish a strategy in the library first. Only approved targeting mappings qualify.</p>}
 {stats&&<div style={{padding:16,background:'#eef6ff',color:'#183550',borderRadius:10}}>
 <strong>{stats.total.toLocaleString()} drafts · {stats.companies} {google?'lists':'companies'} · {stats.audiences} {google?'keyword pairs':'audiences'}</strong>
 <p>Qualified lead conversion sync · Paused</p>
 {Object.entries(stats.exclusions).map(([label,n])=><p key={label}>{label} · {n}</p>)}
 {stats.sample.map(x=><p key={x}>{x}</p>)}
 {!demo&&<button className="dm-button" disabled={busy} onClick={()=>call('stage',{...inputs,proof:stats.id})}>Save paused batch</button>}</div>}
 {board?.batches.filter(b=>(b.platform||"linkedin")===platform).map(b=><button key={b.id} className="dm-button" disabled={busy} style={{margin:'10px 8px 0 0'}} onClick={()=>call('detail',{id:b.id})}>{b.id.slice(0,8)} · {b.total} drafts · {b.status}</button>)}
 {batch&&<div><h3>Batch {batch.id.slice(0,8)}</h3>
 <p>{Object.entries(batch.counts).map(([k,v])=>v+' '+k).join(' · ')}</p>
 <p>Hourly audience check · {batch.sync?.status??'pending'} · {batch.sync?.added??'—'} added · {batch.sync?.removed??'—'} removed · Conversion route {batch.sync?.conversion??'not verified'}</p>
 <button className="dm-button" disabled={busy} onClick={()=>call('sync',{id:batch.id})}>Check audience and conversion route</button>
 <fieldset disabled={busy} style={{display:'flex',gap:10,flexWrap:'wrap'}}>
 {['Previous','Refresh','Next'].map((label,i)=>{const offset=batch.offset+(i-1)*25;return <button className="dm-button" key={label} disabled={offset<0||offset>=batch.total} onClick={()=>call('detail',{id:batch.id,offset})}>{label}</button>})}
 {batch.status==='paused'&&<button className="dm-button" onClick={()=>call('cancel',{id:batch.id})}>Cancel pending drafts</button>}
 {board?.sandbox&&batch.status==='paused'&&<><button className="dm-button" onClick={()=>call('authorize',{id:batch.id})}>Authorize test batch</button><button className="dm-button" onClick={()=>call('dispatch',{id:batch.id})}>Create test drafts only</button></>}
 </fieldset>
 {batch.items.map(i=><details key={i.seq} style={{padding:'12px 0',borderBottom:'1px solid #ddd'}}><summary>#{i.seq} · {i.status} · {i.copy}</summary>
 <p>{batch.config.platform==='google'?'Customer Match list':'Employer IDs'} {i.targets.map(t=>t[0]).join(', ')} · {batch.config.platform==='google'?'Exact keyword':'Location'} {i.targets[0][1]}</p>
 <p>{i.receipt?.creative||i.receipt?.step||'No provider receipt'} · Conversion {i.receipt?.conversion||'pending'} · Sync {i.receipt?.sync||'not verified'}</p></details>)}</div>}
 </section>
 <section className="dm-card" style={{padding:24}}><h2>Competitor monitoring</h2>
 <p>Daily public library checks for watched brands. Name matches need review. These counts do not measure performance.</p>
 {!demo&&<button className="dm-button" disabled={busy} onClick={()=>call('status')}>Refresh status</button>}
 <label style={{display:'block',margin:'14px 0'}}>Meta country code<input className="dm-input" style={{width:80,marginLeft:10}} disabled={demo} value={country} maxLength={2} onChange={e=>region(e.target.value.toUpperCase())}/></label>
 {board&&!board.watches.length&&<p>Add a company in Reports → Competitor ads to start.</p>}
 {board?.watches.map(w=><div key={w.domain} style={{display:'flex',flexWrap:'wrap',alignItems:'center',gap:16,padding:'14px 0',borderTop:'1px solid #ddd'}}><strong style={{flex:'1 1 200px'}}>{w.name}</strong>
 {['linkedin','meta'].map(platform=>{
 const scan=board.scans.find(s=>s.domain===w.domain&&s.platform===platform);
 return <div key={platform}><button className="dm-button" disabled={demo||busy} onClick={()=>call('monitor',{domain:w.domain,platform,country,enabled:!scan})}>{scan?'Stop':'Start'} {platform==='linkedin'?'LinkedIn':'Meta'}</button>
 {scan&&<p>{scan.status.replaceAll('_',' ')} · {scan.added??'—'} new · {scan.changed??'—'} changed</p>}</div>})}</div>)}
 </section></div>
}
