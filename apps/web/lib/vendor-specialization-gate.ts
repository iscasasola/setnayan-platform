/**
 * Vendor SPECIALIZATION gate — the entitlement capability behind the owner's
 * 2026-07-26 lock:
 *
 *   "specializations work only if they are subscribed. if no subscription, stay
 *    as generic vendors."
 *
 * THE SHAPE OF THE RULE. The generic vendor kit is the FLOOR every vendor gets
 * — free, lapsed, unverified, any category. The per-category specializations are
 * the PAID layer on top: the song desk for a band / singer / orchestra, the
 * script-and-cues desk for a host / MC, the floor-command kit (live schedule
 * updater · event QR kit · find-my-seat scanner · requests inbox) for a
 * coordinator. An unsubscribed vendor in ANY category renders the generic kit
 * and nothing more — EXCEPT the floor-command kit, free for any booked
 * coordinator since 2026-11-05 (owner: "keep it free"; {@link FREE_SPECIALIZATION_SETS}).
 *
 * WHY A PURE MODULE. Same reason as the old `lib/owner-ribbon.ts` (removed 2026-10-15): the interesting part
 * is a DECISION, not markup, and a decision is only trustworthy if a test can
 * hold it down. Every rule lives here as a pure function over
 * (subscription state × category); the DB read lives next door in
 * `vendor-specialization-gate.server.ts`, and the eventual surfaces become thin
 * renderers over {@link resolveVendorSpecializationAccess}.
 *
 * DEGRADE TO THE GENERIC KIT, NEVER TO EMPTY — an explicit owner requirement. A
 * vendor whose subscription lapses MID-EVENT must not be handed a blank or
 * broken day-of console. So `genericKit` is typed as the literal `true`: there
 * is no value this module can return, on any path — no subscription, lapsed
 * subscription, unknown category, garbage input — that denies the generic kit.
 * A future edit that tries to would fail `tsc`.
 *
 * SERVER-SIDE ONLY. This is an entitlement, not a styling hint. Callers must
 * resolve it on the server from the vendor's live subscription row and gate the
 * DATA, not merely hide a tab — the single root cause of the 2026-07-26 security
 * review was treating the UI as the boundary.
 *
 * NO NEW SCHEMA. Subscription state is read from the existing
 * `vendor_profiles.tier_state` / `.tier_expires_at` columns (the same pair
 * `vendor-favorite-gate.ts`, `enterprise-vendor-gate.ts` and `api-vendor.ts`
 * already read); category comes from the existing `vendor_profiles.services[]`
 * canonical taxonomy keys. No table, no column, no migration.
 *
 * Kept free of `import 'server-only'` on purpose — exactly the
 * `vendor-favorite-gate.ts` precedent. Nothing here does I/O and no client is
 * constructed, so the module carries no secret and stays unit-testable under
 * `tsx --test`.
 */
import { isTierAtLeast, type VendorTier } from '@/lib/vendor-tier-caps';
import { MUSIC_CANONICALS } from '@/lib/songs';
import { tilesOfServiceNames } from '@/lib/vendor-category-taxonomy';
import type { BookedFor } from '@/lib/vendor-event-roles';
import {
  isVendorDayOfStillFree,
  vendorDayOfFreeUntilIso,
} from '@/lib/vendor-dayof-free-until';

/**
 * THE DAY-OF FREE WINDOW (owner ruling 2026-09-14, "free until the whole year
 * of December", prod `NEXT_PUBLIC_VENDOR_DAYOF_FREE_UNTIL`): the specializations
 * — song desk, script & cues, run the floor — are day-of tools like the eleven
 * free modules, so they follow the SAME date and open to every vendor whose
 * category has a set until it passes. ONE date, reused from
 * `lib/vendor-dayof-free-until.ts` — never a second one.
 *
 * Unlike the console (which reads "unset" as "free forever"), an UNSET date here
 * means NO window: the specializations are the paid layer, so the paywall stays
 * exactly as locked 2026-07-26 until the owner arms the date.
 */
export function specializationFreeWindowActive(
  freeUntilIso: string | null,
  nowMs: number,
): boolean {
  if (!freeUntilIso) return false;
  return isVendorDayOfStillFree(freeUntilIso, nowMs);
}

