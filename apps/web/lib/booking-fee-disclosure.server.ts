import { manilaDayKey } from '@/lib/manila-clock';
import 'server-only';
import { quoteSetnayanGift } from '@/lib/setnayan-gift.server';
import { carryBeforeTheYes, carryCentavos } from '@/lib/booking-fee-carry';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { isBookingFeeEnabled } from '@/lib/booking-fee-gate';
import { getBookingFeeSchedule } from '@/lib/booking-fee-settings.server';
import {
  businessMayTakeFreeBooking,
  chargeIdFromBookingFeeLockServiceKey,
  isFreeBooking,
  readBusinessFreeStanding,
  readFreeHeldBack,
  type FreeHeldBack,
} from '@/lib/booking-fee-lock';
import { agreedTotalNow, type ChangeLineRow } from '@/lib/agreed-total-and-its-changes';
import {
  fetchVendorFeeOrders,
  FEE_ORDERS_UNREADABLE,
} from '@/lib/vendor-booking-fees.server';
import { isFeeOrderPayable } from '@/lib/vendor-booking-fees';
import { readBillsSent } from '@/lib/payment-so-far.server';
import {
  bookingFeeForecast,
  type BookingFeeStanding,
  type DueFeeBill,
  type WaivedFeeCharge,
  WAIVED_FEE_RECEIPT_STATUSES,
  waivedFeeReasonOf,
  withGiftOnTheBill,
} from '@/lib/booking-fee-disclosure';
import { bookingFeePhpFor, type BookingFeeSchedule } from '@/lib/booking-fee';
import { isBookingFeeFreeWindowActive } from '@/lib/booking-fee-free-window';
import { readLaunchOffer } from '@/lib/launch-offer.server';
import { launchOfferIsOpen } from '@/lib/launch-offer';
import { manilaTodayISO } from '@/lib/event-board';
import { logQueryError } from '@/lib/supabase/error-detect';
import { TOP_UP_CHARGE_KIND } from '@/lib/booking-fee-top-up';
import { readWaivedEventIds } from '@/lib/vendor-event-fee-access.server';

/**
 * The DB half of the booking-fee disclosure — resolves WHERE A SUPPLIER STANDS
 * and WHAT THEY OWE. Every sentence and every peso figure is composed by the
 * pure `lib/booking-fee-disclosure.ts`; this module only fetches the facts it
 * needs and never formats one itself.
 *
 * READ-ONLY with respect to the fee: it opens no charge, mints no order and
 * mutates no fee table. The charge path is `lib/booking-fee-lock.server.ts`.
 */

/** Sentinel for "the read failed" — never `[]`, which renders as "you owe nothing". */
export const FEE_BILLS_UNREADABLE = 'unreadable' as const;

/**
 * WHERE THIS SHOP STANDS on one booking, mirroring the arms of
 * `booking_fee_open_lock_charge` (verified against the LIVE function with
 * `pg_get_functiondef`, 2026-09-20 — not against the migration file).
 *
 * The ordinal is read the way the RPC assigns it:
 *   · a `booking_fee_ledger` row already exists for (vendor, event) → its
 *     `booking_ordinal` is FROZEN and is the answer;
 *   · otherwise the next booking's ordinal is this vendor's lock-ledger row
 *     count + 1, exactly the `count(*) … <= (created_at, ledger_id)` the RPC
 *     runs for a new row.
 *
 * ⚠ THE LEDGER, NOT `event_vendors`. `lib/vendor-addon-first5-free.ts` counts
 * bookings instead and documents why (the ledger was empty while the fee flag
 * was off). That reasoning is right for an ADD-ON price and wrong here: this
 * function must agree with the number the supplier is actually BILLED on, and
 * that number comes off the ledger.
 *
 * ⚠ A refused read returns `'unreadable'`, never `'free'`. Telling a supplier a
 * booking is free because a query failed is the exact shape of failure this
 * whole lane exists to remove.
 */
