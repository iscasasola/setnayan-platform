import type { SupabaseClient } from '@supabase/supabase-js';
import { bookingMoneyMoved, MONEY_MOVED_STATUSES, type BookingMoneySignals } from '@/lib/booking-money-moved';
import { withBookingMoney, type BookingMoneyColumn } from '@/lib/event-vendor-money';
import { PLAN_PAYMENT_COLUMNS, type PlanPaymentRow } from '@/lib/plan-payments';
import { isOffPlatformSupplier } from '@/lib/supplier-invite-eligibility';

/**
 * MAY A HOST TAKE THIS BOOKING BACK WITH A BUTTON? One question for every such button — cancel, undo, change pick,
 * switch, and a package's release — so a paid booking ends through the same steps, package or not.
 *
 *   dispute   money has moved (`bookingMoneyMoved`), or the supplier confirmed a logged payment → "Report a problem"
 *   answer    the host marked a first payment and the shop has not answered yet → ask it for "Not received"
 *   budget    a payment is logged that nobody confirmed → the Budget page, where the host can delete it
 *   unread    the answer could not be read → refused: an absence here would authorise the step
 *
 * `null` = nothing stands in the way.
 *
 * Undo and release erase nothing, so a first payment or a payment the shop said it did not receive no longer holds
 * them. Removing takes the row and its record away, so there it still counts (owner 2026-08-27: "they keep their
 * record"). A supplier with no shop on Setnayan can neither answer nor be reported to: only a logged payment counts.
 */
export type CancelRefusal = { way: 'dispute' | 'answer' | 'budget' | 'unread'; message: string };

/** What the button does: take the supplier off, walk the booking back to the shortlist, or release a package. */
export type TakeBack = 'remove' | 'undo' | 'release';

const WORDS: Record<TakeBack, { moved: string; waiting: string; unread: string; logged: (what: string) => string }> = {
  remove: {
    moved: 'Money has already moved on this booking, so it can’t be removed with a button. If something is wrong, report a problem.',
    waiting: 'Money has already moved on this booking, so it can’t be removed with a button. If something is wrong, report a problem.',
    unread: 'We could not check this supplier’s payments, so nothing was removed. Please try again.',
    logged: (what) =>
      `You've logged ${what}, so removing them would erase that record. If it was entered by mistake, ` +
      `delete the payment on your Budget page first, then remove the supplier.`,
  },
  // Neither of these erases the payment, so neither says so.
  undo: {
    moved: 'Money has already moved on this booking, so it can’t be undone with a button. If something is wrong, report a problem.',
    waiting: 'You marked a first payment to this supplier, so this booking can’t be undone yet. If that was a mistake, ask them in the chat to answer “Not received”. Then you can change your pick. If they don’t answer, report a problem.',
    unread: 'We could not check this supplier’s payments, so nothing was changed. Please try again.',
    logged: (what) =>
      `You've logged ${what}, so this booking can't be undone. If it was entered by mistake, ` +
      `delete the payment on your Budget page first, then undo the booking.`,
  },
  release: {
    moved: 'Money has already moved on this booking, so it can’t be released with a button. If something is wrong, report a problem.',
    waiting: 'You marked a first payment to this supplier, so this package can’t be released yet. If that was a mistake, ask them in the chat to answer “Not received”. Then you can release the package. If they don’t answer, report a problem.',
    unread: 'We could not check the payments of this package, so nothing was released. Please try again.',
    logged: (what) =>
      `You've logged ${what}, so this package can't be released. If it was entered by mistake, ` +
      `delete the payment on your Budget page first, then release the package.`,
  },
};

export type LoggedPayment = Omit<PlanPaymentRow, 'schedule_instance_seq'> & { vendor_id: string };
type BookingRow = BookingMoneySignals & {
  vendor_id: string;
  marketplace_vendor_id: string | null;
  deposit_acknowledged_at: string | null;
  deposit_declined_at: string | null;
};

/** A log that could not be read refuses. */
export const unreadRefusal = (does: TakeBack): CancelRefusal => ({ way: 'unread', message: WORDS[does].unread });

/**
 * The rule itself, over the supplier rows of ONE booking (a package has several) and their logged payments. Any payment
 * counts, whatever the status says: the Budget page records one without touching it (SUP-67). One the supplier confirmed
 * can't be deleted, so "delete it first" would lead nowhere.
 */
