'use client';

import { useEffect } from 'react';
import { ArrowLeftRight, RotateCcw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { MISSING_FILE_WORDS, missingFileState, recoverStaleTab } from '@/lib/stale-bundle';
import { CopyButton } from '@/app/_components/copy-button';
import { ErrorState } from '@/app/_components/states/error-state';
import { TryAgain } from '@/app/_components/states/try-again';

/**
 * /vendor-dashboard route-segment error boundary.
 *
 * WHY (2026-05-29 · pilot blocker · 3 days from 2026-06-01 launch):
 * The shop-console crash matching Sentry digest 1341067551 ("Missing
 * SUPABASE env vars for admin client.") persisted in production even
 * after PR #628 wrapped `sweepLapsedSubscriptions(createAdminClient(), …)`
 * at apps/web/app/vendor-dashboard/page.tsx:99 in defensive try/catch.
 *
 * Root cause analysis on origin/main (aad577b) confirmed:
 *   - page.tsx:99 IS wrapped (verified via `git show origin/main`)
 *   - layout.tsx Promise.all helpers (countUnread · fetchUserRoleSummary ·
 *     getCurrentUser) use the regular createClient — NOT createAdminClient
 *   - All createAdminClient calls inside page.tsx's main try block (lines
 *     121-181) including `displayUrlForStoredAsset` are caught locally
 *   - Production Sentry release header confirms `aad577b` IS serving
 *
 * Yet the user reproduces "Something on our end didn't work · Reference:
 * 1341067551" on /vendor-dashboard main after hard refresh. That means
 * either (a) a transitive helper we haven't traced still throws the
 * "Missing SUPABASE env vars" message, OR (b) Vercel's prerender pipeline
 * cached a 500 from before PR #628 deployed, OR (c) the user's service
 * worker is intercepting.
 *
 * Route-segment error boundary catches ALL of those failure modes in one
 * file. Next.js auto-mounts this for any unhandled exception in the
 * /vendor-dashboard route tree (this file, its sub-routes, layout, page).
 * Errors stop bubbling at this boundary instead of reaching the global
 * app/error.tsx — the user sees a vendor-specific friendly message + a
 * Try again button that calls `reset()` to re-render the route segment
 * (which on retry, after the racy env-var case clears per PR #628 commit
 * body, will succeed cleanly).
 *
 * Sentry SDK still captures the underlying error via the browser SDK, lazy-
 * loaded post-hydration by app/_components/deferred-observability.tsx
 * (iteration 0035 Observability) — no manual logging needed beyond dev-mode
 * debug. This boundary is a Client Component, so instrumentation.ts
 * (server-only) does not see it.
 *
 * Per `[[feedback_setnayan_no_dev_text_post_launch]]` — brand-voice
 * editorial copy with selective Filipino warmth, not engineering jargon.
 * Per `[[feedback_setnayan_orphan_prevention]]` — entry point is implicit
 * (Next.js auto-mounts on errors in this segment); exit points are the
 * Try again button + the Switch to customer view link, both routed to
 * existing surfaces.
 * Per `[[feedback_setnayan_document_changes_with_why]]` — WHY block above.
 *
 * Cross-references:
 *   - CLAUDE.md 2026-05-29 row "2 pilot blockers" (parent PR #614 chain)
 *   - CLAUDE.md 2026-05-29 row "Vercel deploy status" (PR #628 fix landed)
 *   - apps/web/app/error.tsx (root error boundary · used to render this
 *     crash before this segment-level boundary was added)
 *   - Sentry digest 1341067551 (this fix's root cause coverage)
 *
 * Must be a Client Component (Next.js requirement for error boundaries).
 *
 * 🧱 Phase 5 (8 Dec 2026, specs prototypes/house_templates_2026-12-06/piece-states.html "Error"): the hand-made
 * full-screen card is gone. The ONE ErrorState says what broke, what survived ("Your bookings and chats are safe.")
 * and what to do, inside the supplier shell, with the ONE Try again (`states/try-again.tsx`: a fresh read, then the
 * segment redrawn) as the main button and the customer view as the neutral way out.
 * 🔒 app/_components/states/one-error-state.test.ts
 */

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function VendorDashboardError({ error, reset }: Props) {
  useEffect(() => {
    // 🔁 A STALE OPEN TAB IS NOT A CRASH (Build 5 F6, 2026-11-10) — the root boundary's one reload, here too: this
    // boundary catches the supplier pages first, so without it Create → Shop on a tab older than the deploy drew this
    // card (and sent Sentry an error + replay, which it answered with a 429). `lib/stale-bundle.ts` › recoverStaleTab.
    if (recoverStaleTab(error)) return;
    // Sentry SDK auto-captures via the global handler. Dev-mode console
    // surfaces the error in the local terminal for debugging.
    if (process.env.NODE_ENV === 'development') {
      // eslint-disable-next-line no-console
      console.error('[vendor-dashboard error boundary]', error);
    }
    // 📋 Problems list — a browser-born crash is recorded (a server-born one,
    // with a digest, was already recorded by onRequestError). Lazy: this
    // boundary pays nothing for it until it renders.
    void import('@/lib/telemetry/report-crash')
      .then((m) => m.reportCrash(error, 'supplier dashboard'))
      .catch(() => {});
  }, [error]);

  // 📶 One of the page's own files did not arrive: said plainly, and the button loads the page again.
  const missing = missingFileState(error);
  if (missing) {
    const words = MISSING_FILE_WORDS[missing];
    return (
      <div className="mx-auto w-full max-w-xl" data-error-boundary="" data-missing-file={missing}>
        <ErrorState
          title={words.title}
          broke="One part of this page is not on this phone."
          survived="Your shop, cards, bookings and chats are safe."
          todo={words.body}
          actions={<ActionButton tone="brand" main icon={RotateCcw} label={words.button} onClick={() => window.location.reload()} />}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-xl" data-error-boundary="">
      <ErrorState
        title="Couldn’t open your shop console"
        broke="This page did not load just now."
        survived="Your shop, cards, bookings and chats are safe."
        todo="Try again. If it keeps happening, switch to your customer view."
        actions={
          <>
            <TryAgain main reset={reset} />
            <ActionButton tone="neutral" href="/dashboard" icon={ArrowLeftRight} label="Switch to customer view" />
          </>
        }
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
