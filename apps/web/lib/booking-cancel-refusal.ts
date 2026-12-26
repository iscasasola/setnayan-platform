import type { SupabaseClient } from '@supabase/supabase-js';
import { bookingMoneyMoved, type BookingMoneySignals } from '@/lib/booking-money-moved';
import { withBookingMoney } from '@/lib/event-vendor-money';

/**
 * MAY A HOST TAKE THIS BOOKING BACK WITH A BUTTON? One question for every such button — cancel, undo, change pick,
 * switch, and a package's release — so a paid booking ends through the same steps, package or not.
 *
 *   dispute   money has moved (`bookingMoneyMoved`), or the supplier confirmed a logged payment → "Report a problem"
 *   budget    a payment is logged that nobody confirmed → the Budget page, where the host can delete it
 *   unread    the answer could not be read → refused: an absence here would authorise the step
 *
 * `null` = nothing stands in the way.
 */
export type CancelRefusal = { way: 'dispute' | 'budget' | 'unread'; message: string };

/** What the button does: take the supplier off, walk the booking back to the shortlist, or release a package. */
export type TakeBack = 'remove' | 'undo' | 'release';

const WORDS: Record<TakeBack, { moved: string; unread: string; logged: (what: string) => string }> = {
  remove: {
    moved: 'Money has already moved on this booking, so it can’t be removed with a button. If something is wrong, report a problem.',
    unread: 'We could not check this supplier’s payments, so nothing was removed. Please try again.',
    logged: (what) =>
      `You've logged ${what}, so removing them would erase that record. If it was entered by mistake, ` +
      `delete the payment on your Budget page first, then remove the supplier.`,
  },
  // Neither of these erases the payment, so neither says so.
  undo: {
    moved: 'Money has already moved on this booking, so it can’t be undone with a button. If something is wrong, report a problem.',
    unread: 'We could not check this supplier’s payments, so nothing was changed. Please try again.',
    logged: (what) =>
      `You've logged ${what}, so this booking can't be undone. If it was entered by mistake, ` +
      `delete the payment on your Budget page first, then undo the booking.`,
  },
  release: {
    moved: 'Money has already moved on this booking, so it can’t be released with a button. If something is wrong, report a problem.',
    unread: 'We could not check the payments of this package, so nothing was released. Please try again.',
    logged: (what) =>
      `You've logged ${what}, so this package can't be released. If it was entered by mistake, ` +
      `delete the payment on your Budget page first, then release the package.`,
  },
};

export type LoggedPayment = { vendor_id: string; amount_php: number | string | null; vendor_confirmed_at: string | null };
type BookingRow = BookingMoneySignals & { vendor_id: string };

/** A log that could not be read refuses. */
export const unreadRefusal = (does: TakeBack): CancelRefusal => ({ way: 'unread', message: WORDS[does].unread });

/**
 * The rule itself, over the supplier rows of ONE booking (a package has several) and their logged payments. Any payment
 * counts, whatever the status says: the Budget page records one without touching it (SUP-67). One the supplier confirmed
 * can't be deleted, so "delete it first" would lead nowhere.
 */
export function cancelRefusalOf(rows: readonly BookingRow[], payments: readonly LoggedPayment[], does: TakeBack): CancelRefusal | null {
  if (rows.some((r) => bookingMoneyMoved(r)) || payments.some((p) => p.vendor_confirmed_at)) return { way: 'dispute', message: WORDS[does].moved };
  if (payments.length === 0) return null;
  const total = payments.reduce((sum, p) => sum + (Number(p.amount_php) || 0), 0);
  const noun = payments.length === 1 ? 'a payment' : `${payments.length} payments`;
  return { way: 'budget', message: WORDS[does].logged(`${noun} to this supplier (₱${total.toLocaleString('en-PH')})`) };
}

async function readPayments(supabase: SupabaseClient, vendorIds: readonly string[]): Promise<LoggedPayment[]> {
  if (vendorIds.length === 0) return [];
  const { data, error } = await supabase.from('event_vendor_payments').select('vendor_id, amount_php, vendor_confirmed_at').in('vendor_id', [...vendorIds]);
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

type Row = { vendor_id: string; status: string | null; deposit_recorded_at: string | null; event_vendor_package_id: string | null };
const COLUMNS = 'vendor_id, status, deposit_recorded_at, event_vendor_package_id';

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
    // One line of a package is answered for the whole package: its money is on the main line.
    const packageOf = 'vendorId' in of ? rows[0]?.event_vendor_package_id : null;
    if (packageOf) return await whyBookingNotTakenBack(supabase, eventId, { packageBookingId: packageOf }, does);
    return await whyNotTakenBack(supabase, await withBookingMoney(supabase, eventId, rows), does);
  } catch (error) {
    console.error('[supabase-error] lib/booking-cancel-refusal.ts · the booking', error, { event_id: eventId });
    return unreadRefusal(does);
  }
}
