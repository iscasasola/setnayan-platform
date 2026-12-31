/**
 * after-a-save-moves.ts — a save made on a page that RISES over another (`@rise/(.)…`, `@panel`, `@client`) and answered
 * with `redirect()`.
 *
 * Next draws the page the redirect names inside the save's own answer: it asks this app for that page with the save's
 * request headers, but without the browser's picture of what is on screen. `next-url` is one of those headers, so the
 * page came back as the risen one with NOTHING under it. The screen then waited for the missing part for good: the
 * button stayed on "Saving…", the sentence that said why never showed, and no other link in the app worked either
 * (shop walk, 360 px, 31 Dec 2026).
 *
 * It happens only when the save refreshed nothing (`revalidatePath`), as a refusal does: after a save that did, Next reads
 * the page underneath again by itself and the place on the page is kept. That one is left alone.
 *
 * So a save from a risen page is marked on its way in; the mark travels with Next's own request for the page; and that
 * request loses `next-url` when nothing was refreshed: the page is drawn whole, with its sentence. A tap that opens a
 * risen page is not a save and carries no mark: it rises as before.
 */
export const AFTER_A_SAVE_HEADER = 'x-sn-after-a-save';

export function markTheMoveAfterASave(method: string, headers: Pick<Headers, 'get' | 'set' | 'delete'>): void {
  // The browser sends `next-url` with a save only from a page opened on top of another; every other save passes untouched.
  if (method === 'POST' && headers.get('next-action') !== null && headers.get('next-url') !== null) {
    headers.set(AFTER_A_SAVE_HEADER, '1');
    return;
  }
  if (headers.get(AFTER_A_SAVE_HEADER) === null) return;
  headers.delete(AFTER_A_SAVE_HEADER);
  // What the save refreshed, sent along by Next. Missing or empty: nothing was.
  if (!headers.get('x-next-revalidated-tags')) headers.delete('next-url');
}
