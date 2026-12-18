import {useState} from 'react';
import {previewTestAds, checkLinkedInCampaigns, type AdMetric, type ConversionWorkspace} from '../services/api';
import './ad-metrics.css';

type Props = {workspace?:ConversionWorkspace|null};
const samples = ['Atlas Cloud','Copperleaf Labs','Harbor Systems'];
const campaigns = ['Pipeline follow-up','Enterprise demo requests','Operations webinar','Product comparison'];
const fmt=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:2});
const rates=(s:number,i:number,c:number)=>[fmt(s),fmt(i),fmt(c),i?fmt(c*100/i)+'%':'—',c?fmt(s/c):'—',i?fmt(1000*s/i):'—'];
const labels=['Spend','Impressions','Clicks','CTR','CPC','CPM'];

export function CampaignEvents({workspace}:Props){
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const events=workspace?.campaign_events || [];
 if(!events.length)return null;
 const last=events[0];
 const verify=async()=>{
   setBusy(true);setMessage('');
   try{
     const live=await checkLinkedInCampaigns();
     setMessage(last.objects.length===4 && last.objects.every(item=>live.some(x=>x.id===item.id && x.state==='DRAFT'))
       ? 'LinkedIn confirmed all four drafts at '+new Date().toLocaleTimeString()
       : 'The current records differ from the saved receipt. Review LinkedIn before taking action.');
   }catch{setMessage('Could not verify LinkedIn. Check the connection.');}
   finally{setBusy(false);}
 };
 return <section className="cv-pane dm-ad-log">
  <div className="dm-ad-head"><div><h2>Campaign activity</h2><p className="cv-caption">{last.platform==='linkedin'?'LinkedIn':'Google Ads'} · Test account ending {last.account} · {new Date(last.at).toLocaleString()}</p></div>
  {last.platform==='linkedin' && last.verified && <button className="dm-button" onClick={verify} disabled={busy}>{busy?'Checking…':'Check LinkedIn'}</button>}</div>
  <h3>{last.name} · {last.state}</h3>
  <div className="dm-ad-grid">{last.objects.map(x=><div key={x.id}><small>{x.label}</small><strong>{x.id}</strong></div>)}</div>
  {message&&<p role="status">{message}</p>}
  <details><summary>Event history ({events.length})</summary>{events.map(e=><p key={e.id}>{new Date(e.at).toLocaleString()} · {e.platform} · {e.state} {e.http?' · HTTP '+e.http:''} · {e.objects.length} receipts</p>)}</details>
 </section>
}

function AdPreview({platform}:{platform:string}){
 const [ads,setAds]=useState<Awaited<ReturnType<typeof previewTestAds>>>([]);
 const [status,setStatus]=useState('');
 async function preview(){
   setStatus('Loading…');
   try{setAds(await previewTestAds(platform));setStatus('')}
   catch{setStatus('Preview unavailable. Check workspace owner access.')}
 }
 return <div>
  {ads.length?<><button className="dm-button" onClick={()=>setAds([])}>Close preview</button>
   <p className="cv-caption">MCP · Sample creative only. Nothing will be sent to the ad platform.</p>
   <div className="dm-ad-grid">{ads.map(ad=><div key={ad.headline}><b>{ad.headline}</b><p>{ad.description}</p></div>)}</div></>
   :<button className="dm-button" disabled={status==='Loading…'} onClick={preview}>Preview sample ads</button>}
  {status&&<p role="status">{status}</p>}
 </div>
}

export function AdMetrics({workspace}:Props){
 const [account,setAccount]=useState('');
 const [platform,setPlatform]=useState('linkedin');
 const [month,setMonth]=useState('');
 const [query,setQuery]=useState('');
 const all:AdMetric[]=account?campaigns.map((campaign,i)=>{
   const k=(samples.indexOf(account)+1)*(platform==='linkedin'?7:13)*(i+1);
   return {platform,campaign,month:'Sample',start:'',end:'',rows:1,missing:0,spend:k*23+i*63,impressions:k*1821,clicks:k*(9+i*2)};
 }):(workspace?.ad_metrics || []).filter(r=>r.platform===platform);
 const months=[...new Set(all.map(r=>r.month))].sort();
 const rows=all.filter(r=>(!month||r.month===month)&&r.campaign.toLowerCase().includes(query.trim().toLowerCase()));
 const groups=new Map<string,number[]>();
 let spend=0,impressions=0,clicks=0,missing=0,count=0;
 for(const r of rows){
   count+=r.rows;missing+=r.missing;
   if(r.rows===r.missing)continue;
   spend+=r.spend;impressions+=r.impressions;clicks+=r.clicks;
   const v=groups.get(r.campaign)||[0,0,0];
   groups.set(r.campaign,[v[0]+r.spend,v[1]+r.impressions,v[2]+r.clicks]);
 }
 const sorted=[...groups.entries()].sort((a,b)=>b[1][0]-a[1][0]);
 const range=rows.length?[rows.map(x=>x.start).sort()[0],rows.map(x=>x.end).sort().at(-1)].join(' – '):'';
 return <section className="cv-pane dm-ad-report">
  <div className="dm-ad-head"><div><h2>Campaign performance</h2><p className="cv-caption">{account?'Sample data only · No provider connection':workspace?.ad_metrics?.length?'Historical import'+(range?' · '+range:''):'No historical workbook available'}</p></div>
   <select className="dm-input" aria-label="Report source" value={account} onChange={e=>{setAccount(e.target.value);setMonth('');setQuery('')}}>
    <option value="">Imported workbook</option>{samples.map(x=><option key={x} value={x}>Sample · {x}</option>)}</select></div>
  <div className="dm-ad-controls">
   {['linkedin','google'].map(p=><button key={p} className="dm-button" aria-pressed={p===platform} onClick={()=>{setPlatform(p);setMonth('');setQuery('')}}>{p==='linkedin'?'LinkedIn':'Google Ads'}</button>)}
   {!account&&<select aria-label="Month" className="dm-input" value={month} onChange={e=>setMonth(e.target.value)}><option value="">All months</option>{months.map(m=><option key={m}>{m}</option>)}</select>}
   <input type="search" className="dm-input" aria-label="Search campaigns" placeholder="Search campaigns" value={query} onChange={e=>setQuery(e.target.value)}/>
  </div>
  {!account && workspace?.ad_metrics && <AdPreview key={platform} platform={platform}/> }
  {!sorted.length?<p>No reported metrics for this selection.</p>:<>
  <div className="dm-ad-grid">{rates(spend,impressions,clicks).map((value,i)=><div key={i}><small>{labels[i]}</small><strong>{value}</strong></div>)}</div>
  <p className="cv-caption">{sorted.length} campaigns · {account?'Fictional accounts and metrics.':fmt(count-missing)+' rows with metrics · '+fmt(missing)+' blank rows excluded · Currency unspecified'}</p>
  <div className="dm-ad-scroll"><table><thead><tr><th>Campaign</th>{labels.map(k=><th key={k}>{k}</th>)}</tr></thead>
  <tbody>{sorted.map(([name,[s,i,c]])=><tr key={name}><td>{name}<div style={{width:(sorted[0][1][0]?100*s/sorted[0][1][0]:0)+'%'}}/></td>{rates(s,i,c).map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></>}
 </section>
}
