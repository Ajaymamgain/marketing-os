import {
  Inbox,
  Building2,
  ChartNoAxesCombined,
  Workflow,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { ActiveNavTab } from '../types';

export interface WorkspaceSubTab {
  id: ActiveNavTab;
  label: string;
}

export interface WorkspaceSection {
  id: 'inbox' | 'accounts' | 'playbooks' | 'reports' | 'settings';
  label: string;
  icon: LucideIcon;
  defaultTab: ActiveNavTab;
  subtitle: string;
  tabs: WorkspaceSubTab[];
  placement: 'primary' | 'footer';
}

export const WORKSPACE_SECTIONS: WorkspaceSection[] = [
  {
    id: 'inbox',
    label: 'Inbox',
    icon: Inbox,
    defaultTab: 'DECISION_OPS',
    subtitle: 'Decisions and investigations',
    placement: 'primary',
    tabs: [
      { id: 'DECISION_OPS', label: 'Decisions' },
      { id: 'OPERATIONS_DESK', label: 'Operations desk' },
      { id: 'TASKS', label: 'Activity' },
    ],
  },
  {
    id: 'accounts',
    label: 'Accounts',
    icon: Building2,
    defaultTab: 'ACCOUNTS',
    subtitle: 'Accounts and signals',
    placement: 'primary',
    tabs: [
      { id: 'ACCOUNTS', label: 'Directory' },
      { id: 'INTELLIGENCE', label: 'Intelligence' },
      { id: 'DEMAND_UNITS', label: 'Scores' },
      { id: 'SEGMENTS', label: 'Segments' },
      { id: 'JOURNEY', label: 'Journey' },
      { id: 'COMMITTEES', label: 'Buying groups' },
    ],
  },
  {
    id: 'playbooks',
    label: 'Playbooks',
    icon: Workflow,
    defaultTab: 'SIGNALS',
    subtitle: 'Strategies and delivery',
    placement: 'primary',
    tabs: [
      { id: 'SIGNALS', label: 'Strategies' },
      { id: 'CONVERSIONS', label: 'Ad delivery' },
      { id: 'LIFT', label: 'Lift' },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: ChartNoAxesCombined,
    defaultTab: 'OVERVIEW',
    subtitle: 'Pipeline and impact',
    placement: 'primary',
    tabs: [
      { id: 'OVERVIEW', label: 'Overview' },
      { id: 'FUNNEL', label: 'Demand funnel' },
      { id: 'COMPETITOR_ADS', label: 'Competitor ads' },
      { id: 'SEARCH_VISIBILITY', label: 'Search visibility' },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    defaultTab: 'CONNECTORS',
    subtitle: 'Workspace settings',
    placement: 'footer',
    tabs: [
      { id: 'CONNECTORS', label: 'Connections' },
      { id: 'RULES', label: 'Scoring models' },
      { id: 'AUTOMATION', label: 'Automation' },
      { id: 'SIMULATOR', label: 'Data imports' },
      { id: 'TERMINAL', label: 'Workspace access' },
    ],
  },
];

export const PRIMARY_SECTIONS = WORKSPACE_SECTIONS.filter(
  (s) => s.placement === 'primary',
);
export const FOOTER_SECTIONS = WORKSPACE_SECTIONS.filter(
  (s) => s.placement === 'footer',
);

export const INDEPENDENT_TABS: ReadonlySet<ActiveNavTab> =
  new Set<ActiveNavTab>([
    'EMAIL_PILOTS',
    'LIFT',
    'CONNECTORS',
    'SEGMENTS',
    'AUTOMATION',
    'OPERATIONS_DESK',
    'INTELLIGENCE',
    'CONVERSIONS',
    'COMPETITOR_ADS',
    'SEARCH_VISIBILITY',
  ]);

export const TAB_TO_HASH: Record<ActiveNavTab, string> = {
  EMAIL_PILOTS: 'email-test',
  LIFT: 'lift',
  LANDING: 'landing',
  OVERVIEW: 'overview',
  DEMAND_UNITS: 'demand-units',
  FUNNEL: 'funnel',
  JOURNEY: 'journey',
  ACCOUNTS: 'accounts',
  COMMITTEES: 'committees',
  COVERAGE: 'coverage',
  DECISION_OPS: 'decisions',
  OPERATIONS_DESK: 'operations-desk',
  SIGNALS: 'playbooks',
  SIMULATOR: 'imports',
  CONVERSIONS: 'ad-delivery',
  RULES: 'scoring-studio',
  CONNECTORS: 'connections',
  SEGMENTS: 'segments',
  INTELLIGENCE: 'intelligence',
  COMPETITOR_ADS: 'competitor-ads',
  SEARCH_VISIBILITY: 'search-visibility',
  TASKS: 'tasks',
  TERMINAL: 'access',
  AUTOMATION: 'automation',
};

export const HASH_TO_TAB: Record<string, ActiveNavTab> = {
  '': 'LANDING',
  inbox: 'DECISION_OPS',
  reports: 'OVERVIEW',
  'email-test': 'EMAIL_PILOTS',
  'email-pilots': 'EMAIL_PILOTS',
  'email-diagnostics': 'EMAIL_PILOTS',
  lift: 'LIFT',
  cases: 'OPERATIONS_DESK',
  landing: 'LANDING',
  overview: 'OVERVIEW',
  waterfall: 'OVERVIEW',
  'demand-units': 'DEMAND_UNITS',
  scoring: 'DEMAND_UNITS',
  'scoring-studio': 'RULES',
  rules: 'RULES',
  funnel: 'FUNNEL',
  journey: 'JOURNEY',
  matrix: 'ACCOUNTS',
  accounts: 'ACCOUNTS',
  committees: 'COMMITTEES',
  committee: 'COMMITTEES',
  coverage: 'COVERAGE',
  segments: 'SEGMENTS',
  pi: 'DECISION_OPS',
  decisions: 'DECISION_OPS',
  'decision-inbox': 'DECISION_OPS',
  operations: 'DECISION_OPS',
  copilot: 'DECISION_OPS',
  'pi-ops': 'DECISION_OPS',
  'operations-desk': 'OPERATIONS_DESK',
  'ops-desk': 'OPERATIONS_DESK',
  desk: 'OPERATIONS_DESK',
  'jev-automation': 'AUTOMATION',
  automation: 'AUTOMATION',
  signals: 'SIGNALS',
  playbooks: 'SIGNALS',
  simulator: 'SIMULATOR',
  imports: 'SIMULATOR',
  'ad-delivery': 'CONVERSIONS',
  conversions: 'CONVERSIONS',
  connectors: 'CONNECTORS',
  connections: 'CONNECTORS',
  settings: 'CONNECTORS',
  intelligence: 'INTELLIGENCE',
  'competitor-ads': 'COMPETITOR_ADS',
  'search-visibility': 'SEARCH_VISIBILITY',
  enrichment: 'INTELLIGENCE',
  tasks: 'TASKS',
  terminal: 'TERMINAL',
  access: 'TERMINAL',
};

export function getWorkspaceSection(tab: ActiveNavTab): {
  section: WorkspaceSection | null;
  subTab: WorkspaceSubTab | null;
} {
  if (tab === 'COVERAGE') return getWorkspaceSection('COMMITTEES');
  if (tab === 'EMAIL_PILOTS') return getWorkspaceSection('LIFT');
  for (const section of WORKSPACE_SECTIONS) {
    const match = section.tabs.find((item) => item.id === tab);
    if (match) {
      return { section, subTab: match };
    }
  }
  return { section: null, subTab: null };
}
