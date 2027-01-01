import {SkillResults,readSkills,type SkillWeek} from "./SkillResults";
import {useState} from "react";
import "./private-pacing.css";

const labels = {spend:"Spend", clicks:"Clicks", inquiries:"Recorded inquiries"};
type Metric = keyof typeof labels;
const metrics = Object.keys(labels) as Metric[];
type Totals = Record<Metric,number>;
type Week = {start:string,previous:Totals,pi:Totals,actual:Totals};
const models = ["previous","pi"] as const;
const names = {previous:"Previous week",pi:"Pi"};
const fmt = new Intl.NumberFormat("en-US",{maximumFractionDigits:2});
const pct = (n:number|null) => n===null?"Unavailable":n.toFixed(2)+"%";

function parse(text:string):Week[]{
 const {version,weeks}=JSON.parse(text);
 if(version!=="weekly-v1"||!Array.isArray(weeks)||weeks.length!==15)throw Error();
 return weeks.map((w:Week,i:number)=>{
   const date = new Date(w.start);
   if(typeof w.start!=="string"||date.getUTCDay()!==0||date.toISOString().slice(0,10)!==w.start||
     (i && date.getTime()-Date.parse(weeks[i-1].start)!==604800000))throw Error();
   for(const k of metrics){
     for(const m of [...models,"actual"] as const){
       const n=w[m][k];
       if(!Number.isFinite(n)||n<0||n>=1e15)throw Error();
     }
     if(i&&w.previous[k]!==weeks[i-1].actual[k])throw Error();
   }
   return w;
 });
}

export default function PrivatePacing({initial}:{initial?:string}){
 const [skills,setSkills]=useState<SkillWeek[]>(()=>initial?readSkills(initial):[]);
 const [rows,setRows]=useState<Week[]>(()=>initial&&!skills.length?parse(initial):[]);
 const [error,setError]=useState(false);
 const [metric,select]=useState<Metric>("spend");
 const scores=metrics.map(k=>{
   const total=rows.reduce((s,w)=>s+w.actual[k],0);
   const errors=models.map(m=>total?100*rows.reduce((s,w)=>s+Math.abs(w[m][k]-w.actual[k]),0)/total:null);
   return {k,errors};
 });
 const max=Math.max(1,...scores.flatMap(s=>s.errors.map(n=>n??0)));
 if(skills.length)return <SkillResults rows={skills} clear={initial?undefined:()=>setSkills([])}/>;
 return <section className="pp-report" aria-label="Private pacing results">
 <div className="pp-heading"><h3>{rows.length?"Weekly pacing":"Evaluate your marketing skills"}</h3>{!initial&&rows.length>0&&<button onClick={()=>setRows([])}>Clear results</button>}</div>
 {!rows.length?<><p>Open skills.json from a private benchmark run to compare Pi with last week across budget pacing, campaign costs, lead quality, funnel leakage and won bookings. Older weekly.json reports are also supported. The file stays in this browser tab. Closing this view clears it.</p>
 <label>Open private result <input type="file" accept=".json" onChange={async e=>{
   const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(!file)return;
   try{if(file.size>64000)throw Error();const text=await file.text();const next=readSkills(text);if(next.length)setSkills(next);else setRows(parse(text));setError(false)}
   catch{setError(true)}
 }}/></label>{error&&<p role="alert">Choose a valid skills.json or weekly.json with 15 consecutive weeks of forecasts and actuals.</p>}</>:<>
 <p>15 weekly forecasts · {rows[0].start} to {new Date(Date.parse(rows[14].start)+6*86400000).toISOString().slice(0,10)} · Each prediction uses only the previous four complete weeks.</p>
 <h4>Forecast error · lower is better</h4>
 <div className="pp-cards">{scores.map(({k,errors})=>{
 const [base,pi]=errors;
 return <button key={k} aria-pressed={metric===k} onClick={()=>select(k)}>
 <strong>{labels[k]}</strong>
 {models.map((m,i)=><span key={m}>{names[m]}<b>{pct(errors[i])}</b><i style={{width:100*(errors[i]??0)/max+"%"}}/></span>)}
 <small>{pi===null||base===null?"No recorded total":Math.abs(pi-base)<.005?"Even":(pi<base?"Pi":"Previous week")+" leads by "+Math.abs(pi-base).toFixed(2)+" pp"}</small>
 </button>})}</div>
 <p>Weighted absolute percentage error divides the sum of absolute misses by total recorded volume. Blank cells contribute no observations. These results measure prediction accuracy and do not change active skills.</p>
 <h4>{labels[metric]} by week</h4>
 <div className="pp-table"><table><thead><tr>{["Week starting","Actual","Previous week","Pi","Closer forecast"].map(t=><th key={t}>{t}</th>)}</tr></thead>
 <tbody>{rows.map(w=>{const [a,b]=models.map(m=>Math.abs(w.actual[metric]-w[m][metric]));
 return <tr key={w.start}><td>{w.start}</td>{(["actual",...models] as const).map(m=><td key={m}>{fmt.format(w[m][metric])}</td>)}<td>{Math.abs(a-b)<.005?"Tie":a<b?names.previous:names.pi}</td></tr>})}</tbody></table></div></>}
 </section>;
}
