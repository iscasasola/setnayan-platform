'use server';

import { agree } from '@/lib/client-words';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient, createMoneyWriterClient } from '@/lib/supabase/admin';
import { openTheCoordinatorsSeatForBooking } from '@/lib/coordinator-grant';
import { isMarketplaceVendorBookable } from '@/lib/vendor-verification';
import { CLOSED_DAY_COUPLE_MESSAGE, closedDayRefusal } from '@/lib/closed-day.server';
import { couplesWordsForBookingRefusal } from '@/lib/closed-day';
import { bookingWindowRefusal } from '@/lib/booking-window.server';
import { areBookingsOpen } from '@/lib/bookings-open.server';
import { PAX_UNREAD, PAX_UNREAD_WORDS, resolveLivePax } from '@/lib/pax';
import { packageCreditEnabled } from '@/lib/package-credit-flag';
import { isLockHandshakeEnabled } from '@/lib/lock-handshake-flag';
import { emitNotification } from '@/lib/notification-emit';
import {
  priceCustomizedPackage,
  unresolvedRequiredChoices,
} from '@/lib/package-credit-adapter';
import {
  AGREED_PACKAGE_ITEM_SELECT,
  AGREED_PACKAGE_SELECT,
  bookedPackage,
  buildAgreedPackage,
  liveMatchesBooking,
  readAgreedPackage,
} from '@/lib/package-agreed-copy';
import { recordRemovalAsChange } from '@/lib/package-removal-money';
import { packageLineTakenOutNotice } from '@/lib/change-order-notice';
import { chargeableExtraHours, chargeableOptionIds } from '@/lib/package-choice-tree';
import {
  buildPricingSnapshot,
  readPricingSnapshot,
  repriceAfterRemoval,
} from '@/lib/package-pricing-snapshot';
import {
  isRemovableItem,
  keptItems,
  resolveVendorCategory,
  PACKAGE_ITEM_OPTION_SELECT,
  VENDOR_PACKAGE_SELECT,
  VENDOR_PACKAGE_ITEM_SELECT,
  type VendorPackageRow,
  type PackageCustomizations,
  type PackageCustomizationsInput,
  type PackageCustomizationsStored,
  type VendorPackageItemOptionRow,
  type VendorPackageItemRow,
  type VendorPackageWithItems,
} from '@/lib/vendor-packages';
import { refuseLimitedHelper } from '@/lib/host-gate';
import { whyBookingNotTakenBack } from '@/lib/booking-cancel-refusal';
import { tellShopBookingCancelled } from '@/lib/booking-cancelled-notice.server';
import { releaseSchedulePools } from '@/lib/schedule-pools';
import { retireQuoteOfCancelledBooking } from '@/lib/cancelled-quote.server';
import { demoBookingRefusal } from '@/lib/demo-scope';
import { workedOurEventFirst } from '@/lib/work-credits.server';
import { routes } from '@/lib/routes';

/**
 * Vendor package server actions (owner directive 2026-05-22) — cascade-
 * lock + release + per-item remove. Sits next to the package detail
 * page at /dashboard/[eventId]/vendors/packages/[bookingId].
 *
 * Cascade-lock walks the package items, maps each canonical_service to a
 * vendor_category enum value via PACKAGE_CANONICAL_TO_VENDOR_CATEGORY,
 * and inserts an event_vendors row per kept item — each carrying the
 * same event_vendor_package_id back-link. Planning-cards on event home
 * render a "from package" badge using that back-link.
 *
 * Lock is one-shot: the booking transitions considering → locked. After
 * lock, the only mutations are (a) remove an individual item from the
 * package (releases its event_vendors row + refunds replacement value
 * into the consumable pool), or (b) release the whole package (transitions
 * locked → released + reverts every linked event_vendors row to
 * 'considering').
 */

/**
 * Reduce whatever arrived in `extra_hours` to a record of whole non-negative
 * numbers, before any of it reaches the pricer.
 *
 * `chargeableExtraHours` clamps against each line's own `max_extra_hours` and
 * the credit engine refuses anything outside those bounds — but both of those
 * reason about NUMBERS, and a server action is handed JSON. A string, a NaN, an
 * inherited key or a nested object has to stop here, because the alternative is
 * a multiplier on money arriving from a browser.
 *
 * Drops rather than throws: a malformed hour request is not worth failing a
 * booking over, and dropping means the couple is charged for zero extra hours
 * rather than for a guess.
 */
function sanitiseHourRequest(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof key !== 'string' || key.length === 0) continue;
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
      continue;
    }
    out[key] = value;
  }
  return out;
}

export type LockPackageResult =
  | { status: 'ok'; bookingId: string }
  // PR-H · the press ASKED. The booking exists as a request, nobody has agreed,
  // and the screen must say so rather than congratulate. Distinct from 'ok' so a
  // caller physically cannot render the booked copy on an ask by forgetting a
  // branch — the shape it needs is simply not there.
  | { status: 'lock_requested'; bookingId: string; vendorName: string }
  | { status: 'not_signed_in' }
  | { status: 'forbidden' }
  | { status: 'package_not_found' }
  | { status: 'package_inactive' }
  | { status: 'already_locked'; bookingId: string }
  // Booking requires a VERIFIED vendor (owner 2026-07-24) — a package cascade
  // inserts contracted event_vendors rows for pkg.vendor_profile_id, so it's
  // gated the same as finalizeVendor. The DB trigger is the hard guard.
  | { status: 'vendor_not_verified'; vendorName: string }
  /** 🚪 Bookings are closed on Setnayan (owner 2026-11-02, `lib/bookings-open.ts`, door 1). */
  | { status: 'bookings_closed' }
  // A REQUIRED choice line was left unpicked. Owner rule: the couple must
  // choose, and the engine refuses to apply the default on their behalf. The
  // modal blocks the button, so this is the stale-client backstop.
  | { status: 'choice_required'; itemIds: ReadonlyArray<string> }
  | { status: 'error'; message: string };

/**
 * Lock a vendor's package onto an event. Cascade-creates one
 * event_vendors row per kept package item, each tagged with
 * event_vendor_package_id pointing at the new booking row.
 *
 * `customizations` carries the host's choices from the customization
 * modal. Defaults: all items included, no consumable allocations.
 */
