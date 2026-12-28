'use server';

import { readShopsMainLine } from '@/lib/shops-main-line';
import { revalidatePath } from 'next/cache';
import { answersInPlace } from '@/lib/answer-in-place';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/is-uuid';
import { mayAddToSuppliers } from '@/lib/host-gate';
import { createClient } from '@/lib/supabase/server';
import {
  resolvePrimaryHostEvent,
  recomputeReceptionAnchor,
  userHostsEvent,
} from '@/lib/events';
import type { CoarseCategorySource } from '@/lib/vendor-branch-category';
import { getTaxonomy } from '@/lib/taxonomy-db';
import { VENDOR_CATEGORIES, type VendorCategory } from '@/lib/vendors';
import { vendorCategoryForLeaf } from '@/lib/vendor-packages';
import { getCanonicalBuckets, servicesInTile } from '@/lib/vendor-counts';
import { cardForTile, type ShopCard } from '@/lib/bench-save-card';
import { getEventTypeVocab } from '@/lib/event-types-db';
import { demoBookingRefusal, demoRefusalFromDbError } from '@/lib/demo-scope';
import { retireQuoteOfCancelledBooking } from '@/lib/cancelled-quote.server';

// Iteration 0041 — email capture for Coming-Soon event_type interest.
// Mirrors the 0043 `notifyWhenWeddingTypeLaunches` pattern but indexed by
// event_type instead of ceremony_type. The form lives on the /vendors
// empty-state banner that PR #184 added, fires when no vendors match the
// active event_type filter.
//
// user_id is stamped when the action is invoked with an authenticated
// session; anonymous submissions persist email only. Both paths use the
// admin client to bypass RLS on insert — the policy on
// couple_event_type_notify_signups grants INSERT to anon + auth anyway,
// but admin client keeps the signature identical to other "submit and
// confirm" forms in the app.


const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type NotifyResult =
  | { status: 'ok' }
  | { status: 'invalid_email' }
  | { status: 'invalid_event_type' }
  | { status: 'error'; message: string };

export async function notifyWhenEventTypeLaunches(formData: FormData): Promise<NotifyResult> {
  const rawEmail = String(formData.get('email') ?? '').trim();
  const rawEventType = String(formData.get('event_type') ?? '').trim();

  if (!EMAIL_REGEX.test(rawEmail)) {
    return { status: 'invalid_email' };
  }
  // DB-driven roster (2026-06-13): any ACTIVE event_type_vocab key is a
  // valid notify-me target. The vocab trigger on the table is the backstop.
  const vocab = await getEventTypeVocab();
  if (!vocab.some((t) => t.key === rawEventType)) {
    return { status: 'invalid_event_type' };
  }

  // Stamp user_id if the visitor is signed in; leave null for anonymous
  // browsers. Either way the row is valid per the RLS policy + the column
  // schema.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const admin = createAdminClient();
  const { error } = await admin.from('couple_event_type_notify_signups').insert({
    user_id: user?.id ?? null,
    email: rawEmail.toLowerCase(),
    event_type: rawEventType,
  });

  if (error) {
    return { status: 'error', message: error.message };
  }

  // Marketplace page may want to repaint with a "thanks" banner — the
  // submitter's URL stays put so we revalidate the same path.
  // 2026-11-12 — the marketplace is drawn on Discover (`/`, its supplier view); /explore forwards there.
  revalidatePath('/');
  return { status: 'ok' };
}

// ============================================================================
// Save-vendor-to-picks (2026-05-20)
// ----------------------------------------------------------------------------
// Couple clicks "Save" on a marketplace vendor card or profile → we create an
// event_vendors row attached to their primary couple event, with
// marketplace_vendor_id pointing back at the canonical vendor_profiles row
// (iteration 0006/0022 — column added by migration 20260519200000).
//
// "Primary event" = the events row with is_primary=TRUE owned by this user.
// New couples always have exactly one primary event (created via the
// create-event flow). Multi-event couples can flip primary from their
// dashboard; saving always lands on whichever event is primary at the time
// of the click — matches the owner direction ("they will be logged on an
// event and it will always go there").
//
// Idempotent: if an event_vendors row for this (event_id, marketplace_vendor_id)
// already exists we return 'already_saved' instead of inserting a duplicate.
// There's no unique constraint on the pair today, so we check-then-insert.
// The tiny race window (two parallel saves) is acceptable for V1 — worst
// case the couple sees two rows under the same vendor name in their tracker.
// ============================================================================