/**
 * THE TIER FLOOR — OWNER-LOCKED 2026-07-27: **Supplier Plus and up**, i.e. ANY paid tier.
 *
 * The owner had already locked THAT specializations are subscription-gated;
 * this settles WHERE the floor sits. Asked "your cheapest paid plan, or only the
 * higher one?", the owner answered "solo and up". This constant is that ruling,
 * and it is the ONLY place the floor is expressed — every gate in the app
 * follows it.
 *
 * The reasoning behind the recommendation the owner accepted:
 *   • Specializations are what make a solo emcee or a small band USEFUL AT ALL.
 *     A host with no script/cues desk is not a lesser host desk — it is no host
 *     desk. Putting the floor at Pro would price the smallest operators out of
 *     the only tooling that fits their trade, which cuts against the locked
 *     "monetize ACCESS, not deals" posture.
 *   • Pro-and-up is already where cross-event INTELLIGENCE sits — Market Intel
 *     (Demand Radar + Price-Position) is Pro+ per the locked monetization matrix
 *     because it is derived from OTHER businesses' aggregate data. A
 *     specialization is own-trade tooling, not cross-business intelligence, so
 *     it belongs on the lower rung.
 *
 * To move it: change this one value to `'pro'`. Nothing else needs editing.
 */
export const SPECIALIZATION_MIN_TIER: VendorTier = 'solo';

/**
 * 🆓 THE SETS THAT ARE FREE FOR ANY BOOKED SUPPLIER — no tier floor, no end date.
 *
 * Owner, 2026-11-04 and again 2026-11-05 (DECISION_LOG "DAY-OF DESKS STAY FREE" and "THE 15 'ACT FIRST' ITEMS",
 * item 15): *"keep it free"* — the coordinator's day-of desk (cue the show via `advanceScheduleBlock`, the
 * `RequestsInbox`, the seat scanner) is free. The 2026-11-04 row said "no code change needed" because the console's
 * free-until date is unset; that was true of the console and FALSE of this gate, where an unset date means "no
 * window", so the floor-command desk stayed behind Supplier Plus. This set is the fix.
 *
 * "Booked" is not decided here — this module never knew the event. Every surface that mounts the desk is the
 * booked supplier's live console, and `floor-command/actions.ts` re-checks "booked coordinator on this event".
 *
 * 🧰 ALL THREE SINCE 2026-11-09 (Build 4). Owner picked the free tier of Specialized tools: *Scanner + Headcount ·
 * Run of show · Emcee script · Song Desk · Floor Command + March · Live Watch* — every supplier, no purchase
 * (DECISION_LOG "BUILD 4 ANSWERS"). Song Desk (`song_desk`) and Emcee script (`stage_script`, "Script & cues")
 * had kept {@link SPECIALIZATION_MIN_TIER} because nobody had ruled on them; now somebody has. The paid layer is
 * the Specialized tools unlock (lib/specialized-tools-access.ts), which these three are not part of.
 */
export const FREE_SPECIALIZATION_SETS: ReadonlySet<VendorSpecializationSet> = new Set<VendorSpecializationSet>([
  'floor_command',
  'song_desk',
  'stage_script',
]);

/**
 * The specialization sets. Deliberately a SMALL closed union — these are the
 * three the owner named on 2026-07-26. A category that maps to none of them
 * gets the generic kit, which is a correct outcome and not a gap.
 */
export type VendorSpecializationSet = 'floor_command' | 'song_desk' | 'stage_script';

export type VendorSpecializationDef = {
  id: VendorSpecializationSet;
  /** Vendor-facing name. Brand voice, no jargon. */
  label: string;
  blurb: string;
  /**
   * Canonical taxonomy tiles (`lib/taxonomy.ts` · the keys stored in
   * `vendor_profiles.services[]`) whose vendors this set is FOR.
   */
  tiles: ReadonlySet<string>;
};

/**
 * The registry. **Array order IS the priority order** for a vendor who carries
 * tiles across several sets — the same deterministic-priority idiom as
 * `DAY_OF_FAMILY_ORDER` in `vendor-dayof-modules.ts`, and the same call it
 * made: a coordinator who also plays lands on the FLOOR-COMMAND kit (the
 * superset view of the day) rather than the song desk.
 */
export const VENDOR_SPECIALIZATIONS: readonly VendorSpecializationDef[] = [
  {
    id: 'floor_command',
    label: 'Run the floor',
    blurb:
      'Live schedule updater, the event QR kit, a find-my-seat scanner, and the requests inbox.',
    tiles: new Set(['coordinator']),
  },
  {
    id: 'song_desk',
    label: 'Song desk',
    blurb: 'Your repertoire against the couple’s requests, and the set you play on the day.',
    // Reused from lib/songs.ts — the SAME tile set that already decides who the
    // "Your repertoire" surface is for (live_band · choir · orchestra ·
    // wedding_singer · dj). Reused rather than re-listed so the two can never
    // drift into disagreeing about who counts as a music act.
    tiles: MUSIC_CANONICALS,
  },
  {
    id: 'stage_script',
    label: 'Script & cues',
    blurb: 'Your running script, the cue sheet, and where the cards sit on the night.',
    tiles: new Set(['host_mc']),
  },
];

