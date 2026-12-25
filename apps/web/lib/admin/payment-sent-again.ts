/**
 * 🔁 A refused payment the couple has sent again (walk, 24 Dec 2026). The rule is the database's
 * (`refused_payments_sent_again`, which `settle_vendor_payment_dispute` asks too); these are its words on the queue.
 */
export type SentAgain = {
  refused_payment_id: string;
  payment_id: string;
  amount_php: number | string | null;
  paid_at: string | null;
  confirmed: boolean;
};

/** "The couple sent this again: ₱7,000, Dec 5. The supplier confirmed it." */
export function sentAgainLine(a: Pick<SentAgain, 'confirmed'>, amount: string, when: string | null): string {
  return (
    `The couple sent this again: ${amount}${when ? `, ${when}` : ''}. ` +
    (a.confirmed ? 'The supplier confirmed it, so it is already counted.' : 'It is waiting for the supplier to confirm it.')
  );
}

/** Why "The payment stands" is not offered, and what to do instead. */
export const SENT_AGAIN_CLOSE =
  'Close this one with “It did not arrive”, or the same payment would count twice. If both really arrived, the supplier can confirm this one from their side.';

/** The read failed: the settlement still checks, so the buttons stay. */
export const SENT_AGAIN_UNREAD = 'Couldn’t check whether the couple sent this again. If they did, “The payment stands” will be refused.';

/**
 * 🔁 The FIRST payment's own case. A refusal alone would leave the booking without its first-payment mark, so the case
 * closes by making the later payment the first one (`settle_vendor_deposit_dispute`), once the supplier has confirmed it.
 */
export const FIRST_SENT_AGAIN_CLOSE =
  'Close it by counting that one as the first payment. The booking carries on and nothing counts twice. If both really arrived, the supplier can confirm this one from their side.';
export const FIRST_SENT_AGAIN_WAITS =
  'You can close this once the supplier answers that one. If this one really arrived, they can confirm it from their side.';
export const FIRST_SENT_AGAIN_UNREAD =
  'Couldn’t check whether the couple sent this again. If they did, that payment becomes the first payment and this one is not counted.';
