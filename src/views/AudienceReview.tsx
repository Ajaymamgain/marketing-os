import React, { useEffect, useState } from "react";
import { workspaceFetch } from "../demo/demoFetch";
import { connectorPost, listGoogleAdsAudiences, listLinkedInAdsAudiences } from "../services/api";
import "./audience-review.css";

type Data = {
  sources: { id: string; name: string; status: string }[];
  targets: {
    id: string;
    account?: string;
    platform: string;
    name: string;
    target: string;
    terms: boolean;
  }[];
  rules: {
    id: string;
    revision: string;
    play_code: string;
    targets: string[];
    stage: string;
    source_id: string;
    outcome: string;
    mode: string;
    counts: { target: string; state: string; total: number }[];
  }[];
};
type Provider = "google" | "linkedin" | "meta";
const names = { google: "Google Ads", linkedin: "LinkedIn", meta: "Meta" };
const providers = Object.keys(names) as Provider[];
type Found = {account:string;ids:string[];selected?:string;error?:boolean};
async function discover(platform:Provider):Promise<Found> {
  try {
    if(platform==='meta'){
      const get=async(path:string)=>{
        const r=await fetch('/api/v1/meta-audiences'+path,{credentials:'include',cache:'no-store'});
        if(!r.ok)throw Error();
        return (await r.json()).data;
      };
      const account=(await get('/connection')).connection?.selectedAdAccount?.id;
      if(!account)throw Error();
      const rows=await get('');
      if((await get('/connection')).connection?.selectedAdAccount?.id!==account)throw Error();
      return {account:String(account),ids:rows.filter((r:{subtype:string})=>r.subtype==='CUSTOM').map((r:{id:string})=>String(r.id))};
    }
    const {connection,audiences}=await (platform==='google'?listGoogleAdsAudiences():listLinkedInAdsAudiences());
    if(!connection.customer_id||connection.status!=='connected')throw Error();
    return {account:connection.customer_id,ids:audiences.map(x=>x.id),selected:connection.verified_at?connection.audience?.id:undefined};
  } catch {return {account:'',ids:[],error:true}}
}
export function AudienceReview({
  code,
  selected,
  saved,
  disabled,
  edit,
  change,
  connect,
}: {
  code: string;
  selected: string[];
  saved: string[];
  disabled: boolean;
  edit: boolean;
  change: (channels: string[]) => void;
  connect: (provider: "google-ads" | "linkedin-ads" | "meta-ads") => string;
}) {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, reload] = useState(0);
  const [source, setSource] = useState("");
  const [stage, setStage] = useState("");
  const [operation, setOperation] = useState("audience_add");
  const [lists, setLists] = useState<Record<string, string>>({});
  const chosen = providers.filter((p) => selected.includes(p + "_audience"));
  const dirty = providers.some(
    (p) =>
      selected.includes(p + "_audience") !== saved.includes(p + "_audience"),
  );
  const rules = data?.rules.filter((r) => r.play_code === code) || [];
  const enabled =
    edit && (chosen.length > 0 || saved.some((c) => c.endsWith("_audience")));
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setError("");
    setData(undefined);
    workspaceFetch("/v1/audience-reviews", {
      credentials: "include",
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error("Audience lists could not load.");
        const result = await r.json();
        if (!controller.signal.aborted) setData(result);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not load the lists for this workspace.");
      });
    return () => controller.abort();
  }, [enabled, version]);
  const [inventory, setInventory] = useState<Partial<Record<Provider,Found>>>({});
  const scope = enabled && !dirty ? chosen.join(',') : '';
  useEffect(()=>{
    let current=true;
    setInventory({});setLists({});
    if(scope)for(const p of scope.split(',') as Provider[]){
      void discover(p).then(info=>{if(current)setInventory(old=>({...old,[p]:info}))});
    }
    return ()=>{current=false};
  },[scope,version,code]);
  useEffect(()=>{
    const active=data?.sources.filter(s=>s.status==='active')||[];
    if(active.length===1)setSource(active[0].id);
  },[data]);
  const options = (p: Provider) => data?.targets.filter(t=>{
    const found=inventory[p];
    return t.platform===p && !!found?.account && found.ids.includes(t.target)
      && (!t.account||t.account===found.account)
      && (p!=='google'||(found.selected===t.target&&(operation==='audience_remove'||t.terms)));
  })||[];
  const selection=(p:Provider)=>{
    const rows=options(p);
    return lists[p]??(rows.length===1&&rows[0].account===inventory[p]?.account?rows[0].id:'');
  };
  const ready =
    !!data?.sources.some((s) => s.status === "active" && s.id === source) &&
    stage.trim() &&
    chosen.length &&
    chosen.every((p) => options(p).some((t) => t.id === selection(p)));
  async function save(input: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      setData(await connectorPost("/v1/audience-reviews", input));
      setStage("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to save the audience review.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ar-panel">
      <h3>Audience sync</h3>
      <p>
        Choose one or more platforms for the same audience. Meta is read-only.
      </p>
      <div className="ar-platforms">
        {providers.map((p) => (
          <label key={p} className={chosen.includes(p) ? "ar-picked" : ""}>
            <input
              type="checkbox"
              disabled={disabled || busy}
              checked={chosen.includes(p)}
              onChange={(e) =>
                change(
                  e.target.checked
                    ? [...selected, p + "_audience"]
                    : selected.filter((c) => c !== p + "_audience"),
                )
              }
            />
            <img
              width="22"
              height="22"
              alt=""
              src={"/assets/provider-logos/" + p + "_ads.png"}
            />
            {names[p]}
          </label>
        ))}
      </div>
      {!!chosen.length && (
        <p>
          {chosen.length} selected · Review only. No contacts will be uploaded.
        </p>
      )}
      {enabled && data && !dirty && !!chosen.length && (
        <>
          <div className="ar-fields">
            <label>
              CRM source
              <select
                disabled={busy}
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                <option value="">Choose active source</option>
                {data.sources
                  .filter((s) => s.status === "active")
                  .map((s) => (
                    <option value={s.id} key={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              When stage equals
              <input
                disabled={busy}
                placeholder="e.g. SQL"
                maxLength={80}
                value={stage}
                onChange={(e) => setStage(e.target.value)}
              />
            </label>
            <label>
              Review action
              <select
                disabled={busy}
                value={operation}
                onChange={(e) => setOperation(e.target.value)}
              >
                <option value="audience_add">Add members</option>
                <option value="audience_remove">Remove members</option>
              </select>
            </label>
          </div>
          {!data.sources.some((s) => s.status === "active") && (
            <p>
              Waiting for an active CRM import. You can save the strategy now.
            </p>
          )}
          {chosen.map((p) => (
            <div className="ar-line" key={p}>
              <strong>{names[p]}</strong>
              {options(p).length ? (
                <select
                  aria-label={names[p] + " audience"}
                  disabled={busy}
                  value={selection(p)}
                  onChange={(e) => setLists({ ...lists, [p]: e.target.value })}
                >
                  <option value="">Select list</option>
                  {options(p).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} · {t.target}
                    </option>
                  ))}
                </select>
              ) : (
                <span>{!inventory[p]?'Checking connected lists…':inventory[p]?.error?'Verify the advertiser in Connections':inventory[p]?.ids.length?inventory[p]?.ids.length+' found · No verified saved destination':'No lists found'}</span>
              )}
              <a href={connect(`${p}-ads`)}>Connections ↗</a>
            </div>
          ))}
          <p>
            New imports are checked against matching accounts and the selected
            stage. Adds require ad data and personalization consent. Only saved lists found on the selected advertiser are shown. Check any suggested list before saving.
          </p>
          <button type="button" className="dm-button" disabled={busy} onClick={()=>reload(v=>v+1)}>Recheck lists</button>
          {!dirty && (
            <button
              type="button"
              className="dm-button"
              disabled={!ready || busy || disabled}
              onClick={() =>
                save({
                  play_code: code,
                  source_id: source,
                  stage: stage.trim(),
                  outcome: operation,
                  targets: chosen.map(selection),
                })
              }
            >
              Start automatic review
            </button>
          )}
        </>
      )}
      {enabled && error && (
        <p role="alert">
          {error}{" "}
          <button type="button" onClick={() => reload((v) => v + 1)}>
            Refresh lists
          </button>
        </p>
      )}
      {rules.map((r) => (
        <div key={r.id} className="ar-result">
          <strong>
            {data?.sources.find((s) => s.id === r.source_id)?.name} · {r.stage}{" "}
            · {r.outcome === "audience_add" ? "Add" : "Remove"}
          </strong>
          <p>
            {r.mode === "paused"
              ? "Paused"
              : r.targets.length !== saved.filter(c=>c.endsWith("_audience")).length ||
                  r.targets.some(
                    (id) =>
                      !data?.targets.some(t=>t.id===id && saved.includes(t.platform+"_audience")),
                  )
                ? "Waiting for original platforms"
                : "Review only"}
          </p>
          {r.targets.map((id) => {
            const t = data?.targets.find((t) => t.id === id);
            return (
              <div key={id}>
                {t
                  ? names[t.platform as Provider] + " · " + t.name
                  : "List unavailable"}{" "}
                —{" "}
                {r.counts
                  .filter((c) => c.target === id)
                  .map(
                    (c) =>
                      c.total +
                      " " +
                      (c.state === "ready" ? "eligible" : c.state),
                  )
                  .join(", ") || "No records yet"}
              </div>
            );
          })}
          <button
            type="button"
            className="dm-button"
            disabled={busy || disabled}
            onClick={() =>
              save({
                rule: r.id,
                revision: r.revision,
                mode: r.mode === "paused" ? "review" : "paused",
              })
            }
          >
            {r.mode === "paused" ? "Resume review" : "Pause review"}
          </button>
        </div>
      ))}
    </div>
  );
}
