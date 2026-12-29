import React,{useState} from 'react';
import {ChevronRight,Search} from 'lucide-react';
import type {AccountDemandUnit} from '../types';

type Unit=AccountDemandUnit;
function reason(unit:Unit,code:string) {
  if(!unit.scoreAudit)return 'Awaiting evaluation';
  if(!(unit.committee.coverageScore>0))return 'Missing buying group coverage';
  if(unit.scoreAudit.routingState==='HOLD')return 'Routing on hold';
  if(unit.scoreAudit.recommendedPlay!==code)return unit.scoreAudit.recommendedPlay?'Different play recommended':'No recommendation';
  return 'Matched';
}
export function PlaybookTrace({units,code,inspect}:{units:Unit[];code:string;inspect:(u:Unit)=>void}){
  const [filter,select]=useState('Matched');
  const [search,find]=useState('');
  const [opened,toggle]=useState('');
  const [limit,expand]=useState(8);
  const rows=units.map(unit=>({unit,state:reason(unit,code)}));
  const counts=new Map<string,number>([['Matched',0]]);
  for(const {state} of rows)counts.set(state,(counts.get(state)||0)+1);
  const active=counts.has(filter)?filter:'Matched';
  const filtered=rows.filter(({unit,state})=>state===active&&[unit.accountName,unit.solutionTarget,unit.domain].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  if(!units.length)return <p className="pb-empty">No demand units in this view yet. You can configure destinations before accounts arrive.</p>;
  return <div className="pt-trace">
    <header><strong>Eligibility breakdown</strong><span>{units.length.toLocaleString()} {units.length===1?'demand unit':'demand units'}</span></header>
    <div className="pt-bars" aria-label="Filter demand units by outcome">
      {Array.from(counts,([name,n])=><button type="button" key={name} aria-pressed={active===name} onClick={()=>{select(name);find('');expand(8);toggle("")}}>
        <span>{name}</span><i><b style={{width:(100*n/units.length)+'%'}}/></i><strong>{n.toLocaleString()}</strong>
      </button>)}
    </div>
    <p>Each unit appears once. Matching a rule still requires consent and destination checks before delivery.</p>
    <label><Search size={15}/><input type="search" value={search} placeholder="Find an account or need" aria-label="Find an account or need" onChange={e=>{find(e.target.value);expand(8);toggle("")}}/></label>
    <div className="pt-columns"><span>Account · {filtered.length}</span><span>Need</span><span>Score</span></div>
    {filtered.slice(0,limit).map(({unit})=><React.Fragment key={unit.id}><button className="pt-unit" type="button" aria-expanded={opened===unit.id} onClick={()=>toggle(opened===unit.id?'':unit.id)}>
      <strong>{unit.accountName}</strong><span>{unit.solutionTarget}</span><b>{unit.compositeScore.toFixed(1)} <ChevronRight size={14}/></b>
    </button>
    {opened===unit.id&&<div className="pt-evidence">
      <strong>{unit.domain} · {active}</strong>
      {unit.scoreAudit&&<p>Fit {unit.scoreAudit.fit} · Intent {unit.scoreAudit.intent} · Coverage {unit.scoreAudit.coverage} · {unit.scoreAudit.signalsCount} {unit.scoreAudit.signalsCount===1?'signal':'signals'}</p>}
      <button type="button" className="pb-link" onClick={()=>inspect(unit)}>Open account score →</button>
    </div>}
    </React.Fragment>)}
    {!filtered.length&&<p>No matching units in this group.</p>}
    {filtered.length>limit&&<button type="button" className="pb-link" onClick={()=>expand(limit+25)}>Show more accounts</button>}
  </div>
}
