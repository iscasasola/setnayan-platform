import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { emitNotification } from '@/lib/notification-emit';
import { isBookingFeeEnabled } from '@/lib/booking-fee-gate';
import type { OrderRow } from '@/lib/orders';
import {
  VENDOR_BOOKING_FEE_SERVICE_KEY_LIKE,
  vendorBookingFeePayPath,
  classifyFeeOrderBucket,
  isFeeOrderPayable,
} from '@/lib/vendor-booking-fees';
import { bookingFeeNoticeCopy } from '@/lib/booking-fee-disclosure';
import { logQueryError } from '@/lib/supabase/error-detect';
import { myShopsFeeOrderIds } from '@/lib/shop-fee-pay.server';
import { readBillsOnHold, readBillsSent } from '@/lib/payment-so-far.server';
import { asksToBePaid } from '@/lib/payment-so-far';
import { readInChunks } from '@/lib/read-all-pages';
import { chargeIdFromBookingFeeLockServiceKey } from '@/lib/booking-fee-lock';
import { feeOrdersToEmail } from '@/lib/booking-fee-top-up';

/**
 * Vendor Booking-Fee SURFACING — the DB-touching half (fetch + notification
 * sweep). Composes the pure predicates in lib/vendor-booking-fees.ts. READ-ONLY
 * w.r.t. the fee itself: it never opens a charge, mints an order, or mutates the
 * fee-charge tables (that path is a parallel lane). It only reads the vendor's
 * own fee orders and lazily materialises an in-app + email notification for the
 * ones that are still due.
 */

const FEE_ORDER_SELECT =
  'order_id,public_id,event_id,user_id,vendor_profile_id,service_key,description,requested_total_php,confirmed_total_php,status,reference_code,admin_notes,created_at,updated_at';

/**
 * The caller's OWN booking-fee orders, newest first. Uses the CALLER-scoped
 * client so RLS (orders_owner_read · user_id = auth.uid()) guarantees a vendor
 * can only ever read their OWN fee orders — never another vendor's — even though
 * the fee order carries the couple's event_id. Fail-soft on any error so a
 * surfacing read never crashes the vendor dashboard — but to
 * `FEE_ORDERS_UNREADABLE`, never `[]`: an empty list renders "No booking fees
 * yet." to a shop that may owe one (S41, reads-are-honest).
 */
export const FEE_ORDERS_UNREADABLE = 'unreadable' as const;
type FeeOrderRow = OrderRow & { vendor_profile_id: string | null };

/**
 * `shop` is the shop the reader stands in: a person who owns one shop and runs another reads each shop's bills in that shop,
 * never the two together. A bill from before orders named their shop stays in every list. `null` = every bill of this login.
 */
