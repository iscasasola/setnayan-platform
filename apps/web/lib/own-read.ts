/**
 * own-read.ts — a screen that reads itself after a fresh draw of the page, told apart from a draw its own read caused.
 *
 * A server action whose answer sets a cookie (or revalidates) brings the whole page with it, drawn again. A client part
 * that reads "after every fresh draw" and reads THROUGH an action would then never stop. The page answers one question
 * for it: was this draw made in answer to that very action?
 */

/** The `renderKey` of a draw that only came along with the screen's own read. */
export const OWN_READ = 'own-read';

/** Is this page being drawn into the answer of `action`? A server action carries its id on the server (`$$id`). */
export function drawnInAnswerTo(asked: { get(name: string): string | null }, action: unknown): boolean {
  const id = (action as { $$id?: unknown } | null)?.$$id;
  return typeof id === 'string' && id !== '' && asked.get('next-action') === id;
}
