import { isNextControlFlow } from '@/lib/safe-form';
import { thrownWords } from '@/lib/thrown-words';

/** What a send that never arrived answers, in every shape a chat card reads its answer in. */
export type NotHeard = { ok: false; status: 'error'; message: string; error: string };

export const NOT_SENT_KEPT = 'That didn’t send. What you wrote is still here. Please try again.';

/**
 * 📵 A send that never arrived is an ANSWER, not a throw (booking walk, 24 Dec 2026: with the signal cut, "Send quote"
 * closed the card and dropped the whole quote without a word). A card awaits `heard(action(fd))`: the action's own
 * answer when it answers, or a refusal with words when it does not, so the card stays open and says them.
 *
 * An action that ends in `redirect()` rejects by design. That IS its answer: `onLeft` runs (the card closes) and the
 * redirect goes on untouched.
 */
export async function heard<T>(sent: Promise<T>, onLeft?: () => void): Promise<T | NotHeard> {
  try {
    return await sent;
  } catch (e) {
    if (isNextControlFlow(e)) {
      onLeft?.();
      throw e;
    }
    const message = thrownWords(e, NOT_SENT_KEPT);
    return { ok: false, status: 'error', message, error: message };
  }
}

/** For an action whose only answer is its redirect: the words when it never arrived, else null. */
export async function heardOrLeft(sent: Promise<unknown>, onLeft?: () => void): Promise<string | null> {
  const r = await heard(sent, onLeft);
  return typeof r === 'object' && r !== null && (r as { status?: unknown }).status === 'error' && typeof (r as { message?: unknown }).message === 'string'
    ? (r as { message: string }).message
    : null;
}
