/** What a `KeptForm` press came back with (app/admin/_components/kept-form.tsx). Pure. */
import { isInterruptedRequestError } from '@/lib/stale-bundle';

export const NOT_SENT = 'That did not send. Check your connection and press again. What you typed is still here.';
export const NOT_SAVED = 'That could not be saved just now. Reload to see where it stands, then try again.';

export function didNotSendWords(err: unknown): string {
  return isInterruptedRequestError(err) ? NOT_SENT : NOT_SAVED;
}

/** The query of the address a Next redirect carries (`NEXT_REDIRECT;<type>;<url>;<status>;`), or null. */
function redirectQuery(err: unknown): URLSearchParams | null {
  const digest = (err as { digest?: unknown } | null)?.digest;
  if (typeof digest !== 'string' || !digest.startsWith('NEXT_REDIRECT;')) return null;
  const url = digest.split(';').slice(2, -2).join(';');
  return new URLSearchParams(url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '');
}

/** Did the action send the browser somewhere, and was that a "no"? `null` = it was not a redirect at all. */
export function redirectSaysNo(err: unknown): boolean | null {
  const q = redirectQuery(err);
  if (!q) return null;
  // Disputes answers with one word in `settled`.
  const settled = q.get('settled');
  if (settled && settled !== 'ok' && settled !== 'resolved') return true;
  return q.has('error') || q.has('err') || q.get('noticeType') === 'warn';
}

/** The sentence a "no" carries, to repeat under the form. A bare code is not a sentence: the page's own banner says it. */
export function refusalIn(err: unknown): string | null {
  const q = redirectQuery(err);
  // `?error=1&msg=…` carries its sentence in `msg` (Force majeure).
  return [q?.get('error'), q?.get('notice'), q?.get('msg')].find((said) => said?.includes(' ')) ?? null;
}
