import type { SupabaseClient } from '@supabase/supabase-js';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { WEDDING_TILE_LABEL, type WeddingTile } from '@/lib/taxonomy';
import { BOOKING_ENDS_EMBED, withBookedByPayment, type PaymentFact } from '@/lib/booked-by-payment';
import { mergeBookingMoney, readBookingMoney, type BookingMoneyColumn } from '@/lib/event-vendor-money';

export type VendorCategory =
  | 'venue'
  | 'religious_venue'
  | 'catering'
  | 'crew_meals'
  | 'photographer'
  | 'videographer'
  | 'florist'
  | 'cake_maker'
  | 'host_emcee'
  | 'band_dj'
  | 'string_quartet'
  | 'choir'
  | 'officiant'
  | 'planner_coordinator'
  | 'makeup_artist'
  | 'hair_stylist'
  | 'gown_designer'
  | 'suit_designer'
  | 'rings'
  | 'invitations_stationery'
  | 'transportation'
  | 'lights_and_sound'
  | 'led_screens'
  | 'photobooth'
  | 'mobile_bar'
  | 'church_fees'
  | 'reception_decor'
  | 'security'
  | 'gifts_and_giveaways'
  | 'accommodation'
  // ── Non-wedding event-type gap leaves (2026-07-20 · Whats_Next_Suite_AI_
  //    Pricing §gap-leaves). Values also live on the public.vendor_category
  //    DB enum (gap-leaves migration) — keep both in lockstep. ──
  | 'referee_official'
  | 'event_medic'
  | 'tour_activity'
  | 'tour_guide'
  | 'travel_insurance'
  | 'av_production'
  | 'speaker_talent'
  | 'performers'
  | 'kids_entertainer'
  | 'choreographer'
  | 'reveal_element'
  | 'event_insurance'
  | 'personal_accident_insurance'
  | 'restaurant_reservation'
  | 'wellness_fitness'
  | 'guest_booth'
  | 'wedding_paperwork'
  | 'travel_honeymoon'
  | 'funeral_home'
  | 'cremation'
  | 'memorial_park'
  | 'misc';

export type VendorStatus =
  | 'considering'
  | 'shortlisted'
  | 'contracted'
  | 'deposit_paid'
  | 'delivered'
  | 'complete';

export const VENDOR_CATEGORIES: ReadonlyArray<VendorCategory> = [
  'venue',
  'religious_venue',
  'catering',
  'crew_meals',
  'photographer',
  'videographer',
  'florist',
  'cake_maker',
  'host_emcee',
  'band_dj',
  'string_quartet',
  'choir',
  'officiant',
  'planner_coordinator',
  'makeup_artist',
  'hair_stylist',
  'gown_designer',
  'suit_designer',
  'rings',
  'invitations_stationery',
  'transportation',
  'lights_and_sound',
  'led_screens',
  'photobooth',
  'mobile_bar',
  'church_fees',
  'reception_decor',
  'security',
  'gifts_and_giveaways',
  'accommodation',
  'referee_official',
  'event_medic',
  'tour_activity',
  'tour_guide',
  'travel_insurance',
  'av_production',
  'speaker_talent',
  'performers',
  'kids_entertainer',
  'choreographer',
  'reveal_element',
  'event_insurance',
  'personal_accident_insurance',
  'restaurant_reservation',
  'wellness_fitness',
  'guest_booth',
  // Opened to the marketplace 2026-08-27 on the owner's ruling — see
  // ADMIN_ONLY_TILES in lib/taxonomy.ts for the two that stayed shut.
  'wedding_paperwork',
  'travel_honeymoon',
  'misc',
  'funeral_home',
  'cremation',
  'memorial_park',
];

