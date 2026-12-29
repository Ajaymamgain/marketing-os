import {AdvertisingPrograms} from './AdvertisingPrograms';
import {isDemoMode} from '../demo/demoMode';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  GalleryHorizontalEnd,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  fetchCompetitorAds,
  updateCompetitor,
  type PublicAdEvidence,
} from '../services/api';
import {
  AdIntelligencePanel,
  CreativeDialog,
  impressionLabel,
} from './AdIntelligencePanel';
import './company-intelligence.css';
import './competitors.css';

const platforms = ['all', 'linkedin', 'meta'] as const;
const labels = { all: 'All platforms', linkedin: 'LinkedIn', meta: 'Meta' };
type Gallery = Awaited<ReturnType<typeof fetchCompetitorAds>>;

export default function CompetitorAds() {
  const [data, setData] = useState<Gallery | null>(null);
  const [focus, setFocus] = useState('');
  const [platform, setPlatform] = useState<(typeof platforms)[number]>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('recent');
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<'watch' | 'unwatch' | null>(null);
  const [busy, setBusy] = useState(false);
  const [editError, setEditError] = useState('');
  const [preview, setPreview] = useState<PublicAdEvidence | null>(null);
  const selected = data?.brands.find((b) => b.domain === focus);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    const timer = setTimeout(
      () =>
        fetchCompetitorAds({ platform, q, offset: String(offset), sort })
          .then((result) => {
            if (current) setData(result);
          })
          .catch((e) => {
            if (current) setError(e.message);
          })
          .finally(() => {
            if (current) setLoading(false);
          }),
      q ? 200 : 0,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [platform, q, offset, sort, revision]);
  function changeFocus(domain: string) {
    setEditing(null);
    setEditError('');
    setFocus(domain);
    setOffset(0);
    if (!domain) setRevision((n) => n + 1);
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing || !data?.can_edit || busy) return;
    const form = new FormData(e.currentTarget);
    const domain =
      editing === 'watch'
        ? String(form.get('domain'))
            .trim()
            .toLowerCase()
            .replace(/^www\./, '')
        : selected?.domain;
    const name =
      editing === 'watch' ? String(form.get('name')).trim() : selected?.name;
    if (!name || !domain)
      return setEditError('Enter the company name and domain.');
    if (editing === 'watch' && data.brands.some((b) => b.domain === domain))
      return setEditError('This competitor is already on your watchlist.');
    setBusy(true);
    setEditError('');
    try {
      const result = await updateCompetitor(editing, domain, name);
      changeFocus(result.watching ? result.domain : '');
      if (result.watching) setRevision((n) => n + 1);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Unable to save the watchlist.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ci-root rivals">
      <header className="rv-head">
        <div>
          <h1>Competitor ads</h1>
          <p>
            Compare public LinkedIn and Meta campaigns. Research stays separate
            from account scores.
          </p>
        </div>
        {data?.can_edit && (
          <button
            className="rv-primary"
            disabled={busy}
            onClick={() => {
              setEditing('watch');
              setEditError('');
            }}
          >
            <Plus size={16} />
            Add competitor
          </button>
        )}
      </header>
      {(data?.can_edit||isDemoMode())&&<AdvertisingPrograms key={revision} demo={isDemoMode()} mode="monitor"/>}
      {editing && (
        <form className="rv-edit" onSubmit={submit}>
          {editing === 'watch' ? (
            <>
              <label>
                Company name
                <input
                  name="name"
                  required
                  autoFocus
                  maxLength={100}
                  placeholder="Company name"
                />
              </label>
              <label>
                Website domain
                <input
                  name="domain"
                  required
                  maxLength={253}
                  placeholder="rival.example"
                  autoCapitalize="none"
                />
              </label>
            </>
          ) : (
            <p>
              Stop tracking {selected?.name}? Saved ads stay in the workspace
              and reappear if you add this domain again.
            </p>
          )}
          <button type="submit" className="rv-primary" disabled={busy}>
            {busy
              ? 'Saving…'
              : editing === 'watch'
                ? 'Add to watchlist'
                : 'Confirm removal'}
          </button>
          <button
            type="button"
            className="rv-btn"
            disabled={busy}
            onClick={() => setEditing(null)}
          >
            Cancel
          </button>
          {editError && <p role="alert">{editError}</p>}
        </form>
      )}
      {error && (
        <div role="alert">
          {error}{' '}
          <button className="rv-btn" onClick={() => setRevision((n) => n + 1)}>
            Retry
          </button>
        </div>
      )}
      {data && data.brands.length > 0 && (
        <div className="rv-switch">
          <label>
            Watchlist
            <select
              value={focus}
              disabled={busy}
              onChange={(e) => changeFocus(e.target.value)}
            >
              <option value="">All competitors ({data.brands.length})</option>
              {data.brands.map((b) => (
                <option key={b.domain} value={b.domain}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          {selected ? (
            <>
              <button
                className="rv-btn"
                disabled={busy}
                onClick={() => changeFocus('')}
              >
                <ArrowLeft size={14} />
                All creatives
              </button>
              {data.can_edit && (
                <button
                  className="rv-btn rv-remove"
                  disabled={busy}
                  onClick={() => {
                    setEditing('unwatch');
                    setEditError('');
                  }}
                >
                  <Trash2 size={14} />
                  Stop tracking
                </button>
              )}
            </>
          ) : (
            <span>
              {data.summary.collected_ads} saved ads ·{' '}
              {data.summary.ads_with_images} with images
            </span>
          )}
        </div>
      )}
      {selected ? (
        <AdIntelligencePanel key={focus} domain={focus} name={selected.name} />
      ) : (
        <>
          {data && !!data.brands.length && (
            <div className="rv-filters">
              <div role="group" aria-label="Ad platform">
                {platforms.map((p) => (
                  <button
                    key={p}
                    aria-pressed={platform === p}
                    onClick={() => {
                      setPlatform(p);
                      setOffset(0);
                    }}
                  >
                    {p !== 'all' && (
                      <img
                        src={'/assets/provider-logos/' + p + '_ads.png'}
                        alt=""
                      />
                    )}
                    {labels[p]}
                  </button>
                ))}
              </div>
              <label>
                <Search size={16} />
                <input
                  type="search"
                  aria-label="Search competitor ads"
                  value={q}
                  placeholder="Search ads or advertisers"
                  onChange={(e) => {
                    setQ(e.target.value);
                    setOffset(0);
                  }}
                />
              </label>
              <select
                aria-label="Sort competitor ads"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="recent">Most recent</option>
                <option value="span">Longest observed</option>
              </select>
            </div>
          )}
          {loading ? (
            <p role="status">Loading competitor ads…</p>
          ) : (
            !error &&
            data &&
            (!data.brands.length ? (
              <div className="rv-empty">
                <div className="rv-logos">
                  {platforms.slice(1).map((p) => (
                    <img
                      key={p}
                      src={'/assets/provider-logos/' + p + '_ads.png'}
                      alt={labels[p]}
                    />
                  ))}
                </div>
                <h2>Build a competitor watchlist</h2>
                <p>
                  {data.can_edit
                    ? 'Add a company by domain, then collect public ads or import a library response.'
                    : 'A workspace owner can add competitors and collect public ads.'}
                </p>
                <div className="rv-guide">
                  {[
                    'Choose a competitor',
                    'Collect from a library',
                    'Compare ads and impressions',
                  ].map((v, i) => (
                    <div key={v}>
                      <small>0{i + 1}</small>
                      {v}
                    </div>
                  ))}
                </div>
              </div>
            ) : !data.ads.length ? (
              <div className="rv-empty">
                <GalleryHorizontalEnd size={28} />
                <h2>
                  {q || platform !== 'all'
                    ? 'No matching creatives'
                    : 'No visual ads yet'}
                </h2>
                {q || platform !== 'all' ? (
                  <button
                    className="rv-btn"
                    onClick={() => {
                      setQ('');
                      setPlatform('all');
                      setOffset(0);
                    }}
                  >
                    <X size={14} />
                    Clear filters
                  </button>
                ) : (
                  <p>
                    Select a competitor above to see its library settings and
                    collected ads. Only ads with image previews appear here.
                  </p>
                )}
              </div>
            ) : (
              <>
                <div className="rv-grid">
                  {data.ads.map((ad) => {
                    const v = ad.creative?.variants.find((v) => v.poster);
                    if (!v) return null;
                    return (
                      <article
                        key={[ad.account_domain, ad.platform, ad.ad_id].join(
                          ':',
                        )}
                      >
                        <header>
                          <img
                            src={
                              '/assets/provider-logos/' +
                              ad.platform +
                              '_ads.png'
                            }
                            alt={labels[ad.platform]}
                          />
                          <button
                            onClick={() => changeFocus(ad.account_domain!)}
                          >
                            {ad.account_name}
                          </button>
                          <small>
                            {(ad.group_size ?? 1) > 1
                              ? ad.group_size + ' ads'
                              : v.kind}
                          </small>
                        </header>
                        <button
                          className="rv-poster"
                          onClick={() => setPreview(ad)}
                          aria-label={
                            'Preview ' + (v.headline || ad.advertiser)
                          }
                        >
                          <img
                            src={v.poster!}
                            alt={v.headline || ad.advertiser}
                          />
                        </button>
                        <p>
                          {v.headline ||
                            ad.headline ||
                            v.body ||
                            ad.body ||
                            ad.advertiser}
                        </p>
                        {ad.advertiser &&
                          ad.advertiser.toLowerCase() !==
                            ad.account_name?.toLowerCase() && (
                            <small className="rv-advertiser">
                              Reported advertiser · {ad.advertiser}
                            </small>
                          )}
                        <footer>
                          <span>
                            {ad.impressions
                              ? impressionLabel(ad.impressions) +
                                ((ad.group_size ?? 1) > 1
                                  ? ' impressions (one ad)'
                                  : ' impressions')
                              : ad.latest_impression_at
                                ? 'Last seen ' +
                                  ad.latest_impression_at.slice(0, 10)
                                : 'Impressions unreported'}
                          </span>
                          <button onClick={() => setPreview(ad)}>
                            Inspect <ArrowRight size={14} />
                          </button>
                        </footer>
                      </article>
                    );
                  })}
                </div>
                <footer className="rv-foot">
                  <span>
                    {offset + 1}–{offset + data.ads.length} of {data.total}{' '}
                    creative groups
                  </span>
                  <button
                    className="rv-btn"
                    disabled={!offset}
                    onClick={() => setOffset(Math.max(0, offset - 24))}
                  >
                    Previous
                  </button>
                  <button
                    className="rv-btn"
                    disabled={data.next_offset === null}
                    onClick={() => setOffset(data.next_offset ?? offset)}
                  >
                    Next
                  </button>
                </footer>
              </>
            ))
          )}
        </>
      )}
      {preview && (
        <CreativeDialog ad={preview} onClose={() => setPreview(null)} />
      )}
    </div>
  );
}
