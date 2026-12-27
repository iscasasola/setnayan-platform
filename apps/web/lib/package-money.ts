/**
 * 📦 Money logged on a line inside a booked package counts on the package's main line, where the price is. Once.
 *
 * The payment itself stays where it was logged: nothing is moved in the database. Every reader that adds payments up
 * asks here, so Budget, Home, the supplier's page and the shop's page say the same "paid" and "still owed".
 *
 * Booked or not is read off the line itself: the lines of a package are booked with it and stop being booked with it.
 * Pure, so a test can run it.
 */
import { isBookedStatus } from './booked-status';

/** What `mainLinesOf` reads off a supplier row. A row that was taken off the list is neither a line nor a main line. */
export const PACKAGE_LINE_FACTS = 'status, package_role, event_vendor_package_id, archived_at, voided_by_fraud';
export type PackageLineFacts = {
  vendor_id: string;
  status?: string | null;
  package_role?: string | null;
  event_vendor_package_id?: string | null;
  archived_at?: string | null;
  voided_by_fraud?: boolean | null;
};

/** Line → the main line of its booked package, or null when that is not among the rows. */
export function mainLinesOf(rows: readonly PackageLineFacts[]): Map<string, string | null> {
  const live = rows.filter((r) => !r.archived_at && r.voided_by_fraud !== true);
  const mains = new Map(live.flatMap((r) => (r.package_role === 'anchor' && r.event_vendor_package_id ? [[r.event_vendor_package_id, r.vendor_id] as const] : [])));
  return new Map(
    live.flatMap((r) =>
      r.package_role === 'covered' && isBookedStatus(r.status) ? [[r.vendor_id, mains.get(r.event_vendor_package_id ?? '') ?? null] as const] : [],
    ),
  );
}

type Logged = {
  vendor_id: string;
  line_item_id?: string | null;
  schedule_instance_seq?: number | null;
  is_deposit_record?: boolean | null;
  vendor_confirmed_at?: string | null;
  payment_refused_at?: string | null;
};
/** `logged_on`: the line it was logged on, when it counts on the main line. */
export type CountedPayment<T> = T & { logged_on?: string };

/**
 * The same payments, each under the row it counts on. A payment from a line pays for none of the main line's own
 * instalments or items by name, and is not the package's first payment: it goes to what is owed, in order.
 *
 * `declinedAt`: when a row's first payment was answered "Not received". That stands on the supplier row, not on the
 * payment, so it is put on the payment before it leaves that row.
 */
export function countedOnMainLine<T extends Logged>(
  payments: readonly T[],
  mainLines: ReadonlyMap<string, string | null>,
  declinedAt?: ReadonlyMap<string, string | null>,
): CountedPayment<T>[] {
  return payments.map((p) => {
    const main = mainLines.get(p.vendor_id);
    if (!main) return p;
    const declined = p.is_deposit_record === true && !p.vendor_confirmed_at ? declinedAt?.get(p.vendor_id) : null;
    return {
      ...p,
      ...(declined && !p.payment_refused_at ? { payment_refused_at: declined } : {}),
      vendor_id: main,
      logged_on: p.vendor_id,
      ...('line_item_id' in p ? { line_item_id: null } : {}),
      ...('schedule_instance_seq' in p ? { schedule_instance_seq: null } : {}),
      ...('is_deposit_record' in p ? { is_deposit_record: false } : {}),
    };
  });
}
