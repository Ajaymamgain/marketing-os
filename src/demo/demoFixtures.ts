import {sampleScore} from '../scoring/sampleScore';
/**
 * Believable read-only sample workspace fixtures (?demo=1 only).
 * Uses exclusively reserved .example domains. Zero real customer data,
 * zero credentials/tokens, and zero fabricated enabled provider writes.
 */

import type { PlaybookLiftPilotsResponse, PlaybookLiftResponse } from '../services/api';

interface SampleMemberSpec {
  name: string;
  title: string;
  email: string;
  role: 'champion' | 'economic_buyer' | 'technical_evaluator' | 'influencer' | 'user';
  seniority: 'C-Level' | 'VP' | 'Director' | 'Manager';
  active: boolean;
  consent: 'allowed' | 'unknown' | 'opted_out';
  provenance: 'jev_inferred' | 'verified' | 'human';
  confidence: number;
  evidence: string;
  lastEngaged: string;
}

interface SampleUnitSpec {
  key: string;
  domain: string;
  name: string;
  industry: string;
  headquarters: string;
  headcount: number;
  tier: string;
  overview: string;
  needKey: string;
  motion: 'PLG' | 'SLG' | 'DUAL';
  stage: string;
  fit: number;
  intent: number;
  coverage: number;
  composite: number;
  grade: string;
  priorityBand: 'P1_IMMEDIATE_SALES' | 'P2_SALES_READY' | 'P3_MARKETING_PLAY' | 'MONITOR';
  routingState: 'SALES_LANE' | 'MARKETING_LANE' | 'HOLD';
  recommendedPlay: string;
  opportunityValue: number | null;
  assignedAe: string;
  assignedSdr: string;
  lastScoredAt: string;
  noulScore: number;
  positiveSignals: string[];
  negativeSignals: string[];
  whySummary: string;
  blockers: Array<{ code: string; message: string }>;
  members: SampleMemberSpec[];
  recentSignals: Array<{
    id: string;
    type: string;
    source: string;
    at: string;
    detail: string;
    person?: string;
  }>;
  scoreHistory: Array<{
    id: string;
    scored_at: string;
    fit_score: number;
    intent_score: number;
    coverage_score: number;
    composite_score: number;
    decision_applied: boolean;
  }>;
  news: Array<{
    title: string;
    published_at: string;
    event_date: string | null;
    summary: string;
    publisher: string;
    relevance: string;
  }>;
  sampleStatus: 'eligible' | 'review' | 'held' | 'completed';
}

const FORMULA = 'fit * 0.35 + intent * 0.40 + coverage * 0.25';