/** Why a vendor is (or is not) holding their category's specializations. */
export type VendorSpecializationReason =
  /** Subscribed at or above the floor, and their category has a set. */
  | 'unlocked'
  /** Not subscribed, but their set is in {@link FREE_SPECIALIZATION_SETS} — held free. */
  | 'free_set'
  /** Their category maps to no specialization set — generic kit is the whole kit. */
  | 'no_specialization_for_category'
  /** The shop has a desk, but this booking opens none: it couldn't be read, or it doesn't say which service it is for. */
  | NoDeskBecause
  /** A free set, but the shop is not Verified yet — free widgets open from Verified up (owner 23 Nov). */
  | 'not_verified'
  /** Free / verified / no subscription at all — below {@link SPECIALIZATION_MIN_TIER}. */
  | 'below_tier_floor'
  /** Paid tier on the row, but `tier_expires_at` has passed (the mid-event lapse). */
  | 'subscription_lapsed';

/**
 * The model. Small on purpose: it names the kit floor, what is unlocked, and
 * what WOULD be unlocked, and nothing else.
 */
export type VendorSpecializationAccess = {
  /**
   * ALWAYS granted. Typed as the literal `true`, not `boolean`, so the owner's
   * "never degrade to empty or error" requirement is enforced by the compiler
   * rather than by everyone remembering it.
   */
  genericKit: true;
  /**
   * The set this vendor actually holds right now, or `null` → generic kit only.
   * THIS is the entitlement. Gate data on this field.
   */
  unlockedSet: VendorSpecializationSet | null;
  /**
   * The set their category would give them if they subscribed — non-null even
   * while locked. Drives upsell copy ONLY; carries no entitlement whatsoever.
   * `null` means their category has no specializations to sell them.
   */
  eligibleSet: VendorSpecializationSet | null;
  /**
   * EVERY set this vendor holds, in registry order — `unlockedSet` is simply
   * its first element (or `null` when empty).
   *
   * ── WHY THIS EXISTS (owner concept, 2026-08-01) ──────────────────────────
   *
   * A supplier can genuinely be two trades at one wedding — a band that also
   * emcees, a stylist who also hosts. `unlockedSet` answers *"what is this
   * vendor?"*, which has one answer; the true question on the day is *"what is
   * this person doing right now?"*, because the company sends two people or one
   * person changes hats at 6pm. Collapsing to one made the second trade's desk
   * permanently unreachable — a band that emcees could never open the script.
   *
   * ⚠ ADDITIVE ONLY. Nothing reads this yet, and `unlockedSet` keeps its exact
   * meaning, so no surface widens by accident. **Widening who can reach a paid
   * desk must be one visible, reviewed flip per call site — never a side effect
   * of a refactor.** Use {@link holdsAnySpecialization} at a call site you have
   * deliberately decided to open up.
   */
  unlockedSets: readonly VendorSpecializationSet[];
  /** Every set their category WOULD give them. Upsell copy only, no entitlement. */
  eligibleSets: readonly VendorSpecializationSet[];
  reason: VendorSpecializationReason;
};

/**
 * The CATEGORY half: which specialization set does this vendor's category map
 * to, ignoring subscription entirely? `null` for a category with no set —
 * including an unknown, misspelled, retired, or empty one, which is why this
 * never throws.
 *
 * `eventTiles`, when provided, narrows the vendor's tiles to the ones actually
 * booked on THIS event — the same narrowing `resolveDayOfFamily` does, so a
 * multi-category vendor booked only as coordinator gets the floor-command set,
 * not their band's song desk.
 */
export function specializationSetForServices(
  services: readonly string[] | null | undefined,
  eventTiles?: readonly string[] | null,
): VendorSpecializationSet | null {
  return specializationSetsForServices(services, eventTiles)[0] ?? null;
}

