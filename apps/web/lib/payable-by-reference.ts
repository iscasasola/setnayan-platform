import { readBillsOnHold } from '@/lib/payment-so-far.server';
import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readOwnedEventName } from '@/lib/invited-event-reads.server';
import { purchaseIdFromVendorSubscriptionServiceKey } from './vendor-subscription-service-key';
import { planAwarePayableStatus, type PayableStatus, type PlanRead } from './payable-status';
import { isBasketOrderKey, readBasketLinesForPayer } from './onboarding-order-items';
import { isVatInclusiveServiceKey, orderGrossOwed } from './orders';
import { getEffectiveVatRatePct } from './platform-settings';
import { isBookingFeeOrder, payBackLink, payHomeHref } from './pay-back-link';
import { SHOP_GIFT_KEY_PREFIX } from './shop-gifts';
import { chargeIdFromBookingFeeLockServiceKey } from './booking-fee-lock';
import { paysThisBillForTheShop, paysThisFeeForTheShop } from './shop-fee-pay.server';
import { createAdminClient } from './supabase/admin';

export type { PayableStatus };

/**
 * lib/payable-by-reference.ts — resolve ONE reference code into the thing the
 * payer is about to pay for.
 *
 * # Why this exists
 *
 * Owner, 2026-08-21: *"we want a payment page that applies to all, with the
 * custom QR designated to the amount they want to pay."* Every purchase in the
 * product already mints an `orders` row carrying a reference code, an amount
 * and a description — so the shared page needs exactly one lookup, and every
 * buy button becomes a redirect to /pay/<reference>.
 *
 * # The read is SESSION-SCOPED on purpose
 *
 * A reference code is short, it is printed in emails, and it is the only thing
 * standing between a stranger and "who bought what, for how much". This runs on
 * the caller's own client so `orders_owner_read` decides: your own orders, and
 * orders on events you belong to. A reference that is not yours reads as
 * NOT FOUND — the same answer as a reference that does not exist, so the page
 * can never be used to test whether a code is real.
 */

export type Payable = {
  orderId: string;
  reference: string;
  /** What they are buying, in the buyer's own words. */
  title: string;
  /** Who/what it is for — the shop, or the celebration. Null when neither. */
  who: string | null;
  amountPhp: number;
  /** Small facts under the amount. Never money the payer has to add up. */
  rows: ReadonlyArray<{ label: string; value: string }>;
  /**
   * True when this order HAS lines (a sign-up basket) and they could not be
   * read. The page must then say so: an unreadable list drawn as no list tells
   * the payer their bill covers nothing (owner rule: a failure never renders
   * like emptiness).
   */
  rowsUnreadable: boolean;
  status: PayableStatus;
  /** True when this order is a shop's plan, which changes the "next" line. */
  isVendorPlan: boolean;
  /**
   * The event this order belongs to, or null for the eventless vendor / per-user
   * purchases. NOT decoration: an event-scoped order must pass the couple's
   * coordinator money-consent gate before anyone logs a payment against it.
   */
  eventId: string | null;
  /**
   * Who minted the order. A person paying their OWN order is not acting on a
   * couple's behalf, so the coordinator money-consent gate must not fire on
   * them — without this, a shop paying Setnayan on a couple-scoped order (a
   * Papic Challenge sponsorship, a booking fee) is refused in the couple's
   * words on a page where no couple is involved.
   */
  ownerUserId: string | null;
  /**
   * A booking fee, or a bill of the shop itself, that somebody else is billed for, of a shop the viewer runs
   * (`my_shops_fee_order_ids`, `my_shops_bill_order_ids`: the database's answer for the person signed in). They pay it for
   * the shop: the bill stays with whoever it is billed to. Absent = no.
   */
  paysForShop?: boolean;
  /**
   * A bill of the shop itself: its plan, seats, branches, tools and gifts, for no event. Its owner and a Shop Manager both
   * open it, so it is paid once between them, as a booking fee is. Absent = no.
   */
  isShopBill?: boolean;
  /** Where this buyer came from, so the page is not a dead end. */
  back: { label: string; href: string } | null;
  /** The payer's HOME — where the sent screen's countdown lands (owner 2026-11-17). */
  home: string;
  /**
   * True when a bank reference is REQUIRED, not merely useful — the booking-fee
   * lane (owner 2026-08-06), where a shop owes Setnayan money that an admin
   * reconciles against a bank message rather than guessing at it.
   */
  requiresReference: boolean;
  /**
   * A supplier's booking fee (`isBookingFeeOrder`) — Setnayan's cut of a
   * booking for a real-world service. The ONLY lane the App Store / Play Store
   * shell may pay; every other order is a digital SKU. See
   * `storeShellRefusesPayable` in lib/store-shell.ts.
   */
  isBookingFee: boolean;
  /**
   * 💝 A booking fee whose bill also carries the Setnayan gift (`booking_fee_charges.gift_centavos > 0`) — Papic
   * credits, a DIGITAL product. Owner 2026-11-04: in the iPhone app a gift is bought through Apple, never through the
   * booking-fee order, so the store shell refuses this bill (`storeShellRefusesPayable`). An unreadable charge answers
   * `true` — the app refuses rather than take web money for a digital gift; the web is unaffected.
   */
  carriesGift: boolean;
  /**
   * A booking fee on hold: its booking ended, and nothing is to pay until Setnayan answers. 'unread' = it could not be
   * checked, so nothing is asked for either. `status` stays the order's own: a Maya payment that was already open when the
   * booking ended still settles. Absent = no.
   */
  onHold?: boolean | 'unread';
  /**
   * 🎟 The code on this order (`orders.voucher_code_applied`) and what it took off, or null. Optional so a hand-built
   * Payable (tests) still compiles; the resolver always sets it. The pay page draws "Code … applied" from it and hides
   * the code box (one code per order).
   */
  code?: { code: string; offPhp: number } | null;
  /** An admin set this bill's price (`confirmed_total_php`) — a code can no longer change it. */
  quoted?: boolean;
};

