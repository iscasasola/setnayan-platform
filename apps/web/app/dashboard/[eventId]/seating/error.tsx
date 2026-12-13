'use client';

import { useEffect } from 'react';
import { recoverStaleTab } from '@/lib/stale-bundle';
import { CopyButton } from '@/app/_components/copy-button';
import { ErrorState } from '@/app/_components/states/error-state';
import { TryAgain } from '@/app/_components/states/try-again';

// Seat-plan route error boundary (render-crash investigation · Sync verdict
// 2026-07-16). WHY this file exists: the seating segment previously had NO
// error.tsx, so a data-dependent throw BETWEEN hooks in the editor/lab (a
// malformed persisted row → a `useMemo`/`new Array(n)` throw mid-render →
// React #310 on the next render) escalated to the ROOT page as an unrecoverable
// "Application error". This boundary catches it at the seating segment (2D
// editor AND the /lab 3D plan are children) and converts unrecoverable → a
// recoverable card with Retry. The read-time coord/capacity
// sanitizing (`sanitizePersistedCoord`/`sanitizeCapacity` in lib/seating.ts) +
// the between-hooks guards heal the underlying row; this is the belt-and-braces
// safety net so a future malformed row degrades instead of blanking the app.
// Sentry auto-captures via the global handler (iteration 0035).
//
// 🧱 Phase 5 (8 Dec 2026, piece-states.html "Error"): the ONE ErrorState — what broke, what survived, what to do — and
// the ONE Try again (`states/try-again.tsx`), which refreshes the read AND redraws the segment (the old "Reload the
// plan" + "Refresh from saved" pair, in one press). It sits inside the event's shell, never a full-screen takeover.
// 🔒 app/_components/states/one-error-state.test.ts

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function SeatingError({ error, reset }: Props) {
  useEffect(() => {
    // 🔁 A stale open tab reloads once instead of drawing this card (Build 5 F6 — `recoverStaleTab`).
    if (recoverStaleTab(error)) return;
    if (process.env.NODE_ENV === 'development') {
      console.error('[seating error boundary]', error);
    }
    // 📋 Problems list — a browser-born crash is recorded (a server-born one,
    // with a digest, was already recorded by onRequestError). Lazy: this
    // boundary pays nothing for it until it renders.
    void import('@/lib/telemetry/report-crash')
      .then((m) => m.reportCrash(error, 'seating'))
      .catch(() => {});
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-xl" data-error-boundary="">
      <ErrorState
        title="Couldn’t open the seat plan"
        broke="The seat plan did not load just now."
        survived="Your tables and guest list are safe. Nothing was lost."
        todo="Try again to pick up where you left off."
        actions={<TryAgain main reset={reset} />}
      >
        {error?.digest ? (
          <div className="flex flex-wrap items-center gap-2 text-sn-sm text-ink/70">
            <span>Reference: {error.digest}</span>
            {/* 📋 Text is not selectable (owner 27 Nov 2026, R1): the reference is copied with a button. */}
            <CopyButton value={error.digest} label="Copy reference" />
          </div>
        ) : null}
      </ErrorState>
    </div>
  );
}
