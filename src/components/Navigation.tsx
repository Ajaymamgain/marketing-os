import React, { useEffect } from 'react';
import { ChevronsLeft, ChevronsRight, ExternalLink, X, Inbox, BookOpen, Cable, BriefcaseBusiness, ListChecks, Users, ChartNoAxesCombined, Route, Funnel, SlidersHorizontal, PanelsTopLeft, Layers, ShieldCheck, FileInput, KeyRound, Zap, Megaphone, type LucideIcon } from 'lucide-react';
import { ActiveNavTab } from '../types';
import {
  PRIMARY_SECTIONS,
  FOOTER_SECTIONS,
  getWorkspaceSection,
  WorkspaceSection,
} from '../config/workspaceNav';

const icons: Partial<Record<ActiveNavTab, LucideIcon>> = {
  ACCOUNTS: PanelsTopLeft, FUNNEL: Funnel, JOURNEY: Route, COMMITTEES: Users,
  COVERAGE: ShieldCheck, SEGMENTS: Layers, DEMAND_UNITS: ChartNoAxesCombined,
  RULES: SlidersHorizontal, DECISION_OPS: Inbox, SIGNALS: BookOpen,
  OPERATIONS_DESK: BriefcaseBusiness, CONVERSIONS: Megaphone, AUTOMATION: Zap,
  TASKS: ListChecks, CONNECTORS: Cable, SIMULATOR: FileInput, TERMINAL: KeyRound,
};

interface NavigationProps {
  activeTab: ActiveNavTab;
  onSelectTab: (tab: ActiveNavTab) => void;
  urgentTaskCount: number;
  coverageHoldCount?: number;
  isCompact?: boolean;
  onToggleCompact?: () => void;
  onHideSidebar?: () => void;
}

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  onSelectTab,
  urgentTaskCount,
  coverageHoldCount,
  isCompact = false,
  onToggleCompact,
  onHideSidebar,
}) => {
  const { section: activeSection } = getWorkspaceSection(activeTab);

  const linksRef = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = linksRef.current;
    const link = box?.querySelector<HTMLButtonElement>('[aria-current="page"]');
    if (box && link) {
      const offset = link.getBoundingClientRect().top - box.getBoundingClientRect().top;
      if (offset < 0 || offset + link.offsetHeight > box.clientHeight)
        box.scrollTop += offset - box.clientHeight / 2;
    }
  }, [activeTab, isCompact]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && onHideSidebar && window.matchMedia('(max-width: 767px)').matches) {
        onHideSidebar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onHideSidebar]);

  const renderSectionLink = (section: WorkspaceSection) => {
    const grouped = section.tabs.length > 1 && !isCompact;
    const links = grouped ? section.tabs : [{id: section.defaultTab, label: section.label}];
    return (
      <React.Fragment key={section.id}>
        {grouped && <p className="dm-nav-heading">{section.label}</p>}
        {links.map(({id,label}) => {
          const Icon = grouped ? icons[id] || section.icon : section.icon;
          const current = grouped ? activeTab === id : activeSection?.id === section.id;
          const count = id === 'COVERAGE' ? coverageHoldCount : id === 'TASKS' ? urgentTaskCount : 0;
          return <button key={id} type="button" onClick={() => onSelectTab(id)}
            title={isCompact ? label : undefined} aria-label={label}
            aria-current={current ? 'page' : undefined}
            className={`dm-nav-link ${current ? 'is-active' : ''} ${isCompact ? 'md:justify-center md:px-0' : ''}`}>
            <Icon size={17} strokeWidth={1.8} />
            <span className={isCompact ? 'md:hidden' : ''}>{label}</span>
            {!!count && !isCompact && <span className="dm-nav-count">{count}</span>}
          </button>;
        })}
      </React.Fragment>
    );
  };

  return (
    <>
      <div
        className="fixed inset-0 z-30 bg-[#0f172a]/30 backdrop-blur-[1px] md:hidden"
        onClick={onHideSidebar}
        aria-hidden="true"
      />
      <nav
        aria-label="Main navigation"
        className={`dm-sidebar fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[#e2e8f0] bg-white transition-[width] duration-150 md:relative md:z-auto md:h-full shrink-0 ${
          isCompact ? 'w-[244px] md:w-[68px]' : 'w-[264px] md:w-[224px]'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[#e2e8f0] px-4 py-3 md:hidden">
          <span className="text-sm font-semibold text-[#0f172a]">Navigation</span>
          <button
            type="button"
            className="dm-icon-button"
            onClick={onHideSidebar}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <div ref={linksRef} className="dm-links flex-1 overflow-y-auto px-2.5 py-4 space-y-1">
          {!isCompact && <p className="dm-nav-heading">Workspace</p>}
          {PRIMARY_SECTIONS.filter(s => s.tabs.length === 1).map(renderSectionLink)}
          {PRIMARY_SECTIONS.filter(s => s.tabs.length > 1).map(renderSectionLink)}
          {FOOTER_SECTIONS.map(renderSectionLink)}
        </div>

        <div className="border-t border-[#e2e8f0] px-2.5 py-3 space-y-1">
          {!isCompact && (
            <button
              type="button"
              className="dm-nav-link text-[#64748b]"
              onClick={() => onSelectTab('LANDING')}
            >
              <ExternalLink size={16} strokeWidth={1.8} className="shrink-0" />
              <span className="truncate">Product website</span>
            </button>
          )}

          {onToggleCompact && (
            <button
              type="button"
              onClick={onToggleCompact}
              className={`hidden md:flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#0f172a] ${
                isCompact ? 'justify-center px-0' : ''
              }`}
              title={isCompact ? 'Expand navigation' : 'Collapse navigation'}
              aria-label={isCompact ? 'Expand navigation' : 'Collapse navigation'}
            >
              {isCompact ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
              {!isCompact && <span>Collapse navigation</span>}
            </button>
          )}
        </div>
      </nav>
    </>
  );
};
