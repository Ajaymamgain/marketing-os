import React, { useEffect, useState } from 'react';
import { ChevronDown, CircleCheck, CirclePause, Clock3, TriangleAlert } from 'lucide-react';
import { workspaceFetch } from '../demo/demoFetch';

type Check = {
  platform: 'google' | 'linkedin' | 'meta';
  state: string;
  name: string;
  account: string;
  target: string;
  message: string;
  updated: string;
  reference?: string;
};
const names = { google: 'Google Ads', linkedin: 'LinkedIn', meta: 'Meta' };
function status(row: Check) {
  switch (row.state) {
    case 'processed': return { label: 'Processed', Icon: CircleCheck, tone: 'good' };
    case 'accepted': return { label: 'Processing', Icon: Clock3, tone: 'wait' };
    case 'sending': return { label: 'Sending', Icon: Clock3, tone: 'wait' };
    case 'blocked': return { label: row.platform === 'meta' ? 'Read only' : 'Blocked', Icon: CirclePause, tone: 'hold' };
    case 'failed': return { label: 'Rejected', Icon: TriangleAlert, tone: 'bad' };
    default: return { label: 'Check receipt', Icon: TriangleAlert, tone: 'bad' };
  }
}

export function AudienceChecks() {
  const [checks, setChecks] = useState<Check[]>([]);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    async function refresh() {
      try {
        const response = await workspaceFetch('/v1/audience-reviews', {credentials:'include', signal:controller.signal});
        if (!response.ok) throw Error();
        const rows: Check[] = (await response.json()).sample_checks || [];
        if (controller.signal.aborted) return;
        setChecks(rows);
        setError(false);
        if (rows.some(r => ['accepted','sending'].includes(r.state))) {
          timer = window.setTimeout(refresh, 60000);
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void refresh();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [version]);
  if (error) return <div className="ac-error" role="status">Audience checks unavailable. <button type="button" onClick={()=>setVersion(v=>v+1)}>Retry</button></div>;
  if (!checks.length) return null;
  return <details className="ac-box">
    <summary>
      <strong>Audience test</strong>
      <span className="ac-states">{checks.map(row => {
        const {label, Icon, tone} = status(row);
        return <span key={row.platform} className="ac-state">
          <img src={'/assets/provider-logos/'+row.platform+'_ads.png'} alt=""/>{names[row.platform]}
          <span data-tone={tone}><Icon size={14} aria-hidden/>{label}</span>
        </span>;
      })}</span>
      <ChevronDown size={16} aria-hidden/>
    </summary>
    <div className="ac-info">
      <p>Latest workspace test with a synthetic contact. A processed request does not confirm an audience match.</p>
      {checks.map(row => <div className="ac-detail" key={row.platform}>
        <div><b>{names[row.platform]}</b><small>Account {row.account}</small></div>
        <div>{row.name && <strong>{row.name}</strong>}<p>{row.message}</p>
          {row.reference && <small>Receipt <code>{row.reference}</code></small>}
        </div>
        <time dateTime={row.updated}>{new Date(row.updated).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</time>
      </div>)}
    </div>
  </details>;
}
