import { createRoot } from 'react-dom/client';

import { lazy, Suspense } from 'react';
import { ErrorBoundary } from '@/components/error-boundary';
import AppUpdateNotice from './AppUpdateNotice';

import './index.css';

if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch(() => { /* Offline launch support is optional; editing stays local while this page is open. */ });
  });
}

const Root = import.meta.env.VITE_DESKTOP_MODE === 'true'
  ? lazy(() => import('./account/DesktopWorkspace'))
  : lazy(() => import('./account/WebAccountApp'));

const hadPreviousAppData = (() => {
  try { return localStorage.length > 0; }
  catch { return false; }
})();

createRoot(document.getElementById('root')!, {
  // Keeps caught errors off reportError(), which would raise the dev overlay.
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
}).render(
  <ErrorBoundary>
    <>
      <Suspense fallback={<p role="status">Opening Textile Paper Builder…</p>}><Root /></Suspense>
      <AppUpdateNotice hadPreviousAppData={hadPreviousAppData} />
    </>
  </ErrorBoundary>,
);
