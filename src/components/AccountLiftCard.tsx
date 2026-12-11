import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { fetchPlaybookLift, PlaybookLiftResponse } from '../services/api';
import { buildWorkspaceHref } from '../demo/demoMode';
import './playbook-lift.css';

interface AccountLiftCardProps {
  domain: string;
  companyName: string;
}

export const AccountLiftCard: React.FC<AccountLiftCardProps> = ({
  domain,
  companyName,
}) => {
  const [data, setData] = useState<PlaybookLiftResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const retry = useCallback(() => {
    setRetryCount((v) => v + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setData(null);

    fetchPlaybookLift(domain, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setData(next);
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Action evidence could not load.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [domain, retryCount]);

  const hasPilot = Boolean(
    data?.studies?.some((study) => study.mode === 'pilot')
  );
  const hasImported = Boolean(
    data?.studies?.some((study) => study.mode === 'imported')
  );
  const hasSimulation = Boolean(data?.simulation?.scenarios?.length);

  const modeLabel = !data
    ? null
    : hasPilot
      ? 'Live pilot'
      : hasImported
        ? 'Imported holdout study'
        : hasSimulation
          ? 'Simulated study only'
          : 'No study recorded';

  const modeClass = hasPilot
    ? 'is-pilot'
    : hasImported
      ? 'is-imported'
      : hasSimulation
        ? 'is-simulated'
        : '';

  return (
    <section
      className="ci-lift-card"
      aria-labelledby="ci-recommended-action-heading"
    >
      <div className="ci-lift-card-head">
        <div className="ci-lift-card-title">
          <h3 id="ci-recommended-action-heading">Recommended action</h3>
          {modeLabel && (
            <>
              <span aria-hidden="true" className="ci-lift-mode">
                ·
              </span>
              <span className={`ci-lift-mode ${modeClass}`}>{modeLabel}</span>
            </>
          )}
        </div>
        <a
          href={buildWorkspaceHref({
            hash: 'playbooks',
            params: { playbook_view: 'lift', account: domain },
          })}
          className="ci-lift-link"
        >
          Playbook Lift
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>

      <div className="ci-lift-body">
        {loading ? (
          <p className="ci-lift-muted" role="status">
            Checking action evidence for {companyName}…
          </p>
        ) : error ? (
          <div className="ci-lift-error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="ci-lift-retry"
              onClick={retry}
            >
              Retry
            </button>
          </div>
        ) : data?.account ? (
          <>
            <strong className="ci-lift-label">{data.account.label}</strong>
            <p className="ci-lift-reason">{data.account.reason}</p>
          </>
        ) : (
          <p className="ci-lift-muted">
            No account-specific nurture recommendation is recorded for{' '}
            {companyName}. Review study evidence in Playbook Lift.
          </p>
        )}
      </div>

      <p className="ci-lift-foot">
        Demand priority score ranks fit and activity; Playbook Lift evaluates
        whether one extra Marketo nurture email increases qualified
        opportunities.
        {hasSimulation && !hasImported && !hasPilot
          ? ' Simulated benchmark only — does not establish observed production lift.'
          : ''}
      </p>
    </section>
  );
};