type SampleInputs = Omit<SampleUnitSpec, 'composite'|'scoreHistory'> & {
  scoreHistory: Omit<SampleUnitSpec['scoreHistory'][number],'composite_score'>[];
};
const sampleInputs: SampleInputs[] = [
  {
    key: 'atlas-cloud.example::cloud_observability',
    domain: 'atlas-cloud.example',
    name: 'Atlas Cloud',
    industry: 'Cloud Infrastructure',
    headquarters: 'Seattle, WA',
    headcount: 1450,
    tier: 'Tier 1 Strategic',
    overview:
      'Multi-region cloud infrastructure provider standardizing telemetry pipelines across enterprise customer clusters (sample account).',
    needKey: 'cloud_observability',
    motion: 'DUAL',
    stage: 'Qualified',
    fit: 91,
    intent: 84,
    coverage: 100,
    grade: 'A1',
    priorityBand: 'P1_IMMEDIATE_SALES',
    routingState: 'SALES_LANE',
    recommendedPlay: 'executive_technical_briefing',
    opportunityValue: 185000,
    assignedAe: 'Hannah Ortiz',
    assignedSdr: 'Devon Brooks',
    lastScoredAt: '2026-12-08T16:40:00Z',
    noulScore: 0.84,
    positiveSignals: [
      'Follow-up event: Attended Observability at Scale webinar (18 min Q&A)',
      'Follow-up event: Pricing page visit by VP of Infrastructure after role verification',
      'Full 3-role buying group verified with active marketing consent',
    ],
    negativeSignals: [],
    whySummary:
      'Strong ICP fit (91), rising first-party intent after two follow-up events, and verified 3-role buying committee clear all sales-lane gates.',
    blockers: [],
    members: [
      {
        name: 'Elena Vance',
        title: 'VP of Infrastructure',
        email: 'elena.vance@atlas-cloud.example',
        role: 'economic_buyer',
        seniority: 'VP',
        active: true,
        consent: 'allowed',
        provenance: 'human',
        confidence: 0.96,
        evidence: 'Added to buying committee after pricing page visit and executive workshop invite.',
        lastEngaged: '2026-12-08T15:20:00Z',
      },
      {
        name: 'Marcus Chen',
        title: 'Director of Platform Engineering',
        email: 'marcus.chen@atlas-cloud.example',
        role: 'champion',
        seniority: 'Director',
        active: true,
        consent: 'allowed',
        provenance: 'jev_inferred',
        confidence: 0.91,
        evidence: 'Attended Observability at Scale webinar and shared architecture checklist internally.',
        lastEngaged: '2026-12-07T19:10:00Z',
      },
      {
        name: 'Priya Nair',
        title: 'Staff SRE Architect',
        email: 'priya.nair@atlas-cloud.example',
        role: 'technical_evaluator',
        seniority: 'Manager',
        active: true,
        consent: 'allowed',
        provenance: 'verified',
        confidence: 0.94,
        evidence: 'Completed OpenTelemetry collector ingestion benchmark in sandbox.',
        lastEngaged: '2026-12-06T21:05:00Z',
      },
    ],
    recentSignals: [
      {
        id: 'sig-atlas-01',
        type: 'pricing_page_visit',
        source: 'Web Telemetry (sample)',
        at: '2026-12-08T15:20:00Z',
        detail: 'Follow-up learning event: Elena Vance (VP Infrastructure) reviewed Enterprise tier & SLA terms.',
        person: 'elena.vance@atlas-cloud.example',
      },
      {
        id: 'sig-atlas-02',
        type: 'webinar_attended',
        source: 'Marketo (sample)',
        at: '2026-12-07T19:10:00Z',
        detail: 'Follow-up learning event: Marcus Chen attended "Observability at Scale" webinar and asked latency question.',
        person: 'marcus.chen@atlas-cloud.example',
      },
      {
        id: 'sig-atlas-03',
        type: 'role_verified',
        source: 'Buying Group Update (sample)',
        at: '2026-12-07T14:00:00Z',
        detail: 'Economic buyer role verified for Elena Vance; coverage reached 100%.',
        person: 'elena.vance@atlas-cloud.example',
      },
      {
        id: 'sig-atlas-04',
        type: 'sandbox_benchmark',
        source: 'Product Telemetry (sample)',
        at: '2026-12-06T21:05:00Z',
        detail: 'Priya Nair ran 40k events/sec ingestion stress test.',
        person: 'priya.nair@atlas-cloud.example',
      },
    ],
    scoreHistory: [
      {
        id: 'snap-atlas-1',
        scored_at: '2026-11-24T12:00:00Z',
        fit_score: 91,
        intent_score: 52,
        coverage_score: 33,
        decision_applied: false,
      },
      {
        id: 'snap-atlas-2',
        scored_at: '2026-12-02T14:15:00Z',
        fit_score: 91,
        intent_score: 68,
        coverage_score: 67,
        decision_applied: true,
      },
      {
        id: 'snap-atlas-3',
        scored_at: '2026-12-07T20:00:00Z',
        fit_score: 91,
        intent_score: 78,
        coverage_score: 100,
        decision_applied: true,
      },
      {
        id: 'snap-atlas-4',
        scored_at: '2026-12-08T16:40:00Z',
        fit_score: 91,
        intent_score: 84,
        coverage_score: 100,
        decision_applied: true,
      },
    ],
    news: [
      {
        title: 'Atlas Cloud expands regional availability across three European zones',
        published_at: '2026-11-28T13:00:00Z',
        event_date: '2026-11-28',
        summary: 'Sample press update noting multi-region telemetry compliance requirements for enterprise workloads.',
        publisher: 'Cloud Infrastructure Wire (sample)',
        relevance: 'High — directly increases need for cross-region observability governance.',
      },
      {
        title: 'Atlas Cloud appoints new VP of Infrastructure to scale enterprise SLAs',
        published_at: '2026-10-19T09:30:00Z',
        event_date: '2026-10-19',
        summary: 'Sample leadership update aligning with active economic buyer engagement.',
        publisher: 'Enterprise Ops Brief (sample)',
        relevance: 'High — new executive sponsor evaluating platform tooling.',
      },
    ],
    sampleStatus: 'eligible',
  },
  {
    key: 'atlas-cloud.example::finops_governance',
    domain: 'atlas-cloud.example',
    name: 'Atlas Cloud',
    industry: 'Cloud Infrastructure',
    headquarters: 'Seattle, WA',
    headcount: 1450,
    tier: 'Tier 1 Strategic',
    overview:
      'Secondary demand unit inside Atlas Cloud evaluating cloud spend attribution and budget guardrails (sample account).',
    needKey: 'finops_governance',
    motion: 'PLG',
    stage: 'Engaged',
    fit: 88,
    intent: 62,
    coverage: 67,
    grade: 'B1',
    priorityBand: 'P3_MARKETING_PLAY',
    routingState: 'MARKETING_LANE',
    recommendedPlay: 'marketo_educational_nurture',
    opportunityValue: 72000,
    assignedAe: 'Hannah Ortiz',
    assignedSdr: 'Devon Brooks',
    lastScoredAt: '2026-12-08T14:10:00Z',
    noulScore: 0.61,
    positiveSignals: [
      'Two finance-engineering contacts downloaded FinOps Tagging Guide',
      'Strong company fit from existing cloud observability footprint',
    ],
    negativeSignals: ['Economic buyer not yet confirmed for FinOps budget line'],
    whySummary:
      'Active technical evaluation with 67% buying-group coverage; routed to Marketing nurture until finance sponsor engages.',
    blockers: [],
    members: [
      {
        name: 'Owen Park',
        title: 'FinOps Program Lead',
        email: 'owen.park@atlas-cloud.example',
        role: 'champion',
        seniority: 'Director',
        active: true,
        consent: 'allowed',
        provenance: 'jev_inferred',
        confidence: 0.87,
        evidence: 'Downloaded FinOps governance workbook and invited cloud cost analyst.',
        lastEngaged: '2026-12-06T18:00:00Z',
      },
      {
        name: 'Tessa Lind',
        title: 'Cloud Cost Analyst',
        email: 'tessa.lind@atlas-cloud.example',
        role: 'technical_evaluator',
        seniority: 'Manager',
        active: true,
        consent: 'allowed',
        provenance: 'verified',
        confidence: 0.85,
        evidence: 'Explored billing export connector documentation.',
        lastEngaged: '2026-12-05T11:30:00Z',
      },
      {
        name: 'Avery Shaw',
        title: 'Finance Analyst',
        email: 'avery.shaw@atlas-cloud.example',
        role: 'user',
        seniority: 'Manager',
        active: false,
        consent: 'opted_out',
        provenance: 'human',
        confidence: 1,
        evidence: 'Unsubscribed from marketing email.',
        lastEngaged: '2026-11-27T11:30:00Z',
      },
    ],
    recentSignals: [
      {
        id: 'sig-atlas-fin-01',
        type: 'content_download',
        source: 'Marketo (sample)',
        at: '2026-12-06T18:00:00Z',
        detail: 'Owen Park downloaded Cloud Cost Allocation Playbook.',
        person: 'owen.park@atlas-cloud.example',
      },
    ],
    scoreHistory: [
      {
        id: 'snap-atlas-fin-1',
        scored_at: '2026-11-29T10:00:00Z',
        fit_score: 88,
        intent_score: 48,
        coverage_score: 33,
        decision_applied: true,
      },
      {
        id: 'snap-atlas-fin-2',
        scored_at: '2026-12-08T14:10:00Z',
        fit_score: 88,
        intent_score: 62,
        coverage_score: 67,
        decision_applied: true,
      },
    ],
    news: [],
    sampleStatus: 'review',
  },
  {
    key: 'copperleaf-labs.example::lab_automation',
    domain: 'copperleaf-labs.example',
    name: 'Copperleaf Labs',
    industry: 'Biotech & Life Sciences',
    headquarters: 'Boston, MA',
    headcount: 680,
    tier: 'Tier 1 Strategic',
    overview:
      'Analytical instrumentation and lab workflow automation company modernizing instrument telemetry (sample account).',
    needKey: 'lab_automation',
    motion: 'SLG',
    stage: 'Prioritized',
    fit: 86,
    intent: 71,
    coverage: 0,
    grade: 'B2',
    priorityBand: 'MONITOR',
    routingState: 'HOLD',
    recommendedPlay: 'buying_group_enrichment',
    opportunityValue: 130000,
    assignedAe: 'Samira Patel',
    assignedSdr: 'Jordan Reyes',
    lastScoredAt: '2026-12-08T13:25:00Z',
    noulScore: 0.44,
    positiveSignals: [
      'Repeated documentation visits on instrument data capture API',
      'Strong firmographic ICP fit in regulated lab workflows',
    ],
    negativeSignals: [
      'Coverage gate active: 0% verified buying-group coverage blocks outbound activation',
      '1 identified contact lacks recorded marketing consent',
    ],
    whySummary:
      'Held by policy gate: strong fit and intent exist, but verified buying-group coverage is 0% so urgent sales routing and Marketo activation remain blocked.',
    blockers: [
      {
        code: 'COVERAGE_ZERO',
        message: 'Verified buying-group coverage is 0%. Identify and verify at least one supported role before activating.',
      },
      {
        code: 'CONSENT_UNVERIFIED',
        message: 'Known contact lacks verified marketing consent.',
      },
    ],
    members: [
      {
        name: 'Dr. Nathan Cho',
        title: 'Head of Lab Systems',
        email: 'nathan.cho@copperleaf-labs.example',
        role: 'technical_evaluator',
        seniority: 'Director',
        active: false,
        consent: 'unknown',
        provenance: 'jev_inferred',
        confidence: 0.58,
        evidence: 'Single whitepaper view; role confidence below auto-accept threshold and consent unconfirmed.',
        lastEngaged: '2026-12-04T16:15:00Z',
      },
    ],
    recentSignals: [
      {
        id: 'sig-copper-01',
        type: 'docs_session',
        source: 'Web Telemetry (sample)',
        at: '2026-12-07T15:00:00Z',
        detail: 'Account-level visits to Lab Telemetry API reference (unidentified sessions).',
      },
      {
        id: 'sig-copper-02',
        type: 'whitepaper_view',
        source: 'Marketo (sample)',
        at: '2026-12-04T16:15:00Z',
        detail: 'Dr. Nathan Cho viewed 21 CFR Part 11 audit logging guide (consent unknown).',
        person: 'nathan.cho@copperleaf-labs.example',
      },
    ],
    scoreHistory: [
      {
        id: 'snap-copper-1',
        scored_at: '2026-12-01T10:00:00Z',
        fit_score: 86,
        intent_score: 59,
        coverage_score: 0,
        decision_applied: true,
      },
      {
        id: 'snap-copper-2',
        scored_at: '2026-12-08T13:25:00Z',
        fit_score: 86,
        intent_score: 71,
        coverage_score: 0,
        decision_applied: true,
      },
    ],
    news: [
      {
        title: 'Copperleaf Labs opens new automated assay center in Cambridge',
        published_at: '2026-11-18T11:00:00Z',
        event_date: '2026-11-18',
        summary: 'Sample expansion announcement highlighting high-throughput instrument telemetry demand.',
        publisher: 'BioAutomation Review (sample)',
        relevance: 'Moderate — indicates multi-site lab tooling expansion.',
      },
    ],
    sampleStatus: 'held',
  },
  {
    key: 'northwind-freight.example::fleet_telemetry',
    domain: 'northwind-freight.example',
    name: 'Northwind Freight',
    industry: 'Logistics & Supply Chain',
    headquarters: 'Chicago, IL',
    headcount: 2200,
    tier: 'Tier 1 Strategic',
    overview:
      'Regional freight and cold-chain carrier unifying real-time dispatch telemetry across 4,800 vehicles (sample account).',
    needKey: 'fleet_telemetry',
    motion: 'SLG',
    stage: 'Pipeline',
    fit: 84,
    intent: 79,
    coverage: 100,
    grade: 'A1',
    priorityBand: 'P2_SALES_READY',
    routingState: 'SALES_LANE',
    recommendedPlay: 'executive_technical_briefing',
    opportunityValue: 210000,
    assignedAe: 'Hannah Ortiz',
    assignedSdr: 'Devon Brooks',
    lastScoredAt: '2026-12-08T11:50:00Z',
    noulScore: 0.79,
    positiveSignals: [
      'Security questionnaire returned by IT Architecture team',
      'VP Supply Chain joined technical review call',
    ],
    negativeSignals: [],
    whySummary:
      'Active commercial evaluation with full 3-role buying committee and completed architecture review.',
    blockers: [],
    members: [
      {
        name: 'Carlos Mendoza',
        title: 'VP of Supply Chain Technology',
        email: 'carlos.mendoza@northwind-freight.example',
        role: 'economic_buyer',
        seniority: 'VP',
        active: true,
        consent: 'allowed',
        provenance: 'verified',
        confidence: 0.95,
        evidence: 'Confirmed budget owner on discovery call summary.',
        lastEngaged: '2026-12-07T17:00:00Z',
      },
      {
        name: 'Rachel Kim',
        title: 'Director of Fleet Systems',
        email: 'rachel.kim@northwind-freight.example',
        role: 'champion',
        seniority: 'Director',
        active: true,
        consent: 'allowed',
        provenance: 'jev_inferred',
        confidence: 0.9,
        evidence: 'Coordinated internal requirements review and security packet.',
        lastEngaged: '2026-12-08T09:15:00Z',
      },
      {
        name: 'Liam O’Connor',
        title: 'Lead IoT Solutions Engineer',
        email: 'liam.oconnor@northwind-freight.example',
        role: 'technical_evaluator',
        seniority: 'Manager',
        active: true,
        consent: 'allowed',
        provenance: 'verified',
        confidence: 0.92,
        evidence: 'Validated MQTT gateway streaming latency in pilot environment.',
        lastEngaged: '2026-12-06T22:10:00Z',
      },
    ],
    recentSignals: [
      {
        id: 'sig-nw-01',
        type: 'security_review',
        source: 'CRM (sample)',
        at: '2026-12-08T09:15:00Z',
        detail: 'Rachel Kim submitted SOC 2 compliance checklist with zero open blockers.',
        person: 'rachel.kim@northwind-freight.example',
      },
    ],
    scoreHistory: [
      {
        id: 'snap-nw-1',
        scored_at: '2026-11-22T15:00:00Z',
        fit_score: 84,
        intent_score: 64,
        coverage_score: 67,
        decision_applied: true,
      },
      {
        id: 'snap-nw-2',
        scored_at: '2026-12-08T11:50:00Z',
        fit_score: 84,
        intent_score: 79,
        coverage_score: 100,
        decision_applied: true,
      },
    ],
    news: [
      {
        title: 'Northwind Freight modernizes Midwest cold-chain distribution hubs',
        published_at: '2026-11-25T10:00:00Z',
        event_date: '2026-11-25',
        summary: 'Sample logistics briefing covering real-time temperature telemetry expansion.',
        publisher: 'Freight Systems Weekly (sample)',
        relevance: 'High — aligns with active fleet telemetry evaluation.',
      },
    ],
    sampleStatus: 'eligible',
  },
  {
    key: 'veridian-bio.example::clinical_data_mesh',
    domain: 'veridian-bio.example',
    name: 'Veridian Bio',
    industry: 'Biotech & Life Sciences',
    headquarters: 'San Diego, CA',
    headcount: 920,
    tier: 'Tier 2 Enterprise',
    overview:
      'Genomics therapeutics firm consolidating clinical trial pipelines across research partners (sample account).',
    needKey: 'clinical_data_mesh',
    motion: 'DUAL',
    stage: 'Engaged',
    fit: 82,
    intent: 68,
    coverage: 67,
    grade: 'B1',
    priorityBand: 'P3_MARKETING_PLAY',
    routingState: 'MARKETING_LANE',
    recommendedPlay: 'marketo_educational_nurture',
    opportunityValue: 115000,
    assignedAe: 'Samira Patel',
    assignedSdr: 'Jordan Reyes',
    lastScoredAt: '2026-12-08T10:15:00Z',
    noulScore: 0.64,
    positiveSignals: [
      'Two bioinformaticians attended Clinical Data Lineage webinar',
      'Strong industry match and active trial workspace',
    ],
    negativeSignals: ['Economic buyer not yet engaged'],
    whySummary:
      'Good technical traction and consent-ready champion; suited for educational nurture while executive sponsorship develops.',
    blockers: [],
    members: [
      {
        name: 'Dr. Amara Okafor',
        title: 'Director of Clinical Informatics',
        email: 'amara.okafor@veridian-bio.example',
        role: 'champion',
        seniority: 'Director',
        active: true,
        consent: 'allowed',
        provenance: 'jev_inferred',
        confidence: 0.88,
        evidence: 'Attended clinical lineage webinar and requested compliance brief.',
        lastEngaged: '2026-12-07T16:30:00Z',
      },
      {
        name: 'Benny Morales',
        title: 'Principal Data Engineer',
        email: 'benny.morales@veridian-bio.example',
        role: 'technical_evaluator',
        seniority: 'Manager',
        active: true,
        consent: 'allowed',
        provenance: 'verified',
        confidence: 0.86,
        evidence: 'Tested schema validation CLI on sample cohort export.',
        lastEngaged: '2026-12-05T19:40:00Z',
      },
    ],
    recentSignals: [
      {
        id: 'sig-ver-01',
        type: 'webinar_attended',
        source: 'Marketo (sample)',
        at: '2026-12-07T16:30:00Z',
        detail: 'Dr. Amara Okafor attended Clinical Data Lineage roundtable.',
        person: 'amara.okafor@veridian-bio.example',
      },
    ],
    scoreHistory: [
      {
        id: 'snap-ver-1',
        scored_at: '2026-12-01T09:00:00Z',
        fit_score: 82,
        intent_score: 54,
        coverage_score: 67,
        decision_applied: true,
      },
      {
        id: 'snap-ver-2',
        scored_at: '2026-12-08T10:15:00Z',
        fit_score: 82,
        intent_score: 68,
        coverage_score: 67,
        decision_applied: true,
      },
    ],
    news: [],
    sampleStatus: 'review',
  },
  {
    key: 'harborline-bank.example::fraud_analytics',
    domain: 'harborline-bank.example',
    name: 'Harborline Bank',
    industry: 'Financial Services',
    headquarters: 'Charlotte, NC',
    headcount: 4100,
    tier: 'Tier 1 Strategic',
    overview:
      'Commercial regional bank evaluating low-latency payment anomaly scoring (sample account).',
    needKey: 'fraud_analytics',
    motion: 'SLG',
    stage: 'Prioritized',
    fit: 90,
    intent: 58,
    coverage: 33,
    grade: 'B2',
    priorityBand: 'MONITOR',
    routingState: 'HOLD',
    recommendedPlay: 'marketo_educational_nurture',
    opportunityValue: 260000,
    assignedAe: 'Hannah Ortiz',
    assignedSdr: 'Unassigned',
    lastScoredAt: '2026-12-08T08:45:00Z',
    noulScore: 0.49,
    positiveSignals: ['Tier-1 financial services fit (90/100)'],
    negativeSignals: [
      '2 of 3 known contacts opted out of marketing email (consent exclusion)',
      'Missing economic buyer and champion roles',
    ],
    whySummary:
      'Held from automated nurture due to consent exclusions and incomplete buying group coverage (33%).',
    blockers: [
      {
        code: 'CONSENT_EXCLUSION',
        message: '2 known contacts are excluded for marketing consent; only 1 technical evaluator is eligible.',
      },
    ],
    members: [
      {
        name: 'Victor Alvarez',
        title: 'Risk Systems Architect',
        email: 'victor.alvarez@harborline-bank.example',
        role: 'technical_evaluator',
        seniority: 'Manager',
        active: true,
        consent: 'allowed',
        provenance: 'verified',
        confidence: 0.89,
        evidence: 'Reviewed streaming fraud scoring documentation.',
        lastEngaged: '2026-12-03T14:20:00Z',
      },
      {
        name: 'Claire Bennett',
        title: 'SVP Fraud Operations',
        email: 'claire.bennett@harborline-bank.example',
        role: 'economic_buyer',
        seniority: 'VP',
        active: false,
        consent: 'opted_out',
        provenance: 'jev_inferred',
        confidence: 0.72,
        evidence: 'Opted out of marketing email; excluded from nurture lists.',
        lastEngaged: '2026-11-12T10:00:00Z',
      },
    ],
    recentSignals: [
      {
        id: 'sig-hb-01',
        type: 'docs_session',
        source: 'Web Telemetry (sample)',
        at: '2026-12-03T14:20:00Z',
        detail: 'Victor Alvarez reviewed sub-50ms payment scoring architecture guide.',
        person: 'victor.alvarez@harborline-bank.example',
      },
    ],
    scoreHistory: [
      {
        id: 'snap-hb-1',
        scored_at: '2026-12-08T08:45:00Z',
        fit_score: 90,
        intent_score: 58,
        coverage_score: 33,
        decision_applied: true,
      },
    ],
    news: [
      {
        title: 'Harborline Bank launches instant commercial treasury rails',
        published_at: '2026-11-14T14:00:00Z',
        event_date: '2026-11-14',
        summary: 'Sample banking update noting real-time fraud monitoring investment.',
        publisher: 'Regional Banking Digest (sample)',
        relevance: 'High — aligns with fraud analytics need.',
      },
    ],
    sampleStatus: 'held',
  },
  {
    key: 'solstice-grid.example::grid_forecasting',
    domain: 'solstice-grid.example',
    name: 'Solstice Grid',
    industry: 'Energy & Utilities',
    headquarters: 'Austin, TX',
    headcount: 1150,
    tier: 'Tier 1 Strategic',
    overview:
      'Distributed energy utility operating regional battery dispatch and load-forecasting models (sample account).',
    needKey: 'grid_forecasting',
    motion: 'DUAL',
    stage: 'Closed Won',
    fit: 89,
    intent: 88,
    coverage: 100,
    grade: 'A1',
    priorityBand: 'P1_IMMEDIATE_SALES',
    routingState: 'SALES_LANE',
    recommendedPlay: 'expansion_value_review',
    opportunityValue: 240000,
    assignedAe: 'Hannah Ortiz',
    assignedSdr: 'Devon Brooks',
    lastScoredAt: '2026-12-08T12:00:00Z',
    noulScore: 0.91,
    positiveSignals: [
      'Initial deployment completed; expansion workshop scheduled with regional grid ops',
      'All 3 buying-group roles verified and active',
    ],
    negativeSignals: [],
    whySummary:
      'Completed commercial win with verified champion, buyer, and evaluator; now tracked for Phase 2 regional expansion.',
    blockers: [],
    members: [
      {
        name: 'Dana Kowalski',
        title: 'VP of Grid Operations',
        email: 'dana.kowalski@solstice-grid.example',
        role: 'economic_buyer',
        seniority: 'VP',
        active: true,
        consent: 'allowed',
        provenance: 'human',
        confidence: 0.98,
        evidence: 'Signed Phase 1 agreement and sponsored Q1 expansion review.',
        lastEngaged: '2026-12-08T10:30:00Z',
      },
      {
        name: 'Tariq Hassan',
        title: 'Director of Forecasting Science',
        email: 'tariq.hassan@solstice-grid.example',
        role: 'champion',
        seniority: 'Director',
        active: true,
        consent: 'allowed',
        provenance: 'verified',
        confidence: 0.95,
        evidence: 'Led production rollout across ERCOT substations.',
        lastEngaged: '2026-12-07T18:20:00Z',
      },
      {
        name: 'Sonia Delgado',
        title: 'Lead Data Platform Engineer',
        email: 'sonia.delgado@solstice-grid.example',
        role: 'technical_evaluator',
        seniority: 'Manager',
        active: true,
        consent: 'allowed',
        provenance: 'verified',
        confidence: 0.93,
        evidence: 'Completed live telemetry connector sign-off.',
        lastEngaged: '2026-12-05T15:00:00Z',
      },
    ],
    recentSignals: [
      {
        id: 'sig-sol-01',
        type: 'expansion_review_booked',
        source: 'CRM (sample)',
        at: '2026-12-08T10:30:00Z',
        detail: 'Dana Kowalski scheduled Q1 multi-region forecasting expansion review.',
        person: 'dana.kowalski@solstice-grid.example',
      },
    ],
    scoreHistory: [
      {
        id: 'snap-sol-1',
        scored_at: '2026-11-10T11:00:00Z',
        fit_score: 89,
        intent_score: 79,
        coverage_score: 100,
        decision_applied: true,
      },
      {
        id: 'snap-sol-2',
        scored_at: '2026-12-08T12:00:00Z',
        fit_score: 89,
        intent_score: 88,
        coverage_score: 100,
        decision_applied: true,
      },
    ],
    news: [],
    sampleStatus: 'completed',
  },
  {
    key: 'cinder-robotics.example::edge_inference',
    domain: 'cinder-robotics.example',
    name: 'Cinder Robotics',
    industry: 'Industrial Automation',
    headquarters: 'Pittsburgh, PA',
    headcount: 420,
    tier: 'Tier 2 Enterprise',
    overview:
      'Warehouse autonomous mobile robot builder deploying fleet diagnostics at the edge (sample account).',
    needKey: 'edge_inference',
    motion: 'PLG',
    stage: 'Qualified',
    fit: 78,
    intent: 81,
    coverage: 67,
    grade: 'A2',
    priorityBand: 'P2_SALES_READY',
    routingState: 'SALES_LANE',
    recommendedPlay: 'technical_pilot_conversion',
    opportunityValue: 94000,
    assignedAe: 'Samira Patel',
    assignedSdr: 'Jordan Reyes',
    lastScoredAt: '2026-12-08T09:50:00Z',
    noulScore: 0.74,
    positiveSignals: [
      'Self-serve workspace reached 85% monthly event quota',
      'Engineering lead requested enterprise SSO pricing',
    ],
    negativeSignals: ['Economic buyer not yet verified'],
    whySummary:
      'High PLG usage velocity with verified champion and technical evaluator; ready for assisted sales conversion.',
    blockers: [],
    members: [
      {
        name: 'Maya Lin',
        title: 'Head of Autonomy Software',
        email: 'maya.lin@cinder-robotics.example',
        role: 'champion',
        seniority: 'Director',
        active: true,
        consent: 'allowed',
        provenance: 'jev_inferred',
        confidence: 0.9,
        evidence: 'Requested enterprise SSO and seat scaling quote.',
        lastEngaged: '2026-12-08T08:15:00Z',
      },
      {
        name: 'Kyle Mercer',
        title: 'Senior Embedded Engineer',
        email: 'kyle.mercer@cinder-robotics.example',
        role: 'technical_evaluator',
        seniority: 'Manager',
        active: true,
        consent: 'allowed',
        provenance: 'verified',
        confidence: 0.89,
        evidence: 'Deployed edge SDK across 14 test units.',
        lastEngaged: '2026-12-07T22:45:00Z',
      },
    ],
    recentSignals: [
      {
        id: 'sig-cin-01',
        type: 'pricing_request',
        source: 'Product Telemetry (sample)',
        at: '2026-12-08T08:15:00Z',
        detail: 'Maya Lin submitted in-app request for Enterprise SSO quote.',
        person: 'maya.lin@cinder-robotics.example',
      },
    ],
    scoreHistory: [
      {
        id: 'snap-cin-1',
        scored_at: '2026-12-08T09:50:00Z',
        fit_score: 78,
        intent_score: 81,
        coverage_score: 67,
        decision_applied: true,
      },
    ],
    news: [],
    sampleStatus: 'eligible',
  },
  {
    key: 'meridian-health.example::patient_intake',
    domain: 'meridian-health.example',
    name: 'Meridian Health',
    industry: 'Healthcare',
    headquarters: 'Minneapolis, MN',
    headcount: 3400,
    tier: 'Tier 2 Enterprise',
    overview:
      'Outpatient care network streamlining multi-clinic digital intake and routing compliance (sample account).',
    needKey: 'patient_intake',
    motion: 'SLG',
    stage: 'Target',
    fit: 74,
    intent: 34,
    coverage: 33,
    grade: 'C1',
    priorityBand: 'MONITOR',
    routingState: 'MARKETING_LANE',
    recommendedPlay: 'marketo_educational_nurture',
    opportunityValue: null,
    assignedAe: 'Unassigned',
    assignedSdr: 'Jordan Reyes',
    lastScoredAt: '2026-12-07T18:00:00Z',
    noulScore: 0.36,
    positiveSignals: ['1 verified IT Operations contact subscribed to newsletter'],
    negativeSignals: ['Low recent buying intent (34/100)'],
    whySummary:
      'Early-stage target account with moderate fit and light engagement; keep in low-touch educational nurture.',
    blockers: [],
    members: [
      {
        name: 'Laura Simmons',
        title: 'Clinical Systems Manager',
        email: 'laura.simmons@meridian-health.example',
        role: 'technical_evaluator',
        seniority: 'Manager',
        active: true,
        consent: 'allowed',
        provenance: 'verified',
        confidence: 0.81,
        evidence: 'Opted into healthcare compliance brief.',
        lastEngaged: '2026-12-02T14:00:00Z',
      },
    ],
    recentSignals: [
      {
        id: 'sig-mer-01',
        type: 'email_click',
        source: 'Marketo (sample)',
        at: '2026-12-02T14:00:00Z',
        detail: 'Laura Simmons clicked HIPAA intake routing overview.',
        person: 'laura.simmons@meridian-health.example',
      },
    ],
    scoreHistory: [
      {
        id: 'snap-mer-1',
        scored_at: '2026-12-07T18:00:00Z',
        fit_score: 74,
        intent_score: 34,
        coverage_score: 33,
        decision_applied: true,
      },
    ],
    news: [],
    sampleStatus: 'review',
  },
  {
    key: 'kestrel-logistics.example::route_optimization',
    domain: 'kestrel-logistics.example',
    name: 'Kestrel Logistics',
    industry: 'Logistics & Supply Chain',
    headquarters: 'Denver, CO',
    headcount: 860,
    tier: 'Tier 2 Enterprise',
    overview:
      'Last-mile parcel network optimizing dynamic dispatch windows and SLA alerts (sample account).',
    needKey: 'route_optimization',
    motion: 'PLG',
    stage: 'Engaged',
    fit: 79,
    intent: 64,
    coverage: 67,
    grade: 'B1',
    priorityBand: 'P3_MARKETING_PLAY',
    routingState: 'MARKETING_LANE',
    recommendedPlay: 'marketo_educational_nurture',
    opportunityValue: 82000,
    assignedAe: 'Samira Patel',
    assignedSdr: 'Devon Brooks',
    lastScoredAt: '2026-12-07T21:15:00Z',
    noulScore: 0.59,
    positiveSignals: ['Two dispatch engineering leads active in sandbox'],
    negativeSignals: ['No executive buyer engagement yet'],
    whySummary:
      'Steady sandbox usage from technical team; eligible for educational nurture while building executive case.',
    blockers: [],
    members: [
      {
        name: 'Garrett Vance',
        title: 'Dispatch Engineering Lead',
        email: 'garrett.vance@kestrel-logistics.example',
        role: 'champion',
        seniority: 'Director',
        active: true,
        consent: 'allowed',
        provenance: 'jev_inferred',
        confidence: 0.84,
        evidence: 'Created shared sandbox routing project.',
        lastEngaged: '2026-12-07T14:20:00Z',
      },
      {
        name: 'Nina Osei',
        title: 'Operations Analyst',
        email: 'nina.osei@kestrel-logistics.example',
        role: 'technical_evaluator',
        seniority: 'Manager',
        active: true,
        consent: 'allowed',
        provenance: 'verified',
        confidence: 0.82,
        evidence: 'Uploaded sample dispatch CSV for latency check.',
        lastEngaged: '2026-12-06T12:10:00Z',
      },
    ],
    recentSignals: [],
    scoreHistory: [
      {
        id: 'snap-kes-1',
        scored_at: '2026-12-07T21:15:00Z',
        fit_score: 79,
        intent_score: 64,
        coverage_score: 67,
        decision_applied: true,
      },
    ],
    news: [],
    sampleStatus: 'review',
  },
  {
    key: 'alder-manufacturing.example::predictive_maintenance',
    domain: 'alder-manufacturing.example',
    name: 'Alder Manufacturing',
    industry: 'Industrial Automation',
    headquarters: 'Milwaukee, WI',
    headcount: 1950,
    tier: 'Tier 2 Enterprise',
    overview:
      'Precision industrial parts manufacturer rolling out sensor vibration monitoring across 6 plants (sample account).',
    needKey: 'predictive_maintenance',
    motion: 'SLG',
    stage: 'Prioritized',
    fit: 83,
    intent: 52,
    coverage: 0,
    grade: 'C1',
    priorityBand: 'MONITOR',
    routingState: 'HOLD',
    recommendedPlay: 'buying_group_enrichment',
    opportunityValue: null,
    assignedAe: 'Unassigned',
    assignedSdr: 'Jordan Reyes',
    lastScoredAt: '2026-12-07T16:10:00Z',
    noulScore: 0.31,
    positiveSignals: ['Strong industrial ICP match (83/100)'],
    negativeSignals: ['0% verified buying-group coverage blocks routing'],
    whySummary: 'On hold pending verified contact identification and role evidence.',
    blockers: [
      {
        code: 'COVERAGE_ZERO',
        message: 'Verified buying-group coverage is 0%. No eligible contacts can enter activation.',
      },
    ],
    members: [],
    recentSignals: [],
    scoreHistory: [
      {
        id: 'snap-ald-1',
        scored_at: '2026-12-07T16:10:00Z',
        fit_score: 83,
        intent_score: 52,
        coverage_score: 0,
        decision_applied: true,
      },
    ],
    news: [],
    sampleStatus: 'held',
  },
  {
    key: 'redwood-security.example::identity_posture',
    domain: 'redwood-security.example',
    name: 'Redwood Security',
    industry: 'Cybersecurity',
    headquarters: 'San Francisco, CA',
    headcount: 740,
    tier: 'Tier 1 Strategic',
    overview:
      'Enterprise identity threat detection platform expanding customer telemetry integrations (sample account).',
    needKey: 'identity_posture',
    motion: 'DUAL',
    stage: 'Qualified',
    fit: 87,
    intent: 76,
    coverage: 100,
    grade: 'A1',
    priorityBand: 'P2_SALES_READY',
    routingState: 'SALES_LANE',
    recommendedPlay: 'executive_technical_briefing',
    opportunityValue: 155000,
    assignedAe: 'Hannah Ortiz',
    assignedSdr: 'Devon Brooks',
    lastScoredAt: '2026-12-08T15:05:00Z',
    noulScore: 0.78,
    positiveSignals: [
      'Full 3-role buying group verified with active consent',
      'CISO office requested integration architecture brief',
    ],
    negativeSignals: [],
    whySummary:
      'Strong fit, multi-threaded engagement, and verified 100% buying-group coverage qualify this unit for sales follow-up.',
    blockers: [],
    members: [
      {
        name: 'Claire Sato',
        title: 'VP of Security Engineering',
        email: 'claire.sato@redwood-security.example',
        role: 'economic_buyer',
        seniority: 'VP',
        active: true,
        consent: 'allowed',
        provenance: 'human',
        confidence: 0.94,
        evidence: 'Sponsored enterprise architecture review.',
        lastEngaged: '2026-12-08T13:00:00Z',
      },
      {
        name: 'Derrick Cole',
        title: 'Director of Detection Systems',
        email: 'derrick.cole@redwood-security.example',
        role: 'champion',
        seniority: 'Director',
        active: true,
        consent: 'allowed',
        provenance: 'jev_inferred',
        confidence: 0.89,
        evidence: 'Shared internal telemetry integration roadmap.',
        lastEngaged: '2026-12-07T17:45:00Z',
      },
      {
        name: 'Hannah Park',
        title: 'Principal IAM Architect',
        email: 'hannah.park@redwood-security.example',
        role: 'technical_evaluator',
        seniority: 'Manager',
        active: true,
        consent: 'allowed',
        provenance: 'verified',
        confidence: 0.91,
        evidence: 'Validated SCIM and webhook payload signing.',
        lastEngaged: '2026-12-06T19:00:00Z',
      },
    ],
    recentSignals: [
      {
        id: 'sig-red-01',
        type: 'architecture_request',
        source: 'CRM (sample)',
        at: '2026-12-08T13:00:00Z',
        detail: 'Claire Sato requested joint webhook integration review.',
        person: 'claire.sato@redwood-security.example',
      },
    ],
    scoreHistory: [
      {
        id: 'snap-red-1',
        scored_at: '2026-12-01T14:00:00Z',
        fit_score: 87,
        intent_score: 63,
        coverage_score: 67,
        decision_applied: true,
      },
      {
        id: 'snap-red-2',
        scored_at: '2026-12-08T15:05:00Z',
        fit_score: 87,
        intent_score: 76,
        coverage_score: 100,
        decision_applied: true,
      },
    ],
    news: [],
    sampleStatus: 'eligible',
  },
  {
    key: 'beacon-retail.example::inventory_demand',
    domain: 'beacon-retail.example',
    name: 'Beacon Retail',
    industry: 'Retail & E-Commerce',
    headquarters: 'Portland, OR',
    headcount: 510,
    tier: 'Tier 3 Monitor',
    overview:
      'Specialty omnichannel retailer exploring store-level demand replenishment (sample account).',
    needKey: 'inventory_demand',
    motion: 'PLG',
    stage: 'Target',
    fit: 61,
    intent: 22,
    coverage: 0,
    grade: 'D1',
    priorityBand: 'MONITOR',
    routingState: 'HOLD',
    recommendedPlay: 'marketo_educational_nurture',
    opportunityValue: null,
    assignedAe: 'Unassigned',
    assignedSdr: 'Unassigned',
    lastScoredAt: '2026-12-06T12:00:00Z',
    noulScore: 0.18,
    positiveSignals: [],
    negativeSignals: [
      'Low recent buying intent (22/100)',
      'Zero verified buying-group coverage',
    ],
    whySummary: 'Quiet demand signals and zero coverage; monitor without outbound spend.',
    blockers: [
      {
        code: 'COVERAGE_ZERO',
        message: 'Verified buying-group coverage is 0%.',
      },
    ],
    members: [],
    recentSignals: [],
    scoreHistory: [
      {
        id: 'snap-bea-1',
        scored_at: '2026-12-06T12:00:00Z',
        fit_score: 61,
        intent_score: 22,
        coverage_score: 0,
        decision_applied: true,
      },
    ],
    news: [],
    sampleStatus: 'held',
  },
];

