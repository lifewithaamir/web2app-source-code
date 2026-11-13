import { createRoot } from 'react-dom/client';

import { AdminApp } from './App';
import { ErrorBoundary } from '@/components/error-boundary';
import { installGlobalErrorReporting } from '@/lib/client-error-reporting';

import './index.css';

installGlobalErrorReporting('admin_web');

createRoot(document.getElementById('root')!, {
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
}).render(
  <ErrorBoundary source="admin_web">
    <AdminApp />
  </ErrorBoundary>,
);