export type SaveVendorResult =
  /**
   * `eventName` exists because Save is an EVENT-SCOPED action taken from a
   * screen that has no event on it (owner 2026-09-08: *"Save adds to a specific
   * event? this is a search result outside an event"*). The action resolves the
   * couple's PRIMARY host event and writes there. That is a reasonable default
   * and a terrible secret: a couple planning a wedding and a debut had no way to
   * learn which one just gained a supplier. The button says it now.
   */
  | { status: 'ok'; eventVendorId: string; eventName: string | null }
  | { status: 'already_saved'; eventVendorId: string; eventName: string | null }
  | { status: 'not_signed_in' }
  | { status: 'no_primary_event' }
  /**
   * An `event_id` was supplied and this user does not host it. Distinct from
   * every other refusal on purpose — the caller can say "that is not your
   * event" instead of the catch-all "we couldn't save that vendor".
   */
  | { status: 'not_your_event' }
  | { status: 'vendor_not_found' }
  | { status: 'error'; message: string };

function coerceCategory(services: ReadonlyArray<string>, tax: CoarseCategorySource): VendorCategory {
  /**
   * ── WHY THIS STOPPED USING `resolveVendorCategory` (measured 2026-09-08) ──
   * A shop was saved to a couple's shortlist with `category = 'misc'`, so the
   * bench's **Live Band** row — which looks for `live_band` — could not show a
   * supplier the couple had just inquired with. The same fallback rendered
   * "INQUIRING ABOUT: Miscellaneous" on the thread header.
   *
   * `resolveVendorCategory` says so in its own docblock: *"LEAF-KEYED, AND IT
   * COVERS 52 OF 246 LIVE LEAVES … Do NOT reach for it to classify an arbitrary
   * service — 194 live leaves land in `misc` here. Use `vendorCategoryForLeaf`
   * below, which falls back to the leaf's BRANCH and covers all of them."* This
   * function was reaching for exactly the one it warns about.
   *
   * And the owner ruled on the symptom on 2026-08-09: *"fix the taxonomy if
   * needed. we do not like having categories under misc."*
   *
   * 🔑 THE VALUE IS PASSED AS BOTH LEAF AND BRANCH ON PURPOSE.
   * `vendor_profiles.services` holds TILE IDS in production
   * (`lib/card-kind-labeller.ts` records this), and a tile id is exactly what
   * the branch arm wants. Measured:
   *
   *     live_band → band_dj    host_mc → host_emcee    cake → cake_maker
   *     dj        → band_dj    choir   → choir         florist → florist
   *
   * A value that IS a canonical leaf still resolves on the leaf arm first, so
   * correctly-stored shops are unaffected.
   */
  for (const s of services) {
    const resolved = vendorCategoryForLeaf(s, s, tax);
    if (resolved !== 'misc') {
      return resolved;
    }
  }
  return 'misc';
}

/** Said on the screen, so never the database's own words. */
const SAVE_FAILED = 'We couldn’t save this supplier just now. Please try again.';