export async function lockPackage(
  eventId: string,
  packageId: string,
  customizations: PackageCustomizationsInput,
): Promise<LockPackageResult> {
  await refuseLimitedHelper(eventId, 'vendors');
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'not_signed_in' };

  // 1. Verify host can write to this event. The RLS policy on
  //    event_vendor_packages enforces the same check at the DB layer,
  //    but checking up-front lets us return a clean 'forbidden' result
  //    instead of a Postgres permission error.
  const { data: membership } = await supabase
    .from('event_members')
    .select('event_id')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .eq('member_type', 'couple')
    .maybeSingle();
  if (!membership) return { status: 'forbidden' };

  // 2. Load the package + its items. Active-only.
  const { data: pkgRow, error: pkgErr } = await supabase
    .from('vendor_packages')
    .select(AGREED_PACKAGE_SELECT)
    .eq('package_id', packageId)
    .maybeSingle();
  if (pkgErr) return { status: 'error', message: pkgErr.message };
  if (!pkgRow) return { status: 'package_not_found' };
  if (!pkgRow.is_active) return { status: 'package_inactive' };

  const { data: itemsRows, error: itemsErr } = await supabase
    .from('vendor_package_items')
    .select(
      // `is_required` is load-bearing: `isRemovableItem` refuses to price a
      // removal without it, so omitting it here silently let a host drop a
      // line the vendor marked mandatory.
      AGREED_PACKAGE_ITEM_SELECT,
    )
    .eq('package_id', packageId)
    .order('display_order', { ascending: true });
  if (itemsErr) return { status: 'error', message: itemsErr.message };

  // CHOICE options. Read here, from the DB, on purpose: the browser sends only
  // option IDs, and every peso attached to one is resolved server-side. A price
  // that arrived from the client must never be what the host is charged.
  const itemIds = (itemsRows ?? []).map((i) => i.item_id);
  const { data: optionRows, error: optionsErr } = itemIds.length
    ? await supabase
        .from('vendor_package_item_options')
        .select(PACKAGE_ITEM_OPTION_SELECT)
        .in('item_id', itemIds)
        .eq('is_available', true)
        .order('display_order', { ascending: true })
    : { data: [] as VendorPackageItemOptionRow[], error: null };
  if (optionsErr) return { status: 'error', message: optionsErr.message };

  const optionsByItem = new Map<string, VendorPackageItemOptionRow[]>();
  for (const row of (optionRows ?? []) as VendorPackageItemOptionRow[]) {
    const list = optionsByItem.get(row.item_id) ?? [];
    list.push(row);
    optionsByItem.set(row.item_id, list);
  }

  const pkg: VendorPackageWithItems = {
    ...pkgRow,
    items: (itemsRows ?? []).map((row) => ({
      ...(row as VendorPackageItemRow),
      options: optionsByItem.get(row.item_id) ?? [],
    })),
  };

  // 3. Idempotency guard — if this event already has an active locked
  //    booking for this package, return the existing booking ID instead
  //    of double-locking.
  const { data: existing } = await supabase
    .from('event_vendor_packages')
    .select('booking_id')
    .eq('event_id', eventId)
    .eq('package_id', packageId)
    .eq('status', 'locked')
    .maybeSingle();
  if (existing) return { status: 'already_locked', bookingId: existing.booking_id };

  // 4. Compute the cascade math.
  const removedIds = customizations.removed_item_ids ?? [];
  const kept = keptItems(pkg, removedIds);

  // Keep only option ids that really belong to a KEPT choice line on THIS
  // package. Anything else — another package's option, a retired one, an id for
  // a line the host just dropped — is discarded rather than rejected, matching
  // how `computeCustomization` already treats a bogus removal: a stale or
  // hostile client can neither crash the lock nor profit from it.
  //
  // 💰 THE SHARED BOUNDARY. This narrowing used to be spelled out here, and the
  // couple-side configurator would have had to re-spell it to show a matching
  // total — two copies of the rule that decides what the couple is charged. It
  // now lives in ONE exported function that both the live total and this commit
  // call, so a display total cannot drift from the committed total by anyone
  // editing one copy. See ./lib/package-choice-tree.
  const requestedOptionIds = customizations.chosen_option_ids ?? [];
  const chosenOptionIds = chargeableOptionIds(pkg, removedIds, requestedOptionIds);

  // The HOUR axis, narrowed by the same rule and the same tree: only a VISIBLE
  // line the vendor actually priced by the hour may carry any, and the number is
  // clamped to that line's own `max_extra_hours`. The browser sends a QUANTITY;
  // `extra_hour_centavos` is re-read from the item row below, so no peso figure
  // on this path ever came from a client.
  const requestedExtraHours = sanitiseHourRequest(customizations.extra_hours);
  const extraHours = chargeableExtraHours(
    pkg,
    removedIds,
    requestedOptionIds,
    requestedExtraHours,
  );

  // ── The CREDIT engine ────────────────────────────────────────────────────
  //
  // With the flag ON, ./package-credit becomes the single authority for every
  // number on this booking. It is a strict superset of the shipped math: with
  // policy 'expiring' and no upgrades it reproduces `computeCustomization` to
  // the centavo (the DB default is 'expiring', and nothing can write anything
  // else), so flipping the flag on a plain package is a no-op by construction.
  //
  // It FAILS CLOSED. The removal list is narrowed first — see `allowedRemovals`
  // for why that specific forgiveness is preserved and why it can only ever
  // hand out LESS credit — and anything the engine still refuses is a real
  // problem, so we surface it instead of quietly falling back to a number. A
  // silent fallback here would be the worst of both: the couple is charged by
  // one model while being shown another.
  //
  // ⚠ NO LONGER FLAG-GATED. This check sat inside `if (packageCreditEnabled())`,
  // which meant the owner's own rule — a required choice line must be PICKED,
  // never defaulted — was unenforced on the branch production actually runs.
  // `priceCustomizedPackage` now applies the whole refusal layer on BOTH
  // branches (the flag chooses the pricing model, never the safety floor), so
  // an unpicked required line refuses either way; running the check here first
  // is what turns that refusal into the product question it actually is instead
  // of a generic "could not be computed".
  const unresolved = unresolvedRequiredChoices(pkg, removedIds, chosenOptionIds);
  if (unresolved.length > 0) {
    return {
      status: 'choice_required',
      itemIds: unresolved,
    };
  }

  // ── Credit spent on the vendor's OTHER services ──────────────────────────
  //
  // Owner-locked 2026-07-26: "credits can be consumables to other services, but
  // not deductables… can be used on other services of the vendors as well."
  //
  // Two hard rules, both enforced here rather than trusted:
  //   1. SAME VENDOR ONLY. The catalogue query is scoped to this package's
  //      vendor_profile_id, so credit can never be spent against a different
  //      vendor's service — that would be Setnayan moving money between two
  //      businesses, which this model explicitly does not do (vendors settle
  //      off-platform).
  //   2. THE PRICE COMES FROM THE DB. The client sends service ids and
  //      quantities only. `credit_price_centavos` is the vendor's COMMITTED
  //      price; NULL means not purchasable with credit, and the engine then
  //      refuses the addition (`unknown_addition`) rather than pricing it at 0.
  const requestedAdditions = (customizations.credit_additions ?? []).filter(
    (a) => typeof a?.service_id === 'string' && Number.isFinite(a?.quantity),
  );
  let creditAdditions: Array<{ addition_id: string; quantity: number }> = [];
  let creditCatalogue: Array<{ addition_id: string; unit_price_centavos: number }> = [];
  if (requestedAdditions.length > 0) {
    const { data: sellable, error: catErr } = await supabase
      .from('vendor_services')
      .select('vendor_service_id, credit_price_centavos')
      .eq('vendor_profile_id', pkg.vendor_profile_id) // rule 1
      .in('vendor_service_id', requestedAdditions.map((a) => a.service_id))
      .not('credit_price_centavos', 'is', null);
    if (catErr) return { status: 'error', message: catErr.message };

    creditCatalogue = (sellable ?? []).map((r) => ({
      addition_id: r.vendor_service_id as string,
      unit_price_centavos: Number(r.credit_price_centavos),
    }));
    const priced = new Set(creditCatalogue.map((c) => c.addition_id));
    // Keep only what we actually resolved a committed price for. An unpriced
    // id is dropped here AND would be refused by the engine — belt and braces,
    // because the failure mode is spending credit at a price nobody set.
    creditAdditions = requestedAdditions
      .filter((a) => priced.has(a.service_id))
      .map((a) => ({ addition_id: a.service_id, quantity: Math.trunc(a.quantity) }));
  }

  // Head count for per-head option upgrades ("+₱150/head"). SERVER-resolved —
  // it multiplies money, so it must never come from the client. Null (no
  // headcount yet) reads as 0 and each option's own `min_pax` floors it, so a
  // per-head upgrade prices at its minimum rather than at nothing.
  // ⚖ OWNER ADD 35: an unread guest count prices NOTHING — the package is not priced and nothing is saved.
  const livePaxRead = await resolveLivePax(supabase, eventId);
  if (livePaxRead === PAX_UNREAD) return { status: 'error', message: PAX_UNREAD_WORDS };
  const livePax = livePaxRead ?? 0;

  // ONE pricer, shared with removeItemFromPackage — see priceCustomizedPackage
  // for why computing this in two places was a live money bug.
  const creditTotals = priceCustomizedPackage({
    pkg,
    removedItemIds: removedIds,
    chosenOptionIds,
    creditEnabled: packageCreditEnabled(),
    paxCount: livePax,
    additions: creditAdditions,
    catalogue: creditCatalogue,
    extraHours,
  });
  if (!creditTotals) {
    return {
      status: 'error',
      message: 'Package pricing could not be computed.',
    };
  }

  const bookingTotalCentavos = creditTotals.bookingTotalCentavos;

  // 🧊 FREEZE THE PRICE. Everything that decided this total gets written down —
  // every charged option's delta at THIS pax, every hour's rate and cap, and
  // which pricing model produced it. `removeItemFromPackage` re-prices from
  // this record and never from live vendor rows, so nothing the vendor edits
  // afterwards (a rate, a cap, retiring an option, narrowing a pick range) and
  // no flag flip can move an agreed number. See ./lib/package-pricing-snapshot.
  const pricingSnapshot = buildPricingSnapshot({
    pkg,
    chosenOptionIds,
    extraHours,
    paxCount: livePax,
    creditEnabled: packageCreditEnabled(),
  });

  // THE CONTENTS ARE KEPT TOO, in the same insert as the booking: no copy, no booking.
  const agreedPackage = buildAgreedPackage(pkg);
  if (!agreedPackage) {
    console.error('[lockPackage] the package could not be copied to the booking', { package_id: packageId });
    return { status: 'error', message: 'We couldn’t keep a copy of this package, so nothing was booked. Try again.' };
  }

  // Persist the SANITISED set, not the raw client object — otherwise a bogus id
  // survives in customizations_json and reads as truth to every later consumer.
  const persistedCustomizations: PackageCustomizationsStored = {
    ...customizations,
    ...(chosenOptionIds.length > 0
      ? { chosen_option_ids: chosenOptionIds }
      : { chosen_option_ids: undefined }),
    // Same rule again, for the hour steppers: persist the NARROWED, clamped set,
    // never the browser's. Storing a request the pricer declined would leave
    // `customizations_json` disagreeing with `total_locked_centavos` — and this
    // record is what tells the vendor what to deliver.
    ...(Object.keys(extraHours).length > 0
      ? { extra_hours: extraHours }
      : { extra_hours: undefined }),
    // 🧊 THE FREEZE. Every number that decided this total, written down: each
    // charged option's delta at THIS pax, each hour's rate AND cap, and which
    // pricing model produced them. `removeItemFromPackage` re-prices from this
    // and never from live vendor rows, so a later rate edit, cap change, option
    // retirement or flag flip cannot move an agreed price.
    pricing_snapshot: pricingSnapshot,
    // After the spread on purpose: a copy sent by the browser is never the one kept.
    agreed_package: agreedPackage,
    // Same rule as the option ids, and for the same reason: spreading
    // `customizations` carries the BROWSER's `credit_additions` verbatim, so an
    // id we refused to price (another vendor's service, or one with no
    // committed credit price) would still be written into the record and read
    // as truth by everyone downstream — including whoever tells the vendor what
    // to deliver. Persist only what actually resolved.
    //
    // The unit price is FROZEN here, not just referenced: `credit_price_centavos`
    // is a live vendor-editable number, so a later edit would otherwise rewrite
    // history and make this record disagree with the credit that was spent.
    // Same reasoning as `orders.pax_snapshot`.
    ...(creditAdditions.length > 0
      ? {
          credit_additions: creditAdditions.map((a) => {
            const priced = creditCatalogue.find((c) => c.addition_id === a.addition_id);
            return {
              service_id: a.addition_id,
              quantity: a.quantity,
              unit_price_centavos: priced?.unit_price_centavos ?? 0,
            };
          }),
        }
      : { credit_additions: undefined }),
  };
  if (persistedCustomizations.chosen_option_ids === undefined) {
    delete persistedCustomizations.chosen_option_ids;
  }
  if (persistedCustomizations.credit_additions === undefined) {
    delete persistedCustomizations.credit_additions;
  }
  if (persistedCustomizations.extra_hours === undefined) {
    delete persistedCustomizations.extra_hours;
  }

  // 5. Fetch vendor info for the cascaded event_vendors row metadata.
  //    business_name carries onto event_vendors.vendor_name so the
  //    planning-card row reads cleanly even before the marketplace_logo
  //    join enriches it.
  const { data: vendorRow } = await supabase
    .from('vendor_profiles')
    .select('vendor_profile_id, business_name')
    .eq('vendor_profile_id', pkg.vendor_profile_id)
    .maybeSingle();
  if (!vendorRow) {
    return { status: 'error', message: 'Supplier profile missing for package' };
  }
  // 🔒 A shop's contact_email / contact_phone are not readable by a browser
  // session (20271221366210) — naming them on `supabase` would refuse the WHOLE
  // select and every package lock would fail as "profile missing". They are
  // copied onto the booking row for the platform's own coordinator broadcasts
  // (lib/coordinator-broadcasts.ts), so read them on the service role, scoped by
  // the package this session just proved it can read.
  const { data: vendorContact, error: vendorContactErr } = await createAdminClient()
    .from('vendor_profiles')
    .select('contact_email, contact_phone')
    .eq('vendor_profile_id', pkg.vendor_profile_id)
    .maybeSingle();
  if (vendorContactErr) {
    // eslint-disable-next-line no-console
    console.error('[lockPackage] shop contact read failed', { code: vendorContactErr.code });
  }
  const vendor = {
    ...vendorRow,
    contact_email: (vendorContact?.contact_email as string | null | undefined) ?? null,
    contact_phone: (vendorContact?.contact_phone as string | null | undefined) ?? null,
  };

  // 5b. Booking requires a VERIFIED vendor (owner 2026-07-24). The cascade below
  //     inserts contracted event_vendors rows for this vendor — gate it the same
  //     as finalizeVendor. Admin read: verification_state isn't public-readable
  //     for a non-verified profile. The DB trigger is the hard backstop.
  // 🚪 DOOR 1 · BOOKINGS CLOSED (owner 2026-11-02). The trigger is the backstop.
  if (!(await areBookingsOpen())) return { status: 'bookings_closed' };
  if (!(await isMarketplaceVendorBookable(createAdminClient(), pkg.vendor_profile_id))) {
    return {
      status: 'vendor_not_verified',
      vendorName: vendor.business_name || pkg.package_name || 'this supplier',
    };
  }
  // 🧪 A real event never books a demo shop's package; a demo event books only demo shops (owner 2026-11-06,
  // lib/demo-scope.ts). Before the booking row, so nothing is half-written. Trigger backstop on event_vendors.
  {
    const demoRefusal = await demoBookingRefusal(createAdminClient(), { eventId, vendorProfileId: pkg.vendor_profile_id });
    if (demoRefusal) return { status: 'error', message: demoRefusal };
    // 🤝 After the last day: "They worked our event" first.
    const after = await workedOurEventFirst(createAdminClient(), eventId, pkg.vendor_profile_id);
    if (after) return { status: 'error', message: after };
  }
  // 🔒 A day the shop closed takes no ask (`lib/closed-day.server.ts`) — the date sheet shows it "Not bookable". A
  // package names no single card, so the day must be closed for the shop as a whole. Day-precise only; fails open.
  {
    const { data: dayRow } = await supabase
      .from('events')
      .select('event_date, event_date_precision')
      .eq('event_id', eventId)
      .maybeSingle();
    const d = dayRow as { event_date?: string | null; event_date_precision?: string | null } | null;
    // 📅 The shop's At least · At most — the same helper every booking door asks (`lib/booking-window.server.ts`).
    if (d?.event_date_precision === 'day') {
      const windowWords = await bookingWindowRefusal({ vendorProfileId: pkg.vendor_profile_id, day: d.event_date });
      if (windowWords) return { status: 'error', message: windowWords };
    }
    if (
      d?.event_date_precision === 'day' &&
      (await closedDayRefusal({ vendorProfileId: pkg.vendor_profile_id, serviceId: null, day: d.event_date })) === 'closed'
    ) {
      return { status: 'error', message: CLOSED_DAY_COUPLE_MESSAGE };
    }
  }

  // ── IS THIS PRESS AN ASK, OR A BOOKING? ─────────────────────────────────
  // PR-H slice B. Slice A converted the ONE lock path (`finalizeVendor`); this
  // is a SECOND way a booking is created and it went on booking outright, so a
  // couple locking a PACKAGE was told the supplier was theirs while a couple
  // locking the same supplier's single service was told they had been asked.
  // Same product, two answers, decided by which button they happened to press.
  //
  // A package always points at a marketplace profile (`pkg.vendor_profile_id`
  // is NOT NULL by construction), so unlike `finalizeVendor` there is no
  // off-platform branch to preserve here — every package lock has a counterparty
  // who can answer.
  const handshakeAsk = isLockHandshakeEnabled();

  // 6. Insert the booking row first. Under the handshake it stays 'considering'
  //    — the value the column ALREADY defaults to before a lock, so no CHECK
  //    changes and no new word enters the vocabulary — and is promoted to
  //    'locked' inside `vendor_agree_to_lock`, in the same statement that books
  //    the rows. `locked_at` stays NULL for the same reason: it is the receipt
  //    for an event that has not happened.
  //    primary_event_vendor_id is filled in after the cascade inserts.
  //    Written with the SERVER's access, not the couple's session: the total, the
  //    freeze and the copy are what both sides agreed. The couple's place on this
  //    event was proven in step 1.
  const { data: bookingRow, error: bookingErr } = await createMoneyWriterClient()
    .from('event_vendor_packages')
    .insert({
      event_id: eventId,
      package_id: packageId,
      status: handshakeAsk ? 'considering' : 'locked',
      customizations_json: persistedCustomizations,
      // Credit left in the pool after upgrades. Flag OFF: the shipped
      // consumable figure, unchanged. Flag ON: the engine's remaining credit,
      // which is the same number for a package with no upgrades.
      remaining_consumable_centavos: creditTotals.remainingConsumableCentavos,
      // Includes any picked upgrades — this is the number the couple agreed to,
      // and §6.4 makes it the package booking-fee base.
      total_locked_centavos: bookingTotalCentavos,
      locked_at: handshakeAsk ? null : new Date().toISOString(),
    })
    .select('booking_id')
    .single();
  if (bookingErr || !bookingRow) {
    return { status: 'error', message: bookingErr?.message ?? 'Booking insert failed' };
  }
  const bookingId = bookingRow.booking_id;

  // 7. Cascade event_vendors INSERTs — one per kept item. Each carries
  //    event_vendor_package_id pointing at the booking row, plus the
  //    marketplace_vendor_id link so the compatibility-check + finalized-
  //    card-photo flows (PR #341 + PR B 2026-05-22) work out-of-the-box.
  if (kept.length > 0) {
    // ── ONE ANCHOR, N COVERED (Vendor_Package_Credit_BUILD_SPEC_2026-07-26 § 0)
    //
    // A package used to cascade N equal rows, all carrying the same
    // marketplace_vendor_id — which the partial unique index
    // `event_vendors_unique_marketplace_pick_per_event` has forbidden since
    // 2026-06-25, so ANY package with 2+ lines failed to lock outright.
    //
    // Now exactly ONE row is the anchor: it carries the gross total, the
    // booking fee, and the free-tier slot. Every other kept line is a COVERED
    // row carrying NO money (a DB CHECK enforces that), exempt from the
    // marketplace-pick and hard-single uniqueness rules.
    //
    // The anchor ABSORBS the item matching the package's primary service, so
    // that item gets no covered row of its own. If none matches, the anchor
    // carries package_item_id = NULL and no line is skipped.
    const anchorCategory = resolveVendorCategory(pkg.primary_canonical_service);
    const anchorItem =
      kept.find((i) => resolveVendorCategory(i.canonical_service) === anchorCategory) ?? null;

    const baseRow = {
      event_id: eventId,
      vendor_name: vendor.business_name || pkg.package_name,
      contact_email: vendor.contact_email ?? null,
      contact_phone: vendor.contact_phone ?? null,
      // ⚠ UNDER THE HANDSHAKE EVERY ROW STAYS 'considering'. Only the ANCHOR
      // gets the request marker below — the pending index's own predicate says
      // so (`package_role IS DISTINCT FROM 'covered'`), and a covered row is not
      // a separate question anyone could answer. When the supplier agrees, the
      // agree RPC promotes the anchor AND its covered siblings AND the booking
      // row together.
      status: (handshakeAsk ? 'considering' : 'contracted') as
        | 'considering'
        | 'contracted',
      marketplace_vendor_id: pkg.vendor_profile_id,
      event_vendor_package_id: bookingId,
    };

    const eventVendorRows = [
      {
        ...baseRow,
        category: anchorCategory,
        package_role: 'anchor' as const,
        // The ask lives on the anchor and nowhere else.
        ...(handshakeAsk
          ? {
              lock_request_state: 'pending',
              lock_requested_at: new Date().toISOString(),
              lock_requested_by_user_id: user.id,
            }
          : {}),
        // THE money row: the whole agreed total, upgrades included. This is the
        // §6.4 booking-fee base — one number the couple accepted, not a line.
        total_cost_php: bookingTotalCentavos > 0 ? bookingTotalCentavos / 100 : null,
        package_item_id: anchorItem?.item_id ?? null,
        notes: `Package: ${pkg.package_name}`,
      },
      ...kept
        .filter((item) => item.item_id !== anchorItem?.item_id)
        .map((item) => ({
          ...baseRow,
          category: resolveVendorCategory(item.canonical_service),
          package_role: 'covered' as const,
          // NEVER money. The anchor holds it; `event_vendors_covered_rows_carry_no_money`
          // makes a peso here impossible rather than merely discouraged.
          total_cost_php: null,
          package_item_id: item.item_id,
          notes: `From package: ${pkg.package_name} — ${item.service_description}`,
        })),
    ];

    const { data: insertedRows, error: cascadeErr } = await supabase
      .from('event_vendors')
      .insert(eventVendorRows)
      .select('vendor_id, category, package_role');
    if (cascadeErr) {
      // Best-effort rollback: delete the booking we just created so the
      // host doesn't end up with an orphaned package row pointing at no
      // event_vendors. The cascade FK doesn't help here (event_vendors
      // failed to insert, so there's nothing to cascade-delete from).
      await supabase
        .from('event_vendor_packages')
        .delete()
        .eq('booking_id', bookingId);
      return { status: 'error', message: couplesWordsForBookingRefusal(cascadeErr.message) };
    }

    // The ANCHOR is the primary, by construction — it is the row carrying the
    // agreed total. This used to be a heuristic (venue category, else the
    // package's primary service, else whichever row came back first), which
    // could land on a covered row that carries no money at all.
    const anchorRow = insertedRows?.find((r) => r.package_role === 'anchor');
    // 🚪 A coordinator's package, booked outright, opens their seat (the one shared door; one shop, so the anchor row
    // answers for the package; a no-op while the rows only ASK).
    await openTheCoordinatorsSeatForBooking(createAdminClient(), { eventVendorId: anchorRow?.vendor_id, actorUserId: user.id });
    if (anchorRow) {
      await supabase
        .from('event_vendor_packages')
        .update({ primary_event_vendor_id: anchorRow.vendor_id })
        .eq('booking_id', bookingId);

      // ── § 6.4 — NO BOOKING FEE HERE ANY MORE ─────────────────────────────
      //
      // This used to collect the fee on the anchor at lock time. The owner's
      // 2026-07-27 handshake ruling (the fifth on this trigger, reaffirmed
      // 2026-08-03) makes a couple's lock a REQUEST: the fee is billed when the
      // VENDOR ACCEPTS THE PAYMENT, in `vendorAcknowledgeDeposit`, which is now
      // the one and only caller of `collectBookingFeeAtLock`.
      //
      // The anchor still matters, and the reason survives the move: the anchor
      // carries `total_cost_php` = the whole number the couple accepted, while
      // a covered cascade row carries ₱0. Billing a covered row would price the
      // largest single LINE, burn one of the vendor's five free bookings and
      // freeze a ledger ordinal that is only ever computed once. That resolution
      // now lives in `resolveFeeAnchorRowId`, applied at the acknowledge site.
      //
      // Enforced, not merely described: `lib/booking-fee-single-trigger.test.ts`
      // fails if a second non-test call site reappears here or anywhere else.
    }
  }

  // 8. Revalidate every surface that reads event_vendors or the package
  //    booking. Event home + vendor tracker + the package detail page
  //    all need to refresh.
  revalidatePath(`/dashboard/${eventId}`);
  revalidatePath(`/dashboard/${eventId}/vendors`);
  revalidatePath(`/dashboard/${eventId}/vendors/packages/${bookingId}`);

  if (handshakeAsk) {
    // Tell the supplier they have been ASKED. Fail-soft, exactly as the single-
    // service path: the request is already recorded, and an unsent notification
    // must not roll it back — the 24-hour nudge and the 48-hour fuse are the net.
    try {
      const adminClient = createAdminClient();
      const [{ data: vProfile }, { data: evtRow }] = await Promise.all([
        adminClient
          .from('vendor_profiles')
          .select('user_id')
          .eq('vendor_profile_id', pkg.vendor_profile_id)
          .maybeSingle(),
        adminClient.from('events').select('display_name').eq('event_id', eventId).maybeSingle(),
      ]);
      const vendorUserId = (vProfile as { user_id: string | null } | null)?.user_id ?? null;
      if (vendorUserId) {
        const who = (evtRow as { display_name: string } | null)?.display_name ?? 'A couple';
        await emitNotification({
          userId: vendorUserId,
          type: 'lock_request_received',
          title: `${who} ${agree(who, 'wants', 'want')} to book your ${pkg.package_name}`,
          body: `${who} ${agree(who, 'has', 'have')} asked you to take their booking. You have 48 hours to agree or decline — if nobody answers, the request closes and they will look elsewhere.`,
          relatedUrl: routes.vendorDashboard.index(),
          eventId,
        });
      }
    } catch (e) {
      console.error(
        `[lockPackage] lock_request_received notify failed for booking_id=${bookingId} event_id=${eventId}:`,
        e,
      );
    }
    return {
      status: 'lock_requested',
      bookingId,
      vendorName: vendor.business_name || pkg.package_name || 'this supplier',
    };
  }

  return { status: 'ok', bookingId };
}

