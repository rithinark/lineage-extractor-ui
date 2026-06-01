import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Intercept and suppress benign ResizeObserver loop warning to prevent unneeded screen notifications
if (typeof window !== 'undefined') {
  const isResizeObserverError = (msg: string | null | undefined): boolean => {
    if (!msg) return false;
    const lower = msg.toLowerCase();
    return lower.includes('resizeobserver') || lower.includes('resize observer');
  };

  // 1. Capture phase event listener (runs before other error listeners/overlays)
  window.addEventListener('error', (e) => {
    if (e.message && isResizeObserverError(e.message)) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  }, true);

  // 2. Unhandled rejection listener (capture phase)
  window.addEventListener('unhandledrejection', (e) => {
    const reasonMessage = e.reason?.message || e.reason?.toString();
    if (isResizeObserverError(reasonMessage)) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  }, true);

  // 3. Fallback window.onerror
  const originalOnError = window.onerror;
  window.onerror = function (message, source, lineno, colno, error) {
    const msgString = typeof message === 'string' ? message : message?.toString();
    if (isResizeObserverError(msgString)) {
      return true; // Prevent default firing and browser overlay
    }
    if (originalOnError) {
      return originalOnError.apply(this, [message, source, lineno, colno, error]);
    }
    return false;
  };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