/**
 * EVERY set this vendor's services map to, in registry order — the plural of
 * {@link specializationSetForServices}, which is now simply its first element.
 *
 * A supplier who is both a band and an emcee genuinely holds two; the singular
 * form answers "which one wins" and was the only thing on offer, which made the
 * second trade's desk unreachable. This returns both and lets the CALLER decide
 * — a picker on the day, a priority default everywhere else.
 *
 * The names go through THE ONE TRANSLATION (`tilesOfServiceNames`): a shop's
 * list holds the category and the service itself, never the tile, so without it
 * a host, a band and a planner all map to nothing.
 *
 * `eventTiles` narrows to what they were booked for on THIS event. Absent and
 * empty both mean "the event can't say" here; a surface that opens a desk asks
 * {@link desksForBooking}, which knows what that means for a booking.
 *
 * Never throws: an unknown, misspelled, retired or empty name simply matches no
 * set.
 */
export function specializationSetsForServices(
  services: readonly string[] | null | undefined,
  eventTiles?: readonly string[] | null,
): VendorSpecializationSet[] {
  const eventSet = eventTiles && eventTiles.length > 0 ? new Set(tilesOfServiceNames(eventTiles)) : null;
  const owned = tilesOfServiceNames(services).filter((t) => !eventSet || eventSet.has(t));
  // Registry order is the priority order, so iterating the registry (rather
  // than the vendor's tiles) makes the result deterministic regardless of how
  // `services` happens to be ordered in the row.
  return VENDOR_SPECIALIZATIONS.filter((def) => owned.some((t) => def.tiles.has(t))).map((def) => def.id);
}

/** Why a booking opens no desk, when the reason is the booking and not the shop's trade. */
export type NoDeskBecause = 'booking_unread' | 'booking_names_no_service';

/**
 * 🎛 WHICH DESKS THIS BOOKING OPENS — one rule for every surface.
 *
 * A desk opens for the service that is BOOKED here, never for everything the shop sells. A booking that names no
 * service ("Other") keeps the shop's desk when its services lead to exactly one; with two or more, none opens until the
 * booking names the service. A booking that couldn't be read opens none, and says so. Where the caller asked the database
 * whether the booking is the coordinator's (`booked.coordinator`), that alone opens the floor.
 */
export function desksForBooking(
  services: readonly string[] | null | undefined,
  booked: BookedFor,
): { sets: VendorSpecializationSet[]; none: NoDeskBecause | null } {
  const own = specializationSetsForServices(services);
  if (own.length === 0) return { sets: [], none: null };
  if (booked === 'unread') return { sets: [], none: 'booking_unread' };
  // Desk by desk: a choir the hosts booked as "band" still has the music desk.
  const said = booked.tiles.length > 0 ? specializationSetsForServices(booked.tiles) : [];
  // The floor has its own answer where it was asked: the one the database holds every write of the floor to.
  const asked = booked.coordinator !== undefined && own.includes('floor_command');
  const named = own.filter((s) => (asked && s === 'floor_command' ? booked.coordinator === true : said.includes(s)));
  if (named.length > 0) return { sets: named, none: null };
  if (asked && booked.coordinator === null) return { sets: [], none: 'booking_unread' };
  if (!booked.other) return { sets: [], none: null };
  return own.length === 1 && !asked ? { sets: own, none: null } : { sets: [], none: 'booking_names_no_service' };
}

/**
 * The vendor's live subscription state — EXACTLY the two existing
 * `vendor_profiles` columns, no more. Structurally identical to
 * `VendorSubRow` in `vendor-favorite-gate.ts`, so a caller that already read
 * that row for favorites can feed the very same object here without a second
 * query.
 */
export type VendorSubscriptionState = {
  tier_state: string | null;
  tier_expires_at: string | null;
};

/**
 * The SUBSCRIPTION half: does this vendor clear the floor as of `now`?
 *
 * `tier_expires_at` is checked EXPLICITLY — the same reasoning as
 * `vendor-favorite-gate.ts` and `enterprise-vendor-gate.ts`: lapse is
 * login-driven (`sweep_vendor_tier_expiry` runs on the vendor's next dashboard
 * visit), so a past-due vendor can still be carrying a paid `tier_state` with an
 * elapsed expiry. A NULL expiry means never expires (admin-granted /
 * off-platform comp tier / an active free-window promotion).
 *
 * `minTier` defaults to {@link SPECIALIZATION_MIN_TIER} — the production path
 * never passes it. It exists so the test suite can prove the constant genuinely
 * drives the outcome by moving the floor and asserting the flip.
 *
 * An UNPARSEABLE `tier_expires_at` reads as "no expiry" rather than "lapsed".
 * This diverges deliberately from the bare `new Date(x).getTime() > now` in the
 * three sibling gates: there, a NaN silently means deny. Here, denying on a
 * malformed timestamp would strip a PAYING vendor's specializations because of a
 * data-format bug, which is the exact failure the owner's degrade requirement is
 * aimed at. A bad timestamp is a data bug, not evidence of non-payment.
 */
