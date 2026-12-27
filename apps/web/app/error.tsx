'use client';

import '@/app/_base-styles/full';
import { useEffect, useState } from 'react';

import {
  MISSING_FILE_WORDS,
  isDeploymentSkewError,
  isInterruptedRequestError,
  isStaleBundleError,
  missingFileState,
  noSignalNow,
  reloadForDeploymentSkew,
  reloadForInterruptedRequest,
  reloadForStaleBundle,
} from '@/lib/stale-bundle';
import { onSignalBack } from '@/lib/signal-back';
import Link from 'next/link';
import { CopyButton } from '@/app/_components/copy-button';
import { isSchemaBlip } from '@/lib/read-retry';
import { Reconnecting } from '@/app/_components/reconnecting';

// Root error boundary — brand-voice per feedback_setnayan_no_dev_text_post_launch
// lock. Next.js auto-mounts this for any unhandled exception in a route segment.
// Must be a Client Component (Next.js requirement for error boundaries).
// Sentry SDK already captures the error via the browser SDK, lazy-loaded
// post-hydration by app/_components/deferred-observability.tsx (iteration
// 0035 Observability) — no manual logging needed. This boundary is a Client
// Component (Next.js requirement, per the comment above), so instrumentation.ts
// (server-only) never runs for it.

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function RootError({ error, reset }: Props) {
  // 🔁 A DATABASE SCHEMA-CACHE BLIP IS NOT A CRASH (2026-10-07). A deploy that
  // carries a migration makes reads answer PGRST002 for 20 s – 1 min; the
  // server retries a few seconds and then throws `SchemaBlipError`, whose
  // digest arrives here. Show "Reconnecting…" and refresh a few times; only
  // once that is spent does the message below appear. lib/read-retry.ts.
  const [reconnectSpent, setReconnectSpent] = useState(false);
  useEffect(() => {
    // ── A STALE OPEN TAB IS NOT A CRASH ──────────────────────────────────────
    // We deploy on every merge, and a page already open keeps asking for the
    // JavaScript filenames that existed when it loaded. After a deploy those
    // are gone, so the browser throws and this boundary mounts — on a site that
    // is serving perfectly. The owner hit exactly this twice in one day and
    // both times reasonably concluded we were down.
    //
    // One reload picks up the current build. Guarded to fire ONCE per build (lib/stale-bundle.ts `reloadBudgetSpent`):
    // if the new build throws too, reloading every time is an infinite refresh
    // on a page nobody can read or escape, which is worse than the message it
    // replaces.
    //
    // A REJECTED Server Action (the tab posted to a build old enough that the
    // action no longer exists — see lib/stale-bundle.ts's third shape,
    // 2026-09-25) is checked first: it is a distinct, more specific signal
    // than the transport-error shapes below it, and Next's own throw for it
    // never matches those regexes.
    if (typeof window !== 'undefined') {
      if (isDeploymentSkewError(error)) {
        if (reloadForDeploymentSkew(window.sessionStorage, () => window.location.reload(), error)) return;
      } else if (isStaleBundleError(error)) {
        if (reloadForStaleBundle(window.sessionStorage, () => window.location.reload())) return;
      } else if (isInterruptedRequestError(error)) {
        // A request the phone cut off (lib/stale-bundle.ts's fourth shape — "Load failed",
        // 2026-10-06): one reload, and never into an offline page.
        const reload = () => window.location.reload();
        if (reloadForInterruptedRequest(window.sessionStorage, reload, !noSignalNow(), (go) => void onSignalBack(go))) return;
      }
    }
    // Sentry SDK auto-captures via the global handler. The `digest` is the
    // server-side error ID Next.js emits — surfaces in Sentry breadcrumb if
    // a customer mentions it in support.
    if (process.env.NODE_ENV === 'development') {
      console.error('[root error boundary]', error);
    }
    // 📋 Problems list — a browser-born crash is recorded (a server-born one,
    // with a digest, was already recorded by onRequestError). Lazy: this
    // boundary pays nothing for it until it renders.
    void import('@/lib/telemetry/report-crash')
      .then((m) => m.reportCrash(error, 'root'))
      .catch(() => {});
  }, [error]);

  if (isSchemaBlip(error) && !reconnectSpent) {
    return <Reconnecting reset={reset} onGiveUp={() => setReconnectSpent(true)} />;
  }

  // 📶 One of the page's own files did not arrive: said plainly, and the button loads the page again.
  const missing = missingFileState(error);
  const words = missing ? MISSING_FILE_WORDS[missing] : null;

  return (
    <main data-missing-file={missing ?? undefined} className="min-h-screen bg-page text-ink flex items-center justify-center px-6 py-16">
      <div className="max-w-xl w-full text-center">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-ink/40 mb-6">
          Setnayan
        </p>
        <h1 className="font-display italic text-4xl sm:text-5xl leading-tight text-ink mb-6">
          {words ? words.title : <>Something on our end didn&rsquo;t work.</>}
        </h1>
        <p className="font-sans text-base sm:text-lg text-ink/70 leading-relaxed mb-10 max-w-md mx-auto">
          {words ? words.body : <>We&rsquo;ve logged the issue and our team will look at it. Please try again in a moment.</>}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-stretch sm:items-center justify-center">
          <button
            type="button"
            onClick={() => (words ? window.location.reload() : reset())}
            className="inline-flex items-center justify-center px-6 py-3 bg-mulberry text-cream font-sans text-sm font-medium tracking-wide hover:bg-mulberry-600 transition-colors rounded-sm"
          >
            {words ? words.button : 'Try again'}
          </button>
          {words ? null : (
            <Link
              href="/"
              className="inline-flex items-center justify-center px-6 py-3 border border-ink/20 text-ink font-sans text-sm font-medium tracking-wide hover:bg-ink/5 transition-colors rounded-sm"
            >
              Take me home
            </Link>
          )}
        </div>
        {error?.digest && (
          <div className="mt-10 flex flex-col items-center gap-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/30">
              Reference: {error.digest}
            </p>
            {/* 📋 Text is not selectable (owner 27 Nov 2026, R1): the reference is copied with a button. */}
            <CopyButton value={error.digest} label="Copy reference" />
          </div>
        )}
      </div>
    </main>
  );
}
