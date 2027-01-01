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
type Snapshot={checked:string;skills:{campaign:Result;quality:Result}};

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
        if(!snapshot.skills?.campaign||!snapshot.skills?.quality)throw Error();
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
    <h3>Weekly performance</h3>
    <p>Automatic check every day at 04:10 UTC · Last checked {new Date(data.checked).toLocaleString()}</p>
    <div className="pp-cards">
      {(["campaign","quality"] as const).map(k=>{
        const s=data.skills[k], cost=k==="campaign",unit=cost?"%":" pp";
        return <div key={k} className="pp-result">
          <strong>{cost?"Campaign cost per click":"Lead quality"}</strong>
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
    <p>Pi reads completed daily workspace reports. Four weeks inform each estimate. The next 15 weekly comparisons must show lower overall error and at least eight wins to keep the skill qualified. No campaigns or audiences are changed.</p>
  </section>;
}
