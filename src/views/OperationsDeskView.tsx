import React from 'react';
import { ArrowRight } from 'lucide-react';
import { ActiveNavTab } from '../types';
import { ApiDecisionsControl } from '../components/ApiDecisionsControl';
import { MarketoEmailPilotsPanel } from '../components/MarketoEmailPilotsPanel';
import { OperationsJobsPanel } from '../components/OperationsJobsPanel';

interface OperationsDeskViewProps {
  onNavigateTab?: (tab: ActiveNavTab) => void;
}

export const OperationsDeskView: React.FC<OperationsDeskViewProps> = ({ onNavigateTab }) => {
  const navigate = (tab: ActiveNavTab) => {
    onNavigateTab?.(tab);
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <header className="dm-page-heading">
        <div>
          <h1>Operations Desk</h1>
          <p>
            Review cases, manage agent workflows and inspect proposed changes before delivery.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="dm-button" onClick={() => {
            const panel = document.getElementById('email-pilots');
            panel?.focus({preventScroll: true});
            panel?.scrollIntoView({block: 'start'});
          }}>Email pilots ↓</button>
          {onNavigateTab ? (
            <>
              <button
                type="button"
                className="dm-button"
                onClick={() => navigate('DECISION_OPS')}
              >
                Decision Inbox
              </button>
              <button
                type="button"
                className="dm-button"
                onClick={() => navigate('SIGNALS')}
              >
                Playbooks
              </button>
              <button
                type="button"
                className="dm-button"
                onClick={() => navigate('AUTOMATION')}
              >
                Automation <ArrowRight size={15} />
              </button>
            </>
          ) : (
            <>
              <a href="#decisions" className="dm-button">
                Decision Inbox
              </a>
              <a href="#playbooks" className="dm-button">
                Playbooks
              </a>
              <a href="#automation" className="dm-button">
                Automation <ArrowRight size={15} />
              </a>
            </>
          )}
        </div>
      </header>

      <div id="decision-service-settings" tabIndex={-1} className="scroll-mt-4 outline-none">
        <ApiDecisionsControl />
      </div>

      <OperationsJobsPanel light onNavigateTab={onNavigateTab} />
      <div id="email-pilots" tabIndex={-1}><MarketoEmailPilotsPanel /></div>
    </div>
  );
};