/**
 * 🆓 FREE WIDGETS OPEN FROM VERIFIED UP (owner 23 Nov 2026 via the controller: "free widgets open at Verified"). THE one
 * rule for a free widget, read by both ends: this day-of gate (`free_set`) and the Toolkit's `toolStatus` (through
 * `ToolFacts.freeOpen`, computed with this same function in `readStoreToolFacts`). "Verified up" = the shop passed
 * verification (`shopIsVerified`) OR its tier is Verified or above on the ladder (a comp `verified` tier, a paid plan).
 * Unknown verification = closed (fail closed: an unread fact never opens anything).
 */
export function freeWidgetsOpen(
  subscription: Pick<VendorSubscriptionState, 'tier_state'> | null | undefined,
  verified: boolean | null | undefined,
): boolean {
  return verified === true || isTierAtLeast(subscription?.tier_state ?? null, 'verified');
}

export function subscriptionClearsSpecializationFloor(
  subscription: VendorSubscriptionState | null | undefined,
  now: number = Date.now(),
  minTier: VendorTier = SPECIALIZATION_MIN_TIER,
): boolean {
  if (!subscription) return false;
  if (!isTierAtLeast(subscription.tier_state, minTier)) return false;
  return !subscriptionHasLapsed(subscription, now);
}

/** True when a paid `tier_state` is carrying an elapsed `tier_expires_at`. */
function subscriptionHasLapsed(
  subscription: VendorSubscriptionState,
  now: number,
): boolean {
  if (!subscription.tier_expires_at) return false;
  const expiry = new Date(subscription.tier_expires_at).getTime();
  if (Number.isNaN(expiry)) return false; // malformed → treat as no expiry
  return expiry <= now;
}

/**
 * THE GATE. Given a vendor's live subscription state and their category, does
 * this vendor get their category's specializations?
 *
 * Returns a model, never a throw and never a null: the generic kit is granted on
 * every path, including a null subscription, a lapsed one, an unknown category,
 * and an empty services array.
 */
