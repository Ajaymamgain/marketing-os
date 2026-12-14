import type { PublicAdEvidence } from '../services/api';

const campaigns = [
  [
    'Prism Relay',
    'Faster handoffs',
    'Connect sales and marketing in a single workspace.',
    '#1d2341',
    '#c1c9ff',
  ],
  [
    'Folio North',
    'See the full story',
    'Map every touchpoint from campaign to opportunity.',
    '#193c35',
    '#b8efc2',
  ],
  [
    'Radius Works',
    'Find your market',
    'Identify new segments with first-party data.',
    '#ffb58b',
    '#402421',
  ],
  [
    'Prism Relay',
    'Every lead counts',
    'Route new requests to the right team on arrival.',
    '#d0d8ff',
    '#1d2341',
  ],
  [
    'Folio North',
    'Close the loop',
    'Turn your CRM milestones into audience signals.',
    '#bef3dc',
    '#193c35',
  ],
  [
    'Radius Works',
    'Reach further',
    'Build a market map for your next campaign.',
    '#362321',
    '#ffb58b',
  ],
];
const ads: PublicAdEvidence[] = campaigns.map(
  ([name, title, body, bg, ink], i) => {
    const lines = Array.from(
      { length: 12 },
      (_, n) =>
        '<ellipse cx="435" cy="175" rx="' +
        (60 + n * 6) +
        '" ry="140" fill="none" stroke="' +
        ink +
        '" stroke-width="2" transform="rotate(' +
        (n * 7 + i * 31) +
        ' 435 175)"/>',
    ).join('');
    const poster =
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="560" height="320"><rect width="560" height="320" fill="' +
          bg +
          '"/>' +
          lines +
          '<g fill="' +
          ink +
          '" font-family="sans-serif"><text x="28" y="42" font-size="19" font-weight="bold">' +
          name +
          '</text><text x="27" y="145" font-size="38" font-weight="bold">' +
          title.split(' ').slice(0, -1).join(' ') +
          '<tspan x="27" y="186">' +
          title.split(' ').pop() +
          '.</tspan></text><text x="28" y="280" font-size="17">Explore the platform →</text></g></svg>',
      );
    const date = '2026-12-0' + (9 - i);
    return {
      account_domain: name.toLowerCase().replace(' ', '-') + '.example',
      account_name: name,
      advertiser: name,
      platform: i % 2 ? 'meta' : 'linkedin',
      ad_id: 'demo-' + i,
      advertiser_id: null,
      body,
      headline: title,
      format: 'Image',
      status: 'unknown',
      started_at: null,
      ended_at: null,
      identity_status: 'sample',
      publisher_platforms: [],
      first_seen: '2026-11-01',
      last_seen: date,
      first_impression_at: '2026-11-0' + (i + 1),
      latest_impression_at: date,
      impressions: {
        kind: 'range',
        lower: (i + 1) * 1000,
        upper: (i + 2) * 1000,
      },
      creative: {
        preview_count: 1,
        variants: [
          {
            advertiser: name,
            body,
            headline: title,
            kind: 'image',
            poster,
            cta: 'Learn more',
            video: null,
          },
        ],
      },
    };
  },
);

export function sampleGallery(params: URLSearchParams) {
  const brand = params.get('domain'),
    platform = params.get('platform'),
    q = params.get('q')?.toLowerCase().trim();
  const matches = ads.filter(
    (a) =>
      (!brand || a.account_domain === brand) &&
      (!platform || platform === 'all' || a.platform === platform) &&
      (!q ||
        [a.advertiser, a.body, a.headline].join(' ').toLowerCase().includes(q)),
  );
  const brands = ads
    .slice(0, 3)
    .map((a) => ({
      domain: a.account_domain,
      name: a.account_name,
      images: 2,
      collected: 2,
    }));
  return {
    ads: matches,
    brands,
    total: matches.length,
    matching_records: matches.length,
    next_offset: null,
    can_edit: false,
    summary: brand
      ? {
          collected: 2,
          previews: 2,
          formats: [{ name: 'image', count: 2 }],
          timeline: [],
          first_reported: null,
          latest_reported: ads.find((a) => a.account_domain === brand)
            ?.last_seen,
        }
      : { collected_ads: ads.length, ads_with_images: ads.length },
  };
}