// Stable fictional account families shared by every sample surface.
const sectors = [
  ['Cloud infrastructure','Systems','Cloud operations','platform consolidation'],
  ['Logistics','Freight','Shipment visibility','carrier integration'],
  ['Financial technology','Payments','Revenue analytics','fraud prevention'],
  ['Healthcare','Health','Patient access','care coordination'],
  ['Cybersecurity','Security','Identity protection','access governance'],
  ['Energy','Energy','Grid reliability','capacity planning'],
  ['Manufacturing','Robotics','Factory automation','supplier quality'],
  ['Business software','Software','Revenue operations','lead routing'],
];
const brands='Amberline Bluepeak Cobalt Driftwood Elmfield Fairhaven Greenvale Havenstone Inland Juniper Keystone Lighthouse Marlow Northstar Oakridge Pacific Quartz Riverbend Snowfall Tidewater Upfield Vista Westbay Zenith'.split(' ');
const cities=['Austin, TX','Chicago, IL','Raleigh, NC','Seattle, WA','Boston, MA','Denver, CO','Portland, OR','New York, NY'];
const first='Asha Theo Eva Henry Kai Sasha Jamie Nora Erin Max Lina Ken Luis Maya Aria Eli Jack Alice Alex Zoe Luca Jordan Noah Ava'.split(' ');
const last='Roy Torres Kim Patel Miller Diaz Wang Chen Kumar Lee Brown Malik Singh Young Morgan Reed Ali Schmidt Adams Murphy Ivanov Park Stone Bell'.split(' ');
const ago=(days:number,hours=0)=>new Date(Date.now()-days*86400000-hours*3600000).toISOString();
const expanded:SampleInputs[]=brands.flatMap((brand,b)=>sectors.map(([industry,suffix,area,topic],k):SampleInputs=>{
  const i=b*8+k, name=brand+' '+suffix, domain=(brand+'-'+suffix).toLowerCase()+'.example';
  const lane=(b+k*3)%8, won=lane===7, pipeline=lane===6, sales=lane>=5, hold=lane===0;
  const fit=sales?85+i%13:60+(i*7)%27, intent=sales?80+i%16:27+(i*11)%34, coverage=hold?0:sales?83:33;
  const needKey=topic.replaceAll(' ','_'), key=domain+'::'+needKey;
  const members:SampleMemberSpec[]=['VP of Operations','Director of Marketing','Solutions Architect','Procurement Manager'].slice(0,hold?1:sales?4:2).map((title,m)=>{
    const person=first[(b+3*m+k)%24]+' '+last[(i+7*m)%24];
    return {name:person,title,email:person.toLowerCase().replace(' ','.')+'@'+domain,role:!m?'economic_buyer':m===1?'champion':m===2?'technical_evaluator':'influencer',seniority:!m?'VP':m===1?'Director':'Manager',active:!hold,consent:hold?'unknown':'allowed',provenance:'verified',confidence:.93,evidence:'Sample CRM role and event registration',lastEngaged:ago(m,i%21)};
  });
  const activity=['webinar_attended','content_download','email_click','pricing_page_visit','demo_request','meeting_booked'];
  const recentSignals=Array.from({length:hold?1:sales?6:3},(_,j)=>{
    const n=(sales?5:2)-j;
    return {id:'sig-'+i+'-'+j,type:activity[n],source:['Marketo','LinkedIn','Marketo','Website','Website','Salesforce'][n],at:ago(j*2,i%21),detail:activity[n].replaceAll('_',' ')+' · '+area,person:members[j%members.length].email};
  });
  return {key,name,domain,industry,headquarters:cities[(b+k)%8],headcount:180+((i*173)%9200),tier:fit>84?'Tier 1 Strategic':'Tier 2',overview:name+' is evaluating '+topic+' as part of its '+area.toLowerCase()+' program.',needKey,motion:i%3?'DUAL':'PLG',stage:won?'Closed Won':pipeline?'Pipeline':sales?'Qualified':hold?'Target':lane<3?'Engaged':'Prioritized',fit,intent,coverage,grade:sales?'A1':hold?'C3':'B2',priorityBand:sales?'P1_IMMEDIATE_SALES':hold?'MONITOR':'P3_MARKETING_PLAY',routingState:sales?'SALES_LANE':hold?'HOLD':'MARKETING_LANE',recommendedPlay:won?'expansion_value_review':sales?'executive_technical_briefing':hold?'buying_group_enrichment':'marketo_educational_nurture',opportunityValue:pipeline||won?24000+i*710:null,assignedAe:['Jordan Reyes','Hannah Ortiz','Nora Wu'][i%3],assignedSdr:['Devon Brooks','Leah Park'][i%2],lastScoredAt:ago(0,i%21),noulScore:intent/100,positiveSignals:recentSignals.map(s=>s.detail),negativeSignals:hold?['Unconfirmed contact']:[],whySummary:hold?'Verify coverage and consent.':sales?'Sales owns the next conversation.':'Follow up on the '+topic+' session with educational content.',blockers:hold?[{code:'coverage',message:'No verified buying-group coverage'}]:[],members,recentSignals,scoreHistory:Array.from({length:7},(_,j)=>({id:key+'-'+j,scored_at:ago(j),fit_score:fit,intent_score:intent-j*3,coverage_score:coverage,decision_applied:true})),news:[{title:name+' expands its '+topic+' program',published_at:ago(i%12),event_date:ago(i%12),summary:'A new operations team will evaluate vendors for '+topic+'.',publisher:'Sample industry bulletin',relevance:area}],sampleStatus:won?'completed':hold?'held':sales?'review':'eligible'};
}));