export function resolveVendorSpecializationAccess(input: {
  /** The live `vendor_profiles` row (tier_state + tier_expires_at), or null when
   *  the vendor has no subscription state at all. */
  subscription: VendorSubscriptionState | null | undefined;
  /** The vendor's canonical taxonomy tiles — `vendor_profiles.services[]`. */
  services: readonly string[] | null | undefined;
  /** Optional: narrow to the tiles actually booked on this event. */
  eventTiles?: readonly string[] | null;
  /** What the booking says ({@link desksForBooking}). Every surface that opens a desk passes it; it wins over `eventTiles`. */
  booked?: BookedFor;
  now?: number;
  /** Test-only floor override — see {@link subscriptionClearsSpecializationFloor}. */
  minTier?: VendorTier;
  /**
   * The day-of free-until date. Defaults to the configured
   * `NEXT_PUBLIC_VENDOR_DAYOF_FREE_UNTIL`; the production path never passes it.
   */
  freeUntilIso?: string | null;
  /**
   * Test-only: which sets are free below the floor. Defaults to {@link FREE_SPECIALIZATION_SETS};
   * the production path never passes it. Since 2026-11-09 every set is free, so the paywall below
   * has no production subject — this lets its tests keep exercising it for the next paid set.
   */
  freeSets?: ReadonlySet<VendorSpecializationSet>;
  /**
   * Has the shop passed verification (`vendor_profiles.verification_state`, read through `shopIsVerified`)? A free set
   * opens only from Verified up ({@link freeWidgetsOpen}). Missing / null = not known = closed.
   */
  verified?: boolean | null;
}): VendorSpecializationAccess {
  const { subscription, services, eventTiles, now, minTier } = input;
  const freeSetsHere = input.freeSets ?? FREE_SPECIALIZATION_SETS;
  const freeUntilIso =
    input.freeUntilIso === undefined ? vendorDayOfFreeUntilIso() : input.freeUntilIso;
  // Resolve the PLURAL once; the singular is its priority winner. Computing it
  // this way means the two can never disagree about who is eligible.
  const here = input.booked === undefined ? null : desksForBooking(services, input.booked);
  const eligibleSets = here ? here.sets : specializationSetsForServices(services, eventTiles ?? null);
  const eligibleSet = eligibleSets[0] ?? null;

  // Category first: with no set to unlock, subscription state is irrelevant and
  // there is nothing to upsell. Generic kit is the whole kit.
  if (!eligibleSet) {
    return {
      genericKit: true,
      unlockedSet: null,
      eligibleSet: null,
      unlockedSets: [],
      eligibleSets: [],
      reason: here?.none ?? 'no_specialization_for_category',
    };
  }

  if (
    specializationFreeWindowActive(freeUntilIso, now ?? Date.now()) ||
    subscriptionClearsSpecializationFloor(subscription, now, minTier)
  ) {
    return {
      genericKit: true,
      unlockedSet: eligibleSet,
      eligibleSet,
      // Subscription is a per-VENDOR floor, not per-set: clearing it unlocks
      // every set their tiles map to, not just the priority winner.
      unlockedSets: eligibleSets,
      eligibleSets,
      reason: 'unlocked',
    };
  }

  // 🆓 Below the floor, but a FREE set is still held — the coordinator's day-of desk (owner 2026-11-05, "keep it
  // free"). Only the free sets: a band that also coordinates gets the floor, never the paid song desk.
  const freeSets = eligibleSets.filter((s) => freeSetsHere.has(s));
  if (freeSets.length > 0 && !freeWidgetsOpen(subscription, input.verified)) {
    // Free, but not Verified yet: nothing held; the surface sends them to Verify, not to a plan.
    return { genericKit: true, unlockedSet: null, eligibleSet, unlockedSets: [], eligibleSets, reason: 'not_verified' };
  }
  if (freeSets.length > 0) {
    return {
      genericKit: true,
      unlockedSet: freeSets[0] ?? null,
      eligibleSet,
      unlockedSets: freeSets,
      eligibleSets,
      reason: 'free_set',
    };
  }

  // Locked — but still eligible, so the surface can offer the upgrade. Separate
  // the two denial reasons so a lapsed subscriber sees "renew" and a free vendor
  // sees "subscribe".
  const lapsed =
    !!subscription &&
    isTierAtLeast(subscription.tier_state, minTier ?? SPECIALIZATION_MIN_TIER) &&
    subscriptionHasLapsed(subscription, now ?? Date.now());

  return {
    genericKit: true,
    unlockedSet: null,
    eligibleSet,
    // Locked holds NOTHING — the plural must not become a back door around the
    // tier floor. Eligibility is the upsell, entitlement is empty.
    unlockedSets: [],
    eligibleSets,
    reason: lapsed ? 'subscription_lapsed' : 'below_tier_floor',
  };
}

/** Look up a set's presentational metadata. */
export function specializationDef(
  id: VendorSpecializationSet,
): VendorSpecializationDef {
  // Non-null by construction: the registry is exhaustive over the union, pinned
  // by the "registry is exhaustive over the union" case in the test suite.
  return VENDOR_SPECIALIZATIONS.find((d) => d.id === id)!;
}

/**
 * Convenience predicate for a call site that only cares about one set, e.g.
 * `holdsSpecialization(access, 'song_desk')`. Reads the entitlement field, never
 * `eligibleSet`.
 */
export function holdsSpecialization(
  access: VendorSpecializationAccess,
  set: VendorSpecializationSet,
): boolean {
  return access.unlockedSet === set;
}

/**
 * Does this vendor hold `set` AT ALL — even when it is not their priority
 * winner? The plural sibling of {@link holdsSpecialization}.
 *
 * ── WHEN TO USE WHICH, AND WHY IT MATTERS ──────────────────────────────────
 *
 * `holdsSpecialization` asks *"is this THE set"* — one answer per vendor, and a
 * band that also emcees can never reach the script desk with it. This asks
 * *"is this AMONG their sets"*, which is the honest question for a supplier who
 * is two trades at one wedding.
 *
 * ⚠ **This is a WIDER gate. Swapping a call site to it lets more people reach a
 * paid desk, so it is a product decision, not a refactor** — flip one call site
 * at a time, deliberately, and say so in the PR. Both predicates still read the
 * ENTITLEMENT (`unlockedSets`), never `eligibleSets`, so neither can be talked
 * past the tier floor.
 */
export function holdsAnySpecialization(
  access: VendorSpecializationAccess,
  set: VendorSpecializationSet,
): boolean {
  return access.unlockedSets.includes(set);
}
