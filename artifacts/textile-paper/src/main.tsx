import { createRoot } from 'react-dom/client';

import { lazy, Suspense } from 'react';
import { ErrorBoundary } from '@/components/error-boundary';

import './index.css';

const Root = import.meta.env.VITE_DESKTOP_MODE === 'true'
  ? lazy(() => import('./account/DesktopWorkspace'))
  : lazy(() => import('./account/WebAccountApp'));

createRoot(document.getElementById('root')!, {
  // Keeps caught errors off reportError(), which would raise the dev overlay.
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
}).render(
  <ErrorBoundary>
    <Suspense fallback={<p role="status">Textile Paper Builder खुल रहा है…</p>}><Root /></Suspense>
  </ErrorBoundary>,
);