export const SAMPLE_UNITS: SampleUnitSpec[] = [...sampleInputs,...expanded].map(unit => ({
  ...unit,
  composite: sampleScore(unit.fit,unit.intent,unit.coverage),
  scoreHistory:unit.scoreHistory.map(snapshot=>({
    ...snapshot,
    composite_score: sampleScore(snapshot.fit_score,snapshot.intent_score,snapshot.coverage_score)
  }))
}));

function unitScore(key:string) {
  const unit=SAMPLE_UNITS.find(u=>u.key===key);
  if(!unit) throw new Error('Missing sample unit '+key);
  return unit.composite;
}

function buildJevDecision(spec: SampleUnitSpec) {
  return {
    applied: true,
    decision_current: true,
    decided_at: spec.lastScoredAt,
    provider: 'sample_offline',
    model: 'sample-policy-v1',
    routing_state: spec.routingState,
    priority_band: spec.priorityBand,
    recommended_play: spec.recommendedPlay,
    choice: {
      selected: spec.routingState,
      rationale: spec.whySummary,
      alternatives: ['SALES_LANE', 'MARKETING_LANE', 'HOLD'],
    },
    score: {
      composite: spec.composite,
      fit: spec.fit,
      intent: spec.intent,
      coverage: spec.coverage,
    },
    noul: {
      question: 'progress',
      probability: spec.noulScore,
      horizon_days: 30,
      label: '30-day stage progression estimate (sample)',
    },
  };
}

