import {useEffect, useState} from 'react';
import type {MouseEvent} from 'react';
import {AlertTriangle, ArrowRight, CircleCheck, Link2, ScrollText, Unplug} from 'lucide-react';
import {approvePlaybookSkill, fetchPlaybookSkills, fetchPlaybookRuns} from '../services/api';
import type {PlaybookRun} from '../services/api';
import type {ActiveNavTab} from '../types';
import './playbook-skills.css';

const operations: Record<string, string> = {
  list: 'Verify static list',
  lookup: 'Find lead IDs',
  membership: 'Read membership',
  membership_page: 'Read membership pages',
  membership_count: 'Count members',
  add: 'Add members',
  remove: 'Remove members',
};

export function PlaybookSkillPanel({
  refreshKey,
  onApproved,
  embedded = false,
  onNavigateTab,
}: {
  refreshKey: number;
  onApproved: () => void;
  embedded?: boolean;
  onNavigateTab?: (tab: ActiveNavTab) => void;
}) {
  const [catalog, setCatalog] = useState<Awaited<ReturnType<typeof fetchPlaybookSkills>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    fetchPlaybookSkills().then(next => {if (current) {setCatalog(next); setError('');}})
      .catch(cause => {if (current) setError(cause.message);});
    return () => {current = false;};
  }, [refreshKey]);

  const binding = catalog?.marketo;
  const boundToolEntries = binding ? Object.entries(binding.tools) : [];
  const configured = Boolean(binding && (binding.ready || binding.bound || boundToolEntries.length > 0));
  const adobeMcpVerified = Boolean(binding && (binding.ready || (boundToolEntries.length > 0 && binding.missing.length === 0)));

  async function approve() {
    if (!catalog || busy) return;
    setBusy(true);
    setError('');
    try {
      const marketo = await approvePlaybookSkill(catalog.marketo.skill_digest, catalog.marketo.tool_digest);
      setCatalog({...catalog, marketo});
      onApproved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not approve the skill.');
    } finally {
      setBusy(false);
    }
  }

  const handleConnectionsNav = (event: MouseEvent<HTMLAnchorElement>) => {
    if (onNavigateTab) {
      event.preventDefault();
      onNavigateTab('CONNECTORS');
    }
  };

  const statusBadgeText = !binding
    ? 'Checking'
    : binding.ready
      ? 'Tools approved'
      : adobeMcpVerified
        ? 'Approval required'
        : binding.bound
          ? 'Approval out of date'
          : 'Setup required';

  const content = (
    <>
      {!embedded && (
        <div className="dm-section-heading">
          <div>
            <h2 id="pb-skill-title">Marketo static-list skill</h2>
            <p className="dm-muted">
              Review the connected tools and approve the skill used for list updates.
            </p>
          </div>
          <a href="#connections" onClick={handleConnectionsNav} className="dm-button dm-button-secondary">
            <Link2 size={15} /> Manage Connections
          </a>
        </div>
      )}

      {error && <p role="alert" className="dm-notice dm-notice-warning">{error}</p>}
      {!binding && !error && <p className="dm-muted" role="status">Checking verified Adobe MCP connection and published skill…</p>}

      {binding && (
        <div className={embedded ? 'rounded-lg border border-[#e2e8f0] bg-[#f8fafc]/70 p-4' : 'pb-skill-connection'}>
          <div className="pb-skill-heading">
            <div>
              <h3>Marketo list updates</h3>
              <p className="dm-muted">
                {binding.ready
                  ? 'The skill and tools are approved. Each list still needs a mapping and delivery permission.'
                  : adobeMcpVerified
                    ? 'Review the read and write tools before approving this version for list updates.'
                    : 'Connect and verify the Adobe MCP server in Connections to unlock verified Marketo static-list writes.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={binding.ready ? 'dm-badge dm-badge-ready' : 'dm-badge'}>
                {binding.ready ? <CircleCheck size={14} /> : <Unplug size={14} />}
                {statusBadgeText}
              </span>
              {embedded && (
                <a href="#connections" onClick={handleConnectionsNav} className="dm-button dm-button-secondary">
                  <Link2 size={14} /> Manage Connections
                </a>
              )}
            </div>
          </div>

          {boundToolEntries.length > 0 && <ol className="skill-tools mt-3 bg-white" aria-label="Adobe MCP tool permissions">
            {boundToolEntries.map(([key,tool])=><li key={key}>
              <strong>{['add','remove'].includes(key)?'Write':'Read'} · {operations[key]||key}</strong>
              <code>{tool}</code>
            </li>)}
          </ol>}
          {binding.missing.length > 0 && (
            <div role="status" className="mt-3 rounded-md border border-[#fde68a] bg-[#fffbeb] px-3 py-2.5 text-xs text-[#92400e]">
              <p className="flex items-center gap-1.5 font-semibold text-[#78350f]">
                <AlertTriangle size={14} className="shrink-0 text-[#b45309]" />
                Required tools unavailable
              </p>
              <p className="mt-1">
                {configured
                  ? `Required capabilities: ${binding.missing.map(item => operations[item] || item).join(', ')}.`
                  : `${binding.missing.map(item => operations[item] || item).join('. ')}.`}
              </p>
            </div>
          )}

          {!binding.ready && binding.missing.length === 0 && catalog.can_approve && (
            <div className="pb-skill-actions">
              <button
                type="button"
                className="dm-button dm-button-primary"
                disabled={busy}
                onClick={() => void approve()}
              >
                {busy ? 'Approving…' : 'Approve current skill and tools'}
              </button>
              <span className="dm-muted">
                Pins version {binding.skill_digest ? binding.skill_digest.slice(7, 19) : 'current'} and
                the verified Adobe MCP tools for enabled static-list mappings.
              </span>
            </div>
          )}

          {!binding.ready && binding.missing.length === 0 && !catalog.can_approve && (
            <p className="dm-muted mt-2">
              Workspace owner permission is required to approve the current Marketo skill and tools.
            </p>
          )}

          <details className="pb-skill-details">
            <summary>
              <ScrollText size={15} /> Version and tool details ({boundToolEntries.length} discovered
              {binding.skill_digest ? ` · ${binding.skill_digest.slice(7, 19)}` : ''})
            </summary>
            <dl>
              <div>
                <dt>Adobe MCP connection</dt>
                <dd>{binding.ready ? 'Verified & approved' : adobeMcpVerified ? 'Verified · awaiting owner approval' : binding.bound ? 'Previous approval · incomplete tools' : 'Not connected'}</dd>
              </div>
              <div>
                <dt>Published skill</dt>
                <dd>{binding.skill_uri || 'Not reported'}</dd>
              </div>
              <div>
                <dt>Published version</dt>
                <dd aria-label={binding.skill_digest}>
                  {binding.skill_digest ? binding.skill_digest.slice(7, 19) : 'Not recorded'}
                </dd>
              </div>
            </dl>
            {catalog.procedure && <pre className="pb-procedure">{catalog.procedure}</pre>}
            {catalog.skills.length > 0 && (
              <div className="mt-3 border-t border-[#e2e8f0] pt-3">
                <p className="text-xs font-semibold text-[#334155]">
                  Published MCP skills ({catalog.skills.length})
                </p>
                <ul>
                  {catalog.skills.map(skill => (
                    <li key={skill.uri}>
                      <strong>{skill.frontmatter.name.replaceAll('-', ' ')}</strong>
                      <p className="dm-muted">{skill.frontmatter.description}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </details>
        </div>
      )}
    </>
  );

  if (embedded) {
    return (
      <div className="pb-skill-embedded" aria-label="Marketo static-list executing skill">
        {content}
      </div>
    );
  }

  return (
    <section className="dm-panel pb-skill-panel" aria-labelledby="pb-skill-title">
      {content}
    </section>
  );
}

export function PlaybookRunHistory({
  demandUnitKey,
  refreshKey,
  onLatestRun,
}: {
  demandUnitKey: string;
  refreshKey: number;
  onLatestRun?: (run: PlaybookRun | null) => void;
}) {
  const [runs, setRuns] = useState<PlaybookRun[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchPlaybookRuns(demandUnitKey).then(result => {
      if (active) {
        setRuns(result.runs);
        onLatestRun?.(result.runs[0] || null);
      }
    })
      .catch(reason => {
        if (active) {
          setError(reason.message);
          onLatestRun?.(null);
        }
      })
      .finally(() => {if (active) setLoading(false);});
    return () => {active = false;};
  }, [demandUnitKey, refreshKey]);

  return <section className="dm-panel" id="playbook-runs" aria-labelledby="pb-runs-title">
    <div className="dm-section-heading"><h2 id="pb-runs-title">Run history &amp; provider readback</h2><a href="#tasks" className="dm-text-link">Operational activity <ArrowRight size={14}/></a></div>
    {error && <p role="alert" className="dm-notice dm-notice-warning">{error}</p>}
    {loading ? <p className="dm-muted" role="status">Loading playbook runs…</p> : !error && (runs.length ? (
      <div className="pb-receipt-table">
        <table><thead><tr><th scope="col">Run</th><th scope="col">Destination</th><th scope="col">Result</th>
          <th scope="col">Confirmed</th><th scope="col">Unverified</th></tr></thead>
          <tbody>{runs.map(run => <tr key={run.run_id}>
            <td>{new Date(run.completed_at).toLocaleString()}<small>{run.run_id}</small></td>
            <td>Marketo list #{run.marketo_list_id}<small>{run.transport === 'mcp' ? `Adobe MCP · ${run.skill_digest?.slice(7, 19) || 'Skill recorded'}` : 'Legacy run'}</small></td>
            <td className="capitalize">{run.status?.replaceAll('_', ' ') || 'Recorded'}<small>{run.action}</small></td>
            <td>{run.applied_count}<small>{run.added_count ?? '—'} added · {run.removed_count ?? '—'} removed</small></td>
            <td>{Math.max(run.requested_count - run.applied_count, run.skipped_count)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    ) : <p className="dm-empty">No membership receipts for this demand unit.</p>)}
  </section>;
}
