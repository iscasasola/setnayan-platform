/**
 * 🗣 WHAT A CAUGHT ERROR MAY SAY ON SCREEN (couple walk, 24 Dec 2026: Add a step with no signal answered "Failed to
 * fetch").
 *
 * `err instanceof Error ? err.message : 'Could not save.'` never reaches its own words: everything caught IS an Error.
 * Some carry a message no person should read, and each is answered here:
 *   · the request never arrived (the browser's "Failed to fetch" / "Load failed") → the lost-signal line;
 *   · the server threw: production replaces the words with "An error occurred in the Server Components render…" and
 *     adds a `digest` → the screen's own sentence;
 *   · the server answered with something no screen can read ("An unexpected response was received from the server.") → the
 *     screen's own sentence;
 *   · the browser's own fault (a TypeError) → the screen's own sentence.
 *   · the press belongs to an older version of the site → the page is old, reload it.
 * Anything else was thrown by our code with words written for the person, and is said as it is.
 * 🔒 lib/a-caught-error-is-said-in-plain-words.test.ts
 */
import { isDeploymentSkewError, isInterruptedRequestError } from '@/lib/stale-bundle';

export const NO_SIGNAL = 'Couldn’t reach Setnayan. Check your signal and try again.';

/** The page is from a version the server no longer knows: only a reload helps, and nothing was saved. */
export const OLD_PAGE = 'This page is older than the site now, so that wasn’t saved. Reload the page and press again.';

export function thrownWords(err: unknown, fallback: string): string {
  if (isInterruptedRequestError(err)) return NO_SIGNAL;
  if (isDeploymentSkewError(err)) return OLD_PAGE;
  if (!(err instanceof Error) || err instanceof TypeError) return fallback;
  if ('digest' in err || /Server Components render|An unexpected response was received from the server/i.test(err.message)) return fallback;
  return err.message.trim() || fallback;
}
