import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  LayoutGrid,
  List,
  Map as MapIcon,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  CompanyResearchFact,
  fetchIntelligence,
  fetchIntelligenceDetail,
  fetchIntelligenceNews,
  IntelligenceDetail,
  IntelligenceNews,
  IntelligencePortfolio,
} from '../services/api';
import './company-intelligence.css';
import { AdIntelligencePanel } from './AdIntelligencePanel';
import { AccountIntelligenceSummary } from './AccountIntelligenceSummary';
import { assessAccount } from '../scoring/intelligence-assessment';
import { IntelligencePortfolioMap } from '../components/IntelligencePortfolioMap';
import { IntelligenceDensityView } from '../components/IntelligenceDensityView';
import { AccountQuickViewModal } from '../components/AccountQuickViewModal';
import { AccountLiftCard } from '../components/AccountLiftCard';
import {
  AccountContextNotFound,
  normalizeAccountDomain,
  useAccountContext,
} from '../context/AccountContext';
import { AccountDemandUnit, TelemetrySignal } from '../types';

type Mode = 'overview' | 'enrichment' | 'lookalikes' | 'news' | 'ads';
type PortfolioView = 'list' | 'map' | 'density';

interface CompanyIntelligenceViewProps {
  signals?: TelemetrySignal[];
  accounts?: AccountDemandUnit[];
  onOpenFullDrawer?: (account: AccountDemandUnit) => void;
}

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
const DEFAULT_LIST_PAGE_SIZE = 25;

const labels: Record<string, string> = {
  business_description: 'Company overview',
  industry: 'Industry',
  headquarters: 'Headquarters',
  founded: 'Founded',
  company_status: 'Company status',
  employee_count: 'Employees',
  products: 'Products & offerings',
  target_customers: 'Target customers',
  leadership: 'Founders & leadership',
  funding: 'Funding & latest round',
  investors: 'Investors',
  pricing: 'Public pricing',
  competitors: 'Reported competitive context',
  partnerships: 'Partnerships',
  market_position: 'Market position',
};

const displayDate = (value?: string | null) =>
  value
    ? new Intl.DateTimeFormat('en', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(value))
    : 'Not recorded';

function sources(fact?: CompanyResearchFact) {
  return (
    <div className="ci-sources">
      {fact?.source_urls.map((url, i) => (
        <a key={url} href={url} target="_blank" rel="noopener noreferrer">
          {new URL(url).hostname.replace(/^www\./, '')}
          {fact.source_urls.length > 1 ? ` · ${i + 1}` : ''}
          <ArrowUpRight size={12} />
        </a>
      ))}
    </div>
  );
}

function Fact({ name, fact }: { name: string; fact?: CompanyResearchFact }) {
  return (
    <section className="ci-fact">
      <h3>{name}</h3>
      <p className={!fact?.value ? 'ci-muted' : ''}>
        {fact?.value || 'Not established by this research.'}
      </p>
      {sources(fact)}
      {fact?.as_of && <small>Evidence as of {displayDate(fact.as_of)}</small>}
    </section>
  );
}

function download(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const csv = [
    keys.map(cell).join(','),
    ...rows.map((r) => keys.map((k) => cell(r[k])).join(',')),
  ].join('\r\n');
  const u = URL.createObjectURL(
    new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' })
  );
  const a = document.createElement('a');
  a.href = u;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(u);
}

