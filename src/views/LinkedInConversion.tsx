import {useEffect,useState} from 'react';
import {ArrowRight, CheckCircle2, RefreshCw} from 'lucide-react';
import {linkedInRuleAvailable,saveLinkedInRule,type ConversionDestination,runConversionAction} from '../services/api';
import './linkedin-conversion.css';

type Sync = {intake:boolean;worker:boolean;live:boolean;rules:{stage:string;test_only?:boolean;mode:string;targets:string[];counts:{target:string;total:number;state:string}[]}[]};
export function LinkedInConversion({destinations,refresh,receipt}:{receipt?:string;destinations:ConversionDestination[];refresh:()=>Promise<void>}){
 const [available,setAvailable]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [verified,setVerified]=useState('');
 const [sync,setSync]=useState<Sync>();
 const saved=destinations.find(d=>d.auth==='linkedin_oauth' && d.kind==='conversion');
 const rule=sync?.rules.find(r=>saved&&r.targets.includes(saved.id));
 useEffect(()=>{
   let active=true;
   Promise.all([linkedInRuleAvailable(),runConversionAction<Sync>({action:'sync_status'})])
    .then(([enabled,state])=>{if(active){setAvailable(enabled);setSync(state)}})
    .catch(()=>{if(active)setError('Could not check LinkedIn setup. Refresh the workspace.')});
   return ()=>{active=false};
 },[saved?.id]);
 async function save(){
   setBusy(true);setError('');setVerified('');
   try{
     const result=await saveLinkedInRule(saved?.target);
     await refresh();
     setVerified('Verified rule '+result.target+' with LinkedIn at '+new Date().toLocaleTimeString());
   }catch(e){setError(e instanceof Error?e.message:'Check LinkedIn access.')}
   finally{setBusy(false)}
 }
 if(!available&&!saved&&!error)return null;
 const automatic=rule?.mode==='automatic' && (sync?.live||rule.test_only) && sync && sync.worker && sync.intake;
 return <section className="cv-pane li-conversion">
   <header><img src="/assets/provider-logos/linkedin_ads.png" alt="" width="38" height="38"/>
    <div><h2>LinkedIn conversions</h2><p>Test workspace · Qualified lead</p></div>
    {saved&&<strong><CheckCircle2 size={15}/> Saved</strong>}
   </header>
   <div className="li-steps">
    <div><small>01 · CRM milestone</small><b>{rule?rule.stage.toUpperCase():'Choose a stage'}</b><p>{rule?'Source sync '+(sync?.intake?'online':'offline'):'Map a source in Conversion sync.'}</p></div>
    <div><small>02 · LinkedIn rule</small><b>{saved?'Lead #'+saved.target:'Create or reuse'}</b><p>{saved?'Account ending '+saved.account?.slice(-4):'Selected test account only'}</p></div>
    <div><small>03 · Delivery</small><b>{automatic?(rule?.test_only?'Automatic · Test only':'Automatic'):rule?.mode==='review'?'Review only':rule?'Paused':'Not configured'}</b>
    <p>{rule?.counts.filter(x=>x.target===saved?.id).map(x=>x.total+' '+x.state).join(' · ')||'No events recorded'}</p></div>
   </div>
   <p>{saved?'Saved rules use your LinkedIn connection. Rechecking does not send events.':'This creates a test rule with 30-day click and 7-day view windows. No campaigns are linked and no events are sent.'}</p>
   {error&&<p role="alert">{error} <a href="/v1/test-ads/linkedin">Check LinkedIn access</a></p>}
   {verified&&<p role="status">{verified}</p>}
   <footer>{receipt&&<a className="dm-button" href={'/?conversion_view=history&batch='+receipt+'#ad-delivery'}>View delivery receipt</a>}{available&&<button className={'dm-button'+(saved?'':' dm-button-primary')} disabled={busy} onClick={save}>
     {saved&&<RefreshCw size={14}/>}{busy?'Checking LinkedIn…':saved?'Verify saved rule':'Create and save test rule'}</button>}
     {saved&&<a className="dm-button dm-button-primary" href="/?playbook_view=sync#playbooks">Manage sync <ArrowRight size={15}/></a>}
   </footer>
 </section>
}
