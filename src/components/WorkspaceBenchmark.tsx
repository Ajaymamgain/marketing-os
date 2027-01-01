import {useEffect, useState} from "react";
import {workspaceFetch} from "../demo/demoFetch";
import "./private-pacing.css";

type Result = {
  weeks:number;
  status:"waiting"|"qualified"|"held"|"insufficient";
  baseline?:number;
  candidate?:number;
  wins?:number;
  start?:string;
  end?:string;
  projectedRate?:number;
  campaigns?:number;
  rising?:number;
};
const providers={google:"Google Ads",linkedin:"LinkedIn Ads",marketo:"Marketo"};
type Provider=keyof typeof providers;
type Source={coverage?:{activities?:number;leads?:number;latestMql?:string;latestTql?:string};status:string;observations?:number;result?:Result};
const reasons:Record<string,string>={
  reconnect:"Reconnect with reporting access",
  google_scope_and_token:"Google Ads reporting access and developer token required",
  developer_token:"Google Ads developer token required",
  select_account:"Confirm the selected test advertiser",
  provider_error:"Report unavailable · automatic retry scheduled",
  page_limit:"Report incomplete · page limit reached",
  no_tql:"No TQL dates recorded",
  empty:"No matching records for this period",
};
type Snapshot={checked:string;start:string;end:string;sources:Record<Provider,Source>;skills:{campaign:Result;quality:Result}};

export default function WorkspaceBenchmark(){
  const [data,setData]=useState<Snapshot|null>(null);
  const [status,setStatus]=useState("Checking workspace history…");
  useEffect(()=>{
    const controller=new AbortController();
    async function refresh(){
      try{
        const response=await workspaceFetch("/v1/pi-benchmark",{signal:controller.signal,cache:"no-store"});
        if(!response.ok)throw Error();
        const snapshot=await response.json();
        if(controller.signal.aborted)return;
        if(snapshot.status==="unavailable"){
          setData(null);
          setStatus("Automatic benchmarking is unavailable for this workspace.");
          return;
        }
        if(!snapshot.sources?.google||!snapshot.sources?.linkedin||!snapshot.sources?.marketo)throw Error();
        setData(snapshot);
      }catch{
        if(!controller.signal.aborted){
          setData(null);
          setStatus("Couldn’t read this workspace’s results. Refresh the workspace to retry.");
        }
      }
    }
    void refresh();
    const timer=setInterval(refresh,300000);
    return ()=>{controller.abort();clearInterval(timer)};
  },[]);
  if(!data)return <p role="status">{status}</p>;
  return <section className="pp-report" aria-label="Workspace benchmark">
    <div className="pp-heading"><h3>Weekly performance</h3><a href="#connections">Manage connections</a></div>
    <p>{data.start} – {data.end} · 19 complete weeks</p>
    <p>Automatic check every day at 04:10 UTC · Last checked {new Date(data.checked).toLocaleString()}</p>
    <div className="pp-cards">
      {(Object.keys(providers) as Provider[]).map(k=>{
        const src=data.sources[k], s=src.result, cost=k!=="marketo",unit=cost?"%":" pp";
        const title=providers[k];
        if(src.status!=="received"||!s)return <div key={k} className="pp-result">
          <strong>{title}</strong><small>{cost?"Campaign cost per click":"Lead quality"}</small>
          {k==="marketo"&&src.status==="empty"&&src.coverage?.leads!==undefined ? <>
            <p>Connected · {src.coverage.activities} activities since {data.start} · {src.coverage.leads} leads checked</p>
            <span>Latest MQL<b>{src.coverage.latestMql??"None found"}</b></span>
            <span>Latest TQL<b>{src.coverage.latestTql??"None found"}</b></span>
            <p>No qualification dates in these 19 weeks.</p>
          </> : <p>{reasons[src.status]||"Unable to verify this report"}</p>}
          {src.observations!==undefined&&!(k==="marketo"&&src.status==="empty")&&<span>{src.observations} observations</span>}
          {["reconnect","select_account","google_scope_and_token"].includes(src.status)&&cost&&<a href={"?provider="+k+"-ads#connections"}>Review {title} access</a>}
        </div>;
        return <div key={k} className="pp-result">
          <strong>{title} · {cost?"Campaign cost per click":"Lead quality"}</strong>
          <small>{s.status==="qualified"?"Advisory · passed":s.status==="held"?"On hold · below threshold":s.status==="waiting"?"Waiting for history":"Insufficient comparable campaigns"}</small>
          {s.status==="waiting"?<>
            <progress value={s.weeks} max={19} aria-label={cost?"Cost history":"Lead history"}/>
            <span>{s.weeks} of 19 consecutive weeks</span>
            <p>{cost?"Needs daily spend and clicks by campaign.":"Needs weekly MQL and TQL counts with daily reporting coverage."}</p>
          </>:s.baseline!==undefined&&s.candidate!==undefined?<div>
            <span>Previous week error<b>{s.baseline.toFixed(3)}{unit}</b></span>
            <span>Pi error<b>{s.candidate.toFixed(3)}{unit}</b></span>
            <p>{s.wins} of 15 weeks won · {s.start} – {s.end}</p>
            {s.projectedRate!==undefined&&<p>Estimated TQL share of MQLs this week · {s.projectedRate}%</p>}
            {s.campaigns!==undefined&&<p>{s.rising} of {s.campaigns} campaigns have an estimated cost per click more than 10% above last week.</p>}
          </div>:null}
        </div>
      })}
    </div>
    <p>Pi reads daily campaign costs and clicks from each advertiser separately. Marketo uses MQL dates and Qualified_Date__c for TQLs. Four weeks inform each estimate. The next 15 weekly comparisons must show lower overall error and at least eight wins to keep the skill qualified. No campaigns or audiences are changed.</p>
  </section>;
}
