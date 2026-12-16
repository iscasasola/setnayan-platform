/**
 * 📶 A PRESS WHOSE REQUEST NEVER ARRIVED (QA walk, 15 Dec 2026). A server action awaited inside a transition rejects
 * when the venue's signal drops the request; uncaught, React hands that rejection to the page's error boundary and the
 * whole Hub is swapped for "Something went wrong". Every day-of press catches it instead and says this line where its
 * own refusal would go — the button comes back, so pressing again is the retry. Never a ✓.
 *
 *   const res = await someAction(…).catch(notThrough);
 *   const res = await otherAction(…).catch(notThroughWith<OtherResult>({ status: 'error', message: NOT_THROUGH }));
 *
 * ↪ A server action that `redirect()`s ALSO rejects on the client — with Next's own redirect error, which the router's
 * RedirectBoundary turns into the navigation. That one is not a lost signal: it is handed back (`unstable_rethrow`), so
 * a catch here never swallows a redirect (supplier screens, 15 Dec 2026 — several of their actions redirect).
 */
import { unstable_rethrow } from 'next/navigation';

export const NOT_THROUGH = 'Couldn’t reach Setnayan — check your signal and try again.';

export function notThrough(err?: unknown): { ok: false; error: string } {
  unstable_rethrow(err);
  return { ok: false, error: NOT_THROUGH };
}

/** The same catch for a press whose answer has another shape — `fallback` is what a lost request answers. */
export function notThroughWith<T>(fallback: T): (err?: unknown) => T {
  return (err) => {
    unstable_rethrow(err);
    return fallback;
  };
}