export const VENDOR_CATEGORY_LABEL: Record<VendorCategory, string> = {
  // ── A wake's own trades (2026-08-27) ──────────────────────────────────────
  funeral_home: 'Funeral Home',
  cremation: 'Cremation',
  memorial_park: 'Memorial Park',
  wedding_paperwork: 'Paperwork & Government',
  travel_honeymoon: 'Travel & Honeymoon',
  venue: 'Venue',
  religious_venue: 'Religious Ceremony Venue',
  catering: 'Catering',
  crew_meals: 'Crew Meals',
  photographer: 'Photographer',
  videographer: 'Videographer',
  florist: 'Florist',
  cake_maker: 'Cake maker',
  host_emcee: 'Host / Emcee',
  band_dj: 'Band / DJ',
  string_quartet: 'String quartet',
  choir: 'Choir',
  officiant: 'Officiant',
  planner_coordinator: 'Planner / Coordinator',
  makeup_artist: 'Makeup artist',
  hair_stylist: 'Hair stylist',
  gown_designer: 'Gown designer',
  suit_designer: 'Suit designer',
  rings: 'Rings',
  invitations_stationery: 'Invitations & stationery',
  transportation: 'Transportation',
  lights_and_sound: 'Lights & sounds',
  led_screens: 'LED screens',
  photobooth: 'Photobooth',
  mobile_bar: 'Mobile bar',
  church_fees: 'Church fees',
  reception_decor: 'Reception decor',
  security: 'Security',
  gifts_and_giveaways: 'Gifts & giveaways',
  accommodation: 'Accommodation',
  referee_official: 'Referees / Officials',
  event_medic: 'Medic / First-aid',
  tour_activity: 'Tours & activities',
  tour_guide: 'Tour guide',
  travel_insurance: 'Travel insurance',
  av_production: 'AV / Production',
  speaker_talent: 'Speakers / Talent',
  performers: 'Performers (live acts)',
  kids_entertainer: "Kids' entertainer",
  choreographer: 'Choreographer',
  reveal_element: 'Reveal element',
  event_insurance: 'Event insurance',
  personal_accident_insurance: 'Personal accident insurance',
  restaurant_reservation: 'Restaurant (reservation)',
  wellness_fitness: 'Wellness & fitness',
  guest_booth: 'Guest booths & activities',
  misc: 'Miscellaneous',
};

export const VENDOR_STATUSES: ReadonlyArray<VendorStatus> = [
  'considering',
  'shortlisted',
  'contracted',
  'deposit_paid',
  'delivered',
  'complete',
];

/**
 * The vendor statuses that count as BOOKED — a real commitment exists, so the
 * couple can place the vendor's booth on the seating floor. Mirrors the cocktail
 * booth-vendor RPC filter (migration 20261218000000) + the committed-status
 * convention used elsewhere: 'considering' / 'shortlisted' are still just
 * candidates and get no booth. Used by the seating booth picker (only booked
 * vendors are offered) and by saveBooths' cross-event validation (a booth may
 * only link a booked vendor of the SAME event).
 */
export const BOOKED_VENDOR_STATUSES = BOOKED_EVENT_VENDOR_STATUSES satisfies ReadonlyArray<VendorStatus>; // C2: the one set, `lib/booked-status.ts`

/**
 * A booked vendor as offered in the seating booth picker — the minimal shape the
 * editor needs to render a bookable-vendor row (name + category → 2D icon +
 * label) and link the booth (vendor_id → event_floor_booths.event_vendor_id).
 */
export type BoothVendorOption = {
  vendor_id: string;
  vendor_name: string;
  category: VendorCategory;
};

/**
 * Booked vendors of an event, as the seating booth picker's "Your booked
 * vendors" section. RLS already scopes event_vendors to the couple, so this is
 * a plain event-scoped read filtered to the booked statuses. Ordered by name so
 * the picker list is stable.
 */
export async function fetchBookedVendorsForBooths(
  supabase: SupabaseClient,
  eventId: string,
): Promise<BoothVendorOption[]> {
  const { data, error } = await supabase
    .from('event_vendors')
    .select('vendor_id,vendor_name,category,status')
    .eq('event_id', eventId)
    .in('status', BOOKED_VENDOR_STATUSES as unknown as string[])
    .order('vendor_name', { ascending: true });
  if (error) throw new Error(`fetchBookedVendorsForBooths failed: ${error.message}`);
  return (data ?? []).map((v) => ({
    vendor_id: v.vendor_id as string,
    vendor_name: v.vendor_name as string,
    category: v.category as VendorCategory,
  }));
}

export const VENDOR_STATUS_LABEL: Record<VendorStatus, string> = {
  considering: 'Considering',
  shortlisted: 'Shortlisted',
  contracted: 'Contracted',
  deposit_paid: 'First payment paid',
  delivered: 'Delivered',
  complete: 'Complete',
};

export const VENDOR_STATUS_TONE: Record<VendorStatus, string> = {
  considering: 'bg-ink/5 text-ink/70',
  shortlisted: 'bg-warn-100 text-warn-900',
  contracted: 'bg-sky-100 text-sky-800',
  deposit_paid: 'bg-violet-100 text-violet-800',
  delivered: 'bg-success-100 text-success-800',
  complete: 'bg-success-200 text-success-900',
};

