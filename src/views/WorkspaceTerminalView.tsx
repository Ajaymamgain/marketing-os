import {WorkspaceSettings,workspaceKey} from '../components/WorkspaceSettings';
import { isDemoMode } from '../demo/demoMode';
import React, { useEffect, useState } from 'react';
import { ShieldCheck, RefreshCw, ArrowRight } from 'lucide-react';
import {
  fetchWorkspaceAccess,
  WorkspaceAccess,
} from '../services/api';

export const WorkspaceTerminalView: React.FC = () => workspaceKey || isDemoMode() ? <WorkspaceSettings demo={isDemoMode()}/> : <LocalAccess/>;
const LocalAccess = () => {
  const demo = isDemoMode();
  const [access, setAccess] = useState<WorkspaceAccess | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setAccess(null);
    setError('');
    fetchWorkspaceAccess()
      .then((session) => {
        if (active) {
          setAccess(session);
        }
      })
      .catch((cause) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Workspace session unavailable.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retry]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <header className="dm-page-heading">
        <div>
          <h1>Workspace access</h1>
          <p>Check your sign-in details and permissions for this workspace.</p>
        </div>
        <button
          type="button"
          className="dm-button"
          onClick={() => setRetry((n) => n + 1)}
          disabled={loading}
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Reload details
        </button>
      </header>

      {loading && (
        <div className="dm-card space-y-4" role="status" aria-label="Checking workspace session">
          <div className="dm-skeleton h-5 w-44" />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="dm-skeleton h-12 w-full" />
            <div className="dm-skeleton h-12 w-full" />
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="dm-notice dm-notice-error flex-wrap items-center justify-between">
          <span>{error}</span>
          <a href="/login" className="dm-text-button">
            Sign in
          </a>
        </div>
      )}

      {access && !loading && (
        <>
          <section className="dm-card">
            <div className="dm-section-title">
              <div>
                <h2>Your workspace</h2>
                <p>Workspace owners can manage connections and publish scoring rules.</p>
              </div>
              <ShieldCheck size={18} className="text-[#15803d]" />
            </div>

            <dl className="mt-5 grid gap-5 border-t border-[#e2e8f0] pt-5 sm:grid-cols-2">
              {[
                [demo ? 'Sample user' : 'Signed in as', access.email],
                ['Workspace', access.tenant_id],
                ['Your role', access.role],
                [
                  'Access mode',
                  demo ? 'Read-only demo' : access.local_workspace
                    ? 'Local development session'
                    : 'Authenticated workspace session',
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="dm-caption">{label}</dt>
                  <dd className="mt-1 break-words text-sm font-medium text-[#0f172a]">{value}</dd>
                </div>
              ))}
            </dl>

            {!demo && access.local_workspace && (
              <div className="dm-notice dm-notice-warning mt-5">
                <p>
                  Local development access is enabled. Public deployment must require sign-in and
                  provision company-specific workspace access.
                </p>
              </div>
            )}
          </section>

          {!demo && !access.local_workspace && (
            <a className="dm-button" href="/security">Account security <ArrowRight size={14}/></a>
          )}
        </>
      )}
    </div>
  );
};
