import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AccountDemandUnit } from '../types';

export interface AccountFocusTarget {
  domain: string;
  unitId?: string | null;
}

export interface AccountSelectionResolution {
  status: 'loading' | 'matched' | 'not_found' | 'default';
  account: AccountDemandUnit | null;
  domainUnits: AccountDemandUnit[];
  requestedDomain: string | null;
  requestedUnitId: string | null;
}

export interface AccountContextValue {
  focusedDomain: string | null;
  focusedUnitId: string | null;
  hasExplicitAccount: boolean;
  accounts: AccountDemandUnit[];
  accountsLoading: boolean;
  drawerAccount: AccountDemandUnit | null;
  focusAccount: (
    target: AccountDemandUnit | AccountFocusTarget,
    options?: { replace?: boolean }
  ) => void;
  clearAccountContext: (options?: { replace?: boolean }) => void;
  openAccountDrawer: (account: AccountDemandUnit) => void;
  closeAccountDrawer: () => void;
  resolveSelection: (
    list?: AccountDemandUnit[],
    loadingOverride?: boolean
  ) => AccountSelectionResolution;
}

export function normalizeAccountDomain(domain: string | null | undefined): string | null {
  if (!domain) return null;
  const cleaned = domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '');
  return cleaned || null;
}

export function readAccountParamsFromLocation(): {
  domain: string | null;
  unitId: string | null;
} {
  try {
    const params = new URLSearchParams(window.location.search);
    const domain = normalizeAccountDomain(params.get('account'));
    const rawUnit = params.get('unit')?.trim() || null;
    return { domain, unitId: rawUnit };
  } catch {
    return { domain: null, unitId: null };
  }
}

export function syncAccountParamsToUrl(
  domain: string | null,
  unitId: string | null,
  replace = false
): void {
  try {
    const url = new URL(window.location.href);
    const normalized = normalizeAccountDomain(domain);
    const currentAccount = normalizeAccountDomain(url.searchParams.get('account'));
    const currentUnit = url.searchParams.get('unit')?.trim() || null;

    if (currentAccount === normalized && currentUnit === (unitId || null)) {
      return;
    }

    if (normalized) {
      url.searchParams.set('account', normalized);
    } else {
      url.searchParams.delete('account');
    }

    if (unitId && normalized) {
      url.searchParams.set('unit', unitId);
    } else {
      url.searchParams.delete('unit');
    }

    if (replace) {
      window.history.replaceState(window.history.state, '', url);
    } else {
      window.history.pushState(window.history.state, '', url);
    }
  } catch {
    // Ignore history write failures in constrained environments
  }
}

export function resolveAccountSelection(
  accounts: AccountDemandUnit[],
  options: {
    focusedDomain: string | null;
    focusedUnitId: string | null;
    loading?: boolean;
  }
): AccountSelectionResolution {
  const { focusedDomain, focusedUnitId, loading = false } = options;

  if (focusedDomain) {
    const domainUnits = accounts.filter(
      (item) => normalizeAccountDomain(item.domain) === focusedDomain
    );

    if (domainUnits.length > 0) {
      const exactUnit = focusedUnitId
        ? domainUnits.find((item) => item.id === focusedUnitId) || null
        : null;
      return {
        status: 'matched',
        account: exactUnit || domainUnits[0],
        domainUnits,
        requestedDomain: focusedDomain,
        requestedUnitId: focusedUnitId,
      };
    }

    if (loading) {
      return {
        status: 'loading',
        account: null,
        domainUnits: [],
        requestedDomain: focusedDomain,
        requestedUnitId: focusedUnitId,
      };
    }

    return {
      status: 'not_found',
      account: null,
      domainUnits: [],
      requestedDomain: focusedDomain,
      requestedUnitId: focusedUnitId,
    };
  }

  if (focusedUnitId) {
    const exactUnit = accounts.find((item) => item.id === focusedUnitId) || null;
    if (exactUnit) {
      const unitDomain = normalizeAccountDomain(exactUnit.domain);
      return {
        status: 'matched',
        account: exactUnit,
        domainUnits: unitDomain
          ? accounts.filter((item) => normalizeAccountDomain(item.domain) === unitDomain)
          : [exactUnit],
        requestedDomain: unitDomain,
        requestedUnitId: focusedUnitId,
      };
    }

    if (loading) {
      return {
        status: 'loading',
        account: null,
        domainUnits: [],
        requestedDomain: null,
        requestedUnitId: focusedUnitId,
      };
    }

    return {
      status: 'not_found',
      account: null,
      domainUnits: [],
      requestedDomain: null,
      requestedUnitId: focusedUnitId,
    };
  }

  const fallback = accounts[0] || null;
  const fallbackDomain = normalizeAccountDomain(fallback?.domain);
  return {
    status: 'default',
    account: fallback,
    domainUnits:
      fallback && fallbackDomain
        ? accounts.filter((item) => normalizeAccountDomain(item.domain) === fallbackDomain)
        : fallback
          ? [fallback]
          : [],
    requestedDomain: null,
    requestedUnitId: null,
  };
}