export function cancelRefusalOf(rows: readonly BookingRow[], logged: readonly LoggedPayment[], does: TakeBack): CancelRefusal | null {
  const say = WORDS[does];
  const shop = !rows.every(isOffPlatformSupplier);
  const notReceived = new Set(does === 'remove' ? [] : rows.filter((r) => r.deposit_declined_at && !r.deposit_acknowledged_at).map((r) => r.vendor_id));
  // The first payment's "Not received" is kept on the booking, any other payment's on the payment itself.
  const payments =
    does === 'remove' ? logged : logged.filter((p) => !p.payment_refused_at && !(p.is_deposit_record && notReceived.has(p.vendor_id)));

  if (payments.some((p) => p.vendor_confirmed_at)) return { way: 'dispute', message: say.moved };
  if (does === 'remove') {
    if (rows.some((r) => (shop ? bookingMoneyMoved(r) : MONEY_MOVED_STATUSES.has(r.status ?? '')))) return { way: 'dispute', message: say.moved };
  } else if (shop) {
    if (rows.some((r) => r.deposit_acknowledged_at || r.status === 'delivered' || r.status === 'complete')) return { way: 'dispute', message: say.moved };
    if (rows.some((r) => !notReceived.has(r.vendor_id) && bookingMoneyMoved(r))) return { way: 'answer', message: say.waiting };
  }
  if (payments.length === 0) return null;
  const total = payments.reduce((sum, p) => sum + (Number(p.amount_php) || 0), 0);
  const noun = payments.length === 1 ? 'a payment' : `${payments.length} payments`;
  return { way: 'budget', message: say.logged(`${noun} to this supplier (₱${total.toLocaleString('en-PH')})`) };
}

async function readPayments(supabase: SupabaseClient, vendorIds: readonly string[]): Promise<LoggedPayment[]> {
  if (vendorIds.length === 0) return [];
  const { data, error } = await supabase.from('event_vendor_payments').select(`vendor_id, ${PLAN_PAYMENT_COLUMNS}`).in('vendor_id', [...vendorIds]);
  if (error) throw error;
  return (data ?? []) as LoggedPayment[];
}

/** The question over rows the caller has already read. */
export async function whyNotTakenBack(supabase: SupabaseClient, rows: readonly BookingRow[], does: TakeBack): Promise<CancelRefusal | null> {
  try {
    return cancelRefusalOf(rows, await readPayments(supabase, rows.map((r) => r.vendor_id)), does);
  } catch (error) {
    console.error('[supabase-error] lib/booking-cancel-refusal.ts · event_vendor_payments', error, { vendor_ids: rows.map((r) => r.vendor_id) });
    return unreadRefusal(does);
  }
}

type Row = Omit<BookingRow, BookingMoneyColumn> & { event_vendor_package_id: string | null };
const COLUMNS = 'vendor_id, status, marketplace_vendor_id, deposit_recorded_at, deposit_acknowledged_at, deposit_declined_at, event_vendor_package_id';

/** A package only a host may read answers `false` to anybody else: its line is then still answered for as a line. */
async function wasLetGo(supabase: SupabaseClient, packageBookingId: string): Promise<boolean> {
  const { data, error } = await supabase.from('event_vendor_packages').select('status').eq('booking_id', packageBookingId).maybeSingle();
  if (error) throw error;
  return data?.status === 'released';
}

/** The question for a booking the caller names: one supplier, or every supplier row of a package. */
export async function whyBookingNotTakenBack(
  supabase: SupabaseClient,
  eventId: string,
  of: { vendorId: string } | { packageBookingId: string },
  does: TakeBack,
): Promise<CancelRefusal | null> {
  try {
    const [column, id] = 'vendorId' in of ? (['vendor_id', of.vendorId] as const) : (['event_vendor_package_id', of.packageBookingId] as const);
    const { data, error } = await supabase.from('event_vendors').select(COLUMNS).eq('event_id', eventId).eq(column, id);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    // One line of a package is answered for the whole package: its money is on the main line. A row keeps its link after
    // the package was let go, so a supplier booked again on their own answers for themselves.
    const packageOf = 'vendorId' in of ? rows[0]?.event_vendor_package_id : null;
    if (packageOf && !(await wasLetGo(supabase, packageOf))) return await whyBookingNotTakenBack(supabase, eventId, { packageBookingId: packageOf }, does);
    return await whyNotTakenBack(supabase, await withBookingMoney(supabase, eventId, rows), does);
  } catch (error) {
    console.error('[supabase-error] lib/booking-cancel-refusal.ts · the booking', error, { event_id: eventId });
    return unreadRefusal(does);
  }
}