/* ──────────────────────────────────────────────────────────────────────── */
/* releasePackage                                                           */
/* ──────────────────────────────────────────────────────────────────────── */

export type ReleasePackageResult =
  | { status: 'ok' }
  | { status: 'not_signed_in' }
  | { status: 'forbidden' }
  | { status: 'booking_not_found' }
  | { status: 'already_released' }
  | { status: 'error'; message: string };

const NOT_RELEASED = 'We couldn’t release this package, so nothing was changed. Reload the page and try again.';

/**
 * Release a locked package. Reverts every cascade-created event_vendors
 * row back to 'considering' status (preserves the row so the host can
 * see what was there + manually delete if desired). The booking
 * transitions locked → released and gets a released_at timestamp.
 *
 * Reverting rather than deleting keeps the host's history intact + lets
 * them re-lock without losing context. Per-row deletion remains
 * available via the existing deleteVendor action.
 *
 * A paid booking ends through the same steps, package or not: the shared question refuses it here in words, and the
 * page shows them with the way on. Answers come back as `{ status: 'error', message }`: a thrown one loses its words.
 */
export async function releasePackage(formData: FormData): Promise<{ status: 'ok' } | { status: 'error'; message: string }> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const bookingId = formData.get('booking_id');
  if (typeof eventId !== 'string' || typeof bookingId !== 'string') return { status: 'error', message: NOT_RELEASED };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const refresh = () => {
    revalidatePath(`/dashboard/${eventId}`);
    revalidatePath(`/dashboard/${eventId}/vendors`);
    revalidatePath(`/dashboard/${eventId}/vendors/packages/${bookingId}`);
  };

  const { data: booking, error: bookingReadErr } = await supabase
    .from('event_vendor_packages')
    .select('booking_id, status, package_id, customizations_json')
    .eq('booking_id', bookingId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (bookingReadErr) console.error('[supabase-error] releasePackage: the booking', bookingReadErr);
  if (!booking) return { status: 'error', message: NOT_RELEASED };
  if (booking.status === 'released') {
    // Already released — just let the screen catch up.
    refresh();
    return { status: 'ok' };
  }

  // MAY IT BE RELEASED BY A BUTTON? The question a single supplier's cancel asks, over every supplier row of the package.
  const refusal = await whyBookingNotTakenBack(supabase, eventId, { packageBookingId: bookingId }, 'release');
  if (refusal) return { status: 'error', message: refusal.message };

  // 1. The supplier rows go back to 'considering'. The link to the booking stays, so the "from package" badge does too.
  const { data: rows, error: revertErr } = await supabase
    .from('event_vendors')
    .update({ status: 'considering' })
    .eq('event_id', eventId)
    .eq('event_vendor_package_id', bookingId)
    .select('vendor_id, marketplace_vendor_id');
  if (revertErr) {
    console.error('[supabase-error] releasePackage: the supplier rows', revertErr);
    return { status: 'error', message: NOT_RELEASED };
  }

  // 2. The booking itself.
  const { error: bookingErr } = await supabase
    .from('event_vendor_packages')
    .update({ status: 'released', released_at: new Date().toISOString() })
    .eq('booking_id', bookingId);
  if (bookingErr) {
    console.error('[supabase-error] releasePackage: the booking', bookingErr);
    return { status: 'error', message: 'The package was only partly released. Reload the page and press Release again.' };
  }

  // The shop's yes is taken back with it, as Undo does on a single supplier.
  const { error: yesErr } = await supabase
    .from('event_vendors')
    .update({ lock_request_state: 'cancelled', lock_request_cancelled_at: new Date().toISOString() })
    .eq('event_id', eventId)
    .eq('event_vendor_package_id', bookingId)
    .eq('lock_request_state', 'agreed');
  if (yesErr) console.error('[supabase-error] releasePackage: the yes', yesErr);

  // 3. Any place this booking held in the shop's calendar — its own rows only — and the shop is told, as when a single
  //    supplier is cancelled.
  for (const row of rows ?? []) await releaseSchedulePools(supabase, row.vendor_id, 'host_cancelled');
  const shopId = rows?.find((r) => r.marketplace_vendor_id)?.marketplace_vendor_id;
  if (shopId) {
    const admin = createAdminClient();
    // Its accepted quote is retired with the booking, so its price books nothing later (owner, 25 Dec 2026).
    await retireQuoteOfCancelledBooking(admin, { eventId, vendorProfileId: shopId, cancelled: true });
    const { data: live } = await admin.from('vendor_packages').select('package_name').eq('package_id', booking.package_id).maybeSingle();
    await tellShopBookingCancelled(admin, {
      eventId,
      vendorProfileId: shopId,
      hostUserId: user.id,
      packageName: readAgreedPackage(booking)?.package.package_name ?? live?.package_name ?? 'booked',
    });
  }

  refresh();
  return { status: 'ok' };
}