const AccountContext = createContext<AccountContextValue | null>(null);

interface AccountContextProviderProps {
  accounts: AccountDemandUnit[];
  accountsLoading: boolean;
  drawerAccount: AccountDemandUnit | null;
  onOpenDrawer: (account: AccountDemandUnit) => void;
  onCloseDrawer: () => void;
  children: React.ReactNode;
}

export const AccountContextProvider: React.FC<AccountContextProviderProps> = ({
  accounts,
  accountsLoading,
  drawerAccount,
  onOpenDrawer,
  onCloseDrawer,
  children,
}) => {
  const initial = readAccountParamsFromLocation();
  const [focusedDomain, setFocusedDomain] = useState<string | null>(initial.domain);
  const [focusedUnitId, setFocusedUnitId] = useState<string | null>(initial.unitId);

  useEffect(() => {
    const syncFromUrl = () => {
      const next = readAccountParamsFromLocation();
      setFocusedDomain(next.domain);
      setFocusedUnitId(next.unitId);
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('hashchange', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('hashchange', syncFromUrl);
    };
  }, []);

  const focusAccount = useCallback(
    (
      target: AccountDemandUnit | AccountFocusTarget,
      options?: { replace?: boolean }
    ) => {
      const isDemandUnit = 'id' in target && 'accountName' in target;
      const nextDomain = normalizeAccountDomain(target.domain);
      const nextUnitId = isDemandUnit
        ? target.id
        : target.unitId?.trim() || null;

      setFocusedDomain(nextDomain);
      setFocusedUnitId(nextUnitId);
      syncAccountParamsToUrl(nextDomain, nextUnitId, Boolean(options?.replace));
    },
    []
  );

  const clearAccountContext = useCallback((options?: { replace?: boolean }) => {
    setFocusedDomain(null);
    setFocusedUnitId(null);
    syncAccountParamsToUrl(null, null, Boolean(options?.replace));
  }, []);

  const resolveSelection = useCallback(
    (list?: AccountDemandUnit[], loadingOverride?: boolean) =>
      resolveAccountSelection(list ?? accounts, {
        focusedDomain,
        focusedUnitId,
        loading: loadingOverride ?? accountsLoading,
      }),
    [accounts, accountsLoading, focusedDomain, focusedUnitId]
  );

  const value = useMemo<AccountContextValue>(
    () => ({
      focusedDomain,
      focusedUnitId,
      hasExplicitAccount: Boolean(focusedDomain || focusedUnitId),
      accounts,
      accountsLoading,
      drawerAccount,
      focusAccount,
      clearAccountContext,
      openAccountDrawer: onOpenDrawer,
      closeAccountDrawer: onCloseDrawer,
      resolveSelection,
    }),
    [
      focusedDomain,
      focusedUnitId,
      accounts,
      accountsLoading,
      drawerAccount,
      focusAccount,
      clearAccountContext,
      onOpenDrawer,
      onCloseDrawer,
      resolveSelection,
    ]
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
};

export function useAccountContext(): AccountContextValue {
  const ctx = useContext(AccountContext);
  if (!ctx) {
    throw new Error('useAccountContext must be used within AccountContextProvider');
  }
  return ctx;
}

export const AccountContextNotFound: React.FC<{
  domain?: string | null;
  unitId?: string | null;
  onClearContext: () => void;
  extraAction?: { label: string; onClick: () => void };
}> = ({ domain, unitId, onClearContext, extraAction }) => (
  <section className="ac-not-found" role="status">
    <div className="ac-not-found-body">
      <p className="ac-not-found-kicker">Account context</p>
      <h2>No matching account found</h2>
      <p>
        {domain ? (
          <>
            <strong>{domain}</strong>
            {unitId ? ` (${unitId})` : ''} is not present in the current workspace records or active
            search filter.
          </>
        ) : (
          <>The requested demand unit ({unitId || 'unknown'}) is not available in this workspace.</>
        )}
      </p>
    </div>
    <div className="ac-not-found-actions">
      <button type="button" className="dm-button dm-button-primary" onClick={onClearContext}>
        Browse all accounts
      </button>
      {extraAction && (
        <button type="button" className="dm-button dm-button-secondary" onClick={extraAction.onClick}>
          {extraAction.label}
        </button>
      )}
    </div>
  </section>
);