export type EventVendorRow = {
  vendor_id: string;
  public_id: string;
  event_id: string;
  category: VendorCategory;
  vendor_name: string;
  contact_email: string | null;
  contact_phone: string | null;
  status: VendorStatus;
  total_cost_php: number | null;
  // 3-line cost (CLAUDE.md 2026-05-31): couple-facing total = total_cost_php
  // (Service) + transport_php (Transport) + food_allowance_php (Food). Both
  // nullable → treated as ₱0 until the couple enters them in the workspace.
  transport_php: number | null;
  food_allowance_php: number | null;
  deposit_paid_php: number | null;
  notes: string | null;
  /**
   * DIY parity (owner doctrine 2026-06-11): host-authored "what's included"
   * lines + "also covers" plan-group ids for MANUAL (off-platform) vendors —
   * the host-side mirror of vendor-authored package items / service links.
   * Always [] on marketplace rows (the workspace editor is manual-only).
   */
  host_inclusions: string[] | null;
  covers_plan_groups: string[] | null;
  /**
   * 📍 The in-house groups whose chapters the host changed: { plan_group: [chapter block_id] } (owner 2026-11-01,
   * migration 20271300598766). No key = that group follows this booking's own chapters (`lib/supplier-where.ts`).
   */
  covered_where?: Record<string, string[]> | null;
  /** The Suppliers-page row a moved supplier lives under when `category` cannot name it — read via `homeTileForRow`. */
  category_key?: string | null;
  created_at: string;
  /**
   * FK to vendor_profiles. NULL = off-platform (couple-encoded only).
   * Populated atomically when a couple-invite is claimed or a Connect
   * happens; the same transaction also inserts a vendor_follows row
   * per 0019 § Booking-implies-follow auto-insert.
   */
  marketplace_vendor_id: string | null;
  /** The couple's own contact card (`event_manual_vendors`) — set on a supplier they added by hand. */
  manual_vendor_id?: string | null;
  /**
   * The stored status, when `withBookedByPayment` (lib/booked-by-payment.ts)
   * reads a paid hand-added supplier as booked. Absent otherwise.
   */
  stored_status?: VendorStatus;
  /** No shop on Setnayan, and the hosts logged a payment (`withBookedByPayment`). */
  own_paid?: true;
  /** What ended a booking (`BOOKING_ENDS_EMBED`). */
  booking_ends?: { state: string | null }[] | null;
  date_answers?: { answer: string | null }[] | null;
  /** No shop on Setnayan, and the hosts left them (`hostsLeft`). */
  hosts_left?: true;
  /**
   * FK to event_vendor_packages (migration 20260604110000_vendor_packages.sql).
   * Populated by the cascade-lock flow when a host locks a vendor's
   * bundled package. NULL on normal (non-package) event_vendors rows.
   * Optional — surfaced as undefined by clients that don't SELECT it.
   */
  event_vendor_package_id?: string | null;
  /**
   * Adaptive Pax Pricing (migration 20261211000000). A vendor-confirmed
   * per-pax surcharge already summed into total_cost_php, plus the counts
   * that explain it: pax_quote_base = the guest count the base price covers,
   * cost_basis_pax = the live pax the surcharge reflects. All nullable —
   * pax_surcharge_php NULL/0 means no surcharge applies (most rows). Surfaced
   * as a read-only "+₱X for Y guests over the Z-guest package" footnote.
   */
  pax_surcharge_php?: number | null;
  pax_quote_base?: number | null;
  cost_basis_pax?: number | null;
  /**
   * PR-H · the lock handshake (migrations 20271107090000 + 20271143289546).
   * `lock_request_state` is the five-value machine; the two timestamps are its
   * receipts. NULL on every booking made before the handshake, everything
   * locked while the flag is off, and the printed Locked-QR path — which is why
   * NOTHING may be derived from the timestamps alone.
   *
   * 🔑 NEVER read `lock_request_state` raw to decide what a couple is told.
   * Six surfaces answer "where is this booking?" and they drifted once already;
   * `lockRequestStateOf(row, isLockHandshakeEnabled())` is the one derivation.
   */
  lock_request_state?: string | null;
  lock_requested_at?: string | null;
  lock_agreed_at?: string | null;
  lock_request_expires_at?: string | null;
};