export function buildDemoDemandUnitsDossiers() {
  return SAMPLE_UNITS.map((spec) => {
    const activeMembers = spec.members.filter((m) => m.active);
    return {
      demand_unit: {
        demand_unit_key: spec.key,
        account_domain: spec.domain,
        need_key: spec.needKey,
        source_motion: spec.motion,
        stage: spec.stage,
        composite_score: spec.composite,
        fit_score: spec.fit,
        intent_score: spec.intent,
        coverage_score: spec.coverage,
        grade: spec.grade,
        priority_band: spec.priorityBand,
        routing_state: spec.routingState,
        recommended_play: spec.recommendedPlay,
        opportunity_value: spec.opportunityValue,
        assigned_ae: spec.assignedAe,
        assigned_sdr: spec.assignedSdr,
        last_scored_at: spec.lastScoredAt,
        top_positive_signals: spec.positiveSignals,
        top_negative_signals: spec.negativeSignals,
        jev_decision: buildJevDecision(spec),
      },
      account: {
        name: spec.name,
        domain: spec.domain,
        industry: spec.industry,
        headcount: spec.headcount,
        tier: spec.tier,
      },
      members: spec.members.map((m) => ({
        name: m.name,
        title: m.title,
        email: m.email,
        role: m.role,
        seniority: m.seniority,
        consent_status: m.consent,
        human_assigned_role: m.provenance === 'human' ? m.role : null,
        role_provenance: m.provenance,
        role_confidence: m.confidence,
        last_engaged_at: m.lastEngaged,
        role_evidence: {
          status: m.active ? 'accepted' : 'uncertain',
          evidence: m.evidence,
          last_eligible_engagement_at: m.lastEngaged,
        },
      })),
      coverage_breakdown: {
        active_members: activeMembers.map((m) => ({ email: m.email, role: m.role })),
        member_statuses: spec.members.map((m) => ({
          email: m.email,
          reason: m.active
            ? 'Verified role, allowed consent, and recent engagement'
            : m.consent === 'opted_out'
              ? 'Excluded by marketing opt-out'
              : 'Insufficient role evidence or unconfirmed consent',
        })),
      },
      has_champion: activeMembers.some((m) => m.role === 'champion'),
      has_buyer: activeMembers.some((m) => m.role === 'economic_buyer'),
      has_evaluator: activeMembers.some((m) => m.role === 'technical_evaluator'),
      signals_count: spec.recentSignals.length,
      sla_remaining: spec.priorityBand === 'P1_IMMEDIATE_SALES' ? '2h 15m' : null,
      jev_decision: buildJevDecision(spec),
    };
  });
}

export function buildDemoDemandUnitInspection(demandUnitKey: string) {
  const spec = SAMPLE_UNITS.find((u) => u.key === demandUnitKey);
  if (!spec) return null;
  return {
    success: true,
    signals: spec.recentSignals.map((s) => ({
      id: s.id,
      event_type: s.type,
      event_source: s.source,
      timestamp: s.at,
      signal_weight: 10,
    })),
    jobs:
      spec.sampleStatus === 'completed' || spec.key === 'atlas-cloud.example::cloud_observability'
        ? [
            {
              id: `job-sample-${spec.domain.split('.')[0]}`,
              action: 'dry_run_preview',
              destination: 'Marketo static list (dry run · sample)',
              status: 'preview_only',
              created_at: spec.lastScoredAt,
              result: {
                mode: 'dry_run',
                message: 'Sample workspace dry-run preview; no live external write executed.',
                executor: 'sample_offline',
              },
            },
          ]
        : [],
    blockers: spec.blockers,
    enrichment: {
      account: null,
      people: [],
      demand_unit: null,
      external_provider_connected: false,
      automatic: false,
    },
  };
}

export function buildDemoScoreHistory(demandUnitKey: string) {
  const spec = SAMPLE_UNITS.find((u) => u.key === demandUnitKey);
  if (!spec) return null;
  return {
    history: spec.scoreHistory.map((snap) => ({
      ...snap,
      formula: FORMULA,
      policy_updated_at: '2026-11-15T00:00:00Z',
      configuration_revision: 'sample-rev-1',
      evidence_hash: `sample-${snap.id}`,
      decision_provider: 'sample_offline',
      decision_model: 'sample-policy-v1',
    })),
  };
}

export function buildDemoTasks() {
  return {
    tasks: [
      {
        task_id: 'TASK-SAMPLE-01',
        demand_unit_key: 'atlas-cloud.example::cloud_observability',
        account_domain: 'atlas-cloud.example',
        title: 'Confirm executive technical briefing after VP pricing visit (sample)',
        priority: 'P0',
        assigned_to: 'Hannah Ortiz',
        due_date: '2026-12-09T18:00:00Z',
        status: 'open',
        created_at: '2026-12-08T16:45:00Z',
        metadata: { sla_hours: 4, sample: true },
      },
      {
        task_id: 'TASK-SAMPLE-02',
        demand_unit_key: 'copperleaf-labs.example::lab_automation',
        account_domain: 'copperleaf-labs.example',
        title: 'Resolve 0% buying-group coverage gate and confirm consent (sample)',
        priority: 'P1',
        assigned_to: 'Jordan Reyes',
        due_date: '2026-12-10T17:00:00Z',
        status: 'open',
        created_at: '2026-12-08T13:30:00Z',
        metadata: { sla_hours: 24, sample: true },
      },
      {
        task_id: 'TASK-SAMPLE-03',
        demand_unit_key: 'northwind-freight.example::fleet_telemetry',
        account_domain: 'northwind-freight.example',
        title: 'Share SOC 2 sign-off confirmation with VP Supply Chain (sample)',
        priority: 'P1',
        assigned_to: 'Hannah Ortiz',
        due_date: '2026-12-10T12:00:00Z',
        status: 'open',
        created_at: '2026-12-08T09:30:00Z',
        metadata: { sla_hours: 12, sample: true },
      },
      {
        task_id: 'TASK-SAMPLE-04',
        demand_unit_key: 'solstice-grid.example::grid_forecasting',
        account_domain: 'solstice-grid.example',
        title: 'Phase 1 production cutover complete — prepare Q1 expansion review (sample)',
        priority: 'low',
        assigned_to: 'Hannah Ortiz',
        due_date: '2026-12-05T17:00:00Z',
        status: 'completed',
        created_at: '2026-12-01T10:00:00Z',
        metadata: { sample: true },
      },
      ...SAMPLE_UNITS.filter((_,i)=>i%3===0).map((unit,i)=>({
        task_id:'SAMPLE-OPS-'+i,demand_unit_key:unit.key,account_domain:unit.domain,title:unit.whySummary,
        priority:unit.routingState==='SALES_LANE'?'P0':'P2',assigned_to:unit.assignedAe,due_date:ago(-1),status:i%4?'open':'completed',created_at:unit.lastScoredAt,metadata:{sample:true,source:'jev_decision',decision_kind:'decision',
          fit:unit.fit,intent:unit.intent,composite:unit.composite,coverage:unit.coverage,play:unit.recommendedPlay,routing_state:unit.routingState,recorded_at:unit.lastScoredAt}
      })),
    ],
  };
}

export function buildDemoSignals() {
  const rows: Array<Record<string, unknown>> = [];
  for (const spec of SAMPLE_UNITS) {
    for (const s of spec.recentSignals) {
      rows.push({
        event_id: s.id,
        demand_unit_key: spec.key,
        account_domain: spec.domain,
        timestamp: s.at,
        event_type: s.type,
        weight: s.type.includes('pricing') || s.type.includes('benchmark') ? 2.5 : 1.4,
        need_key: spec.needKey,
        source: s.source,
      });
    }
  }
  return rows;
}

