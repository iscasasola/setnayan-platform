'use client';

/**
 * 🔎 On /login: was this person just sent back from the code step? Then say so to the Problems list, once
 * (lib/auth/code-step-trail.ts). Sent with no credentials, so the report is never held by the two-step gate and
 * carries no session. Renders nothing.
 */
import { useEffect } from 'react';
import { bounceReport, clearCodeStepMark, CODE_STEP_MARK, recentMark } from '@/lib/auth/code-step-trail';

export function CodeStepBounceReport() {
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = window.sessionStorage.getItem(CODE_STEP_MARK);
    } catch {
      return;
    }
    const now = Date.now();
    const mark = recentMark(raw, now);
    if (!mark) return;
    clearCodeStepMark();
    let referrerPath: string | null = null;
    try {
      const ref = document.referrer ? new URL(document.referrer) : null;
      referrerPath = ref && ref.origin === window.location.origin ? ref.pathname : null;
    } catch {
      referrerPath = null;
    }
    const extra = bounceReport({
      mark,
      nowMs: now,
      cookieNames: document.cookie.split(';').map((c) => c.trim().split('=')[0] ?? ''),
      userAgent: navigator.userAgent,
      referrerPath,
      hasError: new URLSearchParams(window.location.search).has('error'),
    });
    // The fault shape comes from the observer module, fetched only now (never a static import: it stays off first loads).
    void import('@/lib/telemetry/fault-observer')
      .then(({ wire }) =>
        fetch('/api/telemetry/client-fault', {
          method: 'POST',
          credentials: 'omit',
          keepalive: true,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(
            wire('DEAD_END', {
              message: 'The code step sent the person back to /login before the code was accepted',
              page: '/login',
              from: mark.path,
              extra,
            }),
          ),
        }),
      )
      .catch(() => undefined);
  }, []);
  return null;
}
