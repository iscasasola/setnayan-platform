/**
 * 💳 THE FIRST PAYMENT IS WRITTEN ONCE, HOWEVER OFTEN IT IS SENT (30 Dec 2026).
 *
 * `recordDeposit` marks the booking, then writes the payment row. Two posts at the same moment (two phones, two tabs, a
 * phone that sends again) both read a booking without a mark. Whichever sets the mark writes the payment; the other
 * writes nothing, and answers with what stands: the same amount reads as saved, another amount says which one is there.
 * Only the one that set the mark may take it off again or give the held day back, so the loser never undoes the winner.
 *
 * Pure: every read and write is handed in. 🔒 lib/first-payment-once.test.ts
 */
import { formatPhp } from './php';

export type FirstPaymentSteps = {
  /** Sets the mark only where there is none. `taken` = no row changed. */
  mark: () => Promise<'mine' | 'taken' | { error: string }>;
  /** Takes off the mark THIS post set, never another's. */
  unmark: () => Promise<void>;
  /** The payment row; the error's words, or null. */
  write: () => Promise<string | null>;
  /** The booking as it stands now; null = could not be read. */
  read: () => Promise<{ marked: boolean; savedPhp: number | null } | null>;
  /** Gives back the day held for this record. */
  letDayGo: () => Promise<void>;
  wait?: (ms: number) => Promise<void>;
};

export type FirstPaymentResult = { kind: 'saved' } | { kind: 'there'; savedPhp: number | null } | { kind: 'failed'; message: string };

const NOTHING_SAVED = 'Could not record the payment, so nothing was saved. Please try again.';
/** The winner's row lands a moment after its mark. */
const LOOKS = 6;
const LOOK_EVERY_MS = 300;

export async function saveFirstPayment(steps: FirstPaymentSteps): Promise<FirstPaymentResult> {
  const mark = await steps.mark();
  if (mark === 'mine') {
    const error = await steps.write();
    if (error === null) return { kind: 'saved' };
    await steps.unmark();
    await steps.letDayGo();
    return { kind: 'failed', message: 'Could not record the payment in your payment ledger — nothing was saved. Please try again.' };
  }
  const wait = steps.wait ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  let now = await steps.read();
  // Not marked by anyone: the row is gone or this person may not write it, so the day held for it goes back.
  if (now && !now.marked) {
    await steps.letDayGo();
    return { kind: 'failed', message: mark === 'taken' ? NOTHING_SAVED : mark.error };
  }
  for (let look = 1; look < LOOKS && (!now || (now.marked && now.savedPhp === null)); look += 1) {
    await wait(LOOK_EVERY_MS);
    now = await steps.read();
  }
  // The other post could not write either, and took its own mark off.
  if (now && !now.marked) return { kind: 'failed', message: NOTHING_SAVED };
  if (!now && mark !== 'taken') return { kind: 'failed', message: mark.error };
  return { kind: 'there', savedPhp: now?.savedPhp ?? null };
}

/** What a post reads when a first payment is there already. Null = the same amount: it is saved. */
export function firstPaymentThereWords(savedPhp: number | null, sentPhp: number): string | null {
  if (savedPhp === null) return 'Your first payment is already being recorded. Refresh to see it.';
  if (Math.round(savedPhp * 100) === Math.round(sentPhp * 100)) return null;
  return `This was saved already as ${formatPhp(savedPhp)}. Check it, then record again.`;
}

/** The three marks a first payment leaves on its booking. */
export type FirstPaymentMark = { recordedAt: string | null; acknowledgedAt: string | null; declinedAt: string | null };

/**
 * When the first payment was recorded, or null when there is none to answer: a mark nobody answered, with no payment
 * behind it, is not a recorded payment. The hosts record it again, and the shop is not asked. `unread` changes nothing.
 */
export function firstPaymentRecordedAt(mark: FirstPaymentMark, rowThere: boolean | 'unread'): string | null {
  return rowThere === false && !mark.acknowledgedAt && !mark.declinedAt ? null : mark.recordedAt;
}

/** What the shop reads when it answers a first payment that is not there. The mark went with the row = it was removed. */
export const NO_FIRST_PAYMENT_WORDS = {
  takenBack: 'The couple took this payment back.',
  noRow: 'There is no payment on this booking. Ask the couple to record it again.',
  unread: 'We couldn’t check this payment, so nothing was saved. Try again.',
} as const;

/** The question before a payment that waits for the supplier's yes is removed. */
export function removePaymentWords(first: boolean, supplier: string): { title: string; body: string } {
  return {
    title: 'Remove this logged payment?',
    body: first
      ? `${supplier} is no longer asked to confirm it. If this payment holds your day, the day is open again until you record it.`
      : 'The running total updates. Log it again if you remove it by mistake.',
  };
}