export async function resolveBookingFeeStanding(
  admin: SupabaseClient,
  args: { vendorProfileId: string | null | undefined; eventId: string | null | undefined },
): Promise<BookingFeeStanding> {
  if (!isBookingFeeEnabled()) return { kind: 'silent' };
  if (!args.vendorProfileId) return { kind: 'silent' };

  // ⚖ 23 NOV — A WAIVER NEEDS A "FOR YOU" EVENT (specs DECISION_LOG "Free booking fee only on 'For you' events, locked
  // once a supplier joins"): every free arm below except the import is said only when the event's creator is its celebrant — the same
  // `booking_fee_event_is_for_you` the charge asks. A refused read is `unreadable`, never "free". With no event (the
  // shop-level plan screen) there is no booking to judge, so the shop's general standing is said, as before.
  let forYou = true;
  // Attribution: 'import' (a client the shop brought) carries no fee when a verified shop brought them. The
  // SQL function IS the rule — re-implementing `inquiry_source` matching in TS
  // would be a second source of truth for who counts as Setnayan-sourced.
  if (args.eventId) {
    const [{ data: attribution, error: aErr }, forYouRead, importFreeRead, waived] = await Promise.all([
      admin.rpc('booking_fee_attribution_for', { p_vendor_profile_id: args.vendorProfileId, p_event_id: args.eventId }),
      admin.rpc('booking_fee_event_is_for_you', { p_event_id: args.eventId }),
      admin.rpc('booking_fee_import_is_free', { p_vendor_profile_id: args.vendorProfileId, p_event_id: args.eventId }),
      readWaivedEventIds(admin, [args.eventId]),
    ]);
    // 🎉 An event whose fee an admin waived (owner 13 Dec 2026) says so before anything else is weighed.
    if (waived.has(args.eventId)) return { kind: 'event_waived' };
    if (aErr) {
      logQueryError('booking-fee-disclosure: attribution', aErr);
      return { kind: 'unreadable' };
    }
    if (forYouRead.error || typeof forYouRead.data !== 'boolean') {
      if (forYouRead.error) logQueryError('booking-fee-disclosure: for you', forYouRead.error);
      return { kind: 'unreadable' };
    }
    forYou = forYouRead.data === true;
    if (attribution === 'import') {
      // ⚖ 9 + 24 Dec 2026: a client a verified shop brought books free WHOEVER the event is for. The charge asks the
      // same function (`booking_fee_import_is_free`), so the words and the bill cannot disagree. Refused ≠ free.
      if (importFreeRead.error || typeof importFreeRead.data !== 'boolean') {
        if (importFreeRead.error) logQueryError('booking-fee-disclosure: import is free', importFreeRead.error);
        return { kind: 'unreadable' };
      }
      if (importFreeRead.data) return { kind: 'not_sourced' };
    }
  }

  // The frozen ordinal for THIS booking, if the ledger already holds one.
  // ⚠ THE LEDGER IS ASKED FIRST, ALWAYS (owner, 2026-09-20: the position must
  // come from the real ordinal, not a count derived here). The count below is
  // reached ONLY when no ledger row exists yet — i.e. the booking has not been
  // agreed, so there is no real ordinal to read — and what it produces is
  // flagged as a projection, which the copy words differently.
  let ordinal: number | null = null;
  let ordinalIsFrozen = false;
  // ⚖ THE FROZEN ANSWER (owner 2026-10-23). A booking already given its place
  // keeps the free/billed answer it was frozen with — bookings 2…5 waived under
  // the earlier five-booking rule stay waived. Re-asking `isFreeBooking(ordinal)`
  // of them under the new limit of one would call them billable.
  let frozenFree = false;
  // 🛡 Why a booking inside the shop's own free place was billed (owner 2026-11-06).
  let freeHeldBack: FreeHeldBack | undefined;
  let launchNumber: number | null = null;
  let isLaunchBooking = false;
  if (args.eventId) {
    const { data: row, error } = await admin
      .from('booking_fee_ledger')
      .select('booking_ordinal, is_free_booking, launch_offer, launch_offer_number, free_booking_withheld_reason')
      .eq('vendor_profile_id', args.vendorProfileId)
      .eq('event_id', args.eventId)
      .maybeSingle();
    if (error) {
      logQueryError('booking-fee-disclosure: ledger row', error);
      return { kind: 'unreadable' };
    }
    const led = row as {
      booking_ordinal?: number | null;
      is_free_booking?: boolean | null;
      launch_offer?: boolean | null;
      launch_offer_number?: number | null;
      free_booking_withheld_reason?: string | null;
    } | null;
    const n = led?.booking_ordinal;
    if (typeof n === 'number' && Number.isFinite(n)) {
      ordinal = n;
      ordinalIsFrozen = true;
      frozenFree = led?.is_free_booking === true;
      freeHeldBack = readFreeHeldBack(led?.free_booking_withheld_reason) ?? undefined;
    }
    if (led?.launch_offer === true) {
      isLaunchBooking = true;
      launchNumber = typeof led.launch_offer_number === 'number' ? led.launch_offer_number : null;
    }
  }

  // ── THE LAUNCH OFFER sits ABOVE free-5 (owner 2026-10-12 #4), exactly as
  // `booking_fee_open_lock_charge` takes it: a booking that already took a
  // launch place says so; a booking with no frozen place says the offer is
  // open, when it is. A refused read is `unreadable` — never "free", never
  // "billable" — because either guess could be wrong about money.
  // ⚖ 20 NOV: an UNVERIFIED shop pays the flat rate on the whole booking — the same
  // `booking_fee_shop_verified_since` the charge (`booking_fee_centavos_for`) asks. A refused read is `unreadable`:
  // the two schedules price differently, and guessing one would quote a fee the bill may not match.
  const verifiedRead = await admin.rpc('booking_fee_shop_verified_since', {
    p_vendor_profile_id: args.vendorProfileId,
  });
  if (verifiedRead.error) {
    logQueryError('booking-fee-disclosure: shop verified since', verifiedRead.error);
    return { kind: 'unreadable' };
  }
  const unverified = verifiedRead.data == null;

  // ⚖ 23 NOV: a launch place already held is kept; a NEW one is offered only on a For-you event.
  if (isLaunchBooking || (ordinal === null && forYou)) {
    const offer = await readLaunchOffer(admin);
    if (!offer) return { kind: 'unreadable' };
    if (isLaunchBooking || launchOfferIsOpen(offer, Date.now())) {
      return {
        kind: 'launch_offer',
        schedule: await getBookingFeeSchedule(admin),
        cap: offer.cap ?? 0,
        papicCredits: offer.papicCredits,
        isFrozen: isLaunchBooking,
        number: launchNumber,
        ...(unverified ? { unverified: true } : {}),
      };
    }
  }

  // No frozen ordinal → this booking would take the NEXT one.
  if (ordinal === null) {
    // ⚖ SOURCED ONLY (owner 2026-10-12 #2) — the same predicate the RPC counts
    // with (migration 20271268252763): an import never uses up the free booking.
    const { count, error } = await admin
      .from('booking_fee_ledger')
      .select('ledger_id', { count: 'exact', head: true })
      .eq('vendor_profile_id', args.vendorProfileId)
      .eq('source', 'lock')
      .eq('attribution', 'sourced')
      // A launch booking spends no free booking (#4) — the RPC skips it too.
      .eq('launch_offer', false);
    if (error || typeof count !== 'number' || !Number.isFinite(count)) {
      if (error) logQueryError('booking-fee-disclosure: ledger count', error);
      return { kind: 'unreadable' };
    }
    ordinal = count + 1;
  }

  // ⚠ THE SCHEDULE IS READ FOR THE FREE ARM TOO. A waived booking must still
  // NAME the amount it would have cost (owner 2026-09-20), and without the live
  // schedule that figure cannot be computed — the copy would fall back to a
  // bare "Free", which is what the ruling forbids.
  const schedule = await getBookingFeeSchedule(admin);

  // THE FREE-5 WINS OVER A PROMOTION, and the order here mirrors the SQL arm in
  // `booking_fee_open_lock_charge` exactly: free-5 first, window second. A
  // booking that is already free must stay the shop's own courtesy — a window
  // must never quietly spend one of the five during a period when everything
  // was free anyway.
  if (ordinalIsFrozen ? frozenFree : forYou && isFreeBooking(ordinal)) {
    // 🛡 ONE FREE FIRST BOOKING PER BUSINESS (owner 2026-11-06). A projected
    // free place is promised only if the BUSINESS has not spent it under another
    // account — the same `booking_fee_business_free_standing` the charge asks.
    // A frozen place already carries its answer and is never re-asked.
    // 🔒 A refused read, or anything but the two known words, is `unreadable`:
    // never promise a free booking we could not check.
    if (ordinalIsFrozen) return { kind: 'free', ordinal, ordinalIsFrozen, schedule, ...(unverified ? { unverified: true } : {}) };
    const { data: biz, error: bizErr } = await admin.rpc('booking_fee_business_free_standing', {
      p_vendor_profile_id: args.vendorProfileId,
    });
    if (bizErr) {
      logQueryError('booking-fee-disclosure: business free standing', bizErr);
      return { kind: 'unreadable' };
    }
    if (businessMayTakeFreeBooking(biz)) return { kind: 'free', ordinal, ordinalIsFrozen, schedule, ...(unverified ? { unverified: true } : {}) };
    if (readBusinessFreeStanding(biz) !== 'used_by_business') return { kind: 'unreadable' };
    freeHeldBack = 'business_already_used';
  }

  /*
    ⚠ READ WITH THE ADMIN CLIENT, NOT THROUGH THE SQL FUNCTION. The rule that
    WAIVES a peso is `public.booking_fee_free_window_active()`, called inside the
    three SECURITY DEFINER functions that mint a charge. It is not itself
    SECURITY DEFINER, so calling it as anyone but the owner would be refused the
    `platform_settings` row by RLS and answer a confident FALSE. So the columns
    are read here — the client is already the admin one — and judged by the pure
    twin, whose agreement with the SQL is asserted by the db-test beside it.

    🔑 A FAILED READ IS NOT "NO WINDOW". It returns `unreadable`, which the copy
    renders as "we could not check" — telling a supplier a fee is payable when a
    promotion may be running is exactly the class of lie this module exists to
    stop.
  */
  const { data: win, error: winErr } = await admin
    .from('platform_settings')
    .select('booking_fee_free_from, booking_fee_free_until')
    .eq('id', 1)
    .maybeSingle();
  if (winErr) {
    logQueryError('booking-fee-disclosure: free window', winErr);
    return { kind: 'unreadable' };
  }
  const window = {
    from: (win as { booking_fee_free_from?: string | null } | null)?.booking_fee_free_from ?? null,
    until: (win as { booking_fee_free_until?: string | null } | null)?.booking_fee_free_until ?? null,
  };
  if (forYou && isBookingFeeFreeWindowActive(window, new Date())) {
    return { kind: 'promo_window', ordinal, ordinalIsFrozen, schedule, endsAt: window.until, freeHeldBack, ...(unverified ? { unverified: true } : {}) };
  }

  // 🏅 A FREE BOOKING FEE (badge reward, owner 2026-11-05) — it sits BELOW the free first booking and the promotion,
  // exactly as `booking_fee_open_lock_charge` takes it, so it is only ever said of a booking that would be billed.
  // 'this' = this booking's charge was paid by one; 'next' = the shop holds one waiting, so if this booking is agreed
  // before any other it reads ₱0. A refused read says nothing extra — the booking is still billable, and saying so
  // can only over-warn, never under-bill.
  // 🎁 SETNAYAN'S EVERY-NTH BOOKING FEE (owner 2026-11-20) sits ABOVE the ticket in the RPC: a booking whose charge
  // was the Nth says so, and the ticket is not claimed for it. It cannot be promised before the yes — the number is
  // taken at the lock — so only a charge that already holds it is named.
  const platformFree = args.eventId ? await readPlatformFreeNumber(admin, args.vendorProfileId, args.eventId) : null;
  const badgeRead = platformFree == null
    ? await readBadgeFeeStanding(admin, args.vendorProfileId, args.eventId ?? null)
    : null;
  // ⚖ 23 NOV: a waiting ticket is not spent on an event made for someone else, so it is not promised there.
  const badgeReward = badgeRead === 'next' && !forYou ? null : badgeRead;
  return {
    kind: 'billable',
    ordinal,
    ordinalIsFrozen,
    schedule,
    freeHeldBack,
    ...(badgeReward ? { badgeReward } : {}),
    ...(unverified ? { unverified: true } : {}),
    ...(platformFree != null ? { platformFree } : {}),
  };
}

