import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { intakeStatus } from '../services/api';

export function IntakeSources() {
  const [snapshot, set] = useState<Awaited<ReturnType<typeof intakeStatus>>>();
  const [version, refresh] = useState(0);
  const [status, update] = useState('Loading sources…');
  useEffect(() => {
    const controller = new AbortController();
    update('Loading sources…');
    intakeStatus(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        set(result);
        update('');
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          set(undefined);
          update('Source status unavailable. Try refreshing.');
        }
      });
    return () => controller.abort();
  }, [version]);
  const runs = new Map(snapshot?.health?.map((r) => [r.connection_id, r]));
  return (
    <section className="intake-box" aria-label="Data imports">
      <div className="connections-section-heading">
        <div>
          <h2>Data imports</h2>
          <p>
            Latest source runs into this workspace. Audience delivery is
            separate.
          </p>
        </div>
        <button
          type="button"
          className="connection-button"
          onClick={() => refresh((n) => n + 1)}
          disabled={status.startsWith('Loading')}
        >
          <RefreshCw size={14} /> Refresh imports
        </button>
      </div>
      {status && <p role="status">{status}</p>}
      {snapshot && (
        <>
          {!snapshot.connections.length && (
            <p className="intake-line">No import connections configured.</p>
          )}
          {snapshot.connections.map((c) => {
            const run = runs.get(c.connection_id);
            const label = snapshot.sources.find(
              (s) => s.source_type === c.source_type,
            )?.label;
            return (
              <div key={c.connection_id} className="intake-line">
                <div>
                  <strong>{c.name}</strong> · {label || c.source_type}
                  <br />
                  <small>
                    {c.status.replaceAll('_', ' ')} ·{' '}
                    {c.last_tested_at
                      ? 'Tested ' + new Date(c.last_tested_at).toLocaleString()
                      : 'No test recorded'}
                  </small>
                </div>
                {run?.run_status ? (
                  <div>
                    {run.run_status} ·{' '}
                    {new Date(
                      run.finished_at || run.started_at,
                    ).toLocaleString()}
                    <br />
                    <small>
                      {run.rows_intake} accepted · {run.rows_duplicate}{' '}
                      duplicates · {run.rows_dead} rejected
                    </small>
                  </div>
                ) : (
                  <small>
                    {run ? 'No runs yet' : 'Run history unavailable'}
                  </small>
                )}
              </div>
            );
          })}
          <details>
            <summary>Supported sources ({snapshot.sources.length})</summary>
            {snapshot.sources.map((s) => (
              <div key={s.source_type} className="intake-line">
                <span>{s.label}</span>
                <small>
                  {s.resources
                    .map((r) => r.name.replaceAll('_', ' '))
                    .join(' · ') || 'Configured per connection'}
                </small>
              </div>
            ))}
          </details>
        </>
      )}
    </section>
  );
}