export async function fetchVendorFeeOrders(
  supabase: SupabaseClient,
  userId: string,
  shop: string | null,
): Promise<OrderRow[] | typeof FEE_ORDERS_UNREADABLE> {
  const [own, shops] = await Promise.all([
    supabase
      .from('orders')
      .select(FEE_ORDER_SELECT)
      .eq('user_id', userId)
      .like('service_key', VENDOR_BOOKING_FEE_SERVICE_KEY_LIKE)
      .order('created_at', { ascending: false }),
    myShopsFeeOrderIds(supabase),
  ]);
  // Also the fees of a shop they run without being billed for it (an unpaused Shop Manager): the database says which.
  // Where it does not know that question yet there are only their own; any other failure is not "no fees".
  const notYet = shops.error?.code === 'PGRST202' || shops.error?.code === '42883';
  if (own.error || (shops.error && !notYet)) {
    logQueryError('vendor-booking-fees: own fee orders', own.error ?? shops.error);
    return FEE_ORDERS_UNREADABLE;
  }
  const here = (rows: FeeOrderRow[]): OrderRow[] => (shop === null ? rows : rows.filter((o) => !o.vendor_profile_id || o.vendor_profile_id === shop));
  const mine = (own.data ?? []) as FeeOrderRow[];
  const seen = new Set(mine.map((o) => o.order_id));
  const others = shops.ids.filter((id) => !seen.has(id));
  if (others.length === 0) return here(mine);
  const rest = await readInChunks<FeeOrderRow>(others, (part) => supabase.from('orders').select(FEE_ORDER_SELECT).in('order_id', part));
  if (rest.error) {
    logQueryError('vendor-booking-fees: fees of the shops they run', rest.error);
    return FEE_ORDERS_UNREADABLE;
  }
  return here([...mine, ...rest.rows]).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

/**
 * THE OTHER SHOPS OF THIS PERSON THAT HAVE A FEE TO PAY, by name. The list shows one shop's bills, so somebody standing in
 * the wrong shop read "Nothing to pay yet" over a due day. Only shops they own or run as Shop Manager (the database says
 * which bills those are). `shops` = the shops of this login, as the account sheet lists them. A read that fails names none.
 */
export async function otherShopsWithAFee(
  supabase: SupabaseClient,
  userId: string,
  here: string | null,
  shops: ReadonlyArray<{ vendor_profile_id: string; business_name: string }>,
  admin: () => SupabaseClient = createAdminClient,
): Promise<Array<{ id: string; name: string }>> {
  const others = shops.filter((s) => s.vendor_profile_id !== here);
  if (others.length === 0) return [];
  const run = await myShopsFeeOrderIds(supabase);
  const bills = run.error ? null : await readInChunks<FeeOrderRow>(run.ids, (part) => supabase.from('orders').select(FEE_ORDER_SELECT).in('order_id', part));
  if (!bills || bills.error) {
    logQueryError('vendor-booking-fees: fees of the other shops', run.error ?? bills?.error);
    return [];
  }
  const due = bills.rows.filter((o) => isFeeOrderPayable(o.status) && others.some((s) => s.vendor_profile_id === o.vendor_profile_id));
  if (due.length === 0) return [];
  // Sent already, or on hold: not one to pay, as on the list itself.
  const sent = await readBillsSent(admin(), due, userId);
  const asks = new Set(due.filter((o) => asksToBePaid(sent.get(o.order_id)?.sent)).map((o) => o.vendor_profile_id));
  return others.filter((s) => asks.has(s.vendor_profile_id)).map((s) => ({ id: s.vendor_profile_id, name: s.business_name }));
}

/** Count of the caller's DUE (payable) fee orders — drives the doorway gate. */
export async function countDueVendorFeeOrders(
  supabase: SupabaseClient,
  userId: string,
  shop: string | null,
  /** The server's client: which of these bills are on hold is not a shop's to read. */
  admin: () => SupabaseClient = createAdminClient,
): Promise<number> {
  const orders = await fetchVendorFeeOrders(supabase, userId, shop);
  // Unreadable → 0 hides only the DOORWAY; the reason is already logged above,
  // and the booking-fees page itself says it could not load.
  if (orders === FEE_ORDERS_UNREADABLE) return 0;
  const due = orders.filter((o) => isFeeOrderPayable(o.status));
  // A bill on hold has nothing to pay now.
  const held = due.length > 0 ? await readBillsOnHold(admin(), due) : null;
  return due.filter((o) => !held?.has(o.order_id)).length;
}

/** Split the caller's fee orders into the three surfacing buckets. */
export function bucketFeeOrders(orders: OrderRow[]): {
  due: OrderRow[];
  settled: OrderRow[];
  closed: OrderRow[];
} {
  const due: OrderRow[] = [];
  const settled: OrderRow[] = [];
  const closed: OrderRow[] = [];
  for (const o of orders) {
    const bucket = classifyFeeOrderBucket(o.status);
    if (bucket === 'due') due.push(o);
    else if (bucket === 'settled') settled.push(o);
    else closed.push(o);
  }
  return { due, settled, closed };
}

/**
 * CRON-FREE lazy notification sweep — the house pattern (mirrors
 * runLoginGhostingCheck / sweepGuardNotifications): fired post-response via
 * after() from the vendor dashboard layout. Because we must NOT hook the
 * fee-charge create path (parallel lane), the notification is DERIVED from the
 * existence of an unpaid fee order rather than emitted at create time.
 *
 * IDEMPOTENT by construction: for each due fee order it checks whether a
 * notification already deep-links to that order's pay page (related_url) and
 * only emits for the ones that don't — so it can run on every render without
 * ever double-notifying. Uses the service-role client for the read/insert (the
 * notifications table is written service-side by emitNotification anyway).
 *
 * Flag-gated: a NO-OP unless NEXT_PUBLIC_BOOKING_FEE_ENABLED is on, so when the
 * fee system is dark nothing is surfaced. Fully fail-soft — a hiccup here never
 * affects the page that already rendered.
 *
 * Reuses the EXISTING notification pattern: emitNotification drops the in-app
 * row AND (because we pass the transactional `order_quoted` type, which is on
 * the email allowlist) sends the branded email — no new notification type, no
 * migration.
 */
export async function maybeSweepVendorBookingFeeNotifications(
  userId: string,
): Promise<void> {
  if (!isBookingFeeEnabled()) return;
  try {
    const admin = createAdminClient();

    // The vendor's own DUE fee orders (service-role read, but explicitly scoped
    // by user_id so it stays this vendor's rows only).
    const { data: orderRows, error: oErr } = await admin
      .from('orders')
      .select('order_id,event_id,requested_total_php,confirmed_total_php,status,service_key')
      .eq('user_id', userId)
      .like('service_key', VENDOR_BOOKING_FEE_SERVICE_KEY_LIKE)
      .in('status', ['submitted', 'awaiting_payment']);
    if (oErr) {
      logQueryError('vendor-booking-fees: notification sweep read', oErr);
      return;
    }
    if (!orderRows || orderRows.length === 0) return;

    const dueOrders = (orderRows as Array<{
      order_id: string;
      event_id: string | null;
      requested_total_php: number | null;
      confirmed_total_php: number | null;
      status: string;
      service_key: string | null;
    }>).filter((o) => isFeeOrderPayable(o.status as OrderRow['status']));
    if (dueOrders.length === 0) return;

    // 💸 RULE 5 (owner 2026-11-12, "no new emails"): a booking-fee TOP-UP is told by the shipped chat line and
    // Today's `booking_fee_overdue` blocker — never by this sweep, whose `order_quoted` type is on the EMAIL
    // allowlist. FAIL CLOSED (audit hold, 13 Nov): only an order whose charge was READ as an ordinary fee is emailed.
    // A refused read emails nobody (logged, the run skipped); an empty read emails nobody — never "no filter".
    const charges = await readFeeChargeKinds(admin, dueOrders);
    if (charges === null) return;
    const toTell = feeOrdersToEmail(
      dueOrders.map((o) => ({ ...o, chargeId: chargeIdFromBookingFeeLockServiceKey(o.service_key) })),
      charges,
    );
    if (toTell.length === 0) return;

    // Which of those already have a notification (idempotency key = the pay-page
    // related_url). One query for all candidate URLs.
    const payUrls = toTell.map((o) => vendorBookingFeePayPath(o.order_id));
    const { data: existing } = await admin
      .from('notifications')
      .select('related_url')
      .eq('user_id', userId)
      .in('related_url', payUrls);
    const alreadyNotified = new Set(
      ((existing ?? []) as Array<{ related_url: string | null }>)
        .map((r) => r.related_url)
        .filter((u): u is string => typeof u === 'string'),
    );

    // Resolve event display names in one batch for the copy.
    const eventIds = Array.from(
      new Set(toTell.map((o) => o.event_id).filter((id): id is string => !!id)),
    );
    const nameByEvent = new Map<string, string | null>();
    if (eventIds.length > 0) {
      const { data: events } = await admin
        .from('events')
        .select('event_id,display_name')
        .in('event_id', eventIds);
      for (const e of (events ?? []) as Array<{ event_id: string; display_name: string | null }>) {
        nameByEvent.set(e.event_id, e.display_name);
      }
    }

    for (const o of toTell) {
      const payUrl = vendorBookingFeePayPath(o.order_id);
      if (alreadyNotified.has(payUrl)) continue;
      const amountPhp = Number(o.confirmed_total_php ?? o.requested_total_php ?? 0);
      // 🔴 THIS USED TO ROUND. `bookingFeeNotificationCopy` formatted with
      // `maximumFractionDigits: 0`, so production notification 5b5882bc titled
      // a ₱837.50 bill "Booking fee due — ₱838" (measured 2026-09-20). A
      // supplier who pays the number they were shown pays the wrong number, and
      // the admin matching by amount then has a mismatch on money.
      const { title, body } = bookingFeeNoticeCopy({
        orderId: o.order_id,
        amountPhp,
        eventId: o.event_id ?? null,
        coupleName: o.event_id ? (nameByEvent.get(o.event_id) ?? null) : null,
        dueOn: null,
      });
      // order_quoted = the transactional "you have an order to pay" type: amber
      // (action-needed) tone + on the email allowlist. The recipient is the fee
      // order's OWNER (this vendor's user_id), so the deep-link + email reach the
      // right person. Custom title/body carry the fee-specific wording.
      await emitNotification({
        userId,
        type: 'order_quoted',
        title,
        body,
        relatedUrl: payUrl,
      });
    }
  } catch {
    // Fail-soft: the vendor still sees the fee in the Booking fees hub even if
    // the notification sweep hiccups.
  }
}

/**
 * The charge KIND of each of these fee orders (`booking_fee_charges.kind`; the order's `service_key` names its charge
 * via `chargeIdFromBookingFeeLockServiceKey`). A refused read returns NULL — never an empty list — and is logged, so
 * the sweep can tell "could not read" from "read, nothing ordinary" and email nobody on either.
 */
async function readFeeChargeKinds(
  admin: ReturnType<typeof createAdminClient>,
  orders: ReadonlyArray<{ service_key: string | null }>,
): Promise<Array<{ charge_id: string; kind: string | null }> | null> {
  const chargeIds = [
    ...new Set(orders.map((o) => chargeIdFromBookingFeeLockServiceKey(o.service_key)).filter((id): id is string => !!id)),
  ];
  if (chargeIds.length === 0) return [];
  // 🤝 A booking registered after the event is told once, at the yes, and never chased (owner 26 Dec 2026): not read here,
  // so not emailed. Nor is a bill whose booking ended: nothing is to pay on it.
  const { data, error } = await admin.from('booking_fee_charges').select('charge_id,kind').in('charge_id', chargeIds).is('work_credit_id', null).is('booking_ended_at', null);
  if (error) {
    logQueryError('vendor-booking-fees: charge kinds (sweep skipped, nobody emailed)', error);
    return null;
  }
  return (data ?? []) as Array<{ charge_id: string; kind: string | null }>;
}
