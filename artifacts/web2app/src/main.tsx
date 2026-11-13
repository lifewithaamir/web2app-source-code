import { createRoot } from 'react-dom/client';

import { PublicApp } from './App';
import { ErrorBoundary } from '@/components/error-boundary';
import { installGlobalErrorReporting } from '@/lib/client-error-reporting';

import './index.css';

installGlobalErrorReporting('public_web');

createRoot(document.getElementById('root')!, {
  // Keeps caught errors off reportError(), which would raise the dev overlay.
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
}).render(
  <ErrorBoundary source="public_web">
    <PublicApp />
  </ErrorBoundary>,
);
