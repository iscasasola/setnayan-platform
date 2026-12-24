/** What a `KeptForm` press came back with (app/admin/_components/kept-form.tsx). Pure. */
import { isInterruptedRequestError } from '@/lib/stale-bundle';

export const NOT_SENT = 'That did not send. Check your connection and press again. What you typed is still here.';
export const NOT_SAVED = 'That could not be saved just now. Reload to see where it stands, then try again.';

export function didNotSendWords(err: unknown): string {
  return isInterruptedRequestError(err) ? NOT_SENT : NOT_SAVED;
}

/**
 * Did the action send the browser somewhere, and was that a "no"? `null` = it was not a redirect at all.
 * Next's redirect carries its address in the digest: `NEXT_REDIRECT;<type>;<url>;<status>;`.
 */
export function redirectSaysNo(err: unknown): boolean | null {
  const digest = (err as { digest?: unknown } | null)?.digest;
  if (typeof digest !== 'string' || !digest.startsWith('NEXT_REDIRECT;')) return null;
  const url = digest.split(';').slice(2, -2).join(';');
  const q = new URLSearchParams(url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '');
  // Disputes answers with one word in `settled`.
  const settled = q.get('settled');
  if (settled && settled !== 'ok' && settled !== 'resolved') return true;
  return q.has('error') || q.has('err') || q.get('noticeType') === 'warn';
}
