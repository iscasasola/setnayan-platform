/**
 * A BOOKING FEE THAT IS REFUNDED WHILE THE BOOKING GOES ON — the words (owner 2 Jan 2027). One home for the refund box, the
 * second admin's request and the fees list. The database decides what a refund asks and what an answer does
 * (migration a_refunded_fee_gets_an_answer); nothing here works out money.
 *
 * ⛔ A supplier and admin fact only: no `app/dashboard` screen may import this.
 */
import { manilaDay } from '@/lib/manila-clock';
import { formatCentavosPhp } from '@/lib/php';

export const FEE_CHOICES = ['forgiven', 'billed_again'] as const;
export type FeeChoice = (typeof FEE_CHOICES)[number];

export type FeeRefundAsks = 'no_question' | 'part' | 'choose';
/** The database's answer about a refund of an order: what it asks, and from how many centavos it is the whole fee. */
export type FeeRefundRead = { asks: FeeRefundAsks; wholeCentavos: number };
/** Null = it could not be read, and then nothing is refunded. */
export function readFeeRefundAsks(raw: unknown): FeeRefundRead | null {
  const r = (raw ?? {}) as { asks?: unknown; whole_centavos?: unknown };
  if (r.asks === 'no_question') return { asks: 'no_question', wholeCentavos: 0 };
  const whole = Number(r.whole_centavos ?? NaN);
  return (r.asks === 'part' || r.asks === 'choose') && Number.isFinite(whole) ? { asks: r.asks, wholeCentavos: whole } : null;
}
export const readFeeChoice = (v: unknown): FeeChoice | null => (FEE_CHOICES as readonly unknown[]).includes(v) ? (v as FeeChoice) : null;

export const FEE_CHOICE_LABEL: Record<FeeChoice, string> = { forgiven: 'Forgive it', billed_again: 'Bill it again' };
/** The same answer once it was given, on the fees list. */
export const FEE_CHOICE_DONE: Record<FeeChoice, string> = { forgiven: 'Forgiven', billed_again: 'Billed again' };
export const FEE_CHOICE_LINE: Record<FeeChoice, string> = {
  forgiven: 'Nothing is owed for this booking.',
  billed_again: 'A new bill for what you give back, due 7 days from now.',
};
export const PART_REFUND_LINE = 'The fee stays paid. Nothing more is billed.';
export const PICK_A_CHOICE = 'This refund gives the whole booking fee back. Pick “Forgive it” or “Bill it again”. Nothing was refunded.';
export const ASKS_UNREADABLE = 'We couldn’t check what this refund does to the booking fee. Nothing was refunded. Please try again.';

/** What the second admin reads under the reason: the choice in words, approved or refused together with the refund. */
export function feeChoiceInWords(asks: FeeRefundAsks, choice: FeeChoice | null): string | null {
  if (asks === 'part') return `Booking fee: a part refund. ${PART_REFUND_LINE}`;
  if (asks !== 'choose' || !choice) return null;
  return `Booking fee: ${FEE_CHOICE_LABEL[choice]}. ${FEE_CHOICE_LINE[choice]}`;
}

/** The box before the press on the fees list. */
export function answerWords(supplier: string, choice: FeeChoice): { title: string; body: string; confirmLabel: string } {
  return choice === 'forgiven'
    ? { title: 'Forgive this booking fee?', body: `${supplier} owes nothing for this booking. You can change this later.`, confirmLabel: 'Forgive it' }
    : {
        title: 'Bill this booking fee again?',
        body: `${supplier} gets a new bill for what was given back, due 7 days from now, and is told. You can change this until it is paid.`,
        confirmLabel: 'Bill it again',
      };
}

/** What the admin is told after answering, from the database's own result. */
export function answerSaid(result: string | undefined, dueAt: string | null): { ok: boolean; message: string } {
  switch (result) {
    case 'forgiven':
      return { ok: true, message: 'Done. Nothing is owed for this booking.' };
    case 'billed_again':
      return { ok: true, message: `Done. The new bill is due${dueAt ? ` by ${manilaDay(dueAt)}` : ''}, and the supplier was told.` };
    case 'already':
      return { ok: true, message: 'This was answered the same way already. Nothing changed.' };
    case 'already_paid':
      return { ok: false, message: 'The new bill is paid already, so the answer stays as it is.' };
    case 'payment_being_checked':
      return { ok: false, message: 'A payment was sent for the new bill and is not checked yet. Confirm or refuse it on Payments first.' };
    case 'booking_off':
      return { ok: false, message: 'This booking was cancelled, so there is nothing to bill.' };
    case 'off_check_open':
      return { ok: false, message: 'First say whether this booking is off. Nothing was changed.' };
    case 'part_refund':
      return { ok: false, message: 'Only part of this fee was given back, so it can’t be billed again in full. Nothing was changed.' };
    case 'nobody_to_bill':
      return { ok: false, message: 'A new bill could not be made, because the shop has no owner to send it to. Nothing was changed.' };
    default:
      return { ok: false, message: 'We couldn’t find that refunded fee. Nothing was changed.' };
  }
}

/**
 * What the shop reads on a bill that was given back, and on the new bill made after it. Null = nothing to add, and also when
 * the refunded amount could not be read: an amount is never guessed.
 */
export function givenBackOnTheBill(b: {
  orderStatus: string;
  orderCentavos: number;
  /** From `order_refunds`; null = no refund on this bill, or unread. */
  refundedCentavos: number | null;
  chargeStatus: unknown;
  givenBackAt: string | null;
  choice: FeeChoice | null;
  dueAt: string | null;
}): string | null {
  if (b.orderStatus === 'refunded') {
    if (b.refundedCentavos === null) return null;
    const part = b.refundedCentavos < b.orderCentavos;
    const gave = `Setnayan gave ${formatCentavosPhp(b.refundedCentavos)}${part ? ' of this fee' : ''} back.`;
    if (part) return b.chargeStatus === 'paid' ? `${gave} The fee stays paid. Nothing more to pay.` : gave;
    if (!b.givenBackAt) return gave;
    if (b.chargeStatus === 'pending' && b.choice === 'billed_again') return `${gave} A new bill for it is in your booking fees.`;
    if (b.chargeStatus !== 'waived_import') return gave;
    return b.choice === 'forgiven' ? `${gave} Nothing is owed for this booking.` : `${gave} You have nothing to pay for it now.`;
  }
  if (!b.givenBackAt) return null;
  if (b.chargeStatus === 'pending') {
    return `Setnayan gave your earlier payment back, so this is a new bill.${b.dueAt ? ` Pay it by ${manilaDay(b.dueAt)}.` : ''}`;
  }
  return b.orderStatus === 'cancelled' && b.chargeStatus === 'waived_import' && b.choice === 'forgiven' ? 'Nothing is owed for this booking.' : null;
}

/** A bill made after a refund is not an amended booking: the stored text keeps its words, the screen leaves them out. */
export const withoutAmendedWords = (description: string): string => description.replace(' — amended booking', '');