/* ──────────────────────────────────────────────────────────────────────── */
/* removeItemFromPackage                                                    */
/* ──────────────────────────────────────────────────────────────────────── */

/**
 * Remove a single item from a locked package. Adds the item_id to the
 * booking's removed_item_ids list, deletes the cascaded event_vendors
 * row for that canonical_service, and refunds the replacement value
 * into the consumable pool (when is_consumable_flexible is TRUE).
 *
 * A refusal the couple should read is ANSWERED as `{ error }`: production
 * replaces the words of a thrown one.
 *
 * Useful for "I want the package but skip the photobooth — I already
 * booked one separately."
 */
export async function removeItemFromPackage(formData: FormData): Promise<{ error: string } | void> {
  await refuseLimitedHelper(formData.get('event_id'), 'vendors');
  const eventId = formData.get('event_id');
  const bookingId = formData.get('booking_id');
  const itemId = formData.get('item_id');
  if (
    typeof eventId !== 'string' ||
    typeof bookingId !== 'string' ||
    typeof itemId !== 'string'
  ) {
    throw new Error('Invalid input');
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // Load booking + package + items.
  const { data: booking } = await supabase
    .from('event_vendor_packages')
    .select(
      // `total_locked_centavos` is the number this removal must not exceed —
      // see the never-increases invariant in `repriceAfterRemoval`.
      'booking_id, event_id, package_id, status, customizations_json, total_locked_centavos, remaining_consumable_centavos, updated_at',
    )
    .eq('booking_id', bookingId)
    .eq('event_id', eventId)
    .maybeSingle();
  if (!booking) throw new Error('Package booking not found');
  if (booking.status !== 'locked') {
    throw new Error('Can only remove items from a booked package');
  }

  // What was booked: the copy kept with the booking. Only a booking made before the copy existed reads the live package.
  let changedSince = false;
  let pkg: VendorPackageWithItems | null = bookedPackage(booking, { row: null, items: null });
  if (!pkg) {
    const { data: pkgRow, error: pkgErr } = await supabase
      .from('vendor_packages')
      .select(VENDOR_PACKAGE_SELECT)
      .eq('package_id', booking.package_id)
      .maybeSingle();
    const { data: itemsRows, error: itemsErr } = await supabase
      .from('vendor_package_items')
      .select(
        // `is_required` is load-bearing: `isRemovableItem` refuses to price a
        // removal without it, so omitting it here silently let a host drop a
        // line the vendor marked mandatory.
        VENDOR_PACKAGE_ITEM_SELECT,
      )
      .eq('package_id', booking.package_id)
      .order('display_order', { ascending: true });

    // Options, so a choice line is still a choice line when we re-price. Without
    // this every line reads as plain and the surcharge vanishes.
    // ⚠ NO `is_available` FILTER HERE, unlike the lock path — and that difference
    // is a fix, not an oversight. On the LOCK path the filter is right: a retired
    // option is not on offer, so nobody may newly pick it. On this path every
    // pick is ALREADY LOCKED, and filtering made the row vanish so the charge
    // silently disappeared with it — the couple's ₱5,000 upgrade erased because
    // the vendor stopped offering it to new couples. The snapshot forces
    // `is_available` back on for locked picks and synthesises the row outright if
    // the vendor deleted it, so reading them all here just keeps the live
    // `display_order` / `is_default` for the ones that still exist.
    const removeItemIds = (itemsRows ?? []).map((i) => i.item_id);
    const { data: removeOptionRows, error: optionsErr } = removeItemIds.length
      ? await supabase
          .from('vendor_package_item_options')
          .select(PACKAGE_ITEM_OPTION_SELECT)
          .in('item_id', removeItemIds)
          .order('display_order', { ascending: true })
      : { data: [] as VendorPackageItemOptionRow[], error: null };
    const removeOptionsByItem = new Map<string, VendorPackageItemOptionRow[]>();
    for (const row of (removeOptionRows ?? []) as VendorPackageItemOptionRow[]) {
      const list = removeOptionsByItem.get(row.item_id) ?? [];
      list.push(row);
      removeOptionsByItem.set(row.item_id, list);
    }
    const readErr = pkgErr ?? itemsErr ?? optionsErr;
    if (readErr) {
      console.error('[supabase-error] removeItemFromPackage: the live package', readErr);
      return { error: 'We couldn’t read this package, so nothing was removed. Try again.' };
    }
    if (!pkgRow) throw new Error('Package not found');
    pkg = {
      ...(pkgRow as VendorPackageRow),
      items: ((itemsRows ?? []) as VendorPackageItemRow[]).map((i) => ({ ...i, options: removeOptionsByItem.get(i.item_id) ?? [] })),
    };
    changedSince = !liveMatchesBooking(pkg, (booking.customizations_json ?? {}) as PackageCustomizationsStored, Number(booking.total_locked_centavos ?? 0));
  }

  const existingCustom = (booking.customizations_json ?? {}) as PackageCustomizations;
  const existingRemoved = existingCustom.removed_item_ids ?? [];
  if (existingRemoved.includes(itemId)) {
    // Idempotent: already removed, no-op.
    revalidatePath(`/dashboard/${eventId}`);
    revalidatePath(`/dashboard/${eventId}/vendors/packages/${bookingId}`);
    return;
  }
  const newRemoved = [...existingRemoved, itemId];
  const newCustom: PackageCustomizations = {
    ...existingCustom,
    removed_item_ids: newRemoved,
  };
  // 🧊 RE-PRICE FROM THE FROZEN SNAPSHOT, NOT FROM LIVE VENDOR ROWS.
  //
  // A locked order is FROZEN. This path used to re-derive every number from a
  // fresh fetch under the live flag, which produced three confirmed money bugs:
  // already-locked hours re-billed at whatever rate the vendor now charges; a
  // locked paid pick silently DELETED when the vendor retired its option (the
  // options fetch below filtered on `is_available`); and the same booking
  // re-priced UPWARD if the credit flag was rolled back, because deltas are
  // pool-spend under one model and a flat surcharge under the other.
  //
  // `repriceAfterRemoval` replays the snapshot written at lock — every delta,
  // every hour rate and cap, the pax that resolved them, and the pricing model
  // that applied — so live rows now contribute only STRUCTURE, never a peso. It
  // also runs the SAME `chargeableOptionIds` narrowing the lock ran, because
  // dropping a line must drop the follow-up questions it revealed, and holds
  // the invariant that a removal can never increase the total.
  const snapshot = readPricingSnapshot(existingCustom.pricing_snapshot);
  if (!snapshot) {
    // No frozen record ⇒ nothing to freeze against, and re-deriving from live
    // rows is exactly the bug class above. Refuse rather than guess — the same
    // posture as the credit purchase with no recorded price below. Only
    // bookings locked before the snapshot shipped can land here, and prod has
    // none (0 locked bookings).
    return {
      error: 'This booking was confirmed before prices were recorded. Ask support to re-price it before removing a line.',
    };
  }

  // A booking without a copy, whose package no longer gives the agreed total: a new total would be a guess.
  if (changedSince) {
    return { error: 'The supplier changed this package after you booked it, so we can’t work out the new total. Ask support to check this booking.' };
  }

  // Credit already spent on the vendor's other services survives a line removal
  // — the couple still bought those things. Re-pricing without them would hand
  // the pool back and overstate the credit still available, the same divergence
  // that hid a paid upgrade before the two write sites shared one pricer.
  //
  // The FROZEN unit price is used, not a fresh read: the vendor may have edited
  // `credit_price_centavos` since, and a removal must not silently re-rate a
  // purchase the couple already made.
  const bought = newCustom.credit_additions ?? [];
  const withFrozenPrice = bought.filter(
    (a) => typeof a.unit_price_centavos === 'number' && a.unit_price_centavos > 0,
  );
  if (withFrozenPrice.length !== bought.length) {
    // A purchase with no frozen price cannot be re-priced without guessing, and
    // guessing is how credit gets spent at a number nobody committed to. Refuse
    // the removal rather than quietly re-rating or silently dropping it.
    throw new Error(
      'This package has a credit purchase with no recorded price. Ask support to re-price it before removing a line.',
    );
  }
  const survivingAdditions = withFrozenPrice.map((a) => ({
    addition_id: a.service_id,
    quantity: a.quantity,
  }));
  const survivingCatalogue = withFrozenPrice.map((a) => ({
    addition_id: a.service_id,
    unit_price_centavos: a.unit_price_centavos as number,
  }));

  const repriced = repriceAfterRemoval({
    pkg,
    snapshot,
    removedItemIds: newRemoved,
    additions: survivingAdditions,
    catalogue: survivingCatalogue,
    lockedTotalCentavos: Number(booking.total_locked_centavos ?? 0),
  });
  if (!repriced.ok) {
    // 🚨 Both refusals are money guards, so neither falls back to a number.
    // `total_increased` in particular means an input that should have been
    // frozen moved: writing the bigger figure would reprice an agreed order as
    // a side effect of the couple removing something, and the booking fee rides
    // on that total.
    throw new Error(
      repriced.reason === 'total_increased'
        ? 'Removing this line would increase the booked total, which should never happen. Ask support to check this booking.'
        : 'Package pricing could not be computed.',
    );
  }
  const {
    remainingConsumableCentavos,
    bookingTotalCentavos: totalLockedCentavos,
    chosenOptionIds: survivingOptionIds,
    extraHours: survivingExtraHours,
  } = repriced;

  // The stored record must say what the new total charges for. Writing the
  // pre-removal picks back next to a post-removal total is how a receipt starts
  // claiming an upgrade nobody is paying for any more. The SNAPSHOT is narrowed
  // the same way, so the next removal replays the survivors and not the
  // originals.
  if (survivingOptionIds.length > 0) newCustom.chosen_option_ids = survivingOptionIds;
  else delete newCustom.chosen_option_ids;
  if (Object.keys(survivingExtraHours).length > 0) {
    newCustom.extra_hours = survivingExtraHours;
  } else {
    delete newCustom.extra_hours;
  }
  newCustom.pricing_snapshot = repriced.snapshot;

  const removedItem = pkg.items.find((i) => i.item_id === itemId);
  if (!removedItem) throw new Error('Item not found in package');

  // A required line is not the host's to drop (owner-locked 2026-07-26). The
  // client disables the control, but the server is what decides.
  if (!isRemovableItem(removedItem)) {
    throw new Error('That item is part of the package and cannot be removed.');
  }

  // In this order, so that a failed step can be taken back: the change beside the agreed total, the booking, the line's
  // own row. The booking is written only over the one that was read, so two presses cannot both take their amount off.
  const lockedBefore = Number(booking.total_locked_centavos ?? 0);
  const takenOffCentavos = lockedBefore - totalLockedCentavos;
  const admin = createMoneyWriterClient();
  const money = await recordRemovalAsChange(supabase, admin, {
    eventId,
    bookingId,
    lockedBeforeCentavos: lockedBefore,
    lockedAfterCentavos: totalLockedCentavos,
    itemName: removedItem.service_description,
  });
  if (!money.ok) return { error: money.error };

  const notRemoved = { error: 'We couldn’t remove this line, so nothing changed. Try again.' };
  const { data: updatedRows, error: updateErr } = await admin
    .from('event_vendor_packages')
    .update({
      customizations_json: newCustom,
      remaining_consumable_centavos: remainingConsumableCentavos,
      total_locked_centavos: totalLockedCentavos,
    })
    .eq('booking_id', bookingId)
    .eq('event_id', eventId)
    .eq('updated_at', booking.updated_at)
    .select('updated_at');
  if (updateErr || (updatedRows?.length ?? 0) === 0) {
    if (updateErr) console.error('[supabase-error] removeItemFromPackage: the booking', updateErr);
    await money.undo();
    return updateErr ? notRemoved : { error: 'This booking changed at the same moment. Reload the page and check it.' };
  }

  // Delete by ITEM, not by category. resolveVendorCategory is many-to-one
  // (reception_venue + hotel_ballroom + garden_… all → 'venue'), so the old
  // category match deleted every sibling row in the category while recording
  // only this one item_id — see migration 20271007240000.
  //
  // COVERED ROWS ONLY. The package's main line has no row of its own: it sits on
  // the anchor, which is the supplier itself with the agreed total and the
  // payments. Taking that line out takes its amount off and leaves the anchor.
  const { data: deletedRows, error: deleteErr } = await supabase
    .from('event_vendors')
    .delete()
    .eq('event_id', eventId)
    .eq('event_vendor_package_id', bookingId)
    .eq('package_item_id', itemId)
    .eq('package_role', 'covered')
    .select('vendor_id');

  // Fallback for rows cascaded before package_item_id existed (none in prod —
  // this booking predates the column). Category-scoped as before, but only
  // when the precise match found nothing, so it can never over-delete a
  // booking that does carry provenance. Those rows have no role either.
  let rowErr = deleteErr;
  if (!deleteErr && (deletedRows?.length ?? 0) === 0) {
    const removedCategory = resolveVendorCategory(removedItem.canonical_service);
    ({ error: rowErr } = await supabase
      .from('event_vendors')
      .delete()
      .eq('event_id', eventId)
      .eq('event_vendor_package_id', bookingId)
      .eq('category', removedCategory)
      .is('package_item_id', null)
      .is('package_role', null));
  }
  if (rowErr) {
    console.error('[supabase-error] removeItemFromPackage: the line’s row', rowErr);
    const { error: backErr } = await admin
      .from('event_vendor_packages')
      .update({
        customizations_json: booking.customizations_json,
        remaining_consumable_centavos: booking.remaining_consumable_centavos,
        total_locked_centavos: booking.total_locked_centavos,
      })
      .eq('booking_id', bookingId)
      .eq('event_id', eventId)
      .eq('updated_at', updatedRows![0]!.updated_at);
    if (backErr) console.error('[supabase-error] removeItemFromPackage: putting the booking back', backErr);
    await money.undo();
    return notRemoved;
  }

  // The shop hears of the change in the app. A notice that fails never undoes the removal.
  if (money.vendorProfileId) {
    try {
      const { data: shop } = await admin
        .from('vendor_profiles')
        .select('user_id')
        .eq('vendor_profile_id', money.vendorProfileId)
        .maybeSingle();
      const shopUserId = (shop as { user_id?: string | null } | null)?.user_id ?? null;
      if (shopUserId) {
        const notice = packageLineTakenOutNotice({
          itemName: removedItem.service_description,
          packageName: pkg.package_name,
          takenOffPhp: takenOffCentavos / 100,
        });
        await emitNotification({
          userId: shopUserId,
          type: 'change_order_answered',
          title: notice.title,
          body: notice.body,
          relatedUrl: routes.vendorDashboard.clients.detail(eventId),
          eventId,
        });
      }
    } catch (e) {
      console.error(`[removeItemFromPackage] shop notice failed for booking_id=${bookingId}:`, e);
    }
  }

  revalidatePath(`/dashboard/${eventId}`);
  revalidatePath(`/dashboard/${eventId}/vendors`);
  revalidatePath(`/dashboard/${eventId}/vendors/packages/${bookingId}`);
}
