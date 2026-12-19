import React from 'react';
import { ActiveNavTab } from '../types';
import { OperationsJobsPanel } from '../components/OperationsJobsPanel';

interface OperationsDeskViewProps {
  onNavigateTab?: (tab: ActiveNavTab, source?: import('../components/StrategyDraftPanel').StrategyBrief) => void;
}

export const OperationsDeskView: React.FC<OperationsDeskViewProps> = ({
  onNavigateTab,
}) => {
  return (
    <OperationsJobsPanel
      light
      onNavigateTab={onNavigateTab}
    />
  );
};