export function CompanyIntelligenceView({
  signals = [],
  accounts = [],
  onOpenFullDrawer,
}: CompanyIntelligenceViewProps = {}) {
  const [data, setData] = useState<IntelligencePortfolio | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<Mode>(() =>
    new URLSearchParams(window.location.search).get('intelligence_view') === 'ads'
      ? 'ads'
      : 'overview'
  );
  const [portfolioView, setPortfolioView] = useState<PortfolioView>(() => {
    const param = new URLSearchParams(window.location.search).get('layout');
    return param === 'map' || param === 'density' ? param : 'list';
  });

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [attractiveness, setAttractiveness] = useState('all');
  const [industry, setIndustry] = useState('all');
  const [sort, setSort] = useState('name');
  const [listPage, setListPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_LIST_PAGE_SIZE);

  const { focusedDomain, focusAccount, clearAccountContext } = useAccountContext();
  const [selected, setSelected] = useState(() => focusedDomain || '');
  const [quickViewDomain, setQuickViewDomain] = useState<string | null>(null);
  const [detail, setDetail] = useState<IntelligenceDetail | null>(null);
  const [detailError, setDetailError] = useState('');
  const [detailLoading, setDetailLoading] = useState(false);

  const [news, setNews] = useState<IntelligenceNews | null>(null);
  const [newsError, setNewsError] = useState('');
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsCompany, setNewsCompany] = useState('');
  const [newsQuery, setNewsQuery] = useState('');
  const [days, setDays] = useState('180');
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);

  const [peer, setPeer] = useState<IntelligenceDetail | null>(null);
  const [peerDomain, setPeerDomain] = useState('');
  const [peerError, setPeerError] = useState('');

  const detailCacheRef = useRef<Map<string, IntelligenceDetail>>(new Map());
  const listRowsRef = useRef<HTMLDivElement | null>(null);

  // Sync only intelligence-specific query params; AccountContext owns ?account= on explicit selection.
  useEffect(() => {
    const url = new URL(window.location.href);
    let mutated = false;
    if (mode === 'ads') {
      if (url.searchParams.get('intelligence_view') !== 'ads') {
        url.searchParams.set('intelligence_view', 'ads');
        mutated = true;
      }
    } else if (url.searchParams.has('intelligence_view')) {
      url.searchParams.delete('intelligence_view');
      mutated = true;
    }
    if (portfolioView !== 'list') {
      if (url.searchParams.get('layout') !== portfolioView) {
        url.searchParams.set('layout', portfolioView);
        mutated = true;
      }
    } else if (url.searchParams.has('layout')) {
      url.searchParams.delete('layout');
      mutated = true;
    }
    if (mutated) {
      window.history.replaceState(window.history.state, '', url);
    }
  }, [mode, portfolioView]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    detailCacheRef.current.clear();
    fetchIntelligence()
      .then((v) => {
        if (live) {
          setData(v);
          setError('');
        }
      })
      .catch(() => {
        if (live)
          setError(
            'Company intelligence could not load. Your saved research remains available.'
          );
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [refresh]);

  const industries = useMemo(() => {
    const set = new Set<string>();
    for (const c of data?.companies || []) {
      const value = c.industry?.trim();
      if (value) set.add(value);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [data]);

  const companies = useMemo(() => {
    const q = query.toLowerCase().trim();
    return (data?.companies || [])
      .filter(
        (c) =>
          (status === 'all' ||
            (status === 'complete' ? c.status === 'complete' : c.status !== 'complete')) &&
          (industry === 'all' || (c.industry?.trim() || '') === industry) &&
          (!q ||
            [c.name, c.domain, c.industry, c.headquarters, c.overview].some((v) =>
              v?.toLowerCase().includes(q)
            ))
      )
      .filter(
        (c) =>
          attractiveness === 'all' || assessAccount(c.score).band === attractiveness
      )
      .sort((a, b) => {
        if (sort === 'fit') return (b.score?.fit ?? -1) - (a.score?.fit ?? -1);
        if (sort === 'score')
          return (b.score?.composite ?? -1) - (a.score?.composite ?? -1);
        if (sort === 'coverage') {
          const ca = a.total_fields ? a.known_fields / a.total_fields : 0;
          const cb = b.total_fields ? b.known_fields / b.total_fields : 0;
          return cb - ca || a.name.localeCompare(b.name);
        }
        if (sort === 'news')
          return b.news_count - a.news_count || a.name.localeCompare(b.name);
        return a.name.localeCompare(b.name);
      });
  }, [data, query, status, industry, attractiveness, sort]);

  const totalAccounts = useMemo(() => {
    if (!data) return 0;
    return Math.max(
      data.total || 0,
      data.summary?.accounts || 0,
      data.companies.length
    );
  }, [data]);

  const hasActiveFilters =
    Boolean(query.trim()) ||
    status !== 'all' ||
    attractiveness !== 'all' ||
    industry !== 'all';

  const resetFilters = () => {
    setQuery('');
    setStatus('all');
    setAttractiveness('all');
    setIndustry('all');
    setOffset(0);
    setListPage(0);
  };

  const focusedCompanyMatch = useMemo(() => {
    if (!focusedDomain || !data) return null;
    return (
      data.companies.find((c) => normalizeAccountDomain(c.domain) === focusedDomain) ||
      null
    );
  }, [data, focusedDomain]);

  const focusedAccountMissing = Boolean(focusedDomain && data && !focusedCompanyMatch);

  // Sync local view selection from shared AccountContext or local default without mutating URL.
  useEffect(() => {
    if (!data) return;
    if (focusedDomain) {
      if (focusedCompanyMatch) {
        if (selected !== focusedCompanyMatch.domain) {
          setSelected(focusedCompanyMatch.domain);
        }
      } else if (selected !== '') {
        setSelected('');
      }
      return;
    }
    if (!companies.some((c) => c.domain === selected)) {
      setSelected(companies[0]?.domain || '');
    }
  }, [companies, selected, data, focusedDomain, focusedCompanyMatch]);

  // Keep paginated List view synced to the currently selected account and page size
  const totalListPages = Math.max(1, Math.ceil(companies.length / pageSize));
  useEffect(() => {
    if (!selected) {
      setListPage(0);
      return;
    }
    const idx = companies.findIndex((c) => c.domain === selected);
    if (idx >= 0) {
      const targetPage = Math.floor(idx / pageSize);
      setListPage((prev) => (prev === targetPage ? prev : targetPage));
    } else {
      setListPage(0);
    }
  }, [selected, companies, pageSize]);

  const clampedPage = Math.max(0, Math.min(listPage, totalListPages - 1));
  const pageStart = companies.length ? clampedPage * pageSize + 1 : 0;
  const pageEnd = Math.min((clampedPage + 1) * pageSize, companies.length);
  const pagedCompanies = useMemo(
    () =>
      companies.slice(
        clampedPage * pageSize,
        (clampedPage + 1) * pageSize
      ),
    [companies, clampedPage, pageSize]
  );

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    const idx = selected
      ? companies.findIndex((c) => c.domain === selected)
      : -1;
    if (idx >= 0) {
      setListPage(Math.floor(idx / nextSize));
    } else {
      const nextTotalPages = Math.max(1, Math.ceil(companies.length / nextSize));
      setListPage((prev) => Math.max(0, Math.min(prev, nextTotalPages - 1)));
    }
    listRowsRef.current?.scrollTo({ top: 0 });
  };

  const handleListPageStep = (nextPage: number) => {
    const bounded = Math.max(0, Math.min(totalListPages - 1, nextPage));
    setListPage(bounded);
    listRowsRef.current?.scrollTo({ top: 0 });
  };

  useEffect(() => {
    let live = true;
    setDetailError('');
    setPeer(null);
    setPeerDomain('');
    if (!selected) {
      setDetail(null);
      return;
    }
    const cached = detailCacheRef.current.get(selected);
    if (cached) {
      setDetail(cached);
      setDetailLoading(false);
      return;
    }
    setDetail(null);
    setDetailLoading(true);
    fetchIntelligenceDetail(selected)
      .then((v) => {
        detailCacheRef.current.set(selected, v);
        if (live) setDetail(v);
      })
      .catch(() => {
        if (live)
          setDetailError('This company’s research could not load. Try refreshing.');
      })
      .finally(() => {
        if (live) setDetailLoading(false);
      });
    return () => {
      live = false;
    };
  }, [selected, refresh]);

  useEffect(() => {
    let live = true;
    setPeer(null);
    setPeerError('');
    if (!peerDomain) return;
    fetchIntelligenceDetail(peerDomain)
      .then((v) => {
        if (live) setPeer(v);
      })
      .catch(() => {
        if (live) setPeerError('The comparison profile could not load.');
      });
    return () => {
      live = false;
    };
  }, [peerDomain]);

  useEffect(() => {
    if (mode !== 'news') return;
    let live = true;
    setNewsLoading(true);
    setNewsError('');
    const timer = window.setTimeout(() => {
      fetchIntelligenceNews({
        domain: newsCompany,
        q: newsQuery,
        days,
        offset: String(offset),
        limit: '20',
      })
        .then((v) => {
          if (live) setNews(v);
        })
        .catch(() => {
          if (live) setNewsError('News could not load. Try refreshing.');
        })
        .finally(() => {
          if (live) setNewsLoading(false);
        });
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [mode, newsCompany, newsQuery, days, offset, refresh]);

  const company = data?.companies.find((c) => c.domain === selected);
  const research = detail?.detailed_profile;
  const fields = research?.profile.fields;
  const selectedScore = detail?.score || company?.score;
  const selectedAssessment = assessAccount(selectedScore);
  const selectedHasFit = Boolean(
    selectedScore && selectedScore.fit_evidence_fraction > 0
  );

  const openQuickView = (domain: string) => {
    setSelected(domain);
    setQuickViewDomain(domain);
  };

  const quickViewIndex = useMemo(() => {
    if (!quickViewDomain) return -1;
    return companies.findIndex((c) => c.domain === quickViewDomain);
  }, [companies, quickViewDomain]);

  const quickViewCompany =
    quickViewIndex >= 0 ? companies[quickViewIndex] : null;

  const matchedQuickViewAccount = useMemo(() => {
    if (!quickViewCompany || !accounts.length) return null;
    const targetDomain = quickViewCompany.domain.toLowerCase().replace(/^www\./, '');
    const targetName = quickViewCompany.name.toLowerCase().trim();
    return (
      accounts.find(
        (acc) => acc.domain?.toLowerCase().replace(/^www\./, '') === targetDomain
      ) ||
      accounts.find((acc) => acc.accountName?.toLowerCase().trim() === targetName) ||
      null
    );
  }, [accounts, quickViewCompany]);

  const handleStepQuickView = (delta: -1 | 1) => {
    if (quickViewIndex < 0) return;
    const next = companies[quickViewIndex + delta];
    if (next) {
      setSelected(next.domain);
      focusAccount({ domain: next.domain });
      setQuickViewDomain(next.domain);
    }
  };

  const handleSelectAccount = (domain: string) => {
    setSelected(domain);
    focusAccount({ domain });
    if (mode === 'news') {
      setNewsCompany(domain);
      setOffset(0);
    }
  };

  const handleModeChange = (nextMode: Mode) => {
    setMode(nextMode);
    setOffset(0);
    if (nextMode === 'news') {
      setNewsCompany(selected);
    }
  };

  const handleInspectAccount = (domain: string, targetMode: Mode = 'overview') => {
    setSelected(domain);
    focusAccount({ domain });
    setQuickViewDomain(null);
    setMode(targetMode);
    setPortfolioView('list');
    if (targetMode === 'news') {
      setNewsCompany(domain);
      setOffset(0);
    }
  };

  const handlePortfolioViewChange = (nextView: PortfolioView) => {
    setPortfolioView(nextView);
    if (mode === 'news' && nextView !== 'list') {
      setMode('overview');
    }
  };

  const exportView = () => {
    if (portfolioView !== 'list') {
      download(
        'filtered-accounts-intelligence.csv',
        companies.map((c) => ({
          rank: c.rank,
          name: c.name,
          domain: c.domain,
          industry: c.industry || '',
          headquarters: c.headquarters || '',
          fit_band: assessAccount(c.score).label,
          composite_score: c.score ? c.score.composite.toFixed(1) : '',
          fit_score: c.score ? c.score.fit.toFixed(1) : '',
          known_fields: c.known_fields,
          total_fields: c.total_fields,
          news_count: c.news_count,
          status: c.status,
        }))
      );
    } else if (mode === 'news') {
      download(
        'company-news-page.csv',
        (news?.articles || []).map((a) => ({
          company: a.company_name,
          title: a.title,
          published_at: a.published_at,
          event_date: a.event_date,
          publisher: a.publisher,
          summary: a.summary,
          source_url: a.url,
        }))
      );
    } else if (mode === 'lookalikes') {
      download(
        'lookalike-peers.csv',
        (detail?.lookalikes || []).map((p) => ({
          account: company?.name,
          peer: p.name,
          domain: p.domain,
          similarity: p.similarity,
          method: p.method,
        }))
      );
    } else if (fields) {
      download(
        'company-profile.csv',
        Object.entries(fields).map(([key, fact]) => ({
          company: company?.name,
          field: labels[key] || key,
          value: fact.value,
          as_of: fact.as_of,
          sources: fact.source_urls.join(' | '),
          status: 'Research candidate',
        }))
      );
    }
  };

  const exportDisabled =
    portfolioView !== 'list'
      ? !companies.length
      : mode === 'news'
      ? !news?.articles.length
      : mode === 'lookalikes'
      ? !detail?.lookalikes?.length
      : !fields;

  const exportLabel =
    portfolioView !== 'list'
      ? `Export cohort (${companies.length})`
      : mode === 'news'
      ? 'Export news page'
      : mode === 'lookalikes'
      ? 'Export peers'
      : 'Export profile';

  const displayedPct =
    totalAccounts > 0 ? Math.round((companies.length / totalAccounts) * 100) : 0;

  const strongFitCount = useMemo(
    () =>
      data
        ? data.companies.filter((c) => assessAccount(c.score).band === 'strong')
            .length
        : null,
    [data]
  );

  const profileTabs = [
    ['overview', 'Overview'],
    ['enrichment', 'Profile & scores'],
    ['lookalikes', 'Lookalikes'],
    ['news', 'News'],
    ['ads', 'Ad creatives'],
  ] as const;

  const renderNewsRegion = () => (
    <section aria-label="Company news feed" className="ci-news-region">
      <div className="ci-section-title">
        <div>
          <h3>
            {newsCompany && company && newsCompany === company.domain
              ? `Developments for ${company.name}`
              : 'Company developments'}
          </h3>
          <p className="ci-caption">
            Dated market developments from saved research. Missing news does not
            mean nothing happened.
          </p>
        </div>
        <span className="tabular-nums">
          {newsLoading ? 'Loading…' : `${news?.total ?? 0} matching articles`}
        </span>
      </div>

      <div className="ci-news-toolbar">
        <label className="ci-search">
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">Search company news</span>
          <input
            value={newsQuery}
            type="search"
            placeholder="Search headlines, topics or publishers"
            onChange={(e) => {
              setNewsQuery(e.target.value);
              setOffset(0);
            }}
          />
        </label>
        <label>
          <span className="sr-only">Company news filter</span>
          <select
            value={newsCompany}
            onChange={(e) => {
              const nextDomain = e.target.value;
              setNewsCompany(nextDomain);
              if (nextDomain) {
                setSelected(nextDomain);
              }
              setOffset(0);
            }}
          >
            <option value="">All accounts</option>
            {data?.companies.map((c) => (
              <option key={c.domain} value={c.domain}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">News period</span>
          <select
            value={days}
            onChange={(e) => {
              setDays(e.target.value);
              setOffset(0);
            }}
          >
            {[7, 30, 90, 180].map((n) => (
              <option key={n} value={n}>
                Last {n} days
              </option>
            ))}
          </select>
        </label>
      </div>

      {newsError && (
        <p role="alert" className="ci-error">
          {newsError}
        </p>
      )}
      {newsLoading ? (
        <div className="ci-state" role="status">
          Finding articles in your saved research…
        </div>
      ) : !news?.articles.length ? (
        <div className="ci-state">
          <h3>No matching news</h3>
          <p>
            Try another company, topic or date window. Missing news does not
            mean nothing happened.
          </p>
          <button
            type="button"
            className="ci-button"
            onClick={() => {
              setNewsQuery('');
              setNewsCompany('');
              setDays('180');
              setOffset(0);
            }}
          >
            Show all cohort news
          </button>
        </div>
      ) : (
        <>
          <div className="ci-news-list">
            {news.articles.map((a) => (
              <article
                className="ci-news-item"
                key={`${a.company_domain}-${a.url}`}
              >
                <div className="ci-news-meta">
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(a.company_domain);
                      setMode('enrichment');
                      setPortfolioView('list');
                      setQuery('');
                      setStatus('all');
                      setAttractiveness('all');
                      setIndustry('all');
                    }}
                  >
                    {a.company_name}
                  </button>
                  <span className="tabular-nums">
                    {displayDate(a.published_at)}
                  </span>
                </div>
                <div className="ci-news-body">
                  <h3>
                    <a
                      href={a.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {a.title}
                      <ArrowUpRight size={15} />
                    </a>
                  </h3>
                  <p>{a.summary}</p>
                  <div className="ci-news-source">
                    {a.publisher}
                    {a.event_date && a.event_date !== a.published_at && (
                      <span> · Event: {displayDate(a.event_date)}</span>
                    )}
                  </div>
                  {a.relevance && (
                    <p className="ci-relevance">{a.relevance}</p>
                  )}
                </div>
              </article>
            ))}
          </div>
          <footer className="ci-pagination">
            <span className="tabular-nums">
              {offset + 1}–{Math.min(offset + 20, news.total)} of {news.total}{' '}
              articles
            </span>
            <div>
              <button
                type="button"
                className="ci-button"
                aria-label="Previous news page"
                disabled={offset === 0}
                onClick={() => setOffset((n) => Math.max(0, n - 20))}
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              <button
                type="button"
                className="ci-button"
                disabled={news.next_offset === null}
                onClick={() => setOffset(news.next_offset ?? offset)}
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </footer>
        </>
      )}
    </section>
  );

  return (
    <div className="ci-root">
      <header className="ci-workspace-header">
        <div className="ci-title">
          <div>
            <h1>Intelligence</h1>
            <p>
              Account research, provisional ICP scores, market developments and
              creative evidence.
            </p>
          </div>
          <div className="ci-actions">
            <div
              className="ci-view-toggle"
              role="group"
              aria-label="Portfolio view mode"
            >
              {(
                [
                  ['list', 'List', List],
                  ['map', 'Map', MapIcon],
                  ['density', 'Density', LayoutGrid],
                ] as const
              ).map(([id, label, Icon]) => {
                const active = portfolioView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    className={active ? 'is-active' : ''}
                    onClick={() => handlePortfolioViewChange(id)}
                  >
                    <Icon size={14} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="ci-button"
              onClick={() => setRefresh((n) => n + 1)}
              disabled={loading}
            >
              <RefreshCw size={15} />
              Refresh
            </button>
            {portfolioView !== 'list' && (
              <button
                type="button"
                className="ci-button ci-primary"
                onClick={exportView}
                disabled={exportDisabled}
              >
                <ArrowDownToLine size={15} />
                {exportLabel}
              </button>
            )}
          </div>
        </div>

        <div className="ci-summary" aria-label="Research coverage">
          <span>
            <strong>{data?.summary.accounts ?? '—'}</strong> accounts
          </span>
          <span className="ci-summary-sep" aria-hidden="true">
            ·
          </span>
          <span>
            <strong>{data?.summary.complete ?? '—'}</strong> researched profiles
          </span>
          <span className="ci-summary-sep" aria-hidden="true">
            ·
          </span>
          <span>
            <strong>{data?.summary.news ?? '—'}</strong> dated articles
          </span>
          <span className="ci-summary-sep" aria-hidden="true">
            ·
          </span>
          <span>
            <strong>{strongFitCount ?? '—'}</strong> strong ICP fit
          </span>
          <span className="ci-review">Research-based · provisional scores</span>
        </div>
      </header>

      {error && (
        <div role="alert" className="ci-error">
          {error}
          <button type="button" onClick={() => setRefresh((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}

      {portfolioView !== 'list' && (
        <>
          <div className="ci-toolbar">
            <label className="ci-search">
              <Search size={16} />
              <span className="sr-only">Search companies</span>
              <input
                value={query}
                type="search"
                placeholder="Search company, domain, industry or HQ"
                onChange={(e) => {
                  setQuery(e.target.value);
                  setListPage(0);
                }}
              />
            </label>
            <label>
              <span className="sr-only">Research status</span>
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setListPage(0);
                }}
              >
                <option value="all">All research</option>
                <option value="complete">Completed research</option>
                <option value="pending">Pending research</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Account attractiveness</span>
              <select
                value={attractiveness}
                onChange={(e) => {
                  setAttractiveness(e.target.value);
                  setListPage(0);
                }}
              >
                <option value="all">All ICP fit</option>
                <option value="strong">Strong ICP fit</option>
                <option value="moderate">Moderate ICP fit</option>
                <option value="limited">Limited ICP fit</option>
                <option value="low">Low ICP fit</option>
                <option value="unknown">Fit not established</option>
              </select>
            </label>
            {industries.length > 0 && (
              <label>
                <span className="sr-only">Industry filter</span>
                <select
                  value={industry}
                  onChange={(e) => {
                    setIndustry(e.target.value);
                    setListPage(0);
                  }}
                >
                  <option value="all">
                    All industries ({industries.length})
                  </option>
                  {industries.map((ind) => (
                    <option key={ind} value={ind}>
                      {ind}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              <span className="sr-only">Sort accounts</span>
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setListPage(0);
                }}
              >
                <option value="name">Name A–Z</option>
                <option value="fit">Highest ICP fit</option>
                <option value="score">Highest composite</option>
                <option value="coverage">Highest research coverage</option>
                <option value="news">Most news articles</option>
              </select>
            </label>
          </div>

          <div
            className="ci-count-bar"
            role="status"
            aria-live="polite"
            aria-label="Displayed account count"
          >
            <div className="ci-count-primary">
              {loading && !data ? (
                <span>Loading accounts…</span>
              ) : (
                <>
                  <span>
                    Showing{' '}
                    <strong className="tabular-nums">
                      {companies.length.toLocaleString()}
                    </strong>{' '}
                    of{' '}
                    <strong className="tabular-nums">
                      {totalAccounts.toLocaleString()}
                    </strong>{' '}
                    accounts
                  </span>
                  {hasActiveFilters && totalAccounts > 0 && (
                    <span className="ci-count-pct tabular-nums">
                      · {displayedPct}% of cohort matches criteria
                    </span>
                  )}
                </>
              )}
            </div>
            <div className="ci-count-right">
              {!loading && totalAccounts > 0 && (
                <div className="ci-count-meter" aria-hidden="true">
                  <span style={{ width: `${displayedPct}%` }} />
                </div>
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  className="ci-clear-inline"
                  onClick={resetFilters}
                >
                  <X size={13} aria-hidden="true" />
                  Clear filters
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {loading && !data ? (
        <div className="ci-surface-empty ci-state" role="status">
          Loading company research…
        </div>
      ) : portfolioView === 'map' ? (
        <IntelligencePortfolioMap
          companies={companies}
          totalAccounts={totalAccounts}
          selectedDomain={selected}
          onSelectAccount={handleSelectAccount}
          onInspectAccount={handleInspectAccount}
          onQuickView={openQuickView}
        />
      ) : portfolioView === 'density' ? (
        <IntelligenceDensityView
          companies={companies}
          totalAccounts={totalAccounts}
          selectedDomain={selected}
          selectedIndustry={industry}
          onSelectIndustry={(nextIndustry) => {
            setIndustry(nextIndustry);
            setListPage(0);
          }}
          onSelectAccount={handleSelectAccount}
          onInspectAccount={handleInspectAccount}
          onQuickView={openQuickView}
        />
      ) : (
        <div className="ci-workspace">
          <aside className="ci-company-list" aria-label="Accounts browser">
            <div className="ci-browser-top">
              <div className="ci-list-heading">
                <div className="ci-list-title-group">
                  <h2>Accounts</h2>
                  <span
                    className="ci-list-count tabular-nums"
                    role="status"
                    aria-live="polite"
                  >
                    {companies.length.toLocaleString()} of{' '}
                    {totalAccounts.toLocaleString()}
                  </span>
                </div>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    className="ci-clear-inline"
                    onClick={resetFilters}
                  >
                    Clear
                  </button>
                ) : (
                  <span className="ci-list-col-caption">Composite</span>
                )}
              </div>

              <label className="ci-list-search">
                <Search size={15} aria-hidden="true" />
                <span className="sr-only">Search companies</span>
                <input
                  value={query}
                  type="search"
                  placeholder="Search account, domain or industry"
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setListPage(0);
                  }}
                />
                {query && (
                  <button
                    type="button"
                    className="ci-search-clear"
                    aria-label="Clear account search"
                    onClick={() => {
                      setQuery('');
                      setListPage(0);
                    }}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </label>

              <div className="ci-list-controls">
                <label>
                  <span className="sr-only">Sort accounts</span>
                  <select
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value);
                      setListPage(0);
                    }}
                  >
                    <option value="name">Sort: Name A–Z</option>
                    <option value="fit">Sort: Highest ICP fit</option>
                    <option value="score">Sort: Highest composite</option>
                    <option value="coverage">Sort: Research coverage</option>
                    <option value="news">Sort: Most news</option>
                  </select>
                </label>
                <label>
                  <span className="sr-only">Account attractiveness</span>
                  <select
                    value={attractiveness}
                    onChange={(e) => {
                      setAttractiveness(e.target.value);
                      setListPage(0);
                    }}
                  >
                    <option value="all">All ICP fit</option>
                    <option value="strong">Strong ICP fit</option>
                    <option value="moderate">Moderate ICP fit</option>
                    <option value="limited">Limited ICP fit</option>
                    <option value="low">Low ICP fit</option>
                    <option value="unknown">Fit not established</option>
                  </select>
                </label>
                <label>
                  <span className="sr-only">Research status</span>
                  <select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setListPage(0);
                    }}
                  >
                    <option value="all">All research</option>
                    <option value="complete">Completed</option>
                    <option value="pending">Pending</option>
                  </select>
                </label>
                {industries.length > 0 && (
                  <label>
                    <span className="sr-only">Industry filter</span>
                    <select
                      value={industry}
                      onChange={(e) => {
                        setIndustry(e.target.value);
                        setListPage(0);
                      }}
                    >
                      <option value="all">
                        All industries ({industries.length})
                      </option>
                      {industries.map((ind) => (
                        <option key={ind} value={ind}>
                          {ind}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </div>

            <div ref={listRowsRef} className="ci-company-rows">
              {pagedCompanies.map((c) => {
                const isSelected = c.domain === selected;
                return (
                  <div
                    key={c.domain}
                    className={`ci-company-row ${isSelected ? 'is-selected' : ''}`}
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      className={`ci-company ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => handleSelectAccount(c.domain)}
                    >
                      <span className="ci-company-identity">
                        <strong className="ci-company-name">{c.name}</strong>
                        <span className="ci-company-domain">{c.domain}</span>
                      </span>
                      <span className="ci-company-score-col tabular-nums">
                        <strong className="ci-company-composite">
                          {c.score ? c.score.composite.toFixed(1) : '—'}
                        </strong>
                        <span className="ci-company-score-caption">
                          Composite
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="ci-company-quick-view"
                      aria-label={`Quick view ${c.name}`}
                      title={`Quick view ${c.name}`}
                      onClick={() => openQuickView(c.domain)}
                    >
                      <Eye size={16} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
              {!companies.length && (
                <div className="ci-list-empty">
                  <p>No accounts match the active filters.</p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      className="ci-button"
                      onClick={resetFilters}
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              )}
            </div>

            {companies.length > 0 && (
              <div
                className="ci-list-pager"
                aria-label="Account list pagination"
              >
                <div className="ci-pager-top">
                  <span className="ci-pager-range tabular-nums">
                    {pageStart.toLocaleString()}–{pageEnd.toLocaleString()} of{' '}
                    {companies.length.toLocaleString()}
                  </span>
                  <span className="ci-pager-page tabular-nums">
                    Page {(clampedPage + 1).toLocaleString()} of{' '}
                    {totalListPages.toLocaleString()}
                  </span>
                </div>
                <div className="ci-pager-controls">
                  <label className="ci-page-size" htmlFor="ci-account-page-size">
                    <span>Page size</span>
                    <select
                      id="ci-account-page-size"
                      value={pageSize}
                      onChange={(e) =>
                        handlePageSizeChange(Number(e.target.value))
                      }
                    >
                      {PAGE_SIZE_OPTIONS.map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="ci-pager-nav">
                    <button
                      type="button"
                      className="ci-pager-btn"
                      aria-label="Previous account page"
                      disabled={clampedPage === 0}
                      onClick={() => handleListPageStep(clampedPage - 1)}
                    >
                      <ChevronLeft size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="ci-pager-btn"
                      aria-label="Next account page"
                      disabled={clampedPage >= totalListPages - 1}
                      onClick={() => handleListPageStep(clampedPage + 1)}
                    >
                      <ChevronRight size={16} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </aside>

          <section className="ci-detail" aria-label="Selected account profile">
            {focusedAccountMissing ? (
              <div className="ci-detail-body">
                <AccountContextNotFound
                  domain={focusedDomain}
                  onClearContext={clearAccountContext}
                />
              </div>
            ) : !company ? (
              <div className="ci-detail-body">
                {mode === 'news' ? (
                  renderNewsRegion()
                ) : (
                  <div className="ci-state">
                    <h3>No account selected</h3>
                    <p>
                      {hasActiveFilters
                        ? 'Clear active filters or pick another account from the browser.'
                        : 'Choose an account from the left browser to inspect its research.'}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <>
                <header className="ci-profile-header">
                  <div className="ci-account-heading">
                    <div className="ci-account-identity">
                      <h2>{company.name}</h2>
                      <div className="ci-account-meta-line">
                        <a
                          href={`https://${company.domain}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {company.domain}
                          <ArrowUpRight size={13} aria-hidden="true" />
                        </a>
                        <span aria-hidden="true">·</span>
                        <span className="ci-research-status">
                          {research
                            ? `Research collected ${displayDate(
                                research.retrieved_at
                              )}`
                            : company.status === 'complete'
                            ? 'Research collected'
                            : 'Research processing'}
                        </span>
                      </div>
                    </div>
                    <div className="ci-profile-actions">
                      <button
                        type="button"
                        className="ci-button"
                        onClick={() => openQuickView(company.domain)}
                      >
                        <Eye size={15} aria-hidden="true" />
                        Quick view
                      </button>
                      {mode !== 'ads' && (
                        <button
                          type="button"
                          className="ci-button ci-primary"
                          onClick={exportView}
                          disabled={exportDisabled}
                        >
                          <ArrowDownToLine size={15} aria-hidden="true" />
                          {exportLabel}
                        </button>
                      )}
                    </div>
                  </div>

                  <dl
                    className="ci-profile-summary"
                    aria-label="Selected account summary"
                  >
                    <div>
                      <dt>Composite score</dt>
                      <dd className="tabular-nums">
                        {selectedScore
                          ? `${selectedScore.composite.toFixed(1)} / 100`
                          : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt>ICP fit</dt>
                      <dd>
                        <span
                          className={`ci-fit-label is-${selectedAssessment.band}`}
                        >
                          {selectedAssessment.label}
                          {selectedHasFit && selectedScore ? (
                            <span className="ci-summary-sub tabular-nums">
                              {' '}
                              · {selectedScore.fit.toFixed(0)}/100
                            </span>
                          ) : null}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt>Researched fields</dt>
                      <dd className="tabular-nums">
                        {company.status === 'complete'
                          ? `${company.known_fields} / ${company.total_fields}`
                          : 'Processing'}
                      </dd>
                    </div>
                    <div>
                      <dt>Dated articles</dt>
                      <dd className="tabular-nums">
                        {company.news_count}{' '}
                        {company.news_count === 1 ? 'article' : 'articles'}
                      </dd>
                    </div>
                  </dl>

                  <div
                    className="ci-tabs ci-profile-tabs"
                    role="tablist"
                    aria-label="Account intelligence sections"
                    onKeyDown={(e) => {
                      const tabs = Array.from(
                        e.currentTarget.querySelectorAll<HTMLButtonElement>(
                          '[role=tab]'
                        )
                      );
                      const i = tabs.indexOf(
                        document.activeElement as HTMLButtonElement
                      );
                      let n = i;
                      if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
                      else if (e.key === 'ArrowLeft')
                        n = (i - 1 + tabs.length) % tabs.length;
                      else if (e.key === 'Home') n = 0;
                      else if (e.key === 'End') n = tabs.length - 1;
                      else return;
                      e.preventDefault();
                      tabs[n]?.focus();
                      tabs[n]?.click();
                    }}
                  >
                    {profileTabs.map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        tabIndex={mode === id ? 0 : -1}
                        aria-selected={mode === id}
                        aria-controls="intelligence-panel"
                        id={`tab-${id}`}
                        onClick={() => handleModeChange(id)}
                      >
                        {label}
                        {id === 'news' && (
                          <span className="tabular-nums">
                            {company.news_count}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  <label className="ci-view-select">
                    <span>Section</span>
                    <select
                      value={mode}
                      onChange={(e) =>
                        handleModeChange(e.target.value as Mode)
                      }
                    >
                      <option value="overview">Overview</option>
                      <option value="enrichment">Profile &amp; scores</option>
                      <option value="lookalikes">Lookalikes</option>
                      <option value="news">
                        News ({company.news_count})
                      </option>
                      <option value="ads">Ad creatives</option>
                    </select>
                  </label>
                </header>

                <div
                  id="intelligence-panel"
                  role="tabpanel"
                  aria-labelledby={`tab-${mode}`}
                  className="ci-detail-body"
                >
                  {mode === 'news' ? (
                    renderNewsRegion()
                  ) : mode === 'ads' ? (
                    <AdIntelligencePanel
                      key={selected}
                      domain={selected}
                      name={company.name}
                    />
                  ) : detailLoading ? (
                    <div className="ci-state" role="status">
                      Loading account intelligence…
                    </div>
                  ) : detailError ? (
                    <div role="alert" className="ci-error">
                      {detailError}
                    </div>
                  ) : mode === 'overview' ? (
                    <>
                      <AccountLiftCard
                        domain={company.domain}
                        companyName={company.name}
                      />
                      <AccountIntelligenceSummary
                        key={`${selected}-${refresh}`}
                        company={company}
                        detail={detail}
                        onOpen={(view) => handleModeChange(view)}
                      />
                    </>
                  ) : mode === 'enrichment' ? (
                    <div className="ci-enrichment-regions">
                      <Score
                        score={detail?.score}
                        company={company.name}
                        profileFields={company.known_fields}
                        totalFields={company.total_fields}
                        newsCount={company.news_count}
                        onNews={() => handleModeChange('news')}
                        onPeers={() => handleModeChange('lookalikes')}
                      />

                      <section
                        className="ci-content-region"
                        aria-label="Researched company profile"
                      >
                        <div className="ci-research-section">
                          <h3>Company profile</h3>
                          <span className="tabular-nums">
                            {company.known_fields} of {company.total_fields}{' '}
                            researched fields available
                          </span>
                        </div>
                        {fields ? (
                          <>
                            <div className="ci-quick-facts">
                              {[
                                'industry',
                                'headquarters',
                                'founded',
                                'company_status',
                              ].map((k) => (
                                <div key={k}>
                                  <span>{labels[k]}</span>
                                  <p>{fields[k]?.value || 'Unknown'}</p>
                                  {sources(fields[k])}
                                </div>
                              ))}
                            </div>
                            <Fact
                              name="Company overview"
                              fact={fields.business_description}
                            />
                            <div className="ci-profile-fields">
                              {[
                                'products',
                                'target_customers',
                                'employee_count',
                                'leadership',
                                'funding',
                                'investors',
                                'pricing',
                                'partnerships',
                              ].map((k) => (
                                <Fact
                                  key={k}
                                  name={labels[k]}
                                  fact={fields[k]}
                                />
                              ))}
                            </div>
                          </>
                        ) : (
                          <div className="ci-state">
                            <p>
                              {detail?.quote ||
                                'Detailed profile is not available yet.'}
                            </p>
                            {detail?.source_url && (
                              <a
                                href={detail.source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                Read official source ↗
                              </a>
                            )}
                          </div>
                        )}

                        {!!research?.profile.gaps.length && (
                          <details className="ci-gaps">
                            <summary>
                              Research gaps · {research.profile.gaps.length}
                            </summary>
                            <ul>
                              {research.profile.gaps.map((g) => (
                                <li key={g}>{g}</li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </section>
                    </div>
                  ) : (
                    <div className="ci-lookalikes-region">
                      <section className="ci-content-region">
                        <div className="ci-section-title">
                          <h3>Accounts with a similar business</h3>
                          <span>Within this cohort</span>
                        </div>
                        <p className="ci-caption">
                          Compared on industry, business description, products
                          and target customers. Low similarity can mean no close
                          peer exists in this cohort. Similarity is not buying
                          intent or proof of direct competition.
                        </p>
                        <div className="ci-peers">
                          {detail?.lookalikes?.map((p) => (
                            <button
                              key={p.domain}
                              type="button"
                              className={
                                p.domain === peerDomain ? 'is-selected' : ''
                              }
                              onClick={() => setPeerDomain(p.domain)}
                            >
                              <div>
                                <strong>{p.name}</strong>
                                <span>{p.domain}</span>
                                <small>
                                  {p.matched_on
                                    .map((m) => m.field.replaceAll('_', ' '))
                                    .join(' · ')}
                                </small>
                              </div>
                              <div>
                                <b>{p.similarity.toFixed(1)}</b>
                                <small>/ 100 similarity</small>
                              </div>
                            </button>
                          ))}
                        </div>
                        {!detail?.lookalikes?.length && (
                          <div className="ci-state">
                            No supported lookalike match was found in this
                            cohort.
                          </div>
                        )}
                        {peerError && (
                          <p role="alert" className="ci-error">
                            {peerError}
                          </p>
                        )}
                        {peerDomain && !peer && !peerError && (
                          <p role="status" className="ci-caption">
                            Loading peer comparison…
                          </p>
                        )}
                        {peer?.detailed_profile && fields && (
                          <section className="ci-comparison">
                            <h3>Business comparison</h3>
                            <div className="ci-comparison-head">
                              <span>Evidence</span>
                              <strong>{company.name}</strong>
                              <strong>
                                {peer.detailed_profile.profile.company_name}
                              </strong>
                            </div>
                            {[
                              'industry',
                              'products',
                              'target_customers',
                              'pricing',
                              'market_position',
                            ].map((k) => (
                              <div className="ci-comparison-row" key={k}>
                                <h4>{labels[k]}</h4>
                                <div>
                                  <p>{fields[k]?.value || 'Not established'}</p>
                                  {sources(fields[k])}
                                </div>
                                <div>
                                  <p>
                                    {peer.detailed_profile!.profile.fields[k]
                                      ?.value || 'Not established'}
                                  </p>
                                  {sources(
                                    peer.detailed_profile!.profile.fields[k]
                                  )}
                                </div>
                              </div>
                            ))}
                          </section>
                        )}
                      </section>

                      <section className="ci-content-region">
                        <Fact
                          name="Reported competitive context"
                          fact={fields?.competitors}
                        />
                        <Fact
                          name="Market position"
                          fact={fields?.market_position}
                        />
                      </section>
                    </div>
                  )}

                  <footer className="ci-detail-footer">
                    This is company context. Contacts, consent and engagement
                    must come from verified operational data.
                  </footer>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {quickViewCompany && (
        <AccountQuickViewModal
          company={quickViewCompany}
          detail={detail?.domain === quickViewCompany.domain ? detail : null}
          detailLoading={detailLoading}
          signals={signals}
          matchedAccount={matchedQuickViewAccount}
          position={quickViewIndex}
          totalInCohort={companies.length}
          onStep={handleStepQuickView}
          onClose={() => setQuickViewDomain(null)}
          onOpenFullView={handleInspectAccount}
          onOpenFullDrawer={onOpenFullDrawer}
        />
      )}
    </div>
  );
}

function Score({
  score,
  company,
  profileFields,
  totalFields,
  newsCount,
  onNews,
  onPeers,
}: {
  score?: IntelligenceDetail['score'];
  company: string;
  profileFields: number;
  totalFields: number;
  newsCount: number;
  onNews: () => void;
  onPeers: () => void;
}) {
  const assessment = assessAccount(score);
  const weights = score?.weights || { fit: 0.35, intent: 0.4, coverage: 0.25 };
  const components = [
    ['fit', 'Account fit'],
    ['intent', 'Activity intent'],
    ['coverage', 'Buying-group coverage'],
  ] as const;
  const contribution = score
    ? Object.fromEntries(
        components.map(([key]) => [
          key,
          Number((score[key] * weights[key]).toFixed(1)),
        ])
      )
    : {};
  const completeness = totalFields
    ? Math.round((profileFields / totalFields) * 100)
    : 0;
  return (
    <section
      className={`ci-score ci-score-redesign is-${assessment.band}`}
      aria-label={`Dual Motion score for ${company}`}
    >
      <div className="ci-score-topline">
        <h3>Account assessment</h3>
        <span className="ci-provisional">Provisional · current ICP rules</span>
      </div>
      <div className="ci-assessment-main">
        <div className="ci-composite">
          <div className="ci-score-ring">
            <svg viewBox="0 0 112 112" aria-hidden="true">
              <circle
                cx="56"
                cy="56"
                r="49"
                fill="none"
                stroke="#e9edf3"
                strokeWidth="6"
              />
              <circle
                cx="56"
                cy="56"
                r="49"
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${((score?.composite || 0) / 100) * 307.88} 307.88`}
                transform="rotate(-90 56 56)"
              />
            </svg>
            <div>
              <strong>{score ? score.composite.toFixed(1) : '—'}</strong>
              <span>/ 100</span>
            </div>
          </div>
          <span>Dual Motion score</span>
        </div>
        <div className="ci-assessment-verdict">
          <span className={`ci-fit-label is-${assessment.band}`}>
            <i aria-hidden="true" />
            ICP attractiveness
          </span>
          <h4>{assessment.label}</h4>
          <p>{assessment.reason}</p>
          <p className="ci-assessment-context">
            {score && score.intent === 0 && score.coverage === 0
              ? 'Account fit contributes the current score. Activity intent and buying-group coverage are not established.'
              : 'The composite combines account fit, recorded intent and buying-group coverage.'}
          </p>
        </div>
      </div>
      <div className="ci-score-components">
        {components.map(([key, label]) => (
          <div key={key}>
            <div>
              <span>{label}</span>
              <b>
                {score ? score[key].toFixed(1) : '—'}
                <small> /100</small>
              </b>
            </div>
            <div className="ci-score-track">
              <span style={{ width: `${score?.[key] || 0}%` }} />
            </div>
            <p>
              {Math.round(weights[key] * 100)}% weight{' '}
              <span>→ {score ? contribution[key] : '—'} points</span>
            </p>
          </div>
        ))}
      </div>
      <div className="ci-assessment-signals">
        <div>
          <span>Buying readiness</span>
          <strong>{assessment.readiness}</strong>
        </div>
        <div>
          <span>Fit inputs supported</span>
          <strong>
            {score ? `${Math.round(score.fit_evidence_fraction * 100)}%` : 'Unknown'}
          </strong>
        </div>
        <div>
          <span>Research completeness</span>
          <strong>
            {completeness}%
            <small>
              {' '}
              · {profileFields}/{totalFields} fields
            </small>
          </strong>
        </div>
      </div>
      <div className="ci-assessment-next">
        <div>
          <span>Recommended next step</span>
          <strong>{assessment.next}</strong>
        </div>
        <a className="ci-button" href="#rules">
          Review ICP rules
          <ArrowUpRight size={14} />
        </a>
      </div>
      <div className="ci-context-links">
        <button onClick={onNews}>
          Explore {newsCount} news articles
          <ArrowUpRight size={13} />
        </button>
        <button onClick={onPeers}>
          Compare lookalike accounts
          <ArrowUpRight size={13} />
        </button>
      </div>
      <details className="ci-score-method">
        <summary>Why this score?</summary>
        <p>{score?.formula || 'Scores have not been calculated.'}</p>
        <p>
          Attractiveness describes alignment with the current ICP: strong ≥80
          fit, moderate ≥60, limited ≥40, low &lt;40. No supported fit inputs
          means unknown. It is not an investment rating or purchase probability.
        </p>
        <p>
          Fit-input coverage is the share of configured fit weight supported by
          data. Research completeness counts available researched fields; it does
          not mean all facts are independently verified.
        </p>
        {score && (
          <>
            <p>Industry input: {score.inputs.industry.value || 'Unknown'}</p>
            {sources(score.inputs.industry)}
            <p>
              Exact employee count:{' '}
              {score.inputs.headcount.value ??
                'Not established; ranges are excluded'}
            </p>
          </>
        )}
        <p>
          News, lookalikes, funding and company size alone do not establish
          engagement, contact identity or consent. Jev decisions remain paused in
          this research workspace.
        </p>
      </details>
    </section>
  );
}
