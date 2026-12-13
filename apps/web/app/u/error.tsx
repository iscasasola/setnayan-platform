'use client';

/**
 * A person page that could not be read (final check A1-070). `resolvePublicProfile` throws `PublicProfileReadError`
 * on a refused read rather than answering "no such profile", so this boundary says so in the page's own words with a
 * Try again, instead of the root boundary's generic "something went wrong".
 *
 * 🔁 Try again re-asks the server: in Next 15 `reset()` alone re-renders the failed page the browser already holds, so
 * the press runs `router.refresh()` and `reset()` together (the same reason as `app/[slug]/error.tsx`).
 */
import { useEffect } from 'react';
import { recoverStaleTab } from '@/lib/stale-bundle';
import { ErrorState } from '@/app/_components/states/error-state';
import { TryAgain } from '@/app/_components/states/try-again';

export default function PersonPageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // A crash born in the browser is recorded, as every boundary does (a server error with a digest was already
  // recorded by onRequestError). Lazy: this boundary pays nothing for it until it renders.
  useEffect(() => {
    // 🔁 A stale open tab reloads once instead of drawing this card (Build 5 F6 — `recoverStaleTab`).
    if (recoverStaleTab(error)) return;
    void import('@/lib/telemetry/report-crash')
      .then((m) => m.reportCrash(error, 'person-page'))
      .catch(() => {});
  }, [error]);
  return (
    <main className="mx-auto w-full max-w-md px-4 pb-10 pt-6" data-person-unread="">
      <ErrorState
        title="Couldn’t read this profile"
        broke="This person’s page did not load just now."
        survived="Their profile and yours are unchanged."
        todo="Try again in a moment."
        actions={<TryAgain reset={reset} />}
      />
    </main>
  );
}
