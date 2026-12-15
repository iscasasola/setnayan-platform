/**
 * 📶 A PRESS WHOSE REQUEST NEVER ARRIVED (QA walk, 15 Dec 2026). A server action awaited inside a transition rejects
 * when the venue's signal drops the request; uncaught, React hands that rejection to the page's error boundary and the
 * whole Hub is swapped for "Something went wrong". Every day-of press catches it instead and says this line where its
 * own refusal would go — the button comes back, so pressing again is the retry. Never a ✓.
 *
 *   const res = await someAction(…).catch(notThrough);
 */
export const NOT_THROUGH = 'Couldn’t reach Setnayan — check your signal and try again.';

export function notThrough(): { ok: false; error: string } {
  return { ok: false, error: NOT_THROUGH };
}
