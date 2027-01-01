import {useState} from "react";

const definitions = {
 pacing:["Budget pacing","Weekly spend error. No planned budgets were supplied.","weeks"],
 campaign:["Campaign optimization","Cost per click for continuing campaigns. Absolute CPC misses are weighted by observed clicks and divided by spend. Small differences can reflect noise. This does not measure the effect of changing bids.","campaign weeks"],
 quality:["Lead quality","TQLs as a share of marketing qualified leads. Error is weighted by MQL count.","MQLs"],
 leakage:["Funnel leakage","Share of inquiries without an MQL, weighted by inquiry count. Timing differences can affect this gap.","inquiries"],
 revenue:["Revenue forecasting","Gross booking value on closed wins only. Sparse wins and missing recognized revenue keep this proxy exploratory. Weeks without wins count toward absolute error.","wins"],
};
type Key=keyof typeof definitions;
const keys=Object.keys(definitions) as Key[];
const methods={last:"Previous week",recent:"Two weeks",pooled:"Four weeks",weighted:"Recency weighted"};
type Score={method:keyof typeof methods,baseline:number,candidate:number,weight:number,observations:number};
export type SkillWeek={start:string,scores:Record<Key,Score>};

export function readSkills(text:string):SkillWeek[]{
 const {version,weeks}=JSON.parse(text);
 if(version==="weekly-v1")return [];
 if(version!=="skills-v1"||!Array.isArray(weeks)||weeks.length!==15)throw Error();
 weeks.forEach((w:SkillWeek,i:number)=>{
  const d=new Date(w.start);
  if(d.getUTCDay()!==0||d.toISOString().slice(0,10)!==w.start||(i&&+d-Date.parse(weeks[i-1].start)!==604800000))throw Error();
  for(const k of keys){
   const s=w.scores[k];
   if(typeof s.method!=="string"||!Object.keys(methods).includes(s.method)||
      ![s.weight,s.baseline,s.candidate,s.observations].every(n=>Number.isFinite(n)&&n>=0&&n<1e15)||
      !Number.isInteger(s.observations)||(k!=="revenue"&&(!s.weight||!s.observations)))throw Error();
  }
 });
 return weeks;
}

function summarize(rows:SkillWeek[],k:Key){
 const data=rows.map(w=>w.scores[k]);
 const sum=(m:Exclude<keyof Score,"method">)=>data.reduce((n,s)=>n+s[m],0);
 const wins=data.filter(s=>s.candidate+1e-7<s.baseline).length;
 const active=k!=="revenue"&&wins>=8&&sum("candidate")+1e-7<sum("baseline")&&data.every(s=>s.method===data[0].method);
 const unit=k==="quality"||k==="leakage"?" pp":"%";
 const format=(x:number,n=sum("weight"))=>n?(100*x/n).toFixed(3)+unit:"—";
 return {k,active,wins,format,base:format(sum("baseline")),pi:format(sum("candidate")),count:sum("observations")};
}

export function SkillResults({rows,clear}:{rows:SkillWeek[],clear?:()=>void}){
 const results=keys.map(k=>summarize(rows,k));
 const [selected,setSelected]=useState<Key>(()=>results.find(s=>s.active)?.k??"pacing");
 const {format,count}=summarize(rows,selected);
 const [name,note,obs]=definitions[selected];
 return <section className="pp-report" aria-label="Private skill comparison">
 <div className="pp-heading"><h3>{results.filter(s=>s.active).length} of 5 skills qualify for local advice</h3>{clear&&<button onClick={clear}>Clear results</button>}</div>
 <p>{rows[0].start} to {new Date(Date.parse(rows[14].start)+6*86400000).toISOString().slice(0,10)} · 15 weeks · Lower error is better</p>
 <div className="pp-cards">{results.map(s=><button key={s.k} aria-pressed={s.k===selected} onClick={()=>setSelected(s.k)}>
 <strong>{definitions[s.k][0]}</strong>
 <span>Previous week<b>{s.base}</b></span><span>Pi<b>{s.pi}</b></span>
 <small>{s.active?"Qualified":s.k==="revenue"?"Exploratory":"Held"} · {s.wins}/15 weeks won</small>
 </button>)}</div>
 <p>Pi must reduce overall error and win at least eight weeks using the same method throughout. Each forecast uses only four prior weeks. Rates use percentage points (pp). Other metrics show absolute error divided by total recorded volume. Opening a report never changes delivery.</p>
 <h4>{name} · {count.toLocaleString()} {obs}</h4><p>{note}</p>
 <div className="pp-table"><table><thead><tr>{["Week starting","Pi method","Baseline error","Pi error","Closer forecast"].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{rows.map(w=>{
 const s=w.scores[selected];
 const display=(n:number)=>s.weight?format(n,s.weight):n.toLocaleString()+" absolute";
 return <tr key={w.start}><td>{w.start}</td><td>{methods[s.method]}</td><td>{display(s.baseline)}</td><td>{display(s.candidate)}</td><td>{Math.abs(s.baseline-s.candidate)<=1e-7?"Tie":s.candidate<s.baseline?"Pi":"Previous week"}</td></tr>
 })}</tbody></table></div>
 </section>;
}