export const DEMO_MANAGED_PLAYBOOKS = [
  {
    id: 'marketo_educational_nurture',
    name: 'Marketo educational nurture',
    description:
      'Enrolls eligible, consented contacts from marketing-lane accounts into an educational nurture static list (sample configuration).',
    is_active: true,
    enabled_mappings: 2,
    is_custom: false,
  },
  {
    id: 'executive_technical_briefing',
    name: 'Executive & technical briefing',
    description:
      'Coordinates sales-lane follow-up once all three buying-group roles are verified and high-intent events land.',
    is_active: true,
    enabled_mappings: 1,
    is_custom: false,
  },
  {
    id: 'technical_pilot_conversion',
    name: 'Technical pilot conversion',
    description:
      'Flags high-utilization PLG workspaces for assisted enterprise conversion once technical evaluation matures.',
    is_active: true,
    enabled_mappings: 0,
    is_custom: false,
  },
  {
    id: 'buying_group_enrichment',
    name: 'Buying-group coverage remediation',
    description:
      'Holds outbound nurture for high-fit accounts with 0% verified coverage until roles and consent are established.',
    is_active: false,
    enabled_mappings: 0,
    is_custom: false,
  },
];

export function buildDemoCustomPlaybooks() {
  return [
    {
      id: 'cpb-sample-sales-surge',
      name: 'High-fit multi-threaded surge (sample)',
      description:
        'Surface sales-lane demand units with ≥70% 30-day progression probability and verified buying groups.',
      action: 'Assign AE technical briefing within 4 hours after follow-up event',
      lane: 'SALES_LANE',
      sla_hours: 4,
      noul_question: 'progress',
      noul_operator: '>=',
      noul_threshold: 0.7,
      min_fit: 75,
      min_intent: 70,
      is_active: true,
      matched_units_count: 4,
      matched_units: [
        {
          demand_unit_key: 'atlas-cloud.example::cloud_observability',
          account_domain: 'atlas-cloud.example',
          need_key: 'cloud_observability',
          noul_score: 0.84,
          composite_score: unitScore('atlas-cloud.example::cloud_observability'),
        },
        {
          demand_unit_key: 'solstice-grid.example::grid_forecasting',
          account_domain: 'solstice-grid.example',
          need_key: 'grid_forecasting',
          noul_score: 0.91,
          composite_score: unitScore('solstice-grid.example::grid_forecasting'),
        },
        {
          demand_unit_key: 'northwind-freight.example::fleet_telemetry',
          account_domain: 'northwind-freight.example',
          need_key: 'fleet_telemetry',
          noul_score: 0.79,
          composite_score: unitScore('northwind-freight.example::fleet_telemetry'),
        },
        {
          demand_unit_key: 'redwood-security.example::identity_posture',
          account_domain: 'redwood-security.example',
          need_key: 'identity_posture',
          noul_score: 0.78,
          composite_score: unitScore('redwood-security.example::identity_posture'),
        },
      ],
    },
    {
      id: 'cpb-sample-nurture-review',
      name: 'Engaged marketing nurture review (sample)',
      description:
        'Identify marketing-lane units with strong fit and at least 55% progression likelihood for nurture review.',
      action: 'Review educational nurture eligibility and check Playbook Lift before adding touches',
      lane: 'MARKETING_LANE',
      sla_hours: 24,
      noul_question: 'progress',
      noul_operator: '>=',
      noul_threshold: 0.55,
      min_fit: 75,
      min_intent: 55,
      is_active: true,
      matched_units_count: 3,
      matched_units: [
        {
          demand_unit_key: 'atlas-cloud.example::finops_governance',
          account_domain: 'atlas-cloud.example',
          need_key: 'finops_governance',
          noul_score: 0.61,
          composite_score: unitScore('atlas-cloud.example::finops_governance'),
        },
        {
          demand_unit_key: 'veridian-bio.example::clinical_data_mesh',
          account_domain: 'veridian-bio.example',
          need_key: 'clinical_data_mesh',
          noul_score: 0.64,
          composite_score: unitScore('veridian-bio.example::clinical_data_mesh'),
        },
        {
          demand_unit_key: 'kestrel-logistics.example::route_optimization',
          account_domain: 'kestrel-logistics.example',
          need_key: 'route_optimization',
          noul_score: 0.59,
          composite_score: unitScore('kestrel-logistics.example::route_optimization'),
        },
      ],
    },
  ];
}

export const nurturePlay = 'marketo_educational_nurture';
export const demoNurtureKey = 'atlas-cloud.example::finops_governance';
export function nurtureExclusion(unit: SampleUnitSpec) {
  if (unit.blockers.length) return unit.blockers[0].message;
  if (unit.coverage === 0 || unit.routingState === 'HOLD') return 'Coverage or consent needs review';
  if (unit.routingState !== 'MARKETING_LANE') return 'Reserved for sales follow-up';
  if (unit.recommendedPlay !== nurturePlay) return 'A different play is recommended';
  if (!unit.members.some(m=>m.active && m.consent==='allowed')) return 'No active contacts with consent';
  return '';
}

function sampleList(spec:SampleUnitSpec, code:string) {
  if(spec.routingState==='HOLD')return null;
  const play=code==='*'?spec.recommendedPlay:code;
  if(play===nurturePlay)return 4102;
  if(play==='executive_technical_briefing')return 4108;
  return null;
}

export function buildDemoAudiencePlaybookConfig(demandUnitKey: string, playCode: string) {
  const spec = SAMPLE_UNITS.find((u) => u.key === demandUnitKey);
  if (!spec) return null;
  return {
    demand_unit_key: spec.key,
    need_key: spec.needKey,
    play_code: playCode || '*',
    marketo_list_id: sampleList(spec,playCode),
    enabled: false,
    updated_at: spec.lastScoredAt,
  };
}

export function buildDemoAudiencePlaybookPreview(
  demandUnitKey: string,
  listId: string | null,
  playCode: string
) {
  const spec = SAMPLE_UNITS.find((u) => u.key === demandUnitKey);
  if (!spec) return null;

  const mismatch=playCode!=='*' && spec.recommendedPlay!==playCode;
  const hold=mismatch || spec.routingState==='HOLD' || !!spec.blockers.length || spec.coverage===0;
  const eligibleContacts = hold?0:spec.members.filter((m) => m.active && m.consent === 'allowed').length;
  const excludedConsent = spec.members.filter((m) => m.consent !== 'allowed').length;
  const effectiveListId = listId ? Number(listId) : sampleList(spec,playCode);

  const blockers: string[] = [
    'Sample workspace runs in read-only dry run; external Marketo writes are disabled.',
    ...spec.blockers.map((b) => b.message),
  ];
  if(mismatch)blockers.push('The selected play differs from this unit’s recommendation.');
  if (!effectiveListId) {
    blockers.push('No dedicated Marketo static list is mapped for this play.');
  }

  return {
    demand_unit_key: spec.key,
    account_domain: spec.domain,
    need_key: spec.needKey,
    stage: spec.stage,
    routing_state: spec.routingState,
    mode: 'dry_run',
    action: hold ? 'remove' : 'add',
    reason: spec.whySummary,
    can_apply: false,
    delivery_connection_ready: false,
    delivery_transport: 'mcp',
    marketo_list_id: effectiveListId,
    candidate_contacts: spec.members.length,
    eligible_contacts: eligibleContacts,
    excluded_for_consent: excludedConsent,
    excluded_for_segment: spec.members.length-excludedConsent-eligibleContacts,
    blockers,
    evidence: [
      ...spec.positiveSignals,
      ...spec.negativeSignals,
    ],
    recommendation: {
      decided_at: spec.lastScoredAt,
      provider: 'sample_offline',
      model: 'sample-policy-v1',
      confidence: 0.84,
      jev_applied: true,
      decision_current: true,
      score: {
        composite: spec.composite,
        fit: spec.fit,
        intent: spec.intent,
        coverage: spec.coverage,
      },
      campaign: {
        code: spec.recommendedPlay,
        name:
          DEMO_MANAGED_PLAYBOOKS.find((p) => p.id === spec.recommendedPlay)?.name ||
          spec.recommendedPlay.replaceAll('_', ' '),
        detail: spec.whySummary,
      },
      segment: {
        code: spec.needKey,
        name: `${spec.industry} · ${spec.motion}`,
        detail: `${spec.tier} (${spec.headcount} employees)`,
      },
      channel: {
        code: spec.routingState === 'SALES_LANE' ? 'sales_assist' : 'marketo_static_list',
        name: spec.routingState === 'SALES_LANE' ? 'Account executive + Marketo assist' : 'Marketo static list (dry run)',
      },
      operational_next_action: {
        code: spec.recommendedPlay,
        title:
          spec.routingState === 'HOLD'
            ? 'Hold activation until coverage & consent gates clear'
            : spec.routingState === 'SALES_LANE'
              ? 'Coordinate sales follow-up with verified buying group'
              : 'Preview educational nurture eligibility (dry run)',
        detail: spec.whySummary,
        owner: spec.routingState === 'SALES_LANE' ? 'account_executive' : 'demand_marketing',
        source: 'sample_offline',
        executed: false,
      },
      next_action: {
        action: hold ? 'hold' : 'add',
        destination_kind: effectiveListId ? 'static_list' : 'none',
        destination_id: effectiveListId ? String(effectiveListId) : null,
        destination_name: effectiveListId ? `DM Sample Static List #${effectiveListId}` : 'Unmapped destination',
        source: 'simulator',
        reason: spec.whySummary,
        jev_applied: true,
      },
    },
    jev_decision: buildJevDecision(spec),
    playbook_library: DEMO_MANAGED_PLAYBOOKS.map((p) => ({
      code: p.id,
      name: p.name,
      detail: p.description,
      selected: (playCode !== '*' && playCode === p.id) || (playCode === '*' && spec.recommendedPlay === p.id),
      mapping: {
        play_code: p.id,
        need_key: spec.needKey,
        enabled: false,
        marketo_list_id: sampleList(spec,p.id),
        updated_at: spec.lastScoredAt,
      },
    })),
    providers: [
      {
        id: 'marketo_mcp',
        name: 'Adobe Marketo MCP static list',
        action: hold ? 'hold' : 'dry_run_add',
        status: 'blocked',
        detail: 'Read-only sample mode — live provider connection and write approvals are disabled.',
        suggested_audience: `${eligibleContacts} eligible consented contacts`,
        suggested_campaign: spec.recommendedPlay.replaceAll('_', ' '),
      },
      {
        id: 'crm_tasks',
        name: 'CRM sales follow-up handoff',
        action: 'plan',
        status: 'planned',
        detail: 'Plan & preview only in sample workspace.',
        suggested_audience: `${spec.members.length} buying-group stakeholders`,
        suggested_campaign: 'Sales follow-up brief',
      },
    ],
    data_trace: {
      sample_account: true,
      last_scored_at: spec.lastScoredAt,
      signal_count: spec.recentSignals.length,
      sources: Array.from(new Set(spec.recentSignals.map(s=>s.source)),name=>({
        name,count:spec.recentSignals.filter(s=>s.source===name).length
      })),
      recent_signals: spec.recentSignals.map((s) => ({
        type: s.type,
        source: s.source,
        at: s.at,
      })),
      recent_jobs: [],
    },
  };
}

