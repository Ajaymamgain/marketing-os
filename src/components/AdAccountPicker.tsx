import React, { useEffect, useState } from 'react';
import { Check, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { AccessibleAdAccount, discoverAdAccounts } from '../services/api';

interface Props {
  provider: 'google-ads' | 'linkedin-ads';
  selected?: string | null;
  disabled: boolean;
  onSelect: (account: AccessibleAdAccount) => void;
}

export function AdAccountPicker({provider, selected, disabled, onSelect}: Props) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof discoverAdAccounts>>>();
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    let active = true;
    setError('');
    setResult(undefined);
    const timer = window.setTimeout(() => {
      discoverAdAccounts(provider).then(data => {
        if (active) setResult(data);
      }).catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load accounts.');
      });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [provider, revision]);

  const loading = !result && !error;
  const search = query.trim().toLowerCase();
  const matches = result?.accounts.filter(account =>
    account.name.toLowerCase().includes(search) ||
    [account.id, account.manager_id].some(id => id && id.includes(search.replace(/[- ]/g, '')))
  ) || [];
  return (
    <div className="ad-picker">
      <div className="ad-picker-toolbar">
        <strong aria-live="polite">{loading ? 'Finding accounts…' : result ? `Accessible accounts (${result.accounts.length})` : 'Account discovery'}</strong>
        <button type="button" className="dm-text-button" disabled={disabled || loading} onClick={() => setRevision(r => r + 1)}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''}/> Reload accounts
        </button>
      </div>
      {error && <p className="ad-picker-warning" role="alert">{error}</p>}
      {result && result.incomplete_managers.length > 0 &&
        <p className="ad-picker-warning" role="status">Partial results. Google denied hierarchy access for {result.incomplete_managers.join(', ')}.</p>}
      {result && result.accounts.length === 0 && <p role="status">No ad accounts are visible to this login. Check the account role or reconnect with another login.</p>}
      {!!result?.accounts.length && <>
        <label className="ad-picker-search">
          <Search size={16}/>
          <input type="search" value={query} onChange={event => setQuery(event.target.value)}
            aria-label="Search ad accounts" placeholder="Search by account name or ID"/>
        </label>
        <div className="ad-picker-list" role="group" aria-label="Choose an account to verify">
          {matches.map(account =>
            <button type="button" key={account.id} disabled={disabled} onClick={() => onSelect(account)}
              aria-current={account.id === selected ? 'true' : undefined}>
              <span><strong>{account.name}</strong>
                <small>{account.id}{account.manager ? ' · Manager' : ''}{account.manager_id && ` · Via ${account.manager_id}`}{account.status && ` · ${account.status.replaceAll('_', ' ').toLowerCase()}`}</small>
              </span>
              {account.id === selected ? <Check size={17} aria-label="Selected"/> : <ChevronRight size={17}/>}
            </button>)}
          {!matches.length && <p role="status">No matching accounts. Try a different name or ID.</p>}
        </div>
        <p>Choose an account to verify access and load its audiences.</p>
      </>}
    </div>
  );
}
