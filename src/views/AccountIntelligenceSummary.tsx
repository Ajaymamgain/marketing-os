import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  fetchIntelligenceNews,
  IntelligenceCompany,
  IntelligenceDetail,
  IntelligenceNews,
} from '../services/api';
import { assessAccount } from '../scoring/intelligence-assessment';

interface Props {
  company: IntelligenceCompany;
  detail: IntelligenceDetail | null;
  onOpen: (view: 'enrichment' | 'lookalikes' | 'news') => void;
}
const date = (value: string) =>
  new Date(value).toLocaleDateString('en', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

export function AccountIntelligenceSummary({ company, detail, onOpen }: Props) {
  const [news, setNews] = useState<IntelligenceNews | null>(null);
  const [newsError, setNewsError] = useState(false);
  const [revision, setRevision] = useState(0);
  const score = detail?.score || company.score;
  const assessment = assessAccount(score);
  const fields = detail?.detailed_profile?.profile.fields;

  useEffect(() => {
    let live = true;
    setNews(null);
    setNewsError(false);
    fetchIntelligenceNews({ domain: company.domain, days: '180', limit: '3' })
      .then((v) => {
        if (live) setNews(v);
      })
      .catch(() => {
        if (live) setNewsError(true);
      });
    return () => {
      live = false;
    };
  }, [company.domain, revision]);

  return (
    <div className="ci-account-overview">
      <section
        className="ci-account-intro"
        aria-label="Account profile summary"
      >
        <p>
          {fields?.business_description?.value ||
            company.overview ||
            detail?.quote ||
            'Company research has not been collected yet.'}
        </p>
        <div className="ci-account-facts">
          <span>
            <small>Industry</small>
            {fields?.industry?.value || company.industry || 'Not established'}
          </span>
          <span>
            <small>Headquarters</small>
            {fields?.headquarters?.value ||
              company.headquarters ||
              'Not established'}
          </span>
          <span>
            <small>Research coverage</small>
            {company.known_fields}/{company.total_fields} fields
          </span>
        </div>
      </section>
      <section className="ci-account-score" aria-label="Account score summary">
        <div>
          <span>Dual Motion score</span>
          <strong>
            {score ? score.composite.toFixed(1) : '—'}
            <small> / 100</small>
          </strong>
          <p>{assessment.label}</p>
        </div>
        {(
          [
            ['fit', 'Account fit'],
            ['intent', 'Activity intent'],
            ['coverage', 'Buying-group coverage'],
          ] as const
        ).map(([key, label]) => (
          <div key={key}>
            <span>{label}</span>
            <strong>{score ? score[key].toFixed(1) : '—'}</strong>
            <p>
              {score
                ? `${Math.round((score.weights?.[key] ?? { fit: 0.35, intent: 0.4, coverage: 0.25 }[key]) * 100)}% weight`
                : 'Awaiting score'}
            </p>
          </div>
        ))}
        <button className="ci-button" onClick={() => onOpen('enrichment')}>
          Score evidence
          <ArrowUpRight size={14} />
        </button>
      </section>
      <p className="ci-account-readiness">
        {assessment.readiness} · {assessment.next}
      </p>
      <div className="ci-account-context">
        <section aria-label="Recent account news">
          <div className="ci-section-title">
            <h3>Recent developments</h3>
            <button className="ci-button" onClick={() => onOpen('news')}>
              All news
              <ArrowUpRight size={14} />
            </button>
          </div>
          {newsError ? (
            <p role="alert">
              Company news could not load.{' '}
              <button
                className="ci-button"
                onClick={() => setRevision((v) => v + 1)}
              >
                Retry
              </button>
            </p>
          ) : !news ? (
            <p role="status">Loading saved news…</p>
          ) : !news.articles.length ? (
            <p>No dated news collected in the last 180 days.</p>
          ) : (
            news.articles.slice(0, 3).map((a) => (
              <article key={a.url}>
                <a href={a.url} target="_blank" rel="noopener noreferrer">
                  {a.title}
                  <ArrowUpRight size={13} />
                </a>
                <span>
                  {a.publisher} · {date(a.published_at)}
                </span>
              </article>
            ))
          )}
        </section>
        <section aria-label="Similar accounts">
          <div className="ci-section-title">
            <h3>Similar accounts</h3>
            <button className="ci-button" onClick={() => onOpen('lookalikes')}>
              Compare
              <ArrowUpRight size={14} />
            </button>
          </div>
          {!detail?.lookalikes?.length ? (
            <p>No supported peer matches collected.</p>
          ) : (
            detail.lookalikes.slice(0, 3).map((peer) => (
              <div className="ci-account-peer" key={peer.domain}>
                <div>
                  <strong>{peer.name}</strong>
                  <span>{peer.domain}</span>
                </div>
                <span>
                  {peer.similarity.toFixed(1)}
                  <small> / 100 similarity</small>
                </span>
              </div>
            ))
          )}
          <p className="ci-caption">
            Similarity describes the business. It does not establish competition
            or buying intent.
          </p>
        </section>
      </div>
    </div>
  );
}