export function buildDemoPlaybookSkills() {
  return {
    can_approve: false,
    procedure:
      'Sample workspace reference procedure:\n1. Verify static list ID.\n2. Resolve consented lead IDs.\n3. Reconcile membership and read back confirmed vs unverified counts.\n(Write execution is disabled in read-only sample mode.)',
    marketo: {
      ready: false,
      bound: false,
      skill_uri: 'mcp://sample.example/skills/marketo-static-list-reconcile',
      skill_digest: 'sha256:sample00000000000000000000000000000000',
      tool_digest: 'sha256:sampletools00000000000000000000000000',
      missing: ['list', 'lookup', 'membership', 'add', 'remove'],
      tools: {},
    },
    skills: [
      {
        uri: 'mcp://sample.example/skills/marketo-static-list-reconcile',
        frontmatter: {
          name: 'marketo-static-list-reconcile',
          description: 'Read-only sample preview of the Marketo static-list reconciliation skill.',
        },
      },
    ],
  };
}

export function buildDemoIntelligencePortfolio() {
  const uniqueByDomain = new Map<string, SampleUnitSpec>();
  for (const unit of SAMPLE_UNITS) {
    if (!uniqueByDomain.has(unit.domain)) {
      uniqueByDomain.set(unit.domain, unit);
    }
  }
  const list = Array.from(uniqueByDomain.values());

  return {
    companies: list.map((spec, idx) => ({
      name: spec.name,
      domain: spec.domain,
      rank: idx + 1,
      status: 'complete',
      industry: spec.industry,
      headquarters: spec.headquarters,
      overview: spec.overview,
      known_fields: 7,
      total_fields: 8,
      news_count: spec.news.length,
      retrieved_at: spec.lastScoredAt,
      score: {
        weights: { fit: 0.35, intent: 0.4, coverage: 0.25 },
        fit: spec.fit,
        intent: spec.intent,
        coverage: spec.coverage,
        composite: spec.composite,
        formula: FORMULA,
        fit_evidence_fraction: 0.88,
        basis: 'Sample workspace research and first-party demand scoring',
        inputs: {
          industry: {
            value: spec.industry,
            as_of: '2026-12-01',
            source_urls: [`https://${spec.domain}/about`],
          },
          headcount: {
            value: spec.headcount,
            source_urls: [`https://${spec.domain}/company`],
          },
        },
      },
    })),
    total: list.length,
    summary: {
      accounts: list.length,
      complete: list.length,
      pending: 0,
      news: list.reduce((sum, item) => sum + item.news.length, 0),
    },
    research_only: true,
  };
}

export function buildDemoIntelligenceDetail(domain: string) {
  const normalized = domain.trim().toLowerCase();
  const spec = SAMPLE_UNITS.find((u) => u.domain === normalized);
  if (!spec) return null;

  const peers = SAMPLE_UNITS.filter(
    (u) => u.domain !== spec.domain && u.industry === spec.industry
  ).slice(0, 3);
  const fallbackPeers =
    peers.length > 0
      ? peers
      : SAMPLE_UNITS.filter((u) => u.domain !== spec.domain).slice(0, 3);

  return {
    domain: spec.domain,
    quote: spec.overview,
    source_url: `https://${spec.domain}`,
    observed_at: spec.lastScoredAt,
    ranking: {
      position: SAMPLE_UNITS.findIndex((u) => u.domain === normalized) + 1,
      source_url: `https://${spec.domain}`,
      as_of: '2026-12-01',
      method: 'Sample portfolio ranking',
    },
    score: {
      weights: { fit: 0.35, intent: 0.4, coverage: 0.25 },
      fit: spec.fit,
      intent: spec.intent,
      coverage: spec.coverage,
      composite: spec.composite,
      formula: FORMULA,
      fit_evidence_fraction: 0.88,
      basis: 'Sample workspace research and first-party demand scoring',
      inputs: {
        industry: {
          value: spec.industry,
          as_of: '2026-12-01',
          source_urls: [`https://${spec.domain}/about`],
        },
        headcount: {
          value: spec.headcount,
          source_urls: [`https://${spec.domain}/company`],
        },
      },
    },
    similarity_policy: 'Industry and operating-scale similarity across sample .example cohort.',
    lookalikes: fallbackPeers.map((p, idx) => ({
      domain: p.domain,
      name: p.name,
      similarity: Number((0.86 - idx * 0.07).toFixed(2)),
      method: 'sample_firmographic_cosine',
      matched_on: [
        { field: 'industry', terms: [p.industry] },
        { field: 'motion', terms: [p.motion] },
      ],
      cohort_size: 12,
    })),
    detailed_profile: {
      run_id: `sample-run-${spec.domain}`,
      retrieved_at: spec.lastScoredAt,
      review_status: 'research_candidate',
      score_inputs_applied: false as const,
      profile: {
        company_domain: spec.domain,
        company_name: spec.name,
        fields: {
          company_name: { value: spec.name, as_of: '2026-12-01', source_urls: [`https://${spec.domain}`] },
          industry: { value: spec.industry, as_of: '2026-12-01', source_urls: [`https://${spec.domain}/about`] },
          headquarters: { value: spec.headquarters, as_of: '2026-12-01', source_urls: [`https://${spec.domain}/about`] },
          employee_count: { value: String(spec.headcount), as_of: '2026-12-01', source_urls: [`https://${spec.domain}/company`] },
          overview: { value: spec.overview, as_of: '2026-12-01', source_urls: [`https://${spec.domain}`] },
        },
        news: spec.news.map((item) => ({
          ...item,
          url: `https://${spec.domain}/news`,
        })),
        gaps: [],
        identity_notes: 'Sample workspace profile (.example domain · read-only).',
      },
    },
  };
}