export async function saveVendorToPicks(formData: FormData): Promise<SaveVendorResult> {
  const vendorProfileId = String(formData.get('vendor_profile_id') ?? '').trim();
  if (!vendorProfileId) {
    return { status: 'error', message: 'Missing vendor_profile_id' };
  }
  if (!isUuid(vendorProfileId)) {
    // A slug or "undefined" from a card is not a shop id: an honest answer, never a refused uuid query.
    return { status: 'error', message: 'We couldn’t find that supplier. Please reload the page and try again.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: 'not_signed_in' };
  }

  const admin = createAdminClient();

  // 1. Resolve the user's primary host event across BOTH membership
  //    models — event_members (legacy 'couple') and event_moderators
  //    (iteration 0048 multi-host invite path). See
  //    resolvePrimaryHostEvent in @/lib/events for the rule.
  /**
   * ── THE EVENT THE CALLER IS STANDING IN WINS ─────────────────────────────
   * The bench is scoped to ONE event by its own URL. Re-deriving a "primary"
   * event here meant a pick made on event A's bench could land in event B —
   * silently, and correctly as far as any test was concerned.
   *
   * Measured 2026-09-08 on a real account holding TWO events flagged
   * `is_primary = true` (nothing enforces one): the resolver sorts primaries
   * first and takes `sorted[0]`, a stable sort over an unordered query, so
   * which event won was arbitrary per request.
   *
   * `/explore` genuinely has no event on it, so the primary fallback stays for
   * that caller. An id that IS supplied is a claim from a form, so it is
   * checked — `userHostsEvent` shares its definition of "hosts" with
   * `resolvePrimaryHostEvent`, so the two cannot disagree.
   */
  const requestedEventId = String(formData.get('event_id') ?? '').trim();

  let primaryEvent: { event_id: string; display_name: string | null };
  let addedByHelper = false;
  try {
    let resolvedEventId: string | null = null;
    if (requestedEventId) {
      if (!(await userHostsEvent(admin, user.id, requestedEventId))) {
        // A helper the hosts gave Edit on the suppliers adds to the list too (owner, 26 Oct) — asked as the person
        // themselves, for the event the page named, never for one worked out here.
        const helper = isUuid(requestedEventId) ? await mayAddToSuppliers(requestedEventId, user.id) : { may: false as const, say: null };
        if (!helper.may) return helper.say ? { status: 'error', message: helper.say } : { status: 'not_your_event' };
        addedByHelper = true;
      }
      resolvedEventId = requestedEventId;
    } else {
      const resolved = await resolvePrimaryHostEvent(admin, user.id);
      resolvedEventId = resolved?.event_id ?? null;
    }
    if (!resolvedEventId) {
      return { status: 'no_primary_event' };
    }
    const resolved = { event_id: resolvedEventId };
    // The NAME is read here, next to the id it belongs to, so the two can never
    // describe different events. Best-effort: a save must not fail because a
    // label could not be read.
    const { data: named } = await admin
      .from('events')
      .select('display_name')
      .eq('event_id', resolved.event_id)
      .maybeSingle();
    primaryEvent = {
      event_id: resolved.event_id,
      display_name:
        (named as { display_name?: string | null } | null)?.display_name ?? null,
    };
  } catch (e) {
    console.error('[saveVendorToPicks] could not resolve the event:', e instanceof Error ? e.message : e);
    return { status: 'error', message: SAVE_FAILED };
  }

  // 2. Load the vendor profile (name + services for category mapping +
  //    HQ coords so we can anchor the event's venue if this is a venue pick).
  const { data: vendor, error: vError } = await admin
    .from('vendor_profiles')
    .select('vendor_profile_id, business_name, services, hq_latitude, hq_longitude')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (vError) {
    console.error('[saveVendorToPicks] could not read the shop:', vError.message);
    return { status: 'error', message: SAVE_FAILED };
  }
  if (!vendor) {
    return { status: 'vendor_not_found' };
  }

  /*
    2b. WHICH CARD (owner's test round 1, 2026-09-11). A bench row or sheet says
    which tile the couple is browsing ("More in Live Band"); the save is then
    for the shop's card IN that tile, not for the shop. Its category comes from
    that card, and service_id records it — so a two-service shop saved from its
    second tile is filed there, the inquiry anchors on that card, and the saved
    card shows that card's cover, price and inclusions. /explore sends no tile
    and keeps the shop-level behaviour below.
  */
  const tile = String(formData.get('tile') ?? '').trim();
  let tileCard: ShopCard | null = null;
  // ③0-c — the coarse category a category files its shops under is the LIVE column.
  const coarseSource = await getTaxonomy();
  if (tile) {
    const { data: cards } = await admin
      .from('vendor_services')
      .select('vendor_service_id, category, created_at')
      .eq('vendor_profile_id', vendorProfileId)
      .eq('is_active', true);
    const tileServices = servicesInTile(await getCanonicalBuckets(), tile);
    tileCard = cardForTile((cards ?? []) as ShopCard[], tile, tileServices);
    // THE CARD PRESSED (owner 2026-10-29, Find v4: a shop's several cards in one category each keep their own Save).
    // Honoured only when it IS one of this shop's active cards in this category — never a way to file a pick under
    // another shop's card or another category.
    const pressed = String(formData.get('service_id') ?? '').trim();
    const named = pressed
      ? ((cards ?? []) as ShopCard[]).find((c) => c.vendor_service_id === pressed && (c.category === tile || tileServices.includes(c.category ?? '')))
      : undefined;
    if (named) tileCard = named;
  }
  const tileCategory: VendorCategory | null = (() => {
    if (!tileCard?.category) return null;
    const c = vendorCategoryForLeaf(tileCard.category, tile, coarseSource);
    return c === 'misc' ? null : c;
  })();

  // 🧪 A DEMO SHOP SHOWS ON EXPLORE, MARKED "(DEMO ONLY)", BUT A REAL EVENT NEVER SAVES IT (owner 2026-11-06,
  // lib/demo-scope.ts) — and a demo event saves only demo shops. The trigger `refuse_demo_cross_booking` is the backstop.
  const demoRefusal = await demoBookingRefusal(admin, { eventId: primaryEvent.event_id, vendorProfileId });
  if (demoRefusal) return { status: 'error', message: demoRefusal };

  // 3. Already saved? Return idempotently.
  const { row: existing, error: existingError } = await readShopsMainLine<{ vendor_id: string; category: string | null; service_id: string | null }>(
    admin,
    { eventId: primaryEvent.event_id, vendorProfileId },
    'vendor_id, category, service_id',
  );
  // Not known whether the shop is already there: nothing is written, and the person is told to try again.
  if (existingError) {
    console.error('[saveVendorToPicks] could not read the shop’s row:', existingError.message);
    return { status: 'error', message: 'We couldn’t check your suppliers just now, so nothing was saved. Please try again.' };
  }
  if (existing) {
    // A row saved before cards were recorded gets its card now — but only when
    // the card agrees with where the row already sits, so a re-save never
    // MOVES a pick between tiles behind the couple's back.
    // A package's main line stands for the package, not for one card.
    if (tileCard && existing.package_role == null && existing.service_id == null && tileCategory && existing.category === tileCategory) {
      await admin
        .from('event_vendors')
        .update({ service_id: tileCard.vendor_service_id })
        .eq('vendor_id', existing.vendor_id)
        .is('service_id', null);
    }
    return {
      status: 'already_saved',
      eventVendorId: existing.vendor_id,
      eventName: primaryEvent.display_name,
    };
  }

  // 4. Insert. Stamped 'host_marketplace_search' — the couple found this shop
  // ON SETNAYAN (owner 2026-10-12, booking-fee audit B7: "a save from Find" is
  // one of the facts that make a later booking sourced). It was 'host_manual',
  // which is the word for a supplier the couple typed in themselves; the
  // auto-cascade "added for you" badge keys on 'auto_cascade_from_finalize'
  // only, so this changes no badge.
  /*
    4a. WHICH SERVICE, WHEN THERE IS NO CARD (owner 2026-11-07, "Yes, list all"). The shop page's Inquire pop-up lists
    every service the shop provides (`vendor_profiles.services`), cards or not; a couple asking about one with no card
    sends its key, and the shop is filed under THAT service — not under whichever service the shop listed first.
    Honoured only when it IS one of this shop's own services, and only when it resolves to a real category (a key the
    taxonomy cannot place keeps the shop-level answer below rather than filing under `misc`).
  */
  const serviceKey = String(formData.get('service_key') ?? '').trim();
  const keyCategory: VendorCategory | null = (() => {
    if (tileCategory || !serviceKey) return null;
    if (!((vendor.services ?? []) as string[]).includes(serviceKey)) return null;
    const c = coerceCategory([serviceKey], coarseSource);
    return c === 'misc' ? null : c;
  })();
  const category = tileCategory ?? keyCategory ?? coerceCategory((vendor.services ?? []) as string[], coarseSource);
  // A shop coming back onto the event starts fresh: a quote accepted before its booking was cancelled books nothing.
  // Asked BEFORE the pick is added; a shop that still has one here keeps its accepted quote.
  await retireQuoteOfCancelledBooking(admin, { eventId: primaryEvent.event_id, vendorProfileId });

  const { data: inserted, error: iError } = await admin
    .from('event_vendors')
    .insert({
      event_id: primaryEvent.event_id,
      marketplace_vendor_id: vendorProfileId,
      category,
      service_id: tileCard?.vendor_service_id ?? null,
      vendor_name: vendor.business_name,
      status: 'considering',
      source: 'host_marketplace_search',
    })
    .select('vendor_id')
    .single();
  if (iError || !inserted) {
    console.error('[saveVendorToPicks] could not add the shop:', iError?.message);
    return { status: 'error', message: demoRefusalFromDbError(iError) ?? SAVE_FAILED };
  }

  // 5. Re-anchor "ground 0" — the reception venue every other vendor's
  // distance is measured from (CLAUDE.md 2026-06-02 directive 3 · the anchor
  // column was locked 2026-05-20). When this save is a reception pick
  // (category='venue'), recompute events.venue_latitude/longitude from the
  // current reception picks: a LOCKED reception wins, else the oldest
  // 'considering' (stable first-saved-wins). recomputeReceptionAnchor also
  // resolves admin-seeded venues (venue_directory.hq_*), which the old inline
  // first-saved path missed. Best-effort — never throws.
  // A helper's save leaves the point where the hosts put it, as a venue a helper adds by hand does.
  if (category === 'venue' && !addedByHelper) {
    await recomputeReceptionAnchor(admin, primaryEvent.event_id);
  }

  // Repaint both the marketplace (button → "Saved" · distance chips
  // update if venue just got anchored) and the couple home (12-group
  // planner now shows the new pick) — unless the caller drew the answer
  // itself ("More to compare" → "Saved to your …"): then a revalidate would
  // ship a whole render of the page it is on (`lib/answer-in-place.ts`).
  if (!answersInPlace(formData)) {
    // 2026-11-12 — Discover's supplier view (`/`), where the cards are drawn; /explore forwards there.
    revalidatePath('/');
    revalidatePath(`/v/`);
    revalidatePath(`/dashboard/${primaryEvent.event_id}`);
  }

  return {
    status: 'ok',
    eventVendorId: inserted.vendor_id,
    eventName: primaryEvent.display_name,
  };
}