export async function fetchEventVendors(
  supabase: SupabaseClient,
  eventId: string,
): Promise<EventVendorRow[]> {
  const [{ data, error }, paymentsRes, money] = await Promise.all([
    supabase
      .from('event_vendors')
      .select(
        // 🔒 the five amounts are NOT selectable on a user session (#5936) — they come from readBookingMoney below.
        `vendor_id,public_id,event_id,category,vendor_name,contact_email,contact_phone,status,notes,host_inclusions,covers_plan_groups,covered_where,category_key,created_at,marketplace_vendor_id,manual_vendor_id,pax_quote_base,cost_basis_pax,lock_request_state,lock_requested_at,lock_agreed_at,lock_request_expires_at,${BOOKING_ENDS_EMBED}`,
      )
      .eq('event_id', eventId)
      .order('created_at', { ascending: true }),
    // 💳 BOOKED IF PAID (owner 2026-10-20) — the payments that make a hand-added
    // supplier read Booked. Couple-scoped by RLS; any other caller reads none,
    // and the rows keep their stored status.
    supabase.from('event_vendor_payments').select('vendor_id,payment_refused_at').eq('event_id', eventId),
    readBookingMoney(supabase, eventId),
  ]);
  if (error) throw new Error(`fetchEventVendors failed: ${error.message}`);
  if (paymentsRes.error) {
    // A refused payments read cannot turn a booking into "none": the rows keep
    // their stored status, and the refusal is said, not swallowed.
    console.error('[supabase-error] lib/vendors.ts · fetchEventVendors · from:event_vendor_payments.select', paymentsRes.error);
  }
  const rows = mergeBookingMoney((data ?? []) as Array<Omit<EventVendorRow, BookingMoneyColumn>>, money) as EventVendorRow[];
  return withBookedByPayment(rows, (paymentsRes.data ?? []) as PaymentFact[]);
}

/*
 * 🪦 `formatPhp` LIVED HERE AND IS GONE (2026-09-20).
 *
 * Byte-identical to the one `lib/budget.ts` also carried, and to the same name
 * in `lib/orders.ts` that does NOT round — three exported functions, one name,
 * two behaviours, and the call site reads the same either way. It was the
 * formatter behind the supplier's Payday totals, their earnings, the received /
 * expected line on a client booking, and every quote, amendment delta and
 * logged payment in `lib/thread-decisions.ts`.
 *
 * Money figures now import `formatPhp` from `@/lib/orders`; genuine
 * starting-price and band copy imports `formatPhpRounded` from `@/lib/php`.
 * See `lib/php.ts` for why the exact one is the default.
 */

/**
 * Display-layer grouping of the 28 canonical categories into 6 phases of a
 * wedding. Used by the vendor-profile services checklist and the couple-side
 * "Add a vendor" dropdown so the long flat list reads in sensible chunks.
 *
 * Not in the DB — purely presentational. If grouping ever needs to drive
 * queries (e.g. filtering, analytics), promote to a `service_group` column.
 */
export type ServiceGroupKey =
  | 'reception'
  | 'ceremony'
  | 'attire'
  | 'media'
  | 'logistics'
  | 'other';

export const SERVICE_GROUPS: ReadonlyArray<{
  key: ServiceGroupKey;
  label: string;
  members: ReadonlyArray<VendorCategory>;
}> = [
  {
    key: 'reception',
    label: 'Reception',
    members: [
      'venue',
      'catering',
      'crew_meals',
      'cake_maker',
      'mobile_bar',
      'reception_decor',
      'restaurant_reservation',
    ],
  },
  {
    key: 'ceremony',
    label: 'Ceremony',
    members: ['religious_venue', 'officiant', 'church_fees', 'choir', 'string_quartet'],
  },
  {
    key: 'attire',
    label: 'Couple & attire',
    members: ['gown_designer', 'suit_designer', 'makeup_artist', 'hair_stylist', 'rings'],
  },
  {
    key: 'media',
    label: 'Media & entertainment',
    members: [
      'photographer',
      'videographer',
      'photobooth',
      'band_dj',
      'host_emcee',
      'lights_and_sound',
      'led_screens',
      'av_production',
      'speaker_talent',
      'performers',
      'kids_entertainer',
      'choreographer',
    ],
  },
  {
    key: 'logistics',
    label: 'Logistics',
    members: [
      'transportation',
      'security',
      'florist',
      'invitations_stationery',
      'planner_coordinator',
      'accommodation',
      'referee_official',
      'event_medic',
      'tour_activity',
      'tour_guide',
      'event_insurance',
      'personal_accident_insurance',
      'travel_insurance',
      'wellness_fitness',
      'wedding_paperwork',
      'travel_honeymoon',
    ],
  },
  {
    key: 'other',
    label: 'Other',
    members: ['gifts_and_giveaways', 'guest_booth', 'reveal_element', 'misc'],
  },
];

