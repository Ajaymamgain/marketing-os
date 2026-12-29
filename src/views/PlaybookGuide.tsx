import React,{useEffect,useState} from 'react';
import {ArrowRight,CheckCircle2,Circle,Compass} from 'lucide-react';
import {connectorPost} from '../services/api';
import './playbook-builder.css';

interface Setup {step:string; advice:string; active_source:boolean;units:number;coverage:number;configured:number;agent:boolean}
export function PlaybookGuide({go}:{go:(step:string)=>void}){
  const [setup,set]=useState<Setup>();
  const [failed,fail]=useState(false);
  const [version,retry]=useState(0);
  useEffect(()=>{
    let current=true;
    connectorPost('/v1/playbooks/advertising',{action:'setup'}).then(value=>{
      if(current){set(value);fail(false)}
    }).catch(()=>{if(current)fail(true)});
    return ()=>{current=false};
  },[version]);
  if(failed)return <p role="status">Setup unavailable. <button onClick={()=>retry(v=>v+1)}>Retry</button></p>;
  if(!setup)return null;
  const steps=[
    ['connections','Connections',false],['imports','CRM source',setup.active_source],
    ['coverage','Eligible accounts',setup.coverage>0],['audience','Audience rule',setup.configured>0],
    ['automation','Automation settings',setup.agent],['history','Delivery history',false]
  ] as const;
  return <details className="pb-guide" open={!setup.configured}>
    <summary><Compass size={18}/> {setup.configured?'Review setup':'Set up your first playbook'}<small>{setup.agent?'Assistant available':'Check automation settings'}</small></summary>
    <p>{setup.advice}</p>
    <div>{steps.map(([id,label,done])=><button type="button" key={id} onClick={()=>go(id)} data-next={id===setup.step}>
      {done?<CheckCircle2 color="#137258" size={15}/>:id===setup.step?<ArrowRight size={15}/>:<Circle size={13}/>}{label}
    </button>)}</div>
  </details>
}
