import React, { useEffect, useState } from 'react';
import {
  ApiDecisionControl,
  fetchApiDecisionControl,
  saveApiDecisionControl,
} from '../services/api';
export function ApiDecisionsControl() {
  const [current, setCurrent] = useState<ApiDecisionControl | null>(null),
    [draft, setDraft] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    fetchApiDecisionControl()
      .then((data) => {
        if (active) {
          setCurrent(data);
          setDraft(data.enabled);
        }
      })
      .catch((cause) => {
        if (active) setError(cause.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function save() {
    if (!current) return;
    setBusy(true);
    setError('');
    try {
      const result = await saveApiDecisionControl(draft, current.revision);
      setCurrent({ ...result, can_edit: current.can_edit });
      setDraft(result.enabled);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Decision settings could not save',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="api-decision-control"
      aria-label="Automatic decision settings"
    >
      <div>
        <strong>
          Automatic decisions{' '}
          <span
            className={
              current?.enabled && !current.credits_blocked ? 'is-on' : 'is-off'
            }
          >
            {current
              ? current.enabled && current.credits_blocked
                ? 'On hold'
                : current.enabled
                  ? 'On'
                  : 'Off'
              : error ? 'Unavailable' : 'Checking'}
          </span>
        </strong>
        <p>
          {!current ? (error ? 'Saved settings could not be verified.' : 'Checking saved settings…')
            : current.enabled && current.credits_blocked
              ? 'Add credits before resuming. Imports and existing scores remain available.'
              : 'Controls recommendations, research and segment classification. Data imports run separately.'}
        </p>
        {current && !current.can_edit && <small>Only a workspace owner can change this setting.</small>}
        {draft !== current?.enabled && current && (
          <small>
            Unsaved change · Automatic decisions remain{' '}
            {current.enabled ? 'on' : 'off'} until you save.
          </small>
        )}
        {error && (
          <p role="alert" className="api-control-error">
            {error}
          </p>
        )}
      </div>
      <div>
        <button
          type="button"
          className="api-switch"
          role="switch"
          aria-checked={draft}
          aria-label="Enable automatic decisions"
          disabled={!current?.can_edit || busy}
          onClick={() => setDraft(!draft)}
        >
          <span />
        </button>
        {current?.can_edit && (draft !== current.enabled || (draft && current.credits_blocked)) && (
          <button
            type="button"
            className="dm-button dm-button-primary"
            disabled={
              busy ||
              (draft === current.enabled && !(draft && current.credits_blocked))
            }
            onClick={() => void save()}
          >
            {busy
              ? 'Saving…'
              : draft && current.credits_blocked
                ? 'Resume decisions'
                : 'Save'}
          </button>
        )}
      </div>
    </section>
  );
}
