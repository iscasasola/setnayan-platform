/**
 * A PAID BOOKING FEE CARRIES OVER — the words. One home, so the fees list, the bill, the line before Agree and the
 * admin's confirm box cannot say it differently.
 *
 * ⚖ Owner 9 Dec 2026 (6): "A paid fee on a booking that never happens carries to that shop's next booking fee. Not a
 * refund." Owner 24 Dec 2026: by itself before the couple has paid the supplier; after that, once an admin confirms the
 * booking is off. The money is moved in SQL (migration 20271393921031); nothing here computes what is carried.
 *
 * ⛔ A SUPPLIER AND ADMIN FACT ONLY. The host and the guests never see a booking fee, so no `app/dashboard` screen may
 * import this.
 */
import { feePesos } from '@/lib/booking-fee-disclosure';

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
  return (
    `Booking fee ${php(args.feeCentavos)}, less ${php(args.carriedCentavos)} carried over from a cancelled booking. ` +
    `You pay ${php(args.feeCentavos - args.carriedCentavos)}.`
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

/** The admin's confirm box. */
export function carryConfirmWords(supplier: string, paidCentavos: number): { title: string; body: string; confirmLabel: string } {
  return {
    title: 'Is this booking off?',
    body:
      `${supplier} paid ${php(paidCentavos)} for it. If you confirm, that amount comes off their next booking fee. ` +
      'No cash is sent back, and this cannot be undone here.',
    confirmLabel: 'Booking is off',
  };
}

/** What the admin is told after confirming, from the database's own answer. */
export function carryConfirmed(result: string | undefined, carriedCentavos: unknown): { ok: boolean; message: string } {
  switch (result) {
    case 'carried':
      return { ok: true, message: `${php(carryCentavos(carriedCentavos))} now comes off their next booking fee.` };
    case 'already_carried':
      return { ok: true, message: 'This fee was already carried over.' };
    case 'not_paid':
    case 'nothing_paid':
      return { ok: false, message: 'Nothing was paid on this fee, so there is nothing to carry over.' };
    default:
      return { ok: false, message: 'We couldn’t find that fee. Nothing was changed.' };
  }
}
