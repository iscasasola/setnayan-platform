/**
 * 💳 THE YES LANDS ON THE PAY PAGE (owner 9 Dec 2026, specs DECISION_LOG cb0e43d2 decision 5: "the yes lands on the pay
 * page, with 'Pay later' as the quiet way out"; plan platform PR #8939 § 8 item 2, drawing C).
 *
 * Before: Agree → a note on the card → Pay the booking fee → the fee list → the Due row → the bill → Send your payment
 * → the pay page (5 presses, 4 screens). Now a yes that leaves a BILLED, UNPAID fee goes straight to that fee's pay
 * page, which says one line ("You took the booking …") and offers "Pay later" back to where the yes was pressed.
 *
 * Pure, no `server-only`: `vendorAgreeToLock` builds the address, the pay page reads it back. The way back is never
 * trusted as posted: it must pass `lockAnswerReturnTo` (one supplier thread or one customer card, else the Overview),
 * so `?yes=` can never send anybody off the site.
 */
import { payPath } from './pay-path';
import { LOCK_AGREE_FEE_HELD, LOCK_AGREE_REF_PARAM, lockAnswerReturnTo } from './lock-answer-notice';

/** The pay page's search param that says "you arrived from your yes" and carries the way back. */
export const YES_LANDS_PARAM = 'yes';

/** The pay page address straight after a billed yes: that fee's page, carrying where the yes was pressed. */
export function yesLandsOnPayHref(referenceCode: string, returnTo: string): string {
  return `${payPath(referenceCode)}?${YES_LANDS_PARAM}=${encodeURIComponent(lockAnswerReturnTo(returnTo))}`;
}

/**
 * "Pay later": back to where the yes was pressed, with the answer the card has always drawn for a billed yes
 * (`lock_agree=ok` + `fee=held`). Null when the param is absent, so the page draws nothing new.
 */
export function payLaterHref(raw: unknown, referenceCode?: string | null): string | null {
  if (typeof raw !== 'string' || raw === '') return null;
  // 💳 The way back carries this fee's reference, so the card's "Pay the booking fee" opens THIS fee's pay page again
  // (plan #8939 § 8 item 1), never the list. Read back by `lockAgreePayHref`, which re-checks its shape.
  const ref = referenceCode?.trim() ? `&${LOCK_AGREE_REF_PARAM}=${encodeURIComponent(referenceCode.trim())}` : '';
  return `${lockAnswerReturnTo(raw)}?lock_agree=ok&fee=${LOCK_AGREE_FEE_HELD}${ref}`;
}

/** The words on the pay page reached from the yes (drawing C, word for word). */
export const YES_LANDS_WORDS = {
  took: 'You took the booking.',
  stands: 'It stands for the couple whatever happens. One thing left: the booking fee.',
  payLater: 'Pay later',
} as const;
