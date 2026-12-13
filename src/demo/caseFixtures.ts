import { SAMPLE_UNITS } from './demoFixtures';

// Read-only examples used only by the demo fetch adapter. No customer identifiers.
const account = SAMPLE_UNITS[0];
const examples = [
  [
    'playbook-authoring',
    'Cloud observability · content nurture',
    'awaiting_review',
    'A nurture draft is ready for review. No contacts have been added to Marketo.',
    'Review engagement and consent before publishing.',
  ],
  [
    'connector-review',
    'Google Ads',
    'failed',
    'The audience could not be verified. Delivery remains off.',
    '',
  ],
  [
    'configuration-analysis',
    account.key,
    'succeeded',
    account.name +
      ' scored ' +
      account.composite +
      ' for cloud observability. No scoring rules changed.',
    '',
  ],
  [
    'sync-investigation',
    'Marketo · event follow-up',
    'awaiting_review',
    'An expired connection interrupted the list sync. No retry has been attempted.',
    'Verify the connection and review the original audience before retrying.',
  ],
  ['company-enrichment', account.domain, 'succeeded', account.overview, ''],
  ['customer-onboarding', 'Conference leads · November', 'draft', '', ''],
];
export const sampleCases = examples.map(
  ([workflow, target, status, summary, proposal], i) => {
    const created_at = new Date(
      Date.UTC(2026, 10, 20, 14 - i, 20),
    ).toISOString();
    const finished = status === 'succeeded' || status === 'awaiting_review';
    return {
      id: 'sample-case-' + i,
      workflow,
      target,
      status,
      trigger: 'manual',
      created_at,
      updated_at: created_at,
      last_error: status === 'failed' ? summary : undefined,
      result: finished
        ? {
            report: {
              summary,
              proposal,
              outcome: proposal ? 'needs_review' : 'completed',
              evidence_sequences: [2],
            },
          }
        : {},
    };
  },
);

export function sampleCaseDetail(id: string) {
  const job = sampleCases.find((item) => item.id === id);
  if (!job) return null;
  const tools: Record<string, string> = {
    'playbook-authoring': 'dm_strategy_preview',
    'connector-review': 'dm_connector_inspect',
    'configuration-analysis': 'dm_analyze_data',
    'sync-investigation': 'dm_connector_inspect',
    'company-enrichment': 'dm_research_company',
  };
  const checks =
    job.status === 'draft' ? [] : ['dm_operation_context', tools[job.workflow]];
  if (job.result.report) checks.push('dm_operation_submit');
  return {
    job,
    steps: checks.map((tool, i) => ({
      tool,
      sequence: i + 1,
      actor: 'primary',
      status: i === 1 && job.last_error ? 'failed' : 'completed',
      created_at: job.created_at,
      result: {
        sample: true,
        summary:
          i === 0
            ? 'Read sample context'
            : job.last_error || job.result.report?.summary,
      },
    })),
  };
}