export function buildDemoIntelligenceNews(params: URLSearchParams) {
  const companyFilter = (params.get('domain') || params.get('company') || '').trim().toLowerCase();
  const q = (params.get('q') || '').trim().toLowerCase();
  const days = Number(params.get('days') || '180');
  const offset = Math.max(0, Number(params.get('offset') || '0'));
  const limit = Math.max(1, Number(params.get('limit') || '20'));

  const allArticles = SAMPLE_UNITS.flatMap((spec) =>
    spec.news.map((item) => ({
      company_name: spec.name,
      company_domain: spec.domain,
      title: item.title,
      published_at: item.published_at,
      event_date: item.event_date,
      summary: item.summary,
      url: `https://${spec.domain}/news`,
      publisher: item.publisher,
      relevance: item.relevance,
    }))
  );

  const filtered = allArticles.filter((article) => {
    if (companyFilter && article.company_domain !== companyFilter) return false;
    if (q && !`${article.title} ${article.summary} ${article.company_name}`.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  const sliced = filtered.slice(offset, offset + limit);
  return {
    articles: sliced,
    total: filtered.length,
    offset,
    limit,
    days: Number.isFinite(days) ? days : 180,
    next_offset: offset + sliced.length < filtered.length ? offset + sliced.length : null,
  };
}

export function buildDemoDecisionRecommendations() {
  return {
    recommendations: SAMPLE_UNITS.map((spec) => ({
      demand_unit_key: spec.key,
      account_domain: spec.domain,
      need_key: spec.needKey,
      composite_score: spec.composite,
      coverage_score: spec.coverage,
      open_tasks:
        spec.key === 'atlas-cloud.example::cloud_observability' ||
        spec.key === 'copperleaf-labs.example::lab_automation' ||
        spec.key === 'northwind-freight.example::fleet_telemetry'
          ? 1
          : 0,
      overdue_tasks: 0,
      routing_state: spec.routingState,
      recommended_action: spec.whySummary,
      blockers: spec.blockers,
      decided_at: spec.lastScoredAt,
    })),
  };
}

/**
 * Verbatim offline CausalML 0.18.0 synthetic simulation payload for Playbook Lift.
 * Never invents observed production metrics or claims live training ran on open.
 */
export const DEMO_PLAYBOOK_LIFT_SIMULATION: NonNullable<PlaybookLiftResponse['simulation']> = {
  play: 'Marketo educational nurture',
  endpoint: 'New qualified opportunity',
  horizon_days: 30,
  scenarios: [
    {
      id: 'heterogeneous',
      label: 'Some audiences benefit',
      training_accounts: 6000,
      test_accounts: 4000,
      causalml_version: '0.18.0',
      study: {
        id: 'simulation-heterogeneous',
        label: 'Some audiences benefit (simulated)',
        mode: 'simulated',
        as_of: '2026-12-01',
        horizon_days: 30,
        arms: {
          control: {
            assigned: 2012,
            mature: 2012,
            opportunities: 135,
            opt_outs: 12,
            rate: 0.06709741550695825,
          },
          treatment: {
            assigned: 1988,
            mature: 1988,
            opportunities: 195,
            opt_outs: 21,
            rate: 0.09808853118712274,
          },
        },
        lift_pp: 3.1,
        ci_low_pp: 1.4,
        ci_high_pp: 4.82,
        status: 'increase',
        recommendation:
          'Review the increase in qualified opportunities alongside opt-outs and delivery before expanding the play.',
      },
      policies: [
        {
          budget_pct: 10,
          accounts: 400,
          rows: [
            {
              id: 'random',
              label: 'Random eligible accounts',
              incremental_opportunities: 7.29,
              estimated_opportunities: 4.0,
              ci_low: -18.88,
              ci_high: 26.88,
            },
            {
              id: 'score',
              label: 'Current demand score',
              incremental_opportunities: -6.25,
              estimated_opportunities: 6.0,
              ci_low: -19.73,
              ci_high: 31.73,
            },
            {
              id: 'propensity',
              label: 'Baseline conversion probability',
              incremental_opportunities: -11.78,
              estimated_opportunities: 4.0,
              ci_low: -21.43,
              ci_high: 29.43,
            },
            {
              id: 't_learner',
              label: 'Simple uplift model',
              incremental_opportunities: 30.0,
              estimated_opportunities: 32.0,
              ci_low: 12.24,
              ci_high: 51.76,
            },
            {
              id: 'causalml',
              label: 'CausalML causal forest',
              incremental_opportunities: 15.68,
              estimated_opportunities: 10.0,
              ci_low: -11.11,
              ci_high: 31.11,
            },
          ],
        },
        {
          budget_pct: 25,
          accounts: 1000,
          rows: [
            {
              id: 'random',
              label: 'Random eligible accounts',
              incremental_opportunities: 17.58,
              estimated_opportunities: 18.0,
              ci_low: -17.71,
              ci_high: 53.71,
            },
            {
              id: 'score',
              label: 'Current demand score',
              incremental_opportunities: -2.41,
              estimated_opportunities: 22.0,
              ci_low: -17.78,
              ci_high: 61.78,
            },
            {
              id: 'propensity',
              label: 'Baseline conversion probability',
              incremental_opportunities: -8.09,
              estimated_opportunities: 16.0,
              ci_low: -23.6,
              ci_high: 55.6,
            },
            {
              id: 't_learner',
              label: 'Simple uplift model',
              incremental_opportunities: 75.0,
              estimated_opportunities: 80.0,
              ci_low: 41.49,
              ci_high: 118.51,
            },
            {
              id: 'causalml',
              label: 'CausalML causal forest',
              incremental_opportunities: 36.3,
              estimated_opportunities: 20.0,
              ci_low: -13.26,
              ci_high: 53.26,
            },
          ],
        },
        {
          budget_pct: 50,
          accounts: 2000,
          rows: [
            {
              id: 'random',
              label: 'Random eligible accounts',
              incremental_opportunities: 37.68,
              estimated_opportunities: 48.0,
              ci_low: -0.93,
              ci_high: 96.93,
            },
            {
              id: 'score',
              label: 'Current demand score',
              incremental_opportunities: 19.68,
              estimated_opportunities: 54.0,
              ci_low: 1.01,
              ci_high: 106.99,
            },
            {
              id: 'propensity',
              label: 'Baseline conversion probability',
              incremental_opportunities: 24.79,
              estimated_opportunities: 72.0,
              ci_low: 17.48,
              ci_high: 126.52,
            },
            {
              id: 't_learner',
              label: 'Simple uplift model',
              incremental_opportunities: 96.62,
              estimated_opportunities: 122.0,
              ci_low: 70.71,
              ci_high: 173.29,
            },
            {
              id: 'causalml',
              label: 'CausalML causal forest',
              incremental_opportunities: 68.1,
              estimated_opportunities: 64.0,
              ci_low: 17.36,
              ci_high: 110.64,
            },
          ],
        },
      ],
    },
    {
      id: 'null',
      label: 'No added effect',
      training_accounts: 6000,
      test_accounts: 4000,
      causalml_version: '0.18.0',
      study: {
        id: 'simulation-null',
        label: 'No added effect (simulated)',
        mode: 'simulated',
        as_of: '2026-12-01',
        horizon_days: 30,
        arms: {
          control: {
            assigned: 1984,
            mature: 1984,
            opportunities: 164,
            opt_outs: 17,
            rate: 0.08266129032258064,
          },
          treatment: {
            assigned: 2016,
            mature: 2016,
            opportunities: 148,
            opt_outs: 21,
            rate: 0.07341269841269842,
          },
        },
        lift_pp: -0.92,
        ci_low_pp: -2.6,
        ci_high_pp: 0.74,
        status: 'insufficient_evidence',
        recommendation:
          'Keep normal nurture for now. The result is compatible with both an increase and a decrease.',
      },
      policies: [
        {
          budget_pct: 10,
          accounts: 400,
          rows: [
            {
              id: 'random',
              label: 'Random eligible accounts',
              incremental_opportunities: 0.0,
              estimated_opportunities: -24.0,
              ci_low: -43.08,
              ci_high: -4.92,
            },
            {
              id: 'score',
              label: 'Current demand score',
              incremental_opportunities: 0.0,
              estimated_opportunities: -20.0,
              ci_low: -47.68,
              ci_high: 7.68,
            },
            {
              id: 'propensity',
              label: 'Baseline conversion probability',
              incremental_opportunities: 0.0,
              estimated_opportunities: -24.0,
              ci_low: -55.31,
              ci_high: 7.31,
            },
            {
              id: 't_learner',
              label: 'Simple uplift model',
              incremental_opportunities: 0.0,
              estimated_opportunities: -10.0,
              ci_low: -38.01,
              ci_high: 18.01,
            },
            {
              id: 'causalml',
              label: 'CausalML causal forest',
              incremental_opportunities: 0.0,
              estimated_opportunities: 4.0,
              ci_low: -16.01,
              ci_high: 24.01,
            },
          ],
        },
        {
          budget_pct: 25,
          accounts: 1000,
          rows: [
            {
              id: 'random',
              label: 'Random eligible accounts',
              incremental_opportunities: 0.0,
              estimated_opportunities: -44.0,
              ci_low: -75.74,
              ci_high: -12.26,
            },
            {
              id: 'score',
              label: 'Current demand score',
              incremental_opportunities: 0.0,
              estimated_opportunities: -20.0,
              ci_low: -62.94,
              ci_high: 22.94,
            },
            {
              id: 'propensity',
              label: 'Baseline conversion probability',
              incremental_opportunities: 0.0,
              estimated_opportunities: -16.0,
              ci_low: -59.31,
              ci_high: 27.31,
            },
            {
              id: 't_learner',
              label: 'Simple uplift model',
              incremental_opportunities: 0.0,
              estimated_opportunities: -6.0,
              ci_low: -45.41,
              ci_high: 33.41,
            },
            {
              id: 'causalml',
              label: 'CausalML causal forest',
              incremental_opportunities: 0.0,
              estimated_opportunities: -14.0,
              ci_low: -47.5,
              ci_high: 19.5,
            },
          ],
        },
        {
          budget_pct: 50,
          accounts: 2000,
          rows: [
            {
              id: 'random',
              label: 'Random eligible accounts',
              incremental_opportunities: 0.0,
              estimated_opportunities: -80.0,
              ci_low: -128.53,
              ci_high: -31.47,
            },
            {
              id: 'score',
              label: 'Current demand score',
              incremental_opportunities: 0.0,
              estimated_opportunities: -34.0,
              ci_low: -89.29,
              ci_high: 21.29,
            },
            {
              id: 'propensity',
              label: 'Baseline conversion probability',
              incremental_opportunities: 0.0,
              estimated_opportunities: -22.0,
              ci_low: -78.13,
              ci_high: 34.13,
            },
            {
              id: 't_learner',
              label: 'Simple uplift model',
              incremental_opportunities: 0.0,
              estimated_opportunities: -14.0,
              ci_low: -62.5,
              ci_high: 34.5,
            },
            {
              id: 'causalml',
              label: 'CausalML causal forest',
              incremental_opportunities: 0.0,
              estimated_opportunities: -6.0,
              ci_low: -53.86,
              ci_high: 41.86,
            },
          ],
        },
      ],
    },
    {
      id: 'adverse',
      label: 'Extra touch reduces response',
      training_accounts: 6000,
      test_accounts: 4000,
      causalml_version: '0.18.0',
      study: {
        id: 'simulation-adverse',
        label: 'Extra touch reduces response (simulated)',
        mode: 'simulated',
        as_of: '2026-12-01',
        horizon_days: 30,
        arms: {
          control: {
            assigned: 1924,
            mature: 1924,
            opportunities: 165,
            opt_outs: 14,
            rate: 0.08575883575883576,
          },
          treatment: {
            assigned: 2076,
            mature: 2076,
            opportunities: 107,
            opt_outs: 18,
            rate: 0.051541425818882464,
          },
        },
        lift_pp: -3.42,
        ci_low_pp: -5.02,
        ci_high_pp: -1.86,
        status: 'decrease',
        recommendation:
          'Keep normal nurture and investigate why the extra email performed worse.',
      },
      policies: [
        {
          budget_pct: 10,
          accounts: 400,
          rows: [
            {
              id: 'random',
              label: 'Random eligible accounts',
              incremental_opportunities: -11.21,
              estimated_opportunities: -28.0,
              ci_low: -50.72,
              ci_high: -5.28,
            },
            {
              id: 'score',
              label: 'Current demand score',
              incremental_opportunities: -12.93,
              estimated_opportunities: 0.0,
              ci_low: -25.44,
              ci_high: 25.44,
            },
            {
              id: 'propensity',
              label: 'Baseline conversion probability',
              incremental_opportunities: -13.47,
              estimated_opportunities: -14.0,
              ci_low: -42.54,
              ci_high: 14.54,
            },
            {
              id: 't_learner',
              label: 'Simple uplift model',
              incremental_opportunities: -12.88,
              estimated_opportunities: -34.0,
              ci_low: -58.91,
              ci_high: -9.09,
            },
            {
              id: 'causalml',
              label: 'CausalML causal forest',
              incremental_opportunities: -12.36,
              estimated_opportunities: -8.0,
              ci_low: -32.18,
              ci_high: 16.18,
            },
          ],
        },
        {
          budget_pct: 25,
          accounts: 1000,
          rows: [
            {
              id: 'random',
              label: 'Random eligible accounts',
              incremental_opportunities: -28.06,
              estimated_opportunities: -36.0,
              ci_low: -68.74,
              ci_high: -3.26,
            },
            {
              id: 'score',
              label: 'Current demand score',
              incremental_opportunities: -31.16,
              estimated_opportunities: -36.0,
              ci_low: -76.32,
              ci_high: 4.32,
            },
            {
              id: 'propensity',
              label: 'Baseline conversion probability',
              incremental_opportunities: -32.25,
              estimated_opportunities: -46.0,
              ci_low: -86.09,
              ci_high: -5.91,
            },
            {
              id: 't_learner',
              label: 'Simple uplift model',
              incremental_opportunities: -29.95,
              estimated_opportunities: -36.0,
              ci_low: -71.88,
              ci_high: -0.12,
            },
            {
              id: 'causalml',
              label: 'CausalML causal forest',
              incremental_opportunities: -29.51,
              estimated_opportunities: -20.0,
              ci_low: -55.49,
              ci_high: 15.49,
            },
          ],
        },
        {
          budget_pct: 50,
          accounts: 2000,
          rows: [
            {
              id: 'random',
              label: 'Random eligible accounts',
              incremental_opportunities: -55.97,
              estimated_opportunities: -64.0,
              ci_low: -109.64,
              ci_high: -18.36,
            },
            {
              id: 'score',
              label: 'Current demand score',
              incremental_opportunities: -59.73,
              estimated_opportunities: -74.0,
              ci_low: -124.87,
              ci_high: -23.13,
            },
            {
              id: 'propensity',
              label: 'Baseline conversion probability',
              incremental_opportunities: -61.31,
              estimated_opportunities: -48.0,
              ci_low: -101.14,
              ci_high: 5.14,
            },
            {
              id: 't_learner',
              label: 'Simple uplift model',
              incremental_opportunities: -56.54,
              estimated_opportunities: -84.0,
              ci_low: -129.58,
              ci_high: -38.42,
            },
            {
              id: 'causalml',
              label: 'CausalML causal forest',
              incremental_opportunities: -57.06,
              estimated_opportunities: -38.0,
              ci_low: -83.86,
              ci_high: 7.86,
            },
          ],
        },
      ],
    },
  ],
};

export function buildDemoPlaybookLift(accountDomain?: string | null): PlaybookLiftResponse {
  const normalized = accountDomain?.trim().toLowerCase() || '';
  const matched = normalized
    ? SAMPLE_UNITS.find((u) => u.domain === normalized) || null
    : null;

  const accountRecommendation = matched
    ? matched.routingState === 'HOLD'
      ? {
          domain: matched.domain,
          label: 'Hold extra nurture email (policy gate)',
          reason: `${matched.name} is currently held (${matched.coverage}% verified buying-group coverage). Keep normal nurture and resolve buying-group eligibility before testing an extra touch.`,
        }
      : matched.routingState === 'SALES_LANE'
        ? {
            domain: matched.domain,
            label: 'Keep normal nurture · prioritize sales follow-up',
            reason: `${matched.name} already clears sales-lane gates (composite ${matched.composite.toFixed(1)}). Simulated benchmark only — an imported randomized holdout study is required to verify incremental lift from one extra email.`,
          }
        : {
            domain: matched.domain,
            label: 'Candidate for randomized holdout test',
            reason: `${matched.name} is active in the marketing lane (composite ${matched.composite.toFixed(1)}). Offline CausalML simulation illustrates how uplift targeting compares at fixed budget, but observed lift requires an imported holdout study.`,
          }
    : null;

  return {
    can_import: false,
    can_explain: false,
    studies: [],
    simulation: DEMO_PLAYBOOK_LIFT_SIMULATION,
    account: accountRecommendation,
  };
}

export function buildDemoPlaybookLiftPilots(): PlaybookLiftPilotsResponse {
  return {
    can_manage: false,
    live_enabled: false,
    salesforce_tools: [],
    pilots: [
      {
        id: 'pilot-sample-rehearsal-01',
        label: 'Nurture dry-run rehearsal (sample .example cohort)',
        mode: 'dry_run',
        status: 'rehearsal',
        assigned_at: '2026-12-08T16:30:00Z',
        last_sync: null,
        error: null,
        counts: {
          control: 6,
          treatment: 6,
          enrolled: 0,
          sent: 0,
          delivered: 0,
          bounced: 0,
          qualified_control: 0,
          qualified_treatment: 0,
          opt_out_control: 0,
          opt_out_treatment: 0,
        },
        observed_through: null,
        marketo_campaign_id: 9101,
        marketo_email_id: 5201,
        marketo_list_id: 4102,
      },
    ],
  };
}
