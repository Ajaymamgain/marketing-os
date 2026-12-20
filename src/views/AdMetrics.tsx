import {isDemoMode} from '../demo/demoMode';
import {useEffect,useState} from 'react';
import {CreativeDialog} from './AdIntelligencePanel';
import {fetchCompetitorAds,type PublicAdEvidence,previewTestAds, checkLinkedInCampaigns, type AdMetric, type ConversionWorkspace} from '../services/api';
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
 const last=events.find(e=>e.platform==='linkedin' && e.verified) || events[0];
 const [result,setResult]=useState<Awaited<ReturnType<typeof checkLinkedInCampaigns>>>();
 const [refresh,setRefresh]=useState(0);
 const [library,setLibrary]=useState<PublicAdEvidence[]>([]);
 const [preview,setPreview]=useState<PublicAdEvidence|null>(null);
 const linked=last?.platform==='linkedin' && last.verified;
 useEffect(()=>{
   if(!linked)return;
   let active=true;
   setBusy(true);setMessage('Reading the saved LinkedIn campaign…');setResult(undefined);
   const timer=setTimeout(()=>checkLinkedInCampaigns().then(live=>{
     if(!active)return;
     if(live.account!==last.account || last.objects.length<4 || !last.objects.every(item=>live.objects.some(x=>x.id===item.id)))throw Error();
     setResult(live);
     setMessage(live.objects.every(x=>x.state==='DRAFT')?'LinkedIn verified the group, campaign and '+live.objects.filter(x=>x.kind==='creatives').length+' draft ads at '+new Date().toLocaleTimeString():'Status changed since creation. Check the campaign before taking action.');
   }).catch(()=>{if(active)setMessage('Could not verify LinkedIn. Check the connection.')})
   .finally(()=>{if(active)setBusy(false)}),100);
   return ()=>{active=false;clearTimeout(timer)};
 },[linked,last?.id,refresh]);
 useEffect(()=>{
   if(!linked)return;
   let active=true;
   fetchCompetitorAds({platform:'linkedin'}).then(r=>{if(active)setLibrary(r.ads.slice(0,8))}).catch(()=>{if(active)setLibrary([])});
   return ()=>{active=false};
 },[linked]);
 if(!last)return null;
 return <section className="cv-pane dm-ad-log">
  <div className="dm-ad-head"><div><h2>Campaign activity</h2><p className="cv-caption">{last.platform==='linkedin'?'LinkedIn':'Google Ads'} · Test account ending {last.account} · {new Date(last.at).toLocaleString()}</p></div>
  {last.platform==='linkedin' && last.verified && <button className="dm-button" onClick={()=>setRefresh(x=>x+1)} disabled={busy}>{busy?'Checking…':'Check LinkedIn'}</button>}</div>
  <h3>{last.name} · {last.state}</h3>
  <div className="dm-ad-grid">{last.objects.map(x=><div key={x.id}><small>{x.label}</small><strong>{x.id}</strong></div>)}</div>
  {message&&<p role="status">{message}</p>}
  {result&&<>
   <div className="dm-real-ads">{result.objects.filter(x=>x.kind==='creatives').reverse().map(ad=><article key={ad.id} className={ad.imageVerified?'dm-image-ad':''}>
    {ad.imageVerified&&<a href="/assets/dual-motion-intent.png" target="_blank" rel="noopener noreferrer" aria-label="Open full artwork"><img width="100" height="100" src="/assets/dual-motion-intent.png" alt="Dual Motion sales readiness artwork"/></a>}
    <small>LinkedIn · {ad.imageVerified?"Text ad with image":"Text ad"} · {ad.state} · {ad.id}</small>
    <h3>{ad.headline}</h3><p>{ad.description}</p>
    {ad.landingPage?.startsWith('https://')&&<span>{ad.landingPage.split('?')[0]}</span>}
    {ad.metrics&&<p>30 days · {fmt(ad.metrics.impressions)} impressions · {fmt(ad.metrics.clicks)} clicks · {fmt(ad.metrics.spend)} {result.currency}</p>}
   </article>)}</div>
   {result.reporting==='permission_required'?<p>Reporting permission required. <a href="/v1/test-ads/linkedin">Reconnect LinkedIn</a> to request analytics.</p>:result.reporting!=='available'&&<p>{result.reporting==='no_data'?'LinkedIn returned no performance rows in the last 30 days.':'Reporting temporarily unavailable.'}</p>}
  </>}
  <details><summary>Event history ({events.length})</summary>{events.map(e=><p key={e.id}>{new Date(e.at).toLocaleString()} · {e.platform} · {e.state} {e.http?' · HTTP '+e.http:''} · {e.objects.length} receipts</p>)}</details>
  <div className="dm-ad-head dm-public-title"><div><h3>Public LinkedIn ads</h3><p className="cv-caption">Creative references only. Clicks, spend and conversions are private.</p></div><a href="/#competitor-ads">Open ad library →</a></div>
  <div className="dm-ad-gallery">{library.map(ad=><button key={ad.ad_id} onClick={()=>setPreview(ad)}>
   <img src={ad.creative?.variants.find(v=>v.poster)?.poster||undefined} alt={ad.headline}/><b>{ad.advertiser}</b><span>{ad.headline}</span>
  </button>)}</div>
  {preview&&<CreativeDialog ad={preview} onClose={()=>setPreview(null)}/>}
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
 const [account,setAccount]=useState(isDemoMode()?samples[0]:'');
 const [platform,setPlatform]=useState('linkedin');
 const [month,setMonth]=useState('');
 const [sort,setSort]=useState('Spend');
 const [query,setQuery]=useState('');
 const [page,setPage]=useState(0);
 const pageSize=50;
 useEffect(()=>setPage(0),[account,platform,month,query,sort]);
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
 const score=([s,i,c]:number[])=>sort==='CTR'?(i?c/i:-1):sort==='Clicks'?c:sort==='Impressions'?i:s;
 const sorted=[...groups.entries()].sort((a,b)=>score(b[1])-score(a[1]));
 const pages=Math.ceil(sorted.length/pageSize);
 const current=Math.min(page, Math.max(0,pages-1));
 const start=current*pageSize;
 const maxSpend=sorted.reduce((max,row)=>Math.max(max,row[1][0]),0);
 const range=rows.length?[rows.map(x=>x.start).sort()[0],rows.map(x=>x.end).sort().at(-1)].join(' – '):'';
 return <section className="cv-pane dm-ad-report">
  <div className="dm-ad-head"><div><h2>Campaign performance</h2><p className="cv-caption">{account?'Sample data only · No provider connection':workspace?.ad_metrics?.length?'Historical import'+(range?' · '+range:''):'No historical workbook available'}</p></div>
   <select className="dm-input" aria-label="Report source" value={account} onChange={e=>{setAccount(e.target.value);setMonth('');setQuery('')}}>
    {!isDemoMode()&&<option value="">Workspace metrics</option>}{isDemoMode()&&samples.map(x=><option key={x} value={x}>Sample · {x}</option>)}</select></div>
  <div className="dm-ad-controls" role="group" aria-label="Campaign filters">
   {['linkedin','google'].map(p=><button key={p} className="dm-button" aria-pressed={p===platform} onClick={()=>{setPlatform(p);setMonth('');setQuery('')}}>{platform===p && <span aria-hidden="true">✓ </span>}{p==='linkedin'?'LinkedIn':'Google Ads'}</button>)}
   {!account&&<select aria-label="Month" className="dm-input" value={month} onChange={e=>setMonth(e.target.value)}><option value="">All months</option>{months.map(m=><option key={m}>{m}</option>)}</select>}
   <select aria-label="Rank campaigns by" className="dm-input" value={sort} onChange={e=>setSort(e.target.value)}>{labels.slice(0,4).map(x=><option key={x} value={x}>Highest {x}</option>)}</select>
   <input type="search" className="dm-input" aria-label="Search campaigns" placeholder="Search campaigns" value={query} onChange={e=>setQuery(e.target.value)}/>
  </div>
  {!account && workspace?.ad_metrics && <AdPreview key={platform} platform={platform}/> }
  {!sorted.length?<p>No reported metrics for this selection.</p>:<>
  <div className="dm-ad-grid">{rates(spend,impressions,clicks).map((value,i)=><div key={i}><small>{labels[i]}</small><strong>{value}</strong></div>)}</div>
  <p className="cv-caption">{fmt(sorted.length)} {sorted.length===1?'campaign':'campaigns'} · {account?'Fictional accounts and metrics.':fmt(count-missing)+' rows with metrics · '+fmt(missing)+' blank rows excluded · Currency unspecified'}</p>
  {pages>1 && <nav className="dm-ad-controls" aria-label="Campaign pages">
    <button className="dm-button" disabled={!current} onClick={()=>setPage(current-1)}>Previous</button>
    <span aria-live="polite">{fmt(start+1)}–{fmt(Math.min(start+pageSize,sorted.length))} of {fmt(sorted.length)}</span>
    <button className="dm-button" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Next</button>
  </nav>}
  <div key={current} className="dm-ad-scroll" tabIndex={0} role="region" aria-label="Campaign results"><table aria-label="Performance by campaign. Bars show spend relative to the largest spend."><thead><tr><th>Campaign</th>{labels.map(k=><th key={k}>{k}</th>)}</tr></thead>
  <tbody>{sorted.slice(start,start+pageSize).map(([name,[s,i,c]])=><tr key={name}><td>{name}<div style={{width:(maxSpend?100*s/maxSpend:0)+'%'}}/></td>{rates(s,i,c).map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></>}
 </section>
}