const CATEGORY_TO_GROUP: Record<VendorCategory, ServiceGroupKey> = (() => {
  const m = {} as Record<VendorCategory, ServiceGroupKey>;
  for (const g of SERVICE_GROUPS) {
    for (const member of g.members) {
      m[member] = g.key;
    }
  }
  return m;
})();

export function serviceGroupOf(category: VendorCategory): ServiceGroupKey {
  return CATEGORY_TO_GROUP[category];
}

/**
 * One picker option after collapsing legacy categories that DISPLAY the same.
 *
 * The admin taxonomy folds several legacy `VENDOR_CATEGORIES` pairs into a
 * single modern tile — photographer + videographer → "Photo & Video",
 * makeup_artist + hair_stylist → "HMUA", string_quartet + choir → "Choir".
 * When a surface renders those legacy keys with the live taxonomy labels, both
 * keys resolve to the SAME text and show up as two identical checkboxes/pills
 * (the "duplicate services" bug). This collapses them: same label → one option
 * carrying every folded key. The FIRST key is the primary/stored value; the
 * option is "on" when ANY of its keys is present (so a vendor whose legacy row
 * stored `videographer` still round-trips), and turning it off clears every
 * folded key. When labels are distinct (e.g. the in-code fallback labels), this
 * is a pass-through — one option per member, byte-identical to `members`.
 */
export type ServiceGroupOption = {
  label: string;
  /** The key written when this option is newly ticked. */
  primaryKey: VendorCategory;
  /** All legacy keys that render under this label (≥ 1, primary first). */
  keys: VendorCategory[];
};

export function groupDisplayOptions(
  members: ReadonlyArray<VendorCategory>,
  resolveLabel: (cat: VendorCategory) => string,
): ServiceGroupOption[] {
  const byLabel = new Map<string, ServiceGroupOption>();
  for (const cat of members) {
    const label = resolveLabel(cat);
    const existing = byLabel.get(label);
    if (existing) existing.keys.push(cat);
    else byLabel.set(label, { label, primaryKey: cat, keys: [cat] });
  }
  return [...byLabel.values()];
}

const CATEGORY_SET: ReadonlySet<string> = new Set(VENDOR_CATEGORIES);
const WEDDING_TILE_SET: ReadonlySet<string> = new Set(Object.keys(WEDDING_TILE_LABEL));

/**
 * Vendor profiles store services as `text[]` where canonical entries use the
 * enum key (e.g. "photographer") and custom entries store the raw label
 * (e.g. "Vintage car rental"). This resolves either to a human-readable
 * label so display sites don't have to branch.
 */