type OrderRow = {
  order_id: string;
  user_id: string | null;
  reference_code: string;
  description: string | null;
  service_key: string | null;
  requested_total_php: number | string | null;
  confirmed_total_php: number | string | null;
  status: string;
  event_id: string | null;
  vendor_profile_id: string | null;
  voucher_discount_centavos: number | string | null;
  voucher_code_applied: string | null;
};

const SELECT =
  'order_id,user_id,reference_code,description,service_key,requested_total_php,confirmed_total_php,status,event_id,vendor_profile_id,voucher_discount_centavos,voucher_code_applied';

/** Best-effort VAT rate: an unreadable setting must not inflate a bill. */
async function effectiveVatRate(supabase: SupabaseClient): Promise<number> {
  try {
    return await getEffectiveVatRatePct(supabase);
  } catch {
    return 0;
  }
}

const peso = (n: number): string =>
  '₱' + n.toLocaleString('en-PH', { minimumFractionDigits: 2 });


const num = (v: number | string | null | undefined): number => {
  const n = typeof v === 'string' ? Number(v) : (v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/**
 * The plan row behind a `vendor_subscription__<id>` order. A refused read is reported as refused — never as "no row"
 * — because the page must then fail closed (`planAwarePayableStatus` → `unchecked`, no QR).
 */
async function readPlanStatus(serviceKey: string | null): Promise<PlanRead | null> {
  const purchaseId = purchaseIdFromVendorSubscriptionServiceKey(serviceKey);
  if (!purchaseId) return null;
  try {
    // The bill is proven the reader's. The plan's own row opens for the shop's owner alone, and a Shop Manager read "no
    // row", so a plan already on asked them for money again.
    const { data, error } = await createAdminClient()
      .from('vendor_subscriptions')
      .select('status')
      .eq('purchase_id', purchaseId)
      .maybeSingle();
    if (error) {
      console.error('[supabase-error] payable-by-reference: plan status', error);
      return { read: 'refused' };
    }
    const st = (data as { status?: unknown } | null)?.status;
    return { read: 'ok', status: typeof st === 'string' ? st : null };
  } catch (err) {
    console.error('[supabase-error] payable-by-reference: plan status threw', err);
    return { read: 'refused' };
  }
}

export async function fetchPayableByReference(
  supabase: SupabaseClient,
  reference: string,
  /**
   * Who is looking. Optional only so existing callers keep compiling; the
   * payment page passes it, and without it the way out falls back to the
   * order's own shape. See `lib/pay-back-link.ts` for why the VIEWER decides.
   */
  viewerUserId?: string | null,
): Promise<Payable | null> {
  const ref = reference.trim().toUpperCase();
  if (ref.length === 0 || ref.length > 64) return null;

  const { data, error } = await supabase
    .from('orders')
    .select(SELECT)
    .eq('reference_code', ref)
    .maybeSingle();
  // An RLS refusal and a genuine miss are the SAME value here (null), and both
  // must read as "not found" — see the header. An `error` is also not a reason
  // to guess: never invent a payable.
  if (error) {
    // Still "not found" to the visitor (see the header) — but a refusal is a
    // different fact from a miss, and only the log can tell them apart.
    console.error('[supabase-error] payable-by-reference: order by reference', error);
    return null;
  }
  if (!data) return null;

  const order = data as OrderRow;
  const isVendorPlan =
    purchaseIdFromVendorSubscriptionServiceKey(order.service_key) !== null;
  const isBookingFee = isBookingFeeOrder(order.service_key);
  // A plan confirmed or refused at /admin/subscriptions leaves this order open — the plan row decides
  // (`planAwarePayableStatus`). No row reads null and the order's own status stands.
  const planStatus = isVendorPlan ? await readPlanStatus(order.service_key) : null;
  // What a shop buys is keyed `vendor_…` (`lib/vendor-pays-setnayan.ts`); the database asks the same three things.
  const isShopBill = !order.event_id && Boolean(order.vendor_profile_id) && !isBookingFee && Boolean(order.service_key?.startsWith('vendor_'));
  const someoneElses = Boolean(viewerUserId) && order.user_id !== viewerUserId;

  // ── WHAT THEY ACTUALLY OWE ────────────────────────────────────────────────
  // 🔑 THE SAME FUNCTION THE SHORTFALL GUARD USES. `orderGrossOwed` is the
  // product's ONE authority on what an order is owed, and /admin/payments
  // refuses to promote an order to 'paid' when the money received falls short
  // of ITS answer. If this page computed the figure any other way, the QR and
  // that guard could disagree — and they would disagree silently, in a QR the
  // buyer cannot check.
  //
  // 🚨 THAT IS EXACTLY WHAT A SECOND COPY DID. A local helper here subtracted
  // `voucher_discount_centavos` unconditionally. But the two total columns are
  // netted DIFFERENTLY: `requested_total_php` is the PRE-voucher price, while
  // `confirmed_total_php` (set when an admin quotes the order) is already
  // voucher-adjusted. So the moment an order was quoted, the QR asked for the
  // discount twice — measured: requested ₱2,500, discount ₱500, confirmed
  // ₱2,000 → QR ₱1,500 against ₱2,000 owed. The couple pays what the QR says,
  // the guard refuses the promotion, and what they bought never switches on.
  // Deleting the copy is the fix; a patched copy could drift again tomorrow.
  const amount = orderGrossOwed({
    requestedTotalPhp: num(order.requested_total_php),
    confirmedTotalPhp:
      order.confirmed_total_php == null ? null : num(order.confirmed_total_php),
    voucherDiscountPhp: num(order.voucher_discount_centavos) / 100,
    vatInclusive: isVatInclusiveServiceKey(order.service_key),
    vatRatePct: await effectiveVatRate(supabase),
  });

  // ── WHO IT IS FOR, AND WHAT IS IN IT ──────────────────────────────────────
  // Both of these were declared and never filled on the first cut, so the page
  // could itemise nothing and name nobody. That is fine for a single-line
  // purchase and wrong for the two shapes that actually exist: a basket (the
  // onboarding bill is several things at once, and collapsed into one run-on
  // headline) and an event-scoped purchase paid by a supplier, where the payer
  // needs to know WHICH celebration their money is for.
  // Every read here is best-effort: a payment page must still render when the
  // decoration cannot be fetched.
  const [who, lines, carriesGift, paysForShop, onHold] = await Promise.all([
    fetchWho(supabase, order),
    fetchRows(supabase, order),
    isBookingFee ? bookingFeeCarriesGift(supabase, order.service_key) : Promise.resolve(false),
    !someoneElses ? Promise.resolve(false) : isBookingFee ? paysThisFeeForTheShop(supabase, order.order_id) : isShopBill ? paysThisBillForTheShop(supabase, order.order_id) : Promise.resolve(false),
    isBookingFee && planAwarePayableStatus(order.status, null) === 'awaiting_payment' ? billOnHold(order) : Promise.resolve(false),
  ]);

  const backInput = {
    orderId: order.order_id,
    isBookingFee,
    eventId: order.event_id ?? null,
    vendorProfileId: order.vendor_profile_id ?? null,
    ownerUserId: order.user_id ?? null,
    viewerUserId: viewerUserId ?? null,
    viewerPaysForShop: paysForShop,
    isShopGift: Boolean(order.service_key?.startsWith(SHOP_GIFT_KEY_PREFIX)),
  };

  return {
    orderId: order.order_id,
    reference: order.reference_code,
    title: order.description?.trim() || 'Your Setnayan order',
    who,
    amountPhp: amount,
    rows: lines.rows,
    rowsUnreadable: lines.unreadable,
    status: planAwarePayableStatus(order.status, planStatus),
    isVendorPlan,
    eventId: order.event_id ?? null,
    ownerUserId: order.user_id ?? null,
    paysForShop,
    isShopBill,
    back: payBackLink(backInput),
    home: payHomeHref(backInput),
    requiresReference: isBookingFee,
    isBookingFee,
    carriesGift,
    onHold,
    code: order.voucher_code_applied ? { code: order.voucher_code_applied, offPhp: num(order.voucher_discount_centavos) / 100 } : null,
    quoted: order.confirmed_total_php != null,
  };
}

/** The bill is proven the reader's; which fees wait for Setnayan is not a session's to read, so the server reads it. */
async function billOnHold(order: OrderRow): Promise<boolean | 'unread'> {
  try {
    const held = await readBillsOnHold(createAdminClient(), [order]);
    return held === null ? 'unread' : held.has(order.order_id);
  } catch (err) {
    console.error('[supabase-error] payable-by-reference: bill on hold threw', err);
    return 'unread';
  }
}

/** 💝 Does this booking-fee order's charge carry the Setnayan gift? Unreadable ⇒ `true` (see `Payable.carriesGift`). */
async function bookingFeeCarriesGift(supabase: SupabaseClient, serviceKey: string | null): Promise<boolean> {
  const chargeId = chargeIdFromBookingFeeLockServiceKey(serviceKey);
  if (!chargeId) return true;
  const { data, error } = await supabase
    .from('booking_fee_charges')
    .select('gift_centavos')
    .eq('charge_id', chargeId)
    .maybeSingle();
  if (error || !data) {
    if (error) console.error('[supabase-error] payable-by-reference: booking fee gift', error);
    return true;
  }
  return Number((data as { gift_centavos?: number | string | null }).gift_centavos ?? 0) > 0;
}

/**
 * ⛔ A PRIVATE `isBookingFeeOrder` USED TO LIVE HERE. It was correct, and it
 * was still a second copy: the notice path in `app/admin/payments/actions.ts`
 * needs the identical question, and this module is `server-only`, so that path
 * could not have imported it. The one spelling now lives beside the lane it
 * feeds — see `lib/pay-back-link.ts`. Two private copies of "is this a fee" is
 * exactly how the /pay page and the notification came to disagree about who
 * was paying.
 */

/** The celebration, or the shop — whichever this order belongs to. */
async function fetchWho(
  supabase: SupabaseClient,
  order: OrderRow,
): Promise<string | null> {
  try {
    if (order.event_id) {
      return await readOwnedEventName(order.event_id);
    }
    if (order.vendor_profile_id) {
      const { data } = await supabase
        .from('vendor_profiles')
        .select('business_name')
        .eq('vendor_profile_id', order.vendor_profile_id)
        .maybeSingle();
      const name = (data as { business_name?: string | null } | null)?.business_name?.trim();
      return name || null;
    }
  } catch {
    /* decoration only — never fail a payment page over a name */
  }
  return null;
}

/**
 * The line items, when this order is a basket.
 *
 * Only the onboarding bill has them; everything else is a single purchase whose
 * title already says what it is, and inventing a one-row "table" for it would be
 * noise. So an ordinary order asks NOTHING here — it used to send a read for
 * every /pay view, and every one of those reads was refused (below).
 *
 * 🔑 THROUGH THE RPC, NEVER THE TABLE. `onboarding_order_items` is shut to every
 * session role, and this page runs on the payer's own session (see the header).
 * Until 2026-10-13 this read the table directly: "permission denied" on every
 * view, the `[]` it fell back to drew a sign-up bill with no lines under its
 * total. `readBasketLinesForPayer` asks `public.order_basket_lines`, which
 * checks the caller and returns each line's catalog title in the same round
 * trip — so a basket costs the one read it always cost, and nothing more.
 *
 * ⚠ AN UNREADABLE LIST IS `unreadable: true`, NOT AN EMPTY ONE.
 */
async function fetchRows(
  supabase: SupabaseClient,
  order: OrderRow,
): Promise<{ rows: Array<{ label: string; value: string }>; unreadable: boolean }> {
  if (!isBasketOrderKey(order.service_key)) return { rows: [], unreadable: false };
  try {
    const read = await readBasketLinesForPayer(supabase, order.order_id);
    if (!read.ok) return { rows: [], unreadable: true };
    return {
      rows: read.lines.map((l) => ({
        // A raw service_code is our word, not theirs — fall back to it only when
        // the catalog cannot tell us the customer-facing name.
        label: (l.title || l.serviceCode) + (l.quantity > 1 ? ` × ${l.quantity}` : ''),
        value: peso(l.unitPricePhp * l.quantity),
      })),
      // A basket with NO lines is itself a fault (it was minted with its lines),
      // and saying nothing would draw it as a bill for nothing.
      unreadable: read.lines.length === 0,
    };
  } catch {
    return { rows: [], unreadable: true };
  }
}

/**
 * ⛔ `backFor(order)` USED TO LIVE HERE AND IS GONE ON PURPOSE. It asked the
 * order for an `event_id` first and read its presence as "the payer owns this
 * celebration", which sent a supplier paying their own Setnayan booking fee to
 * their customer's planning dashboard — a 404 with somebody else's celebration
 * in the URL (owner, 2026-09-20). The rule now lives in `lib/pay-back-link.ts`,
 * takes the VIEWER as well as the order, and is executed by
 * `the-way-out-follows-the-payer.test.ts`.
 */
