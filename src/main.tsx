import '@fontsource-variable/inter';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './workspace.css';
import './focus.css';
import './motion.css';
import './workbenches.css';
import './marketo-flow.css';
import './workflow-layout.css';
import {WorkspaceErrorBoundary} from './components/WorkspaceErrorBoundary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WorkspaceErrorBoundary><App /></WorkspaceErrorBoundary>
  </StrictMode>,
);
import './trace-workspace.css';