export function displayServiceLabel(service: string): string {
  if (CATEGORY_SET.has(service)) {
    return VENDOR_CATEGORY_LABEL[service as VendorCategory];
  }
  // C2 (2026-09-11): the granular canonical-service leaf (e.g. `host_mc`,
  // `live_band`) is a DIFFERENT, finer vocabulary than VENDOR_CATEGORY above
  // and was falling straight through to the humanised floor below —
  // `host_mc` → "Host Mc" instead of "Host / MC". `WEDDING_TILE_LABEL`
  // already carries the proper copy for every one of these leaves (pure map,
  // no DB round trip); consult it before humanising.
  if (WEDDING_TILE_SET.has(service)) {
    return WEDDING_TILE_LABEL[service as WeddingTile];
  }
  // ── NEVER PRINT A DATABASE KEY AT A COUPLE (2026-08-09) ───────────────────
  // This used to `return service` raw. `services` is a TEXT[] and already holds
  // canonical LEAF keys in production (`SetnaProd` advertises `pabati`), and
  // they are rendered straight onto the public shop page's "Services offered"
  // chips, the marketplace card, and into schema.org JSON-LD. So a couple —
  // and Google — saw `pre_nup_photographer`.
  //
  // The /open-shop picker now stores a leaf deliberately, which would have made
  // that universal instead of occasional, so it is fixed in the same change.
  //
  // Humanised, not looked up: the pretty name lives in
  // `canonical_service_schemas.display_name_en`, which needs a database round
  // trip this pure function cannot make. Callers that HAVE the taxonomy should
  // prefer its label; this is the floor, and "Pre Nup Photographer" is a far
  // better floor than the key. `displayServiceLabel` has no test pinning the
  // passthrough (checked), so nothing depended on the raw value.
  return service
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function isCanonicalService(service: string): boolean {
  return CATEGORY_SET.has(service);
}

/**
 * Hybrid-anonymity display name resolver — V2.1 brief amendment #2
 * (locked 2026-05-30 per CLAUDE.md "🔒 V2.1 BRIEF AMENDMENT #2 LOCKED"
 * row § 1(d) + § 7(f), and the canonical
 * `[[project_setnayan_vendor_hybrid_anonymity]]` memory rule).
 *
 * Rule (verbatim from canonical sources):
 *   - Free + Verified vendors: business name HIDDEN in marketplace
 *     cards + microsite + browse + wizard vendor-pick cards UNTIL they
 *     send their FIRST chat reply to any customer.
 *   - On first reply, `vendor_profiles.name_revealed_at` stamps with
 *     NOW() (DB trigger `reveal_vendor_name_on_chat` shipped in PR
 *     #662 / migration 20260530010000) and the name reveals GLOBALLY
 *     — for ALL customers, ALL browse, ALL future threads, ALL
 *     surfaces. NOT per-customer. NOT per-thread.
 *   - Pro + Enterprise vendors: full name visibility from day 1. The
 *     hybrid mechanic does NOT apply to them.
 *   - Once revealed, name cannot be re-hidden (vendor downgrade Pro
 *     → Free does NOT re-anonymize · once public, stays public).
 *
 * Placeholder format (verbatim from memory rule):
 *   - `<taxonomy label>` when no `location_city` is set.
 *   - `<taxonomy label> · <city>` when city present.
 *   - Taxonomy label resolves from the vendor's primary canonical
 *     service via `displayServiceLabel`. Falls back to a generic
 *     "Wedding Vendor" string when no primary service is available
 *     (extremely rare — only profiles with `services = []` hit this).
 *
 * NOT real `business_name`. NOT a generic "Verified Vendor" label.
 * NOT a Bark-style numeric ID (CLAUDE.md tenth 2026-05-28 row
 * explicitly retired the lead-broker `<taxonomy> #<id>` framing).
 *
 * Derivation contract (per migration header pragmatic note in
 * 20260530010000):
 *   - The canonical reveal trigger fires UNCONDITIONALLY on first
 *     vendor reply (gated only by `name_revealed_at IS NULL`) because
 *     the `tier_state` column the brief named was never shipped — the
 *     7th 2026-05-28 row lead-broker pivot introduced the design but
 *     the tenth 2026-05-28 row v2.1 brief lock retired it.
 *   - This helper therefore takes an explicit `isPaidTier` flag the
 *     caller derives from whatever subscription source it has
 *     available (Pro/Enterprise subscription state in app-layer · the
 *     marketplace surfaces have no subscription join today so they
 *     pass `false`; the canonical hybrid contract still holds because
 *     the placeholder only renders while `name_revealed_at IS NULL`
 *     AND `isPaidTier === false`).
 *
 * Cross-references:
 *   - CLAUDE.md 2026-05-30 row · canonical spec.
 *   - project_setnayan_vendor_hybrid_anonymity memory rule.
 *   - Iteration 0006 Vendors Management (canonical column home).
 *   - Iteration 0019 Communications (DB trigger lives on
 *     chat_messages INSERT · vendor sender_role gate).
 *   - Iteration 0022 Vendor Dashboard (vendor-side banner explaining
 *     the mechanic + Open chat inbox CTA).
 */
export type VendorAnonymityInput = {
  /**
   * Real business_name from vendor_profiles. Surfaced when the name
   * is revealed; replaced by the taxonomy + city placeholder while
   * hidden.
   */
  business_name: string | null;
  /**
   * Timestamp stamped by `reveal_vendor_name_on_chat` trigger on
   * first vendor chat reply. NULL = name hidden (Free + Verified
   * pre-first-reply). Non-NULL = name revealed globally.
   */
  name_revealed_at: string | null;
  /**
   * TRUE when vendor's subscription tier is Pro or Enterprise — these
   * tiers retain full name visibility from day 1 per the canonical
   * rule. FALSE for Free + Verified (the hybrid-anonymity mechanic
   * applies). Defaults to FALSE if the caller has no subscription
   * data to source from; the placeholder still renders the safe
   * value when name_revealed_at is also NULL.
   */
  isPaidTier?: boolean;
  /**
   * TRUE when `vendor_profiles.verification_state === 'verified'`.
   *
   * The "OPEN IT UP" lock (owner 2026-07-22 · Vendor_Subscription_Ladder_
   * 2026-07-22 §3): **a vendor's NAME is never gated.** A verified vendor is an
   * "already-qualified" business — couples must always see who's there, on
   * EVERY tier, from day 1. So a verified vendor's real `business_name` reveals
   * regardless of tier or `name_revealed_at`. This is the load-bearing reveal
   * signal now — NOT tier — because a verified vendor on the free plan carries
   * `tier_state='free'` (verification never changes tier_state), so keying the
   * reveal on tier alone would leave real verified vendors anonymized.
   *
   * Conversely, an UNVERIFIED vendor (this flag false) never reveals via this
   * path — the smallest safe scope: surfaces that don't gate on
   * verification_state (some working-set / relationship surfaces) still show the
   * placeholder for unverified vendors, so the de-gate can't over-expose them.
   * Defaults to FALSE when the caller has no verification data to source from.
   */
  is_verified?: boolean;
  /**
   * vendor.services[0] — the primary canonical_service used to derive
   * the taxonomy half of the placeholder. NULL when the vendor has no
   * services on file (falls through to a generic 'Wedding Vendor'
   * label so the placeholder still reads as a real category).
   */
  primary_canonical_service: string | null;
  /**
   * vendor_profiles.location_city — appended after the taxonomy
   * label when present, separated by " · ". When NULL, only the
   * taxonomy label renders.
   */
  location_city: string | null;
  /**
   * vendor_profiles.services full array. Used to apply the **venue
   * exception** per CLAUDE.md 2026-05-30 refinement row: Ceremony +
   * Reception Venues (services overlap with ['religious_venue',
   * 'venue']) ALWAYS show real business_name regardless of tier or
   * reveal timestamp. Physical-place + GMB-listed venues anonymizing
   * breaks search + makes admin-seeded famous venues (Conrad · Shangri-
   * La · Cebu Marriott · etc. from migration `20260529000000`)
   * pointless. NULL or omitted = no venue check (legacy callers).
   */
  services?: ReadonlyArray<string> | null;
  /**
   * vendor_profiles.screen_name — Bark-format stored anonymized name
   * per CLAUDE.md 2026-05-30 refinement row (e.g. "Manila Wedding
   * Photographer #4218"). Generated at signup by
   * `generate_screen_name_for_vendor()` function (migration
   * `20260714000000`) + persists forever once stamped. When present,
   * surfaces use this instead of the legacy computed taxonomy-and-city
   * placeholder, giving a stable identifier with monotonic ID per
   * (city, canonical_service) namespace. NULL or omitted = fall through
   * to the legacy computed placeholder for backward compat with
   * vendors that pre-date the screen_name backfill OR have empty
   * services arrays.
   */
  screen_name?: string | null;
};

/**
 * Venue canonical_services that ALWAYS show real business_name regardless
 * of tier or reveal timestamp. Per CLAUDE.md 2026-05-30 refinement row
 * "the only vendors that will have no screen names are the Ceremony and
 * Reception Venues. We will let them keep their names." Reasoning:
 * physical-place + GMB-listed venues anonymizing breaks search · couples
 * search "Manila Cathedral" or "Conrad Manila" by name · admin-seeded
 * famous venues from migration `20260529000000_venue_directory_seed.sql`
 * (Cebu Marriott · Shangri-La · Solaire · Sofitel · etc.) are pointless
 * to surface as anonymized taxonomy stubs. Multi-service vendors with
 * venue + catering bundle stay venue (real name) since the venue role
 * is canonical.
 */
const VENUE_EXEMPT_SERVICES: ReadonlyArray<string> = ['religious_venue', 'venue'];

/**
 * TRUE when vendor's services array overlaps with the venue exemption
 * list. Internal helper for `isVendorNameRevealed` — exposed as a
 * standalone export so callers can branch on the exception independently
 * (e.g., admin moderation UIs that want to highlight venue rows).
 */
export function isVendorVenueExempt(
  services: ReadonlyArray<string> | null | undefined,
): boolean {
  if (!services || services.length === 0) return false;
  for (const s of services) {
    if (VENUE_EXEMPT_SERVICES.includes(s)) return true;
  }
  return false;
}

/**
 * Derived value: TRUE when the vendor's name should render
 * unredacted across all surfaces. FALSE when surfaces should render
 * the anonymized placeholder (taxonomy + city OR stored screen_name).
 *
 * Single source of truth so /v/[slug], /vendors, the wizard grid
 * card, and the vendor-dashboard banner all branch identically.
 *
 * Order of checks (any one wins):
 *   1. Venue exception — services overlap with religious_venue / venue
 *      (per CLAUDE.md 2026-05-30 refinement row).
 *   2. Verified vendor — the "open it up" lock (2026-07-22): a verified
 *      vendor's name is NEVER gated, on any tier, from day 1.
 *   3. Paid tier flag — the tier declares nameMode 'true' (Supplier Plus and up · and
 *      the de-gated Verified tier). Belt-and-suspenders with (2).
 *   4. Reveal timestamp — first vendor chat reply stamped name_revealed_at.
 */
export function isVendorNameRevealed(
  input: Pick<
    VendorAnonymityInput,
    'name_revealed_at' | 'isPaidTier' | 'services' | 'is_verified'
  >,
): boolean {
  if (isVendorVenueExempt(input.services)) return true;
  if (input.is_verified) return true; // "open it up" — verified name never gated
  if (input.isPaidTier) return true;
  return input.name_revealed_at !== null;
}

/**
 * Resolves the display name surfaces should render for a vendor at
 * this moment in time. Returns the real `business_name` when the
 * hybrid-anonymity gate allows it, OR a taxonomy + city placeholder
 * while the name is hidden.
 *
 * Surfaces call this helper instead of reading `vendor.business_name`
 * directly so the hybrid mechanic stays DRY across the marketplace
 * card · the vendor microsite hero + JSON-LD name field · the wizard
 * vendor-pick grid card · and any future surface that joins through
 * vendor_profiles.
 *
 * The empty-string `business_name` fallback ('Vendor') matches the
 * legacy fallback the VendorCard hero used pre-2026-05-30; we keep
 * the literal so this swap is a zero-behavior-change refactor on the
 * already-revealed path.
 */
export function resolveVendorDisplayName(input: VendorAnonymityInput): string {
  // 🏷 A SHOP SHOWS ITS REAL NAME EVERYWHERE (owner ruling 2026-11-16 (15), widening 7fbff0cd item 9 from the explore
  // card to every surface): an UNVERIFIED shop is named by its stored business name on the public shop page, its
  // <title>/metadata, the marketplace cards and everywhere else — only the check and the Verified seal are missing.
  // No "<City> <Category> #N" screen name and no "<Service> · <City>" stub while a real name is on file.
  const real = (input.business_name ?? '').trim();
  if (real.length > 0) return real;
  if (isVendorNameRevealed(input)) return 'Supplier';
  // Prefer the stored screen_name (Bark format with monotonic ID per
  // (city, canonical_service) namespace per CLAUDE.md 2026-05-30
  // refinement row · e.g., "Manila Wedding Photographer #4218") when
  // available. Migration `20260714000000` generates this at signup +
  // backfills existing Free/Verified non-venue rows. Falls through to
  // the legacy taxonomy-and-city computed placeholder for null or empty
  // screen_name (pre-backfill rows OR vendors signed up before the
  // migration shipped).
  if (input.screen_name && input.screen_name.length > 0) {
    return input.screen_name;
  }
  const taxonomyLabel = input.primary_canonical_service
    ? displayServiceLabel(input.primary_canonical_service)
    : 'Wedding Vendor';
  return input.location_city
    ? `${taxonomyLabel} · ${input.location_city}`
    : taxonomyLabel;
}

/**
 * TRUE only when a surface has no real shop name to draw (no business name on file, or the read withheld it), so the
 * label `resolveVendorDisplayName` returned is a stand-in. Since ruling 2026-11-16 (15) this is NOT "the shop is
 * unverified" — an unverified shop with a name is named.
 */
export function isShopNameWithheld(input: Pick<VendorAnonymityInput, 'business_name'>): boolean {
  return (input.business_name ?? '').trim().length === 0;
}

/**
 * Generic placeholder shown when a vendor/service has no usable photo.
 * Bundled in /public so it's always available — no external dependency,
 * never rate-limited. Used by the marketplace card + the category picker.
 */
export const VENDOR_PLACEHOLDER_PHOTO = '/placeholders/vendor.webp';
