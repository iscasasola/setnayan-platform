/**
 * A PAID BOOKING FEE CARRIES OVER — the words. One home, so the fees list, the bill, the line before Agree and the
 * admin's confirm box cannot say it differently.
 *
 * ⚖ Owner 9 Dec 2026 (6): "A paid fee on a booking that never happens carries to that shop's next booking fee. Not a
 * refund." Owner 24 Dec 2026: by itself before the couple has paid the supplier; after that, once an admin confirms the
 * booking is off. Owner 25 Dec 2026: what an admin confirms comes off the bills the shop already has open first. The money is
 * moved in SQL (migrations 20271393921031, 20271403190852); nothing here computes what is carried.
 *
 * ⛔ A SUPPLIER AND ADMIN FACT ONLY. The host and the guests never see a booking fee, so no `app/dashboard` screen may
 * import this.
 */
import { feePesos } from '@/lib/booking-fee-disclosure';
import { manilaDay } from '@/lib/manila-clock';

const php = (centavos: number) => feePesos(centavos / 100);

/** A centavo column → a whole, positive number of centavos; anything unreadable is 0, i.e. nothing is claimed. */
export function carryCentavos(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

/** On the fees list, while money is waiting. Null when none is. */
export function carryWaitingLine(centavos: number): string | null {
  if (centavos <= 0) return null;
  return `${php(centavos)} carried over from a cancelled booking. It comes off your next booking fee by itself.`;
}

/** On one bill that a carry has already made smaller. Null when it has not. */
export function carryOnTheBill(args: { feeCentavos: number; carriedCentavos: number }): string | null {
  if (args.carriedCentavos <= 0 || args.feeCentavos < args.carriedCentavos) return null;
  const left = args.feeCentavos - args.carriedCentavos;
  return (
    `Booking fee ${php(args.feeCentavos)}, less ${php(args.carriedCentavos)} carried over from a cancelled booking. ` +
    (left > 0 ? `You pay ${php(left)}.` : 'That pays all of it, so there is nothing to send.')
  );
}

/** A bill a credit paid in full. Its order closed as cancelled because no cash is owed, which is not what happened to it. */
export const PAID_BY_CREDIT = 'Paid by credit';
export function billPaidByCredit(args: { orderStatus: string; chargeStatus: unknown; cashCentavos: unknown; carriedCentavos: unknown }): boolean {
  return (
    args.orderStatus === 'cancelled' && args.chargeStatus === 'paid' &&
    Number(args.cashCentavos) === 0 && carryCentavos(args.carriedCentavos) > 0
  );
}

/** Before the supplier says yes: what the waiting carry does to this fee. Null when none is waiting. */
export function carryBeforeTheYes(args: { feeCentavos: number; waitingCentavos: number }): string | null {
  if (args.waitingCentavos <= 0 || args.feeCentavos <= 0) return null;
  const used = Math.min(args.feeCentavos, args.waitingCentavos);
  const left = args.feeCentavos - used;
  return left === 0
    ? `The ${php(used)} carried over from a cancelled booking pays it, so you pay nothing now.`
    : `${php(used)} carried over from a cancelled booking comes off it, so you pay ${php(left)}.`;
}

/** One open bill a confirmed credit comes off, from the database's own answer. */
export type CreditedBill = { takenOffCentavos: number; leftToPayCentavos: number; eventName: string | null };

/** What confirming does (or did), as the database says it: the paid amount, the open bills it pays, and what waits. */
export type BookingOffPlan = { carriedCentavos: number; bills: CreditedBill[]; waitingCentavos: number; /** An unpaid fee on hold that closes. */ closedCentavos?: number };

/** The database's JSON → a plan. Null when the amount cannot be read: nothing is claimed about money we did not read. */
export function readBookingOffPlan(raw: unknown): BookingOffPlan | null {
  const r = (raw ?? {}) as { carried_centavos?: unknown; waiting_centavos?: unknown; closed_centavos?: unknown; bills?: unknown };
  const carriedCentavos = carryCentavos(r.carried_centavos);
  const closedCentavos = carryCentavos(r.closed_centavos);
  if (carriedCentavos === 0 && closedCentavos === 0) return null;
  const bills = (Array.isArray(r.bills) ? r.bills : []).map((b) => ({
    takenOffCentavos: carryCentavos(b?.taken_off_centavos),
    leftToPayCentavos: carryCentavos(b?.left_to_pay_centavos),
    eventName: typeof b?.event_name === 'string' && b.event_name.trim() ? b.event_name : null,
  }));
  return { carriedCentavos, bills, waitingCentavos: carryCentavos(r.waiting_centavos), ...(closedCentavos > 0 ? { closedCentavos } : {}) };
}

/** The admin's confirm box: what they paid, which open bills it comes off (owner 25 Dec 2026), and what waits. */
export function carryConfirmWords(supplier: string, plan: BookingOffPlan): { title: string; body: string; confirmLabel: string } {
  const bills = plan.bills.map(
    (b) =>
      `${php(b.takenOffCentavos)} comes off the bill they have open${b.eventName ? ` for ${b.eventName}` : ''}, ` +
      (b.leftToPayCentavos > 0 ? `leaving ${php(b.leftToPayCentavos)} to pay.` : 'which closes it.'),
  );
  const waits =
    plan.waitingCentavos <= 0
      ? []
      : [
          bills.length > 0
            ? `The other ${php(plan.waitingCentavos)} comes off their next booking fee.`
            : 'That amount comes off their next booking fee.',
        ];
  const closes = plan.closedCentavos ? [`The unpaid booking fee of ${php(plan.closedCentavos)} closes. ${supplier} pays nothing for it.`] : [];
  return {
    title: 'Is this booking off?',
    body: [
      ...(plan.carriedCentavos > 0 ? [`${supplier} paid ${php(plan.carriedCentavos)} for it. If you confirm:`, ...bills, ...waits] : ['If you confirm:']),
      ...closes,
      plan.carriedCentavos > 0 ? 'No cash is sent back, and this cannot be undone here.' : 'This cannot be undone here.',
    ].join(' '),
    confirmLabel: 'Booking is off',
  };
}

/** The other answer: before the press, what it does to the fee, with the amount. `newBill` = the second question, when the old bill can't be paid. */
export function notOffWords(supplier: string, centavos: number, newBill = false): { title: string; body: string; confirmLabel: string } {
  return newBill
    ? {
        title: 'Make a new bill?',
        body: `The old bill was cancelled, so it can’t be paid. It stays on record. ${supplier} gets a new bill of ${php(centavos)}, due 7 days from now.`,
        confirmLabel: 'Make a new bill and set it due',
      }
    : {
        title: 'Is this booking not off?',
        body: `The booking fee of ${php(centavos)} is due again, 7 days from now, and ${supplier} is told. The amount stays the same. The booking stays ended: the two sides book again if they go on.`,
        confirmLabel: 'It isn’t off',
      };
}

/** What the admin is told after that answer. `refunds`: bills of the same answer that were refunded; they wait for their own. */
export function notOffConfirmed(result: string | undefined, dueAt: string | null, refunds = 0): { ok: boolean; message: string } {
  switch (result) {
    case 'due_again':
      return { ok: true, message: `Done. The fee is due again${dueAt ? ` by ${manilaDay(dueAt)}` : ''}, and the supplier was told.${refunds > 0 ? ' A refunded fee waits for your answer under Refunded.' : ''}` };
    case 'refund_waits':
      return { ok: true, message: 'Done. This fee was refunded, so nothing is due yet. Pick “Forgive it” or “Bill it again” under Refunded.' };
    case 'not_waiting':
      return { ok: false, message: 'This fee is not on hold any more. Reload the page.' };
    case 'payment_being_checked':
      return { ok: false, message: PAYMENT_FIRST };
    case 'order_closed':
      return { ok: false, message: 'A new bill could not be made, because the shop has no owner to send it to. Nothing was changed.' };
    default:
      return { ok: false, message: 'We couldn’t find that fee. Nothing was changed.' };
  }
}

const PAYMENT_FIRST = 'A payment was sent for this fee and is not checked yet. Confirm or refuse it on Payments first, then answer here.';

/** What the admin is told after confirming, from the database's own answer. */
export function carryConfirmed(result: string | undefined, plan: BookingOffPlan | null): { ok: boolean; message: string } {
  switch (result) {
    case 'carried': {
      if (!plan) return { ok: true, message: 'Done. The fee they paid is now their credit.' };
      const off = plan.bills.reduce((sum, b) => sum + b.takenOffCentavos, 0);
      if (off === 0) return { ok: true, message: `${php(plan.carriedCentavos)} now comes off their next booking fee.` };
      const rest = plan.waitingCentavos > 0 ? ` The other ${php(plan.waitingCentavos)} comes off their next booking fee.` : '';
      return {
        ok: true,
        message: `${php(off)} came off ${plan.bills.length === 1 ? 'the bill they had open' : `${plan.bills.length} bills they had open`}.${rest}`,
      };
    }
    case 'closed':
      return { ok: true, message: `Done. The booking fee${plan?.closedCentavos ? ` of ${php(plan.closedCentavos)}` : ''} is closed.` };
    case 'payment_being_checked':
      return { ok: false, message: PAYMENT_FIRST };
    case 'already_answered':
      return { ok: false, message: 'This was answered already. Reload the page.' };
    case 'already_carried':
      return { ok: true, message: 'This fee was already carried over.' };
    case 'not_paid':
    case 'nothing_paid':
      return { ok: false, message: 'Nothing was paid on this fee, so there is nothing to carry over.' };
    default:
      return { ok: false, message: 'We couldn’t find that fee. Nothing was changed.' };
  }
}