/**
 * This booking's place in Setnayan's count of fee bookings when it was the free Nth one, else null. A refused read
 * says nothing extra (null): the booking then reads as billable, which can only over-warn, never under-bill.
 */
async function readPlatformFreeNumber(
  admin: SupabaseClient,
  vendorProfileId: string,
  eventId: string,
): Promise<number | null> {
  const { data, error } = await admin
    .from('booking_fee_charges')
    .select('platform_fee_number')
    .eq('vendor_profile_id', vendorProfileId)
    .eq('event_id', eventId)
    .eq('kind', 'primary')
    .eq('free_by_platform_count', true)
    .limit(1);
  if (error) {
    logQueryError('booking-fee-disclosure: every-Nth free charge', error);
    return null;
  }
  const n = Number((data?.[0] as { platform_fee_number?: number | string | null } | undefined)?.platform_fee_number);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Whether a free booking fee paid this booking ('this') or one is waiting for the shop's next booking ('next'). */
async function readBadgeFeeStanding(
  admin: SupabaseClient,
  vendorProfileId: string,
  eventId: string | null,
): Promise<'this' | 'next' | null> {
  if (eventId) {
    const { data, error } = await admin
      .from('booking_fee_charges')
      .select('charge_id')
      .eq('vendor_profile_id', vendorProfileId)
      .eq('event_id', eventId)
      .eq('kind', 'primary')
      .not('badge_reward_id', 'is', null)
      .limit(1);
    if (error) {
      logQueryError('booking-fee-disclosure: badge-paid charge', error);
      return null;
    }
    if ((data ?? []).length > 0) return 'this';
  }
  const { count, error } = await admin
    .from('shop_badge_rewards')
    .select('reward_id', { count: 'exact', head: true })
    .eq('vendor_profile_id', vendorProfileId)
    .eq('reward_kind', 'fee_waiver')
    .is('used_on_charge_id', null)
    .is('revoked_at', null);
  if (error) {
    logQueryError('booking-fee-disclosure: free booking fees', error);
    return null;
  }
  return (count ?? 0) > 0 ? 'next' : null;
}

/**
 * The agreed total NOW for one booking — the figure the RPC prices the fee on
 * (`total_cost_php` plus the `is_change_delta` lines, floored at zero).
 *
 * Returns null when the row or its change lines could not be read, and the
 * forecast then prints the schedule WITHOUT a peso figure rather than a figure
 * computed from half the inputs.
 */
export async function feeBaseTotalPhp(
  admin: SupabaseClient,
  eventVendorId: string,
): Promise<{ totalPhp: number | null; eventId: string | null; /** The booked price alone, 0 when there is none; null = unread. */ bookedPhp: number | null }> {
  const { data: row, error } = await admin
    .from('event_vendors')
    .select('vendor_id,total_cost_php,event_id')
    .eq('vendor_id', eventVendorId)
    .maybeSingle();
  if (error || !row) {
    if (error) logQueryError('booking-fee-disclosure: booking row', error);
    return { totalPhp: null, eventId: null, bookedPhp: null };
  }
  const r = row as { total_cost_php?: number | string | null; event_id?: string | null };
  const { data: lines, error: lErr } = await admin
    .from('event_vendor_line_items')
    .select('amount_php,is_change_delta')
    .eq('vendor_id', eventVendorId)
    .eq('is_change_delta', true);
  if (lErr) {
    logQueryError('booking-fee-disclosure: change lines', lErr);
    return { totalPhp: null, eventId: r.event_id ?? null, bookedPhp: null };
  }
  return {
    totalPhp: agreedTotalNow(r.total_cost_php ?? null, (lines ?? []) as ChangeLineRow[]),
    eventId: r.event_id ?? null,
    bookedPhp: Number(r.total_cost_php ?? 0),
  };
}

/**
 * THE ONE ENTRY POINT FOR "WHAT WILL THIS BOOKING COST ME?" — used by all three
 * Agree buttons (the Today feed card, the client page's answer panel and the
 * chat card), so the three cannot word or price it differently.
 *
 * Fails to a sentence, never to silence-by-accident: a throw anywhere resolves
 * to the `unreadable` disclosure, which says we could not check rather than
 * implying there is no fee.
 */
export async function forecastForBooking(
  admin: SupabaseClient,
  /** `given`: a booking that has no row yet (registered after the event) — its price and its event. */
  args: { vendorProfileId: string | null | undefined } & ({ eventVendorId: string } | { given: { totalPhp: number; eventId: string } }),
) {
  try {
    const { totalPhp, eventId } = 'given' in args ? args.given : await feeBaseTotalPhp(admin, args.eventVendorId);
    const standing = await resolveBookingFeeStanding(admin, {
      vendorProfileId: args.vendorProfileId,
      eventId,
    });
    const forecast = bookingFeeForecast(standing, totalPhp);
    /*
      💳 RW-43 (walk 13 Nov 2026): THE GIFT, BEFORE THE YES. A Setnayan gift on the accepted quote rides on the SAME bill
      (`collectBookingFeeAtLock`: fee + gift), and the supplier used to meet it only after pressing Agree. Priced by the
      very function the quote screen uses (`quoteSetnayanGift`, the accepted quote's own switch), and said only where a
      fee is actually billed — never on a free, promo or badge-reward booking, whose bill this sentence would misstate.
    */
    const total = Number(totalPhp);
    if (
      forecast &&
      standing.kind === 'billable' &&
      !standing.badgeReward &&
      standing.platformFree == null &&
      eventId &&
      args.vendorProfileId &&
      Number.isFinite(total) &&
      total > 0
    ) {
      const gift = await quoteSetnayanGift(admin, {
        eventId,
        vendorProfileId: args.vendorProfileId,
        amountCentavos: Math.round(total * 100),
        quoteSwitch: null,
      });
      if (gift && !gift.freeWithBadge && gift.chargeCentavos > 0) {
        return withGiftOnTheBill(
          forecast,
          Math.round(bookingFeePhpFor(total, standing.schedule, { verified: !standing.unverified }) * 100),
          gift.chargeCentavos,
        );
      }
    }
    // ♻ A FEE THAT CARRIED OVER (owner 2026-12-09, 6) comes off this one, exactly where the charge takes it: below the
    // every-Nth and the free ticket, on a fee that would really be billed.
    if (
      forecast &&
      standing.kind === 'billable' &&
      !standing.badgeReward &&
      standing.platformFree == null &&
      args.vendorProfileId &&
      Number.isFinite(total) &&
      total > 0
    ) {
      const line = carryBeforeTheYes({
        feeCentavos: Math.round(bookingFeePhpFor(total, standing.schedule, { verified: !standing.unverified }) * 100),
        waitingCentavos: (await readFeeCarryWaiting(admin, args.vendorProfileId)) ?? 0,
      });
      if (line) return { ...forecast, detail: `${line} ${forecast.detail}` };
    }
    return forecast;
  } catch {
    return bookingFeeForecast({ kind: 'unreadable' }, null);
  }
}

/**
 * What this shop has waiting from cancelled bookings, in centavos (`booking_fee_carry_available`, the figure the charge
 * itself takes from). `null` = the read was refused, never "nothing": the fees list says so, and the line before Agree
 * then simply quotes the whole fee, which can over-warn but never under-bill.
 */
export async function readFeeCarryWaiting(admin: SupabaseClient, vendorProfileId: string): Promise<number | null> {
  const { data, error } = await admin.rpc('booking_fee_carry_available', { p_vendor_profile_id: vendorProfileId });
  if (error) {
    logQueryError('booking-fee-disclosure: carried-over fees', error);
    return null;
  }
  return carryCentavos(data);
}

/**
 * The same forecast for several bookings at once, keyed by `event_vendors.vendor_id`
 * — the Today feed can carry more than one booking ask.
 */
export async function forecastsForBookings(
  admin: SupabaseClient,
  args: { vendorProfileId: string | null | undefined; eventVendorIds: readonly string[] },
): Promise<Record<string, ReturnType<typeof bookingFeeForecast>>> {
  const ids = Array.from(new Set(args.eventVendorIds.filter(Boolean)));
  const out: Record<string, ReturnType<typeof bookingFeeForecast>> = {};
  if (ids.length === 0) return out;
  const results = await Promise.all(
    ids.map((id) =>
      forecastForBooking(admin, { vendorProfileId: args.vendorProfileId, eventVendorId: id }),
    ),
  );
  ids.forEach((id, i) => {
    out[id] = results[i] ?? null;
  });
  return out;
}

/**
 * EVERY WAIVED BOOKING FEE THIS SHOP HAS HAD — the free-5 charges, with the
 * amount each WOULD have cost and the position the RPC stamped.
 *
 * 🔴 THESE HAD NO SUPPLIER SURFACE AT ALL. A waived charge mints no `orders`
 * row, and every fee surface read orders — so a shop's free bookings appeared
 * nowhere, and "free" was something the supplier had to infer from silence.
 *
 * ⚠ THE ORDINAL COMES OFF THE LEDGER, by join, never by counting rows here.
 * ⚠ `computed_fee_centavos` is the recorded "would have been" (prod's waived
 *   charge carries 50850 against `amount_charged_centavos` 0); a row whose
 *   column is missing or non-finite carries `computedPhp: null`, and the copy
 *   then prints no number rather than ₱0.
 *
 * Service-role read, explicitly scoped to this shop's `vendor_profile_id` —
 * `booking_fee_charges` is not readable from a supplier session. The caller has
 * already proven the profile is theirs (`fetchOwnVendorProfile`).
 */
/**
 * ONE select string for every waived-charge read. The `!inner` join is what
 * makes `booking_ordinal` come off `booking_fee_ledger` rather than from a
 * count computed on this side (owner, 2026-09-20).
 */
const WAIVED_CHARGE_SELECT =
  'charge_id,status,event_id,computed_fee_centavos,created_at,platform_fee_number,free_by_platform_count,carried_in_centavos,ledger:booking_fee_ledger!inner(booking_ordinal,launch_offer_number)';

/** Every waiver a supplier is shown and sent a receipt for — one list. */
const WAIVED_STATUSES = [...WAIVED_FEE_RECEIPT_STATUSES];

/**
 * The PostgREST filter for "a waived charge": a status on the list, OR Setnayan's every-Nth booking fee (owner
 * 2026-11-20), which is a ₱0 `paid` charge flagged `free_by_platform_count` (the badge reward's settled shape), OR a
 * fee an earlier carried-over fee paid in full (owner 2026-12-09, 6). None of them has a bill, so this list is their only place.
 */
const WAIVED_FILTER = `status.in.(${WAIVED_STATUSES.join(',')}),free_by_platform_count.eq.true,and(status.eq.paid,amount_charged_centavos.eq.0,carried_in_centavos.gt.0)`;

type WaivedChargeRow = {
  charge_id: string;
  status?: string | null;
  event_id: string | null;
  computed_fee_centavos: number | string | null;
  created_at: string | null;
  platform_fee_number?: number | string | null;
  free_by_platform_count?: boolean | null;
  carried_in_centavos?: number | string | null;
  ledger:
    | { booking_ordinal: number | null; launch_offer_number?: number | null }
    | Array<{ booking_ordinal: number | null; launch_offer_number?: number | null }>
    | null;
};

/**
 * Row → `WaivedFeeCharge`. Shared by the list read (the fee hub) and the single
 * read (the receipt), so the notification a supplier is emailed carries the
 * SAME amount and the SAME ordinal the hub will show them.
 */
function toWaivedFeeCharge(
  r: WaivedChargeRow,
  coupleName: string | null,
  launchCredits: number | null = null,
): WaivedFeeCharge {
  // PostgREST returns an embedded to-one as an object, but as an ARRAY when it
  // cannot prove the relationship is to-one. Both shapes are handled so the
  // ordinal does not silently vanish into `undefined`.
  const led = Array.isArray(r.ledger) ? r.ledger[0] : r.ledger;
  const ord = led?.booking_ordinal;
  const centavos = Number(r.computed_fee_centavos);
  return {
    chargeId: r.charge_id,
    reason: waivedFeeReasonOf(r.status, r.free_by_platform_count === true, carryCentavos(r.carried_in_centavos) > 0),
    eventId: r.event_id ?? null,
    coupleName,
    // ⚠ A NON-FINITE COLUMN IS NULL, NEVER 0. The copy then prints no number.
    computedPhp: Number.isFinite(centavos) ? centavos / 100 : null,
    ordinal: typeof ord === 'number' && Number.isFinite(ord) ? ord : null,
    waivedOn: r.created_at ? manilaDayKey(r.created_at) : null,
    launchNumber:
      typeof led?.launch_offer_number === 'number' && Number.isFinite(led.launch_offer_number)
        ? led.launch_offer_number
        : null,
    launchCredits,
    platformNumber: Number.isFinite(Number(r.platform_fee_number)) && r.platform_fee_number != null
      ? Number(r.platform_fee_number)
      : null,
  };
}

/**
 * The launch-offer Papic credits each charge's grant row carries, by charge.
 * Read from the GRANT, never from the setting — the receipt says what was
 * actually granted. A refused read leaves the map empty: the receipt then
 * names no credits rather than a figure nobody measured.
 */
async function readLaunchCredits(
  admin: SupabaseClient,
  chargeIds: readonly string[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (chargeIds.length === 0) return out;
  const { data, error } = await admin
    .from('vendor_papic_portfolio_credit_grants')
    .select('booking_fee_charge_id, credits')
    .eq('source', 'launch_offer')
    .in('booking_fee_charge_id', [...chargeIds]);
  if (error) {
    logQueryError('booking-fee-disclosure: launch credits', error);
    return out;
  }
  for (const g of (data ?? []) as Array<{ booking_fee_charge_id: string | null; credits: number | null }>) {
    if (g.booking_fee_charge_id && typeof g.credits === 'number') out.set(g.booking_fee_charge_id, g.credits);
  }
  return out;
}

export async function fetchWaivedFeeCharges(
  admin: SupabaseClient,
  vendorProfileId: string | null | undefined,
): Promise<WaivedFeeCharge[] | typeof FEE_BILLS_UNREADABLE> {
  if (!isBookingFeeEnabled()) return [];
  if (!vendorProfileId) return [];
  const { data, error } = await admin
    .from('booking_fee_charges')
    .select(WAIVED_CHARGE_SELECT)
    .eq('vendor_profile_id', vendorProfileId)
    .or(WAIVED_FILTER)
    .order('created_at', { ascending: false });
  if (error) {
    logQueryError('booking-fee-disclosure: waived charges', error);
    return FEE_BILLS_UNREADABLE;
  }
  const rows = (data ?? []) as WaivedChargeRow[];
  if (rows.length === 0) return [];

  const eventIds = Array.from(
    new Set(rows.map((r) => r.event_id).filter((id): id is string => !!id)),
  );
  const nameByEvent = new Map<string, string | null>();
  if (eventIds.length > 0) {
    const { data: events, error: eErr } = await admin
      .from('events')
      .select('event_id,display_name')
      .in('event_id', eventIds);
    if (eErr) logQueryError('booking-fee-disclosure: waived event names', eErr);
    for (const e of (events ?? []) as Array<{ event_id: string; display_name: string | null }>) {
      nameByEvent.set(e.event_id, e.display_name);
    }
  }

  const launchIds = rows.filter((r) => r.status === 'waived_launch').map((r) => r.charge_id);
  const credits = await readLaunchCredits(admin, launchIds);
  return rows.map((r) =>
    toWaivedFeeCharge(
      r,
      r.event_id ? (nameByEvent.get(r.event_id) ?? null) : null,
      credits.get(r.charge_id) ?? null,
    ),
  );
}

/**
 * ONE waived charge, by id — what the RECEIPT is composed from at the moment
 * the charge is opened waived (`collectBookingFeeAtLock`, the 'free' arm).
 *
 * 🔑 IT READS WHAT THE HUB READS. The same select, the same ledger join, the
 * same mapper — so the emailed receipt and the "Waived — your first 5" row
 * cannot disagree about the amount or the position. The RPC does return a
 * `booking_ordinal` in its response, and using THAT would have been a second
 * source for one fact; the ledger is the one the supplier's screen quotes.
 *
 * ⚠ NULL HAS TWO CAUSES AND THE CALLER IS TOLD WHICH. A refused read is logged
 * and returns `FEE_BILLS_UNREADABLE`; a charge that genuinely is not a waived
 * one returns `null`. Both mean "send no receipt", but only one is a fault —
 * and a receipt built from a failed read would print a number nobody measured.
 */
export async function fetchWaivedFeeCharge(
  admin: SupabaseClient,
  chargeId: string,
): Promise<WaivedFeeCharge | null | typeof FEE_BILLS_UNREADABLE> {
  const { data, error } = await admin
    .from('booking_fee_charges')
    .select(WAIVED_CHARGE_SELECT)
    .eq('charge_id', chargeId)
    .or(WAIVED_FILTER)
    .maybeSingle();
  if (error) {
    logQueryError('booking-fee-disclosure: waived charge', error, { chargeId });
    return FEE_BILLS_UNREADABLE;
  }
  const row = data as WaivedChargeRow | null;
  if (!row) return null;

  let coupleName: string | null = null;
  if (row.event_id) {
    const { data: ev, error: eErr } = await admin
      .from('events')
      .select('display_name')
      .eq('event_id', row.event_id)
      .maybeSingle();
    // A refused name read costs the receipt the couple's NAME, not the receipt.
    // Logged rather than swallowed (FEE-HONEST) — the copy already handles a
    // null name by dropping the "for <couple>" clause.
    if (eErr) logQueryError('booking-fee-disclosure: waived charge event name', eErr);
    coupleName = (ev as { display_name?: string | null } | null)?.display_name ?? null;
  }
  const credits =
    row.status === 'waived_launch' ? await readLaunchCredits(admin, [row.charge_id]) : new Map();
  return toWaivedFeeCharge(row, coupleName, credits.get(row.charge_id) ?? null);
}

/**
 * The live owner-set schedule for the JOIN disclosure — three outcomes, kept
 * distinct on purpose:
 *   · `'off'`  — the fee system is dark. There is nothing to disclose; say
 *                nothing. (Not the same as a failed read.)
 *   · schedule — the owner's live numbers.
 *   · `null`   — the read FAILED. The disclosure then still runs and says so,
 *                because "we could not load the rate" is a true sentence and
 *                silence would imply there is no fee.
 */
export async function readBookingFeeJoinSchedule(): Promise<
  BookingFeeSchedule | 'off' | null
> {
  if (!isBookingFeeEnabled()) return 'off';
  try {
    return await getBookingFeeSchedule(createAdminClient());
  } catch {
    return null;
  }
}

/**
 * EVERY UNPAID BOOKING-FEE BILL THIS SHOP HOLDS, enriched with the due date and
 * the couple's name so a row can say WHO it is for and WHEN it is due.
 *
 * The orders themselves come from `fetchVendorFeeOrders`, which uses the
 * CALLER-scoped client — RLS (`user_id = auth.uid()`) is what makes "only your
 * own fees" true rather than a filter anyone could forget. The two enrichment
 * reads use the service-role client because `booking_fee_charges` and `events`
 * are not readable by a supplier session, and both are explicitly narrowed to
 * the ids the caller's own orders named.
 *
 * ⚠ UNREADABLE IS NOT EMPTY. A refused read returns the sentinel so the mounts
 * render nothing rather than an implicit "you owe nothing" — and a missing
 * ENRICHMENT (no charge row, no event name) degrades the ROW, never the list:
 * a bill with an unknown due date still says the supplier owes the money.
 */
export async function fetchDueFeeBills(
  supabase: SupabaseClient,
  userId: string,
  /** The shop the reader stands in; its bills only (`fetchVendorFeeOrders`). */
  shop: string,
): Promise<DueFeeBill[] | typeof FEE_BILLS_UNREADABLE> {
  if (!isBookingFeeEnabled()) return [];
  const orders = await fetchVendorFeeOrders(supabase, userId, shop);
  if (orders === FEE_ORDERS_UNREADABLE) return FEE_BILLS_UNREADABLE;

  const due = orders.filter((o) => isFeeOrderPayable(o.status));
  if (due.length === 0) return [];

  const admin = createAdminClient();

  const chargeIds = due
    .map((o) => chargeIdFromBookingFeeLockServiceKey(o.service_key))
    .filter((id): id is string => !!id);
  const dueByCharge = new Map<string, string | null>();
  const introducedByCharge = new Map<string, string | null>();
  const topUpCharges = new Set<string>();
  const afterEventCharges = new Set<string>();
  if (chargeIds.length > 0) {
    const { data, error } = await admin
      .from('booking_fee_charges')
      .select('charge_id,expires_at,vendor_profile_id,event_id,kind,work_credit_id,event_vendor_id')
      .in('charge_id', chargeIds);
    if (error) logQueryError('booking-fee-disclosure: charge expiry', error);
    const charges = (data ?? []) as Array<{
      charge_id: string;
      expires_at: string | null;
      vendor_profile_id: string | null;
      event_id: string | null;
      kind?: string | null;
      work_credit_id?: string | null;
      event_vendor_id?: string | null;
    }>;
    for (const c of charges) {
      dueByCharge.set(c.charge_id, c.expires_at ? manilaDayKey(c.expires_at) : null);
      // 💸 A TOP-UP (owner 2026-11-12): the fee grew with a booked quote — due on the event day, held before it.
      if (c.kind === TOP_UP_CHARGE_KIND) topUpCharges.add(c.charge_id);
      // 🤝 Registered after the event and not listed yet: its date is the last day to pay.
      if (c.work_credit_id && !c.event_vendor_id) afterEventCharges.add(c.charge_id);
    }
    // WHY A BOOKING THE COUPLE TYPED IN IS BILLABLE (owner 2026-10-12, answer
    // 11): the day Setnayan first showed them this shop. One small read per due
    // bill (a supplier holds a handful); a failure leaves the line off — the
    // bill itself still stands.
    await Promise.all(
      charges.map(async (c) => {
        if (!c.vendor_profile_id || !c.event_id) return;
        const { data: on, error: onErr } = await admin.rpc('booking_fee_introduced_on', {
          p_vendor_profile_id: c.vendor_profile_id,
          p_event_id: c.event_id,
        });
        if (onErr) {
          logQueryError('booking-fee-disclosure: introduced on', onErr);
          return;
        }
        if (typeof on === 'string') introducedByCharge.set(c.charge_id, on.slice(0, 10));
      }),
    );
  }

  const sent = await readBillsSent(admin, due, userId);

  const eventIds = Array.from(
    new Set(due.map((o) => o.event_id).filter((id): id is string => !!id)),
  );
  const nameByEvent = new Map<string, string | null>();
  if (eventIds.length > 0) {
    const { data, error } = await admin
      .from('events')
      .select('event_id,display_name')
      .in('event_id', eventIds);
    if (error) logQueryError('booking-fee-disclosure: event names', error);
    for (const e of (data ?? []) as Array<{ event_id: string; display_name: string | null }>) {
      nameByEvent.set(e.event_id, e.display_name);
    }
  }

  const bills = due.map((o): DueFeeBill => {
    const chargeId = chargeIdFromBookingFeeLockServiceKey(o.service_key);
    return {
      orderId: o.order_id,
      amountPhp: Number(o.confirmed_total_php ?? o.requested_total_php ?? 0),
      eventId: o.event_id ?? null,
      coupleName: o.event_id ? (nameByEvent.get(o.event_id) ?? null) : null,
      dueOn: chargeId ? (dueByCharge.get(chargeId) ?? null) : null,
      introducedOn: chargeId ? (introducedByCharge.get(chargeId) ?? null) : null,
      topUp: chargeId ? topUpCharges.has(chargeId) : false,
      afterEvent: chargeId ? afterEventCharges.has(chargeId) : false,
      referenceCode: o.reference_code ?? null,
      ...sent.get(o.order_id),
    };
  });
  // 🤝 Past its last day it is closed and nothing is owed, whether or not the closing has run yet (`work_credit_tidy`).
  return bills.filter((b) => !(b.afterEvent && b.dueOn && b.dueOn < manilaTodayISO()));
}
