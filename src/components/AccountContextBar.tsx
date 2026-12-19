import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, ChevronDown, PanelRightOpen, Search, X } from 'lucide-react';
import { AccountDemandUnit } from '../types';
import {
  normalizeAccountDomain,
  useAccountContext,
} from '../context/AccountContext';
import './account-context.css';

interface CompanyOption {
  domain: string;
  name: string;
  units: AccountDemandUnit[];
}

export const AccountContextBar: React.FC<{
  accounts: AccountDemandUnit[];
  loading?: boolean;
}> = ({ accounts, loading = false }) => {
  const {
    focusedDomain,
    focusedUnitId,
    focusAccount,
    clearAccountContext,
    openAccountDrawer,
    resolveSelection,
  } = useAccountContext();

  const [open, setOpen] = useState(false);
  useEffect(() => {
    const choose = () => {
      containerRef.current?.scrollIntoView({block:'nearest'});
      setQuery('');
      setOpen(true);
    };
    window.addEventListener('dm:choose-account',choose);
    return () => window.removeEventListener('dm:choose-account',choose);
  }, []);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const companies = useMemo<CompanyOption[]>(() => {
    const map = new Map<string, CompanyOption>();
    for (const acc of accounts) {
      const domain = normalizeAccountDomain(acc.domain);
      if (!domain) continue;
      const existing = map.get(domain);
      if (existing) {
        existing.units.push(acc);
      } else {
        map.set(domain, {
          domain,
          name: acc.accountName || domain,
          units: [acc],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [accounts]);

  const resolution = useMemo(
    () => resolveSelection(accounts, loading),
    [resolveSelection, accounts, loading]
  );

  const focusedCompany = useMemo(
    () => (focusedDomain ? companies.find((c) => c.domain === focusedDomain) || null : null),
    [companies, focusedDomain]
  );

  const filteredCompanies = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return companies;
    return companies.filter(
      (company) =>
        company.name.toLowerCase().includes(term) ||
        company.domain.toLowerCase().includes(term)
    );
  }, [companies, query]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const activeUnit = resolution.status === 'matched' ? resolution.account : null;

  const triggerPrimaryLabel = focusedCompany
    ? focusedCompany.name
    : focusedDomain
      ? focusedDomain
      : 'All accounts';

  const triggerSubLabel = focusedCompany
    ? focusedCompany.domain
    : focusedDomain
      ? resolution.status === 'loading'
        ? 'Checking workspace…'
        : 'Not in current list'
      : accounts.length
        ? `${companies.length} ${companies.length===1?'company':'companies'}`
        : 'No account focused';

  const handleSelectCompany = (company: CompanyOption) => {
    const primaryUnit = company.units[0];
    focusAccount({
      domain: company.domain,
      unitId: primaryUnit?.id ?? null,
    });
    setOpen(false);
    setQuery('');
  };

  const handleClear = () => {
    clearAccountContext();
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="ac-bar" role="region" aria-label="Account context">
      <div className="ac-bar-left" ref={containerRef}>
        <span className="sr-only" id="ac-context-label">Account</span>

        <div className="ac-picker-wrap">
          <button
            type="button"
            className={`ac-trigger ${focusedDomain ? 'is-focused' : ''}`}
            aria-label={`Account: ${triggerPrimaryLabel}`}
            aria-expanded={open}
            aria-haspopup="listbox"
            onClick={() => setOpen((prev) => !prev)}
          >
            <Building2 size={15} aria-hidden="true" />
            <span className="ac-trigger-text">
              <strong className="ac-trigger-name">{triggerPrimaryLabel}</strong>
              <span className="ac-trigger-domain">{triggerSubLabel}</span>
            </span>
            <ChevronDown size={15} className="ac-trigger-chevron" aria-hidden="true" />
          </button>

          {open && (
            <div className="ac-popover" role="dialog" aria-label="Choose account context">
              <label className="ac-search">
                <Search size={14} aria-hidden="true" />
                <span className="sr-only">Filter accounts</span>
                <input
                  ref={inputRef}
                  type="search"
                  placeholder="Search account name or domain…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>

              <ul className="ac-options" role="listbox" aria-label="Workspace accounts">
                <li>
                  <button
                    type="button"
                    role="option"
                    aria-selected={!focusedDomain}
                    className={`ac-option ${!focusedDomain ? 'is-selected' : ''}`}
                    onClick={handleClear}
                  >
                    <span className="ac-option-main">
                      <strong>All accounts</strong>
                      <small>Clear account focus across views</small>
                    </span>
                  </button>
                </li>
                {filteredCompanies.map((company) => {
                  const selected = focusedDomain === company.domain;
                  return (
                    <li key={company.domain}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`ac-option ${selected ? 'is-selected' : ''}`}
                        onClick={() => handleSelectCompany(company)}
                      >
                        <span className="ac-option-main">
                          <strong>{company.name}</strong>
                          <small>{company.domain}</small>
                        </span>
                        {company.units.length > 1 && (
                          <span className="ac-option-units">{company.units.length} units</span>
                        )}
                      </button>
                    </li>
                  );
                })}
                {filteredCompanies.length === 0 && (
                  <li className="ac-options-empty">
                    {loading ? 'Loading accounts…' : 'No accounts match your search.'}
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>

        {focusedCompany && focusedCompany.units.length > 1 && (
          <label className="ac-unit-select">
            <span className="sr-only">Demand unit</span>
            <select
              aria-label="Demand unit"
              value={activeUnit?.id || focusedUnitId || focusedCompany.units[0]?.id || ''}
              onChange={(event) =>
                focusAccount({
                  domain: focusedCompany.domain,
                  unitId: event.target.value,
                })
              }
            >
              {focusedCompany.units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.solutionTarget || unit.id}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="ac-bar-actions">
        {activeUnit && (
          <button
            type="button"
            className="ac-action-btn"
            onClick={() => openAccountDrawer(activeUnit)}
          >
            <PanelRightOpen size={14} aria-hidden="true" />
            <span>View account</span>
          </button>
        )}
        {focusedDomain && (
          <button
            type="button"
            className="ac-action-btn ac-clear-btn"
            onClick={handleClear}
          >
            <X size={14} aria-hidden="true" />
            <span>All accounts</span>
          </button>
        )}
      </div>
    </div>
  );
};
