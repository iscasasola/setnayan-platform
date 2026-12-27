import type { UgatSchemaClaim } from './schema-claims';

/**
 * lib/ugat/graph.ts — the STATIC map registry for the Ugat Console (slice 1).
 *
 * This is a faithful, code-only port of the verified corpus prototype
 * (03_Strategy/Jarvis_Console_Prototype_2026-07-04.html · 8 design laws) — the
 * platform type-level map, its type visual vocabulary, the 12-chain joints
 * audit, and the 2026-07-04/05 health findings. It carries NO live data: the
 * nine node COUNTS + the entity table rows are fetched live in lib/ugat/data.ts
 * and merged in at render time.
 *
 * WHY STATIC IS CORRECT HERE (slice-1 scope, deliberate):
 *   - The joint/edge cards document the SCHEMA (which table implements a bond,
 *     which column, which RLS guard). That is correct until the schema changes,
 *     exactly like a data-dictionary — not a live telemetry read.
 *   - The health findings are a frozen registry from the 2026-07-04/05 audit.
 *     The panel is labelled "as of the 2026-07-05 audit — live telemetry
 *     coming"; slice 2 wires the live signal.
 *   - Only the PLATFORM (type-level) scope ships in slice 1. Per-event and
 *     per-vendor row scopes are slice 2, so only the `platform` layout is here.
 *
 * The nine type nodes and their bindings mirror the schema confirmed live on
 * setnayan-prod (2026-07-04): users · events · guests · vendor_profiles ·
 * vendor_services · orders · chat_threads · billing (vendor_subscriptions +
 * token balances) · the taxonomy tree (service_categories +
 * canonical_service_taxonomy + canonical_service_schemas + onboarding_refinements).
 */

/* ── entity types (the warm-to-cool hue family from the prototype) ── */
export type UgatEntityType =
  | 'user'
  | 'event'
  | 'guest'
  | 'vendor'
  | 'service'
  | 'order'
  | 'thread'
  | 'billing'
  | 'taxonomy'
  | 'community'
  | 'papic'
  | 'person'
  | 'package'
  | 'proposal'
  | 'contract'
  | 'availability'
  | 'geography'
  | 'seatplan'
  | 'runofshow'
  | 'livestudio'
  | 'gallery'
  | 'signoff'
  | 'colourgrant'
  | 'march'
  | 'inspirationpart'
  | 'supplierscan'
  | 'makersub'
  | 'papicpending';

/** Which live count key drives each type node (see lib/ugat/data.ts). */
export type UgatCountKey = UgatEntityType;

export interface UgatTypeMeta {
  /** Stable node id used across the map, cards and health/joint indices. */
  id: string;
  type: UgatEntityType;
  /** Node label on the map + card. */
  name: string;
  /** Short lifecycle/role blurb shown under the count. */
  blurb: string;
  /** Which live count in UgatCounts fills this node. */
  countKey: UgatCountKey;
  /** Lucide-ish icon key (see UGAT_ICON_PATHS). */
  icon: string;
  /** CSS var for the type hue + its tint (scoped inside the dark canvas). */
  color: string;
  colorBg: string;
  /** Verb-labelled edges to other type nodes (drawn on the platform map). */
  edges: Array<{ verb: string; to: string }>;
  /** A couple of documented columns, surfaced on the card. */
  fields: Array<{ key: string; name: string; note: string }>;
  /** Which live table this node counts / links to a real admin surface. */
  table: string;
  /** In-app cross-link target (the console navigates the admin, never replaces it). */
  href?: string;
  /** Precomputed platform-scope position in graph space. */
  x: number;
  y: number;
}

/**
 * The nine platform type nodes + their static bindings. Positions match the
 * prototype's `LAYOUTS.platform` so the ported map reads identically.
 */
export const UGAT_TYPES: UgatTypeMeta[] = [
  {
    id: 'TYPE-USERS',
    type: 'user',
    name: 'Users',
    blurb: 'accounts · hosts, co-planners, vendor members, claimed guests',
    countKey: 'user',
    icon: 'user',
    color: 'var(--ug-e-user)',
    colorBg: 'var(--ug-e-user-bg)',
    table: 'users',
    href: '/admin/users',
    x: 520,
    y: 120,
    fields: [
      { key: 'pk', name: 'user_id', note: 'S89U-…' },
      { key: '', name: 'email', note: 'unique, not null' },
    ],
    edges: [
      { verb: 'host events', to: 'TYPE-EVENTS' },
      { verb: 'are members of', to: 'TYPE-VENDORS' },
      { verb: 'claimed from', to: 'TYPE-GUESTS' },
      { verb: 'sit in', to: 'TYPE-THREADS' },
    ],
  },
  {
    id: 'TYPE-EVENTS',
    type: 'event',
    name: 'Events',
    blurb: 'weddings + the wider event market',
    countKey: 'event',
    icon: 'heart',
    color: 'var(--ug-e-event)',
    colorBg: 'var(--ug-e-event-bg)',
    table: 'events',
    href: '/admin/events',
    x: 520,
    y: 300,
    fields: [
      { key: 'pk', name: 'event_id', note: 'S89E-…' },
      { key: '', name: 'event_join_tokens.token', note: 'rotatable (regenerateInviteQr)' },
    ],
    edges: [
      { verb: 'hosted by', to: 'TYPE-USERS' },
      { verb: 'have', to: 'TYPE-GUESTS' },
      { verb: 'book', to: 'TYPE-VENDORS' },
      { verb: 'activate', to: 'TYPE-SERVICES' },
      { verb: 'generate', to: 'TYPE-ORDERS' },
      { verb: 'preferences & refinement picks', to: 'TYPE-TAXONOMY' },
    ],
  },
  {
    id: 'TYPE-GUESTS',
    type: 'guest',
    name: 'Guests',
    blurb: 'invited → RSVP’d → may claim an account',
    countKey: 'guest',
    icon: 'users',
    color: 'var(--ug-e-guest)',
    colorBg: 'var(--ug-e-guest-bg)',
    table: 'guests',
    x: 250,
    y: 420,
    fields: [
      { key: 'pk', name: 'guest_id', note: 'S89G-…' },
      { key: 'fk', name: 'event_id', note: 'not null' },
      { key: '', name: 'user_id', note: '— column does not exist' },
    ],
    edges: [
      { verb: 'belong to', to: 'TYPE-EVENTS' },
      { verb: 'may become', to: 'TYPE-USERS' },
    ],
  },
  {
    id: 'TYPE-VENDORS',
    type: 'vendor',
    name: 'Vendors',
    blurb: 'vendor orgs · free-during-launch profiles',
    countKey: 'vendor',
    icon: 'building',
    color: 'var(--ug-e-vendor)',
    colorBg: 'var(--ug-e-vendor-bg)',
    table: 'vendor_profiles',
    href: '/admin/vendors',
    x: 800,
    y: 300,
    fields: [
      { key: 'pk', name: 'vendor_profile_id', note: 'S89V-…' },
      { key: '', name: 'tier_state', note: 'denormalized ⚠' },
    ],
    edges: [
      { verb: 'staffed by', to: 'TYPE-USERS' },
      { verb: 'publish', to: 'TYPE-SERVICES' },
      { verb: 'booked at', to: 'TYPE-EVENTS' },
      { verb: 'carry', to: 'TYPE-BILLING' },
      { verb: 'answer in', to: 'TYPE-THREADS' },
    ],
  },
  {
    id: 'TYPE-SERVICES',
    type: 'service',
    name: 'Service cards',
    blurb: 'vendor cards + SETNAYAN in-app cards',
    countKey: 'service',
    icon: 'tag',
    color: 'var(--ug-e-service)',
    colorBg: 'var(--ug-e-service-bg)',
    table: 'vendor_services',
    x: 800,
    y: 470,
    fields: [
      { key: 'pk', name: 'vendor_service_id', note: 'S89S-…' },
      { key: '', name: 'category', note: 'bare TEXT 🔴 no-FK' },
    ],
    edges: [
      { verb: 'published by', to: 'TYPE-VENDORS' },
      { verb: 'activate via', to: 'TYPE-ORDERS' },
      { verb: 'tagged to one leaf', to: 'TYPE-TAXONOMY' },
    ],
  },
  {
    id: 'TYPE-ORDERS',
    type: 'order',
    name: 'Orders & activations',
    blurb: 'apply → pay → activate (eventSkuActive)',
    countKey: 'order',
    icon: 'receipt',
    color: 'var(--ug-e-order)',
    colorBg: 'var(--ug-e-order-bg)',
    table: 'orders',
    href: '/admin/payments',
    x: 560,
    y: 470,
    fields: [
      { key: 'pk', name: 'order_id', note: 'S89O-…' },
      { key: '', name: 'service_key', note: 'TEXT ⚠ no-FK' },
    ],
    edges: [
      { verb: 'activate', to: 'TYPE-SERVICES' },
      { verb: 'raised on', to: 'TYPE-EVENTS' },
    ],
  },
  {
    id: 'TYPE-THREADS',
    type: 'thread',
    name: 'Threads',
    blurb: 'couple ↔ vendor — answering is free',
    countKey: 'thread',
    icon: 'chat',
    color: 'var(--ug-e-thread)',
    colorBg: 'var(--ug-e-thread-bg)',
    table: 'chat_threads',
    x: 260,
    y: 210,
    fields: [
      { key: 'pk', name: 'thread_id', note: 'S89T-…' },
      { key: 'uq', name: '(event_id,vendor_profile_id)', note: 'UNIQUE' },
    ],
    edges: [
      { verb: 'connect', to: 'TYPE-USERS' },
      { verb: 'and', to: 'TYPE-VENDORS' },
    ],
  },
  {
    id: 'TYPE-BILLING',
    type: 'billing',
    name: 'Billing',
    blurb: 'supplier subscriptions (org) · token balances dormant',
    countKey: 'billing',
    icon: 'wallet',
    color: 'var(--ug-e-billing)',
    colorBg: 'var(--ug-e-billing-bg)',
    table: 'vendor_subscriptions',
    href: '/admin/subscriptions',
    x: 1040,
    y: 300,
    fields: [
      { key: 'pk', name: 'purchase_id', note: 'S89B-…' },
      { key: '', name: 'sku_code', note: 'TEXT ⚠ no-FK' },
    ],
    edges: [{ verb: 'subscriptions of', to: 'TYPE-VENDORS' }],
  },
  {
    id: 'TYPE-TAXONOMY',
    type: 'taxonomy',
    name: 'Taxonomy',
    blurb: 'the shared language where preferences meet service cards',
    countKey: 'taxonomy',
    icon: 'layers',
    color: 'var(--ug-e-tax)',
    colorBg: 'var(--ug-e-tax-bg)',
    table: 'canonical_service_taxonomy',
    href: '/admin/categories',
    x: 1060,
    y: 470,
    fields: [
      { key: 'pk', name: 'tile_id', note: 'real FK anchor' },
      { key: '', name: 'folder_id', note: 'DENORM ⚠ no FK' },
      { key: '', name: 'leaf_key', note: 'string, cards glue to it 🔴' },
      { key: '', name: 'coarse_category', note: 'tier-2 → the vendor_category its bookings are filed as (③0-c)' },
      { key: '', name: 'one_per_event', note: 'tier-2 switch: a couple books ONE of it per event (owner 2026-10-29) — drives event_vendors.hard_single_group' },
      { key: '', name: 'hint_en', note: 'service_categories: the ⓘ text of a group or category, written on /admin/categories (owner 2026-10-31) — Find\u2019s ⓘ reads it first, never hidden · canonical_service_schemas: a service\u2019s one-line ⓘ definition, same field (plan D4, 2026-11-07) — empty = no ⓘ, read by lib/service-definitions.server.ts' },
      { key: '', name: 'sort_order', note: 'a service\u2019s place among its category on /admin/categories (Order \u25be, ③b); other readers still list A\u2013Z' },
      { key: '', name: 'availability_style', note: 'how a SERVICE books \u2014 one of seven (day \u00b7 order \u00b7 hour \u00b7 piece \u00b7 time \u00b7 night \u00b7 none, owner 2026-11-17; lib/availability-styles.ts), CHECK-held; NULL = Not set, never day. Set on /admin/categories (Availability plan step 2); read through getTaxonomy(), nothing outside admin reads it yet' },
      { key: '', name: 'merged_into', note: 'a folded SERVICE\u2019s forward (merge_canonical_service): the row stays hidden so an old key resolves \u2014 T1 folded 41 (16 Nov 2026)' },
      { key: '', name: 'merged_into_category_id', note: 'service_categories: a folded CATEGORY\u2019s forward \u2014 first written by T1 part 2 (20271350082350, 13 categories); the row stays hidden, never deleted. Code mirror: MERGED_TILES / forwardTile() in lib/taxonomy.ts' },
    ],
    edges: [
      { verb: 'preferences', to: 'TYPE-EVENTS' },
      { verb: 'tags cards', to: 'TYPE-SERVICES' },
    ],
  },
  {
    // Samahan (Tagalog: an association / a group one belongs to). Scoped to
    // COMMUNITIES only — deliberately not "People & Samahan". The person spine
    // (people / person_connections / dependents) is a separate concern behind a
    // counsel gate; folding both under one node would give the map two
    // contradictory ideas of what a "person" is.
    id: 'TYPE-SAMAHAN',
    type: 'community',
    name: 'Group',
    blurb: 'private groups — barkada · parish · clan · org',
    countKey: 'community',
    icon: 'group',
    color: 'var(--ug-e-community)',
    colorBg: 'var(--ug-e-community-bg)',
    table: 'communities',
    x: 250,
    y: 60,
    fields: [
      { key: 'pk', name: 'community_id', note: 'UUID · public_id S89C-…' },
      { key: '', name: 'kind', note: 'barkada · parish · clan · org · other' },
      { key: '', name: 'archived', note: 'soft-retire, never deleted' },
    ],
    edges: [
      { verb: 'members', to: 'TYPE-USERS' },
      { verb: 'owns', to: 'TYPE-EVENTS' },
    ],
  },
  {
    /**
     * PAPIC — the candid-capture subsystem. 17 tables, the largest single
     * cluster on the platform and the first concept promoted off the
     * map-backlog (2026-07-30).
     *
     * ⚠ NAMING LOCK SUPERSEDED. This said "the two product types are Papic
     * Pool and Papic One". Owner 2026-08-11, restated 2026-08-26: *"we do not
     * have papic one or papic pool. no 2 ways of papic service. just 1."*
     * There is ONE product, Papic. Giving one camera its own shots is a
     * FEATURE of it — a floor on what that camera can spend, never a ceiling,
     * and never a second thing to buy.
     * Never print "Papic Guest" as a product name. Several TABLES still carry
     * the older `papic_guest_*` naming (`papic_guest_captures`,
     * `papic_guest_orders`) — table names are facts and are cited as-is, but
     * they are not product names.
     *
     * `paparazzi_seats` is the hub (6 inbound FKs), not `papic_photos`: a seat
     * is the unit of entitlement, and captures hang off it.
     */
    id: 'TYPE-PAPIC',
    type: 'papic',
    name: 'Papic',
    blurb: 'candid capture — seats, captures, missions',
    countKey: 'papic',
    icon: 'camera',
    color: 'var(--ug-e-papic)',
    colorBg: 'var(--ug-e-papic-bg)',
    table: 'paparazzi_seats',
    x: 420,
    y: 620,
    fields: [
      { key: 'pk', name: 'paparazzi_seats.seat_id', note: 'the unit of entitlement' },
      { key: 'fk', name: 'event_id', note: 'CASCADE — seats die with the event' },
      { key: '', name: 'papic_photos', note: '39 cols · the capture table' },
    ],
    edges: [
      { verb: 'scoped to', to: 'TYPE-EVENTS' },
      { verb: 'claimed by', to: 'TYPE-USERS' },
      { verb: 'captures', to: 'TYPE-GUESTS' },
      { verb: 'paid via', to: 'TYPE-ORDERS' },
      { verb: 'missions for', to: 'TYPE-VENDORS' },
    ],
  },
  {
    /**
     * PERSON — the person spine: who someone IS, independent of any one event.
     *
     * THREE backlog rows collapse here: `people` (the node), `person_*`
     * (connections + stewardships + story items) and `dependents`. Splitting
     * them would put three nodes on the map for one concept and start the slide
     * from a concept map toward an ERD.
     *
     * ⚠ `households` was assumed to belong here and DID NOT. Its only foreign
     * key was `event_id → events` — an event-scoped guest grouping, not a
     * person-spine concept. Caught only by reading the live FKs, which is the
     * whole argument for claim-checking a map instead of describing one. It
     * then turned out to hold no rows, no product reader and no writer in the
     * eleven weeks since it shipped. DROPPED 2026-08-01 (owner: "just remove
     * it") once its one real dependency — a canary in
     * `event-member-self-join.db.test.ts` — was moved onto `guests`, which
     * carries actual names and so asserts more than the empty table did.
     *
     * ⚠ EMPTY AND COUNSEL-GATED, DELIBERATELY MAPPED ANYWAY. `people` holds
     * zero rows today and the family-tree work is waiting on legal review. It
     * is on the map because the map documents CONCEPTS, and a concept that
     * exists in the schema and in the build plan is real whether or not a row
     * has landed. The count will read 0 until it doesn't — which is the honest
     * rendering, and the same reason an unprobed edge stays unlit rather than
     * green.
     *
     * ⚠ NOT THE SAME AS A GUEST. A guest is event-scoped and may never have an
     * account; a person is the durable identity a guest can be resolved TO. The
     * bond between them is a claim (joint J2), and a claim is `pending_review`
     * until a host confirms it — the guest is provisional until then. Reading
     * `people` as "guests with accounts" inverts that.
     */
    id: 'TYPE-PERSON',
    type: 'person',
    name: 'Person',
    blurb: 'the durable identity — connections · households · dependents',
    countKey: 'person',
    icon: 'user',
    color: 'var(--ug-e-person)',
    colorBg: 'var(--ug-e-person-bg)',
    table: 'people',
    x: 60,
    y: 260,
    fields: [
      { key: 'pk', name: 'person_id', note: 'the durable identity, not event-scoped' },
      { key: '', name: 'claimed_by_user_id', note: 'null until an account claims this person' },
      { key: '', name: 'in_memoriam', note: 'memorial flag — a person outlives their account' },
    ],
    edges: [
      { verb: 'is', to: 'TYPE-USERS' },
      { verb: 'resolves', to: 'TYPE-GUESTS' },
    ],
  },
  {
    /**
     * PACKAGE — what a vendor SELLS, authored once and offered many times.
     * Owned by the vendor, not by any event.
     *
     * The cluster branches: `vendor_package_items` hang off a package, and
     * `vendor_package_item_options` hang off an item — and an item can itself
     * hang off an OPTION (`parent_option_id`). So the shape is a tree, not a
     * flat list, which is how "pick a lunch, then pick its drink" is modelled.
     */
    id: 'TYPE-PACKAGE',
    type: 'package',
    name: 'Package',
    blurb: 'what a vendor sells — items branching into options',
    countKey: 'package',
    icon: 'layers',
    color: 'var(--ug-e-deal)',
    colorBg: 'var(--ug-e-deal-bg)',
    table: 'vendor_packages',
    x: 1040,
    y: 620,
    fields: [
      { key: 'pk', name: 'package_id', note: 'authored by the vendor, reused across events' },
      { key: 'fk', name: 'vendor_profile_id', note: 'the only owner — a package is never event-scoped' },
    ],
    edges: [{ verb: 'sold by', to: 'TYPE-VENDORS' }],
  },
  {
    /**
     * PROPOSAL — what a vendor offers ONE couple for ONE event.
     *
     * ⚠ A PROPOSAL NEED NOT COME FROM A PACKAGE. It reaches one only through
     * `template_id → vendor_proposal_templates → default_package_id`, and
     * `template_id` is NULLABLE. A freehand proposal is a first-class case, so
     * any code that assumes "every proposal has a package behind it" is wrong.
     */
    id: 'TYPE-PROPOSAL',
    type: 'proposal',
    name: 'Proposal',
    blurb: 'what a vendor offers one couple — amendable after sending',
    countKey: 'proposal',
    icon: 'tag',
    color: 'var(--ug-e-deal)',
    colorBg: 'var(--ug-e-deal-bg)',
    table: 'vendor_proposals',
    x: 860,
    y: 700,
    fields: [
      { key: 'pk', name: 'proposal_id', note: 'one vendor offering one event' },
      { key: 'fk', name: 'template_id', note: 'NULLABLE — the only path to a package, and it is optional' },
      { key: '', name: 'status', note: 'the offer lifecycle' },
    ],
    edges: [
      { verb: 'offers', to: 'TYPE-EVENTS' },
      { verb: 'drawn from', to: 'TYPE-PACKAGE' },
    ],
  },
  {
    /**
     * CONTRACT — what both sides sign.
     *
     * 🚨 THE DEAL CHAIN BREAKS HERE, and the owner has called it a defect to fix
     * (2026-08-01) rather than a quirk to live with. A contract carries
     * `event_vendor_id` (the booking) and `order_id` (the money) and has NO
     * COLUMN referencing the proposal it came from — see J27's `no_column`
     * claim, which is asserted so this annotation FAILS the day the link lands.
     *
     * The consequence is not academic: proposals are amendable after sending
     * (`proposal_amendments`, with its own line items), so "what did they
     * actually agree to?" cannot be answered from a signed contract row. The
     * order amount is the only surviving trace, and it cannot distinguish a
     * package from an amended one that happens to total the same.
     */
    id: 'TYPE-CONTRACT',
    type: 'contract',
    name: 'Contract',
    blurb: 'what both sides sign — bound to the booking, not to the offer',
    countKey: 'contract',
    icon: 'receipt',
    color: 'var(--ug-e-deal)',
    colorBg: 'var(--ug-e-deal-bg)',
    table: 'vendor_contracts',
    x: 660,
    y: 760,
    fields: [
      { key: 'pk', name: 'contract_id', note: 'the signed artefact' },
      { key: 'fk', name: 'event_vendor_id', note: 'the booking it binds' },
      { key: 'fk', name: 'order_id', note: 'the money — nullable' },
    ],
    edges: [
      { verb: 'binds', to: 'TYPE-VENDORS' },
      { verb: 'settles', to: 'TYPE-ORDERS' },
    ],
  },
  {
    /**
     * VENDOR AVAILABILITY — who gets a finite day.
     *
     * The only place in the schema deciding a RIVALROUS resource. Everything
     * else under VENDOR describes what a vendor IS or SELLS and reads
     * concurrently without conflict; this decides who gets the date, and it
     * owns concurrency machinery that exists nowhere else — deterministic
     * `FOR UPDATE` ordering against deadlock, a partial unique index for
     * idempotent re-acquire, and a capacity number.
     *
     * ⚠ SCOPED BY CONCEPT, NOT BY PREFIX. `vendor_calendar_blocks` and
     * `vendor_calendar_day_states` do NOT match `vendor_schedule_%` and are the
     * gates deciding whether a date is bookable at all. A prefix-scoped node
     * would ship with its two most decision-bearing tables missing — which is
     * why this node had to be drawn deliberately rather than derived.
     *
     * ⚠ UNPROVEN, NOT BUILT. 1 booking row against 45 `event_vendors`, and four
     * of the six tables at zero. The mechanism is effectively unexercised in
     * production, so its behaviour under contention has never actually happened.
     */
    id: 'TYPE-AVAILABILITY',
    type: 'availability',
    name: 'Availability',
    blurb: 'who gets a finite day — pools, blocks, day states',
    countKey: 'availability',
    icon: 'link',
    color: 'var(--ug-e-avail)',
    colorBg: 'var(--ug-e-avail-bg)',
    table: 'vendor_schedule_pools',
    x: 1040,
    y: 140,
    fields: [
      { key: 'pk', name: 'pool_id', note: 'the bookable unit — a vendor may run several' },
      { key: '', name: 'daily_booking_capacity', note: 'checked inside acquire_schedule_pools(), not by a constraint' },
      { key: '', name: 'is_active', note: 'the closed switch — see J29 for what it did NOT do until 2026-08-01' },
    ],
    edges: [
      { verb: 'held by', to: 'TYPE-VENDORS' },
      { verb: 'books', to: 'TYPE-EVENTS' },
    ],
  },
  {
    /**
     * GEOGRAPHY — the shared region vocabulary.
     *
     * Not a vendor concept and not an event concept: ~11 tables across four
     * different existing nodes join to it BY TEXT, so filing it under any one
     * of them makes a shared vocabulary that node's private property and hides
     * the drift from everyone else.
     *
     * 🚨 EXACTLY ONE FOREIGN KEY IN THE ENTIRE DATABASE POINTS AT `regions`
     * (`wedding_destinations.region_code`, asserted in J31). Every other
     * reference — `events.region`, `vendor_profiles.hq_region`, the market and
     * pricing bands — is unenforced text. This is the tiles-vs-categories shape
     * again, one join further out.
     *
     * ⚠ AND IT HAS ALREADY BITTEN ONCE, in a way worth remembering rather than
     * fearing: the retired `token_burn_bands` table carried long-form slugs
     * (`central_luzon`, `davao_region`) against a `regions` table using short
     * form (`c-luzon`, `davao`). It mis-keyed six regions and UNDERCHARGED
     * them. It was fixed on 2026-07-01 by collapsing onto `regions.burn_band`,
     * and the dead table still sits in prod holding 10 of 20 rows that match no
     * real region. Nothing reads it — verified — so the drift is inert, but it
     * is a loaded gun for anyone who greps the schema and trusts what they find.
     */
    id: 'TYPE-GEOGRAPHY',
    type: 'geography',
    name: 'Geography',
    blurb: 'the shared region vocabulary — joined by text almost everywhere',
    countKey: 'geography',
    icon: 'globe',
    color: 'var(--ug-e-geo)',
    colorBg: 'var(--ug-e-geo-bg)',
    table: 'regions',
    x: 300,
    y: 760,
    fields: [
      { key: 'pk', name: 'slug', note: 'SHORT form (c-luzon, davao, car) — the only correct spelling' },
      { key: '', name: 'burn_band', note: 'the single source for region token pricing since 2026-07-01' },
    ],
    edges: [{ verb: 'locates', to: 'TYPE-EVENTS' }],
  },
  {
    /**
     * SEAT PLAN — the WHERE. Tables, chairs, who sits in them, and the room
     * they sit in.
     *
     * Geometry is NOT split from placement, and both investigations reached
     * that independently: one file writes both, one RPC reads both, and
     * auto-seat consumes the floor plan's priority order alongside the table
     * and assignment rows. `event_floor_*` alone is not a concept anyone names.
     *
     * 🚨 GUEST READS DO NOT GO THROUGH RLS — the single most important thing on
     * this node. `event_tables` and `event_seat_assignments` grant anon nothing
     * (five policies each, all `authenticated`), yet /find-my-table, /seat and
     * /hub correctly show a guest their table. They read through anon-executable
     * SECURITY DEFINER RPCs (`public_seat_lookup`, `public_venue_scene`). An
     * RLS-only audit concludes "guests cannot see their seat" — FALSE — and
     * misses that the real exposure surface is the function body, not the policy.
     * That discovery is what triggered the 2026-08-01 anon-RPC audit.
     *
     * ⚠ THE PUBLISH GATE LIVES ONLY IN FUNCTION BODIES. `event_floor_plan
     * .published_at` and `event_walkthrough_zones.published_at` are enforced
     * inside the RPCs; no policy references either. A new reader that forgets
     * the check fails OPEN and serves an unpublished seat plan.
     *
     * ⚠ `seating_editor_locks` LOOKS DEAD AND IS FULLY LIVE. A grep for the
     * table name finds only tests — all access runs through four SECURITY
     * DEFINER RPCs (acquire / refresh / release / assert), driven by a 30-second
     * heartbeat and asserted before every write. It was nearly deleted on the
     * strength of that grep.
     */
    id: 'TYPE-SEATPLAN',
    type: 'seatplan',
    name: 'Seat Plan',
    blurb: 'the WHERE — tables, chairs, assignments, the room',
    countKey: 'seatplan',
    icon: 'layers',
    color: 'var(--ug-e-dayof)',
    colorBg: 'var(--ug-e-dayof-bg)',
    table: 'event_tables',
    x: 60,
    y: 520,
    fields: [
      { key: 'pk', name: 'table_id', note: 'one table in the room' },
      { key: '', name: 'link_group_id', note: 'FK-SHAPED BUT NOT AN FK (verified, any schema) — groups tables into one serpentine run' },
      { key: 'fk', name: 'walkthrough_zone_id', note: 'nullable, SET NULL — the one non-destructive outbound link' },
      { key: '', name: 'label_is_auto', note: 'TRUE = the shown name is READ (tableDisplayNames, lib/table-auto-name.ts: majority group, else "Table N"); FALSE = host-typed, never changed by a move (seat plan § 4.3)' },
      { key: '', name: 'table_kind', note: "regular · vip · elders · spare — the VIP read (isVipTable); is_vip is written in step until a cleanup drops it" },
    ],
    edges: [
      { verb: 'seats', to: 'TYPE-GUESTS' },
      { verb: 'lays out', to: 'TYPE-EVENTS' },
    ],
  },
  {
    /**
     * RUN OF SHOW — the WHEN. A machine, not a field on EVENT: two enums, a
     * SECURITY DEFINER state machine (`advance_schedule_block`), a DB-enforced
     * single-live-block invariant, its own realtime channel, ~25 importing
     * modules.
     *
     * It is the four-way intersection where COUPLE, VENDORS, coordinator and
     * GUESTS meet on one row — six RLS policies, roughly one per role. That is
     * precisely the cross-role JOIN surface that already caused a live prod
     * outage in this same day-of area (the tiles-vs-categories desk lockout).
     *
     * ⚠ THE PREFIX UNDER-CAPTURES THE CONCEPT. `vendor_block_scripts.block_id`
     * CASCADEs from a block, so deleting a block DESTROYS THE EMCEE SCRIPT
     * written for it — and blocks have no soft-delete. Meanwhile
     * `event_floor_plan.cocktail_schedule_block_id` merely SET NULLs. Any audit
     * scoped to `event_schedule_%` misses both the destructive cascade and the
     * SECURITY DEFINER writer.
     */
    id: 'TYPE-RUNOFSHOW',
    type: 'runofshow',
    name: 'Run of Show',
    blurb: 'the WHEN — nested blocks, one live at a time',
    countKey: 'runofshow',
    icon: 'link',
    color: 'var(--ug-e-dayof)',
    colorBg: 'var(--ug-e-dayof-bg)',
    table: 'event_schedule_blocks',
    x: 300,
    y: 560,
    fields: [
      { key: 'pk', name: 'block_id', note: 'one moment in the day' },
      { key: 'fk', name: 'parent_block_id', note: 'self-referencing, CASCADE — blocks NEST' },
      { key: '', name: 'event_id', note: 'the day it belongs to' },
    ],
    edges: [
      { verb: 'paces', to: 'TYPE-EVENTS' },
      { verb: 'cues', to: 'TYPE-VENDORS' },
    ],
  },
  {
    /**
     * LIVE STUDIO — the control room. Cameras, cut points, the wall, the
     * broadcast.
     *
     * ⚠ ONE NODE OVER TWO PREFIXES, AND THE PREFIXES ARE A RENAME ARTIFACT.
     * The product was renamed Panood → Live Studio on 2026-06-29; the tables
     * were not. `live_studio_roam_zones` carries a COMPOSITE foreign key
     * `(camera_operator_id, event_id) → panood_camera_operators(id, event_id)`,
     * and three `live-studio-*.ts` modules read `panood_*` tables directly.
     * Drawing two nodes would map the rename instead of the system, and would
     * hide the family's only inbound bond across a node boundary.
     *
     * This is the THIRD cluster where a name prefix under-captured a concept —
     * after the calendar tables that do not match `vendor_schedule_%` and the
     * emcee script that does not match `event_schedule_%`. A prefix is a naming
     * convention, never a boundary.
     *
     * ⚠ THE BROADCAST LEDGER HAS NEVER RECORDED ANYTHING. `panood_broadcasts`
     * has held zero rows for its entire existence while `panood_control_state`
     * carries two rows with `first_live_at` stamped — the control room has been
     * driven live twice and no broadcast was ever created. Its only writer sits
     * behind three YouTube Data API calls that must all succeed, so zero rows is
     * POSITIVE evidence the YouTube leg has never completed in production.
     * (Whether the suspended Google Cloud Identity account is the cause was NOT
     * verified and is not asserted here.)
     *
     * 🔴 RA 10173 GAP, ALREADY ASSERTED BY THE CODEBASE ITSELF.
     * `panood_camera_operators.claimer_user_id` is a data-subject key with NO
     * foreign key (verified across every schema), and the subject-rights
     * plumbing does not cover this table: `export-coverage-guardrail.test.ts`
     * classifies it verbatim as `TODO(RA10173-backlog)`, and the erasure
     * guardrail lists it in `UNDECIDED_BACKLOG` — a ratchet whose own header
     * reads "NOT A CLEAN BILL OF HEALTH — the opposite". A data-subject export
     * or erasure today omits it, and the guardrails are what know.
     *
     * ⚠ DO NOT DROP THIS TABLE ON A NAME GREP. It is a live canary in two
     * security suites — the same shape that broke ten assertions when
     * `households` was dropped.
     */
    id: 'TYPE-LIVESTUDIO',
    type: 'livestudio',
    name: 'Live Watch',
    blurb: 'the control room — cameras, cuts, the wall, the broadcast',
    countKey: 'livestudio',
    icon: 'camera',
    color: 'var(--ug-e-studio)',
    colorBg: 'var(--ug-e-studio-bg)',
    table: 'panood_camera_operators',
    x: 620,
    y: 60,
    fields: [
      { key: 'pk', name: 'camera_index', note: 'the camera\u2019s identity — referenced everywhere as free text, not by id' },
      { key: '', name: 'claimer_user_id', note: 'a data-subject key with NO FK (verified any schema) and no erasure coverage' },
      { key: '', name: 'claim_qr_token', note: 'the operator\u2019s credential \u2014 survives erasure today, see the RA 10173 note' },
    ],
    edges: [
      { verb: 'broadcasts', to: 'TYPE-EVENTS' },
      { verb: 'cued by', to: 'TYPE-RUNOFSHOW' },
    ],
  },
  {
    /**
     * THE MOOD BOARD LIBRARY — and, since MB10, the SUPPLIER GALLERY inside it.
     *
     * The table is old (2026-05-25): admin placeholders, then Recraft-generated
     * attire figures, then florals. What is new is that one of its asset types
     * belongs to somebody outside Setnayan. `asset_type = 'supplier_gallery'`
     * rows are a shop's OWN portfolio photographs, and the chain they start
     * runs library → board → vendor list:
     *
     *   moodboard_library_assets  the photo, tagged with its slot and its shop
     *            ↓  the couple picks it
     *   event_inspiration_assets  library_asset_id + source_kind='gallery_pick'
     *            ↓  tallied per shop
     *   the vendor list           "You saved 2 of their photos"
     *
     * ⚠ THE COUNT IS THE WHOLE LIBRARY, NOT THE GALLERY. Every asset type
     * shares this table, so the node's number includes admin placeholders and
     * generated attire figures. Re-measure the gallery slice specifically with
     * `select count(*) from moodboard_library_assets where asset_type =
     * 'supplier_gallery'` — do not read this node's figure as "supplier photos
     * uploaded".
     *
     * ⚠ THE SLOT LIVES IN `asset_subtype`, NOT IN A `slot_key` COLUMN, and J45
     * claims that absence. `idx_moodboard_library_assets_published` is already
     * `(asset_type, asset_subtype) WHERE approved_at IS NOT NULL AND retired_at
     * IS NULL` — the picker's query verbatim — and a second column naming what
     * a photo depicts is a second thing to keep in step. Every reader pins
     * asset_type before touching asset_subtype; one that does not would read a
     * cake photo as a gown.
     *
     * ⚠ SINCE MB21 THE SCREEN HAS THREE OUTCOMES, NOT TWO. `screen_findings`
     * is NULL for a clean photo, so `screen_findings IS NOT NULL AND
     * approved_at IS NULL AND rejected_at IS NULL` IS the admin review queue —
     * there is no separate queue table and no status enum. A refusal is
     * `rejected_at` + `rejection_reason`, deliberately NOT `retired_at`:
     * retiring is reversible housekeeping with no judgement attached, and
     * collapsing the two would make an ordinary un-publish read to a supplier
     * as an accusation.
     *
     * ⚠ THE PUBLIC-READ POLICY AND THE WARRANTY CHECK OPEN THE SAME DOOR.
     * Public read is `approved_at IS NOT NULL AND retired_at IS NULL`, and
     * `moodboard_library_assets_supplier_gallery_shape` refuses an APPROVED
     * gallery row with no `rights_warranted_at`. So a supplier photo cannot
     * become publicly readable without a rights warranty — deliberately keyed
     * on the same predicate rather than on insertion, so a draft may exist
     * un-warranted and can never be published that way.
     */
    id: 'TYPE-GALLERY',
    type: 'gallery',
    name: 'Mood Board library',
    blurb: 'the photo pool behind the board — and suppliers\u2019 own credited work',
    countKey: 'gallery',
    icon: 'image',
    color: 'var(--ug-e-gallery)',
    colorBg: 'var(--ug-e-gallery-bg)',
    table: 'moodboard_library_assets',
    href: '/admin/moodboard-library',
    x: 860,
    y: 140,
    fields: [
      { key: 'pk', name: 'asset_id', note: 'uuid \u2014 what event_inspiration_assets.library_asset_id points at' },
      { key: '', name: 'vendor_profile_id', note: 'the SHOP credited on the photo \u2014 not uploaded_by, which is a user account' },
      { key: '', name: 'asset_subtype', note: 'for supplier_gallery rows this is the INSPIRATION PART\u2019s key \u2014 held by a trigger against inspiration_parts (polymorphic column, so not an FK)' },
      { key: '', name: 'rights_warranted_at', note: 'required before an approved gallery row may be publicly read; MB11 captures it at upload' },
      { key: '', name: 'screen_findings', note: 'MB21 \u2014 what the content screen found, plus the text it read. NOT NULL IS the admin queue. Revoked from anon + authenticated: this table has a PUBLIC read policy' },
      { key: '', name: 'rejection_reason', note: 'MB21 \u2014 a reviewer\u2019s words, shown to the supplier. Paired with rejected_at by a CHECK, so a refusal can never arrive with nothing to read' },
    ],
    edges: [
      { verb: 'credited to', to: 'TYPE-VENDORS' },
      { verb: 'picked onto the boards of', to: 'TYPE-EVENTS' },
    ],
  },
  {
    /**
     * THE SIGN-OFF — the moment a design stops being a wish (MB12).
     *
     * A mood board is a couple TELLING a supplier what they want. This table is
     * the supplier ANSWERING, one part at a time, and the answer has a
     * consequence: an agreed part stops re-deriving from the couple’s five
     * main colours.
     *
     * ⚠ IT IS THE BOOKING HANDSHAKE’S VOCABULARY AT A SECOND SCOPE, NOT A
     * SECOND MECHANISM. `state` holds the same five values as
     * `event_vendors.lock_request_state` — pending / agreed / declined /
     * cancelled / expired — with the same 48-hour materialised fuse and the
     * same lazy expiry on the answer path. `apps/web/lib/lock-request-state.ts`
     * reads both.
     *
     * 🔑 AND IT DELIBERATELY DOES NOT INHERIT “A BOOKING OUTRANKS ANY
     * MARKER” (owner ruling 2026-09-04). `lockRequestStateOf` returns `locked`
     * for any confirmed booking; `partFinalizationStateOf` takes no status at
     * all. Being hired is not the same as having reviewed and agreed to a
     * specific design, and auto-finalizing from a booking would fabricate the
     * exact agreement this table exists to capture.
     *
     * ⚠ THE FREEZE IS NOT IN THIS TABLE. It is in `events.role_palette` —
     * `touched_roles` plus `room_dressing`, MB5’s existing derivation-stops.
     * `vendor_agree_to_part` writes both in ONE transaction with the state
     * flip, and `events_hold_part_finalization_freeze` (a BEFORE UPDATE trigger
     * on events) puts the freeze back on EVERY palette write from every path,
     * so a writer that has never heard of finalization cannot drop it by
     * forgetting. J47 claims that pair.
     *
     * ⚠ THE COUNT IS EVERY ROW EVER, INCLUDING CLOSED ROUNDS. A declined or
     * expired ask stays as history and does not occupy the one-live-handshake
     * slot. For “how many parts are settled right now”, filter:
     * `select count(*) from moodboard_part_finalizations where state = 'agreed'`.
     */
    id: 'TYPE-SIGNOFF',
    type: 'signoff',
    name: 'Design sign-off',
    blurb: 'a supplier agreed to one part — and it stopped moving',
    countKey: 'signoff',
    icon: 'lock',
    color: 'var(--ug-e-signoff)',
    colorBg: 'var(--ug-e-signoff-bg)',
    table: 'moodboard_part_finalizations',
    x: 660,
    y: 140,
    fields: [
      { key: 'pk', name: 'finalization_id', note: 'uuid — what every RPC takes' },
      { key: '', name: 'state', note: 'the booking handshake’s five values, second scope; NEVER derived from event_vendors.status' },
      { key: '', name: 'design_snapshot', note: 'the colours the supplier answered — recorded at ASK time, because the couple keeps editing' },
      { key: '', name: 'frozen_palette_keys', note: 'what THIS agreement added to touched_roles — not everything the snapshot names, so a re-open cannot discard the couple’s own edit' },
      { key: '', name: 'reopen_state', note: 'the COUNTER-handshake: a finalized part is released only when the supplier says yes' },
    ],
    edges: [
      { verb: 'settles a part of', to: 'TYPE-EVENTS' },
      { verb: 'answered by', to: 'TYPE-VENDORS' },
    ],
  },
  {
    /**
     * STANDING PERMISSION TO CHANGE SOMEBODY ELSE'S COLOURS (MB16).
     *
     * The mood board is the couple's, and `events.role_palette` has been
     * writable by `member_type = 'couple'` alone since day one. This subsystem
     * is how a specific trusted person gets to move one part of it — and it
     * exists as three tables rather than a flag because all three answers have
     * to be separately true: WHO may (the two grant tables), WHAT they did (the
     * change log), and WHETHER it still stands (`reverted_at`).
     *
     * 🛑 IT DOES NOT WIDEN ANY POLICY, AND THAT IS THE WHOLE DESIGN.
     * `couple_can_update_event` is byte-for-byte what `20260513040000` wrote.
     * A grant holder reaches the column ONLY through
     * `apply_colour_change`, a SECURITY DEFINER function that checks the grant
     * and performs the write internally — the shape MB8's
     * `moodboard_begin_render` and MB12's `vendor_agree_to_part` already use.
     * `tests/db/the-events-update-policy-does-not-move.db.test.ts` reads the
     * live policy out of pg_policies and fails on a diff in either direction.
     *
     * ⚠ TWO GRANT TABLES, AND THE SPLIT IS REFERENTIAL. A vendor's subject is a
     * BOOKING (`event_vendors.vendor_id`); a coordinator's is a PERSON, and
     * specifically their `event_members` row — so
     * `event_colour_grants_coordinator` FKs the composite `(event_id, user_id)` and
     * `sync_delegate_membership`'s DELETE cascades their colour access away
     * with no code performing that revoke. One polymorphic table could FK
     * neither.
     *
     * ⚠ THREE CONTROLS, NONE TOUCHING ANOTHER. The switch (`is_active`), the
     * notification (`colour_changed_in_lane`, on the EMAIL allowlist) and the
     * reject (`reverted_at`) are independent by construction, not by
     * convention: `reject_colour_change`'s body never names a grant table and
     * `set_vendor_colour_access`'s never names the change log. J48 claims that.
     *
     * ⚠ THE COUNT IS EVERY LIVE GRANT ROW — vendors and coordinators together,
     * one row per DOMAIN. A stylist's single on-screen switch is TWO rows
     * (decor + main_colours), on purpose: the grant stores the lane that was
     * actually given, so re-categorising a booking later cannot widen it. For
     * "how many people hold access", count distinct subjects.
     */
    id: 'TYPE-COLOURGRANT',
    type: 'colourgrant',
    name: 'Colour access',
    blurb: 'somebody other than the couple may move one part of the palette',
    countKey: 'colourgrant',
    icon: 'key',
    color: 'var(--ug-e-colourgrant)',
    colorBg: 'var(--ug-e-colourgrant-bg)',
    table: 'event_colour_grants',
    x: 660,
    y: 260,
    fields: [
      { key: 'pk', name: 'event_id + vendor_id + domain', note: 'composite — one row per DOMAIN, so a stylist’s one switch is two rows' },
      { key: '', name: 'domain', note: 'main_colours · decor · florals · attire — resolved from event_vendors.category IN SQL, never passed in by a caller who could widen it' },
      { key: '', name: 'is_active', note: 'the couple’s switch. FALSE is refused at apply_colour_change itself, not merely hidden in the UI' },
      { key: '', name: 'revoked_at', note: 'revocation is a FLIP, never a delete — the change log has to stay explainable' },
    ],
    edges: [
      { verb: 'permits a write to', to: 'TYPE-EVENTS' },
      { verb: 'held by', to: 'TYPE-VENDORS' },
    ],
  },
  {
    /**
     * THE WEDDING MARCH — its own entity (owner 2026-10-01, DECISION_LOG "THE
     * WEDDING MARCH IS ITS OWN ENTITY": *"wedding march is a different
     * entity."*). One row per person who walks; a WALK is the rows sharing a
     * walk_no, the march's order is walk_no ascending, being alone is being the
     * only row in your walk.
     *
     * 🔑 A WALK IS NOT A COUPLE ("A WALK AND A COUPLE ARE INDEPENDENT"). Nothing
     * here says two people are a couple, and no march edit writes a guest row
     * (`march-is-its-own-table.db.test.ts`). Before this node the march rode on
     * `guests.pair_with_guest_id` + `entourage_order` — both now retired for it.
     */
    id: 'TYPE-MARCH',
    type: 'march',
    name: 'Wedding March',
    blurb: 'who walks with whom, in what order — never who is a couple',
    countKey: 'march',
    icon: 'link',
    color: 'var(--ug-e-march)',
    colorBg: 'var(--ug-e-march-bg)',
    table: 'march_walks',
    x: 60,
    y: 680,
    fields: [
      { key: 'pk', name: 'event_id + guest_id', note: 'one row per person per event — a person is in exactly one walk' },
      { key: 'fk', name: '(event_id, guest_id)', note: 'composite → guests, ON DELETE CASCADE — a walker is always a guest OF THIS EVENT' },
      { key: '', name: 'walk_no', note: 'the walk AND its place: rows sharing it walk together; unique per walk across the event, not per section' },
      { key: '', name: 'place_in_walk', note: 'who is named first inside a walk when the section has no columns' },
      { key: 'fk', name: 'march_group', note: 'the couple’s own march group they walk in (march_groups; NULL = their role’s section) — the march only, never printed' },
    ],
    edges: [
      { verb: 'lines up', to: 'TYPE-GUESTS' },
      { verb: 'processes in', to: 'TYPE-EVENTS' },
    ],
  },
  {
    /**
     * THE INSPIRATION PARTS — on the taxonomy (PLAN `admin_inspiration_groups_2026-10-25` step ①,
     * owner-approved 2026-10-26). One row per Mood Board part, keyed by the SAME slot key its photos
     * carry (`event_inspiration_assets.slot_key`, and `moodboard_library_assets.asset_subtype` for a
     * supplier_gallery row), with a HOME tier-2 category and, in `inspiration_part_categories`, more
     * tier-2 categories whose shops may also fill it.
     *
     * 🔑 NOT A SECOND TAXONOMY. Both tables point INTO `service_categories`; a trigger refuses any
     * category that is not tier 2. Since step ② the app reads it through `getInspirationParts()`
     * (`lib/inspiration-parts-db.ts`), falling back to the consts the table was seeded from
     * (`fallbackInspirationParts()`), and `inspiration-parts-seed-equals-the-consts.db.test.ts` holds the
     * seed equal to those consts. The board's photos carry an FK into it; the supplier gallery a trigger.
     *
     * ⚠ HIDE, NEVER DELETE. A part holding a photo (either table, removed board rows included) cannot
     * be deleted — a BEFORE DELETE trigger refuses; `hidden` is the switch. The key is permanent.
     */
    id: 'TYPE-INSPIRATION-PARTS',
    type: 'inspirationpart',
    name: 'Inspiration parts',
    blurb: 'the Mood Board\u2019s parts, each on a supplier category',
    countKey: 'inspirationpart',
    icon: 'layers',
    color: 'var(--ug-e-inspirationpart)',
    colorBg: 'var(--ug-e-inspirationpart-bg)',
    table: 'inspiration_parts',
    href: '/admin/categories',
    x: 1060,
    y: 800,
    fields: [
      { key: 'pk', name: 'slot_key', note: 'today\u2019s slot key, verbatim and permanent \u2014 the photos carry it' },
      { key: 'fk', name: 'home_category_id', note: '\u2192 service_categories, tier 2 (trigger); NOT NULL unless kind = system (the palette)' },
      { key: '', name: 'hidden', note: 'hidden from couples \u2014 the only way out for a part that holds a photo' },
      { key: '', name: 'inspiration_part_services', note: 'the SHOP SERVICES that may add a photo (③a) \u2014 the same canonical_service a shop sells; the categories are derived from them' },
      { key: '', name: 'inspiration_part_categories', note: '\u201calso from\u201d \u2014 since ③a a DERIVED copy, double-written by trigger until ③c drops it' },
    ],
    edges: [
      { verb: 'homed on', to: 'TYPE-TAXONOMY' },
      { verb: 'names the shelves of', to: 'TYPE-GALLERY' },
    ],
  },
  {
    /**
     * 🎟 SUPPLIER SCANS — the supplier claim scanner (migration 20271320327933; DECISION_LOG 2026-09-25 "SUPPLIERS
     * CLAIM A GUEST'S SERVICE BY SCANNING…", 2026-10-03 "SUPPLIER SCAN … APPROVED", 2026-10-29 "SET ONCE PER
     * SERVICE"). A booked shop's service scans a guest's QR or NFC tag; the guest gets the next shared number (#0042).
     * Souvenir services write the couple's own `guest_souvenir_claims` row instead — one record, two desks.
     */
    id: 'TYPE-SUPPLIER-SCANS',
    type: 'supplierscan',
    name: 'Supplier scans',
    blurb: 'a booked supplier scans a guest — the guest gets #0042; the supplier sees counts, never names',
    countKey: 'supplierscan',
    icon: 'tag',
    color: 'var(--ug-e-supplierscan)',
    colorBg: 'var(--ug-e-supplierscan-bg)',
    table: 'supplier_scan_claims',
    x: 1060,
    y: 980,
    fields: [
      { key: 'fk', name: '(event_id, guest_id)', note: 'composite → guests, ON DELETE CASCADE — always a guest OF THIS EVENT' },
      { key: 'fk', name: 'coverage_id', note: '→ vendor_coverages: the SERVICE scanned for (its scanner is supplier_scan_settings, set once per service)' },
      { key: '', name: 'scan_number', note: 'the shared #0001 sequence per service per event (supplier_scan_counters), moved only under the claim’s own lock' },
      { key: '', name: 'method', note: 'supplier_qr · supplier_nfc · supplier_manual — a tag carries the same link as the QR; manual = a guest picked from Find by name (supplier_scan_find)' },
    ],
    edges: [
      { verb: 'claim for', to: 'TYPE-GUESTS' },
      { verb: 'are scanned by', to: 'TYPE-VENDORS' },
      { verb: 'happen at', to: 'TYPE-EVENTS' },
    ],
  },
  {
    /**
     * 💳 MAKER SUBSCRIPTIONS — a maker kept by card renews by itself (owner 2026-12-01, DECISION_LOG 723109bc ·
     * f22db349; migration 20271374141552; scope MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md §2.6 "one new
     * UGAT_TYPES node"). The shop's card saved through Maya Vault (`vendor_payment_cards`, never a card number), one row
     * per shop per maker (`vendor_maker_subscriptions`), and the 30-day notice of a maker price rise
     * (`vendor_maker_price_notices`). The term itself stays an order (TYPE-ORDERS); this node only says it renews.
     */
    id: 'TYPE-MAKER-SUBS',
    type: 'makersub',
    name: 'Maker subscriptions',
    blurb: 'a maker kept by card renews by itself — the card is Maya’s token, the term is still an order',
    countKey: 'makersub',
    icon: 'tag',
    color: 'var(--ug-e-makersub)',
    colorBg: 'var(--ug-e-makersub-bg)',
    table: 'vendor_maker_subscriptions',
    x: 1240,
    y: 980,
    fields: [
      { key: 'fk', name: 'vendor_profile_id', note: '→ vendor_profiles; UNIQUE with tool_sku — once per shop per maker (the month SKU)' },
      { key: 'fk', name: 'card_id', note: '→ vendor_payment_cards (Maya customer id + card token, service-role only; last four and type readable)' },
      { key: '', name: 'agreed_price_php', note: 'what it was charged last — a renewal inside a price notice’s 30 days keeps it' },
      { key: '', name: 'auto_renew · renewal_off_at', note: 'Turn off renewal: open to the end of what was paid, nothing more charged' },
    ],
    edges: [
      { verb: 'renew a maker for', to: 'TYPE-VENDORS' },
      { verb: 'are paid as', to: 'TYPE-ORDERS' },
    ],
  },
  {
    /**
     * 📲 PAPIC SHOTS WAITING TO LAND — record step (b), app 1.1 PR 2 (migration 20271382259175; plan
     * build-sessions/next-app-version-plan-2026-12-08/PLAN.md § 2.2 · § 9.1b: "a UGAT_TYPES node in the same PR").
     * One row per STAGED phase of one Papic shot: the lane's `stage` op wrote it with the person's cookie and the hash
     * of a one-time token (lib/papic-upload/stage.server.ts); the cookie-less POST /api/papic/landed or the upload
     * sweep's job 0 records it through the lane's ONE record function once its file is in R2
     * (lib/papic-upload/landed.server.ts). Service-role only. A queue, not a record of its own: the shot itself is
     * still a TYPE-PAPIC capture row the moment it lands.
     */
    id: 'TYPE-PAPIC-PENDING',
    type: 'papicpending',
    name: 'Papic shots landing',
    blurb: 'a shot sent from the app in the background — recorded when its file lands',
    countKey: 'papicpending',
    icon: 'camera',
    color: 'var(--ug-e-papicpending)',
    colorBg: 'var(--ug-e-papicpending-bg)',
    table: 'papic_pending_records',
    x: 1420,
    y: 980,
    fields: [
      { key: 'fk', name: 'event_id', note: '→ events, ON DELETE CASCADE' },
      { key: '', name: '(lane, owner_id, client_capture_id, phase)', note: 'UNIQUE — one staged phase per shot; owner is the guest, the shop or the seat' },
      { key: '', name: 'land_token_hash', note: 'sha-256 of the one-time token; token_used_at makes it work once' },
      { key: '', name: 'recorded_at', note: 'set when the lane’s record function answered; forgotten a day later' },
    ],
    edges: [
      { verb: 'become captures of', to: 'TYPE-PAPIC' },
      { verb: 'happen at', to: 'TYPE-EVENTS' },
    ],
  },
];

export const UGAT_TYPE_BY_ID: Record<string, UgatTypeMeta> = Object.fromEntries(
  UGAT_TYPES.map((t) => [t.id, t]),
);

/* ── the type visual vocabulary (mirrors the prototype's TYPE map) ── */
export const UGAT_TYPE_VOCAB: Record<
  UgatEntityType,
  { label: string; icon: string; color: string; colorBg: string }
> = {
  user: { label: 'User', icon: 'user', color: 'var(--ug-e-user)', colorBg: 'var(--ug-e-user-bg)' },
  event: { label: 'Event', icon: 'heart', color: 'var(--ug-e-event)', colorBg: 'var(--ug-e-event-bg)' },
  guest: { label: 'Guest', icon: 'users', color: 'var(--ug-e-guest)', colorBg: 'var(--ug-e-guest-bg)' },
  vendor: { label: 'Vendor', icon: 'building', color: 'var(--ug-e-vendor)', colorBg: 'var(--ug-e-vendor-bg)' },
  service: { label: 'Service card', icon: 'tag', color: 'var(--ug-e-service)', colorBg: 'var(--ug-e-service-bg)' },
  order: { label: 'Order / activation', icon: 'receipt', color: 'var(--ug-e-order)', colorBg: 'var(--ug-e-order-bg)' },
  thread: { label: 'Thread', icon: 'chat', color: 'var(--ug-e-thread)', colorBg: 'var(--ug-e-thread-bg)' },
  billing: { label: 'Billing', icon: 'wallet', color: 'var(--ug-e-billing)', colorBg: 'var(--ug-e-billing-bg)' },
  taxonomy: { label: 'Taxonomy', icon: 'layers', color: 'var(--ug-e-tax)', colorBg: 'var(--ug-e-tax-bg)' },
  gallery: {
    label: 'Library photo',
    icon: 'image',
    color: 'var(--ug-e-gallery)',
    colorBg: 'var(--ug-e-gallery-bg)',
  },
  signoff: {
    label: 'Design sign-off',
    icon: 'lock',
    color: 'var(--ug-e-signoff)',
    colorBg: 'var(--ug-e-signoff-bg)',
  },
  colourgrant: {
    label: 'Colour access',
    icon: 'key',
    color: 'var(--ug-e-colourgrant)',
    colorBg: 'var(--ug-e-colourgrant-bg)',
  },
  march: {
    label: 'Wedding March',
    icon: 'link',
    color: 'var(--ug-e-march)',
    colorBg: 'var(--ug-e-march-bg)',
  },
  inspirationpart: {
    label: 'Inspiration part',
    icon: 'layers',
    color: 'var(--ug-e-inspirationpart)',
    colorBg: 'var(--ug-e-inspirationpart-bg)',
  },
  supplierscan: {
    label: 'Supplier scan',
    icon: 'tag',
    color: 'var(--ug-e-supplierscan)',
    colorBg: 'var(--ug-e-supplierscan-bg)',
  },
  makersub: {
    label: 'Maker subscription',
    icon: 'tag',
    color: 'var(--ug-e-makersub)',
    colorBg: 'var(--ug-e-makersub-bg)',
  },
  papicpending: {
    label: 'Papic shot landing',
    icon: 'camera',
    color: 'var(--ug-e-papicpending)',
    colorBg: 'var(--ug-e-papicpending-bg)',
  },
  community: {
    label: 'Group',
    icon: 'group',
    color: 'var(--ug-e-community)',
    colorBg: 'var(--ug-e-community-bg)',
  },
  papic: {
    label: 'Papic',
    icon: 'camera',
    color: 'var(--ug-e-papic)',
    colorBg: 'var(--ug-e-papic-bg)',
  },
  person: {
    label: 'Person',
    icon: 'user',
    color: 'var(--ug-e-person)',
    colorBg: 'var(--ug-e-person-bg)',
  },
  package: {
    label: 'Package',
    icon: 'layers',
    color: 'var(--ug-e-deal)',
    colorBg: 'var(--ug-e-deal-bg)',
  },
  proposal: {
    label: 'Proposal',
    icon: 'tag',
    color: 'var(--ug-e-deal)',
    colorBg: 'var(--ug-e-deal-bg)',
  },
  contract: {
    label: 'Contract',
    icon: 'receipt',
    color: 'var(--ug-e-deal)',
    colorBg: 'var(--ug-e-deal-bg)',
  },
  availability: {
    label: 'Availability',
    icon: 'link',
    color: 'var(--ug-e-avail)',
    colorBg: 'var(--ug-e-avail-bg)',
  },
  geography: {
    label: 'Geography',
    icon: 'globe',
    color: 'var(--ug-e-geo)',
    colorBg: 'var(--ug-e-geo-bg)',
  },
  seatplan: {
    label: 'Seat Plan',
    icon: 'layers',
    color: 'var(--ug-e-dayof)',
    colorBg: 'var(--ug-e-dayof-bg)',
  },
  runofshow: {
    label: 'Run of Show',
    icon: 'link',
    color: 'var(--ug-e-dayof)',
    colorBg: 'var(--ug-e-dayof-bg)',
  },
  livestudio: {
    label: 'Live Watch',
    icon: 'camera',
    color: 'var(--ug-e-studio)',
    colorBg: 'var(--ug-e-studio-bg)',
  },
};

/* ── inline Lucide-style icon paths (no network; SVG innerHTML) ── */
export const UGAT_ICON_PATHS: Record<string, string> = {
  // ⚠ A MISSING KEY RENDERS AS NOTHING, SILENTLY — the consumer is
  // `UGAT_ICON_PATHS[n.icon] ?? ''`. A node whose icon is not in this record
  // draws a blank circle that looks like a styling bug rather than a missing
  // entry, so add the path in the same commit as the node.
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  users:
    '<circle cx="9" cy="8" r="3.5"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M17 5a3.5 3.5 0 0 1 0 7M22 21a7 7 0 0 0-4-6.3"/>',
  heart: '<path d="M12 21s-8-4.6-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.4-8 11-8 11z"/>',
  building:
    '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18"/><path d="M2 22h20M10 6h4M10 10h4M10 14h4M10 18h4"/>',
  tag: '<path d="M20 12 12 20l-8-8V4h8l8 8z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
  receipt:
    '<path d="M5 22V4a1 1 0 0 1 1.4-.9L9 4l3-1.4L15 4l2.6-1.9A1 1 0 0 1 19 3v19l-3-1.6L13 22l-3-1.6L7 22l-2-1.4z"/><path d="M8 8h8M8 12h6"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  wallet:
    '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h16v3"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h3v-4z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 18l9 5 9-5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  alert:
    '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  link: '<path d="M9 15 15 9M10.5 6.5 12 5a4 4 0 0 1 6 6l-1.5 1.5M13.5 17.5 12 19a4 4 0 0 1-6-6l1.5-1.5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/><path d="m9 12 2 2 4-4"/>',
  sparkles:
    '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"/>',
  compass: '<circle cx="12" cy="12" r="9.5"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  lock: '<rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  externalLink: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  bolt: '<path d="M13 2 3 14h7l-1 8 10-12h-7z"/>',
  // Samahan — three figures, distinct from `users` (Guests) so two nodes never
  // read as the same thing at a glance.
  group:
    '<circle cx="12" cy="7" r="3"/><circle cx="5" cy="10" r="2.2"/><circle cx="19" cy="10" r="2.2"/><path d="M6.5 20a5.5 5.5 0 0 1 11 0"/><path d="M1.5 18a4 4 0 0 1 4-3.5"/><path d="M22.5 18a4 4 0 0 0-4-3.5"/>',
  camera:
    '<path d="M3 8.5A2 2 0 0 1 5 6.5h2l1.2-2h7.6l1.2 2h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.6"/>',
  // Mood Board library (MB10) — a framed photograph, distinct from `camera`
  // (Papic, which is an act of shooting) and from `sparkles`.
  // ⚠ AN UNKNOWN ICON KEY DOES NOT FAIL, IT FALLS BACK TO `tag` — so a node
  // added without its path here draws a price label and nobody notices.
  key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9"/><path d="M17 12v3"/><path d="M20.5 12v2"/>',
  image:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m4 17 5-5 3.5 3.5L16 12l4 4"/>',
};

export function ugatIcon(name: string, cls?: string): string {
  return `<svg class="ug-ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24">${
    UGAT_ICON_PATHS[name] ?? UGAT_ICON_PATHS.tag
  }</svg>`;
}

/* ═════════════════════════════════════════════════════════════════════════
   HEALTH FINDINGS — a DATED registry, re-audited 2026-07-30.

   HISTORY / WHY THIS SHAPE: this began as a frozen verbatim copy of the
   2026-07-04/05 audit. By 2026-07-30 SIX of the nine had been fixed and the
   panel was still painting them red — a surface whose entire job is telling
   the truth was crying wolf, and two of the false alarms were "security"
   findings. Worse, three findings pointed at columns that DO NOT EXIST
   (events.qr_revoked_at, payment_inbox_messages, order_ledger_entries): the
   prose rotted independently of the verdict.

   So a finding now carries its own expiry evidence:
     · `status`           — open / mitigated / fixed ('fixed' is kept as HISTORY,
                            never deleted; a visible fixed row proves the audit
                            loop works, and deleting it invites re-discovery)
     · `verifiedAt`       — the ISO date a human last checked it
     · `verifiedEvidence` — the ref + file:line or migration that proves it
     · `guard`            — the CI tripwire that keeps it fixed, when one exists
     · `signalKey`        — a live DB signal, when the finding is machine-checkable

   Findings past UGAT_FINDING_STALE_AFTER_DAYS surface a "re-verify" chip
   rather than silently continuing to look authoritative.

   RULE, learned from F2 and re-committed by F11: never print a static price,
   fee, or rate in this registry or the console. Prices move; the panel that
   flags drift must not itself drift.
   ═════════════════════════════════════════════════════════════════════════ */
export type UgatSeverity = 'red' | 'amber';

/**
 * open      — still true, still needs work.
 * mitigated — the sharp edge is guarded, but the underlying class survives
 *             (typically as a CONVENTION rather than an enforced invariant).
 * fixed     — verified closed. Kept in the registry as history; excluded from
 *             the map overlay so it can never paint a red edge again.
 */
export type UgatFindingStatus = 'open' | 'mitigated' | 'fixed';

/** Live-signal keys (populated by getUgatFindingSignals in lib/ugat/data.ts). */
export type UgatSignalKey =
  | 'verification-fee-zero'
  | 'tier-lapsed-badges'
  | 'orphan-service-categories'
  | 'public-receipt-refs';

/** A finding unchecked for longer than this shows a "re-verify" chip. */
export const UGAT_FINDING_STALE_AFTER_DAYS = 30;

export interface UgatFinding {
  id: string;
  sev: UgatSeverity;
  title: string;
  oneliner: string;
  /** Type-node this finding rolls up to on the platform scope. */
  bindType: UgatEntityType;
  /** Optional edge (type-node pair) this finding marks. */
  bindEdge?: [string, string];
  fix: 'queued' | 'needsowner' | 'done';
  fixLabel: string;
  /** open / mitigated / fixed — see UgatFindingStatus. */
  status: UgatFindingStatus;
  /** ISO date (YYYY-MM-DD) this finding was last verified by a human. */
  verifiedAt: string;
  /** The ref + file:line or migration that proves the current verdict. */
  verifiedEvidence: string;
  /** CI tripwire keeping this fixed, when one exists. */
  guard?: string;
  /** Live DB signal key, when the finding is machine-checkable. */
  signalKey?: UgatSignalKey;
  /** 5-step binding-trace walk: [label, value]. */
  trace: Array<[string, string]>;
}

export const UGAT_FINDINGS: UgatFinding[] = [
  {
    id: 'F1',
    sev: 'red',
    title: 'Payment screenshots → PUBLIC bucket',
    oneliner:
      'CLOSED: Setnayan-checkout payment proofs route to the private bucket and display via short-lived presigned GETs.',
    bindType: 'order',
    fix: 'done',
    fixLabel: 'Fixed — verified 2026-07-30',
    status: 'fixed',
    verifiedAt: '2026-07-30',
    verifiedEvidence:
      'origin/main@39f1ce0c3 · lib/bucket-routing.ts:33-42 routes payment-screenshots/ (and legacy payment-screenshot/) to the private threadFiles bucket',
    guard: 'lib/bucket-routing.test.ts',
    trace: [
      ['Surface', 'Checkout screenshot upload · 0034 Payments & Cart'],
      ['Binding', 'lib/bucket-routing.ts bucketForPrefix() — "Privacy-critical" prefix→bucket map'],
      ['Writers', 'All three use the private prefix: inline-checkout-drawer.tsx:558 · checkout/actions.ts:555 · orders/actions.ts:177'],
      ['Display', 'Presigned short-lived GETs (admin/payments/page.tsx:165,369); SEC-1 client-ref gate closes the cross-tenant sign oracle'],
      ['Trace correction', 'The original "home row payment_inbox_messages.proof_r2_key" was FICTION — that table appears in ZERO of the 1,002 migrations'],
      ['Audit trail', 'Flagged 2026-07-04 · re-verified fixed 2026-07-30. ⚠ A DIFFERENT public-bucket path was found during this re-audit — see F10.'],
    ],
  },
  {
    id: 'F2',
    sev: 'red',
    title: 'Verification fee drift',
    oneliner:
      'CLOSED: the fee is resolved from service_catalog at runtime and fails closed to free — no price is baked into code.',
    bindType: 'vendor',
    bindEdge: ['TYPE-VENDORS', 'TYPE-BILLING'],
    fix: 'done',
    fixLabel: 'Fixed — verified 2026-07-30',
    status: 'fixed',
    verifiedAt: '2026-07-30',
    verifiedEvidence:
      'origin/main@39f1ce0c3 · lib/vendor-verification.ts:116-146 resolveApplicationFeeCentavos() reads service_catalog and fails closed to 0 (missing row → 0, inactive → 0, error → 0)',
    signalKey: 'verification-fee-zero',
    trace: [
      ['Surface', 'Vendor verification — fee line'],
      ['Binding', 'resolveApplicationFeeCentavos() · type names explicitly carry "NO price baked in"'],
      ['All four readers', 'admin/verify/page.tsx:543-548 · vendor-dashboard/verify/page.tsx:91 · verify/actions.ts:104 · shop/inline-docs-actions.ts:292'],
      ['Last writer', 'Migration 20260702000000_v2_retire_v1_skus_and_setnayan_pay.sql; even robots.ts/sitemap were scrubbed of the retired copy'],
      ['Audit trail', 'Flagged 2026-07-04 · fixed and re-verified 2026-07-30. THE LESSON: never print a static price — a live signal now guards the regression.'],
    ],
  },
  {
    id: 'F3',
    sev: 'red',
    title: 'Bundle composition triple-hardcode',
    oneliner:
      'Bundle contents are hardcoded in three separate places — already broke Papic buyers once.',
    bindType: 'service',
    bindEdge: ['TYPE-SERVICES', 'TYPE-ORDERS'],
    fix: 'done',
    fixLabel: 'Fixed — verified 2026-07-30',
    status: 'fixed',
    verifiedAt: '2026-07-30',
    verifiedEvidence:
      'origin/main@39f1ce0c3 · migration 20270511379088_bundle_components_single_source_table.sql created public.bundle_components with real FKs to BOTH catalogs; bundles_granting_sku() re-declared to SELECT from it',
    guard: 'scripts/lint-entitlement-gates.mjs + lib/entitlements.test.ts:730+',
    trace: [
      ['Surface', 'Checkout cart line item + confirmation email + fulfillment worker'],
      ['Binding', 'public.bundle_components — ONE table, real FKs to both catalogs'],
      ['App side', 'lib/entitlements.ts:340,481-501 reads DB-first via fetchBundleComponents(); the const survives only as graceful degradation'],
      ['Divergence resolved', 'The seed resolved the real PAPIC_UNLOCK split (7 vs 6 children) in the BUYER’s favour'],
      ['Audit trail', 'Regression confirmed 2026-06 · fixed and re-verified 2026-07-30. This finding earned an automated CI guard — the strongest close in the registry.'],
    ],
  },
  {
    id: 'F4',
    sev: 'red',
    title: 'Faith modal offered 18, server accepted 10',
    oneliner:
      'CLOSED — and closed the GENEROUS way: the DB was widened to all 18 rather than the modal being cut back to 10.',
    bindType: 'event',
    fix: 'done',
    fixLabel: 'Fixed — verified 2026-07-30',
    status: 'fixed',
    verifiedAt: '2026-07-30',
    verifiedEvidence:
      'origin/main@39f1ce0c3 · migration 20261120000000_faith_worldwide_expansion.sql widened the CHECK to 18; server validator derives from lib/faith-registry.ts ALLOWED_CEREMONY_VALUES',
    guard: 'lib/ceremony-validation.test.ts (pins TS↔DB-CHECK lockstep, all 18 transcribed verbatim)',
    trace: [
      ['Surface', 'Event creation → faith/tradition picker'],
      ['Resolution', 'The DB was WIDENED to 18 — the opposite direction the finding assumed. Includes the 8 worldwide-expansion faiths from PR #1275.'],
      ['Binding', 'Server validator derives from lib/faith-registry.ts; no second hand-maintained list'],
      ['Trace correction', 'The original text named events.faith — the real column is events.ceremony_type. The finding was wrong about the column it was reporting on.'],
      ['Audit trail', 'Flagged 2026-07-04 · fixed and re-verified 2026-07-30 with a lockstep test guard.'],
    ],
  },
  {
    id: 'F5',
    sev: 'amber',
    title: 'Pre-reveal vendor logo leak in thread lists',
    oneliner:
      'Hybrid anonymity should hide the vendor logo until they reply — the thread LIST view leaks it early.',
    bindType: 'thread',
    bindEdge: ['TYPE-VENDORS', 'TYPE-THREADS'],
    fix: 'done',
    fixLabel: 'Fixed — verified 2026-07-30',
    status: 'fixed',
    verifiedAt: '2026-07-30',
    verifiedEvidence:
      'origin/main@39f1ce0c3 · app/dashboard/[eventId]/messages/page.tsx:138-153 gates the list-row logo behind isVendorNameRevealed(); pre-reveal the avatar receives logoUrl=null',
    trace: [
      ['Surface', 'Couple inbox — thread LIST rows'],
      ['Binding', 'Explicit "Hybrid-anonymity logo gate — Data Flow Map audit gap #6" block; logo now masked by the SAME predicate that reveals the name'],
      ['⚠ Model changed', 'The gate is NO LONGER chat_threads.vendor_first_reply_at. It is lib/vendors.ts:669 isVendorNameRevealed → venue-exempt / verified / paid-tier / name_revealed_at (Bark-style screen names; Pro+ reveal day-1).'],
      ['Doc debt', 'Joint J5’s trap text still describes the OLD reply-gated model and needs the same correction — tracked with the joints, not here'],
      ['Audit trail', 'Flagged 2026-07-04 · fixed and re-verified 2026-07-30. Both the leak AND the finding’s own description had gone stale.'],
    ],
  },
  {
    id: 'F6',
    sev: 'amber',
    title: 'Event join QR can never be revoked',
    oneliner:
      'QR revocation fields are read by 4 surfaces but written by none — a leaked QR stays valid forever.',
    bindType: 'event',
    fix: 'done',
    fixLabel: 'Fixed — verified 2026-07-30',
    status: 'fixed',
    verifiedAt: '2026-07-30',
    verifiedEvidence:
      'origin/main@39f1ce0c3 · app/dashboard/[eventId]/guests/invite/actions.ts regenerateInviteQr() ("Data Flow Map audit gap #9") — couple-gated token ROTATION on event_join_tokens',
    trace: [
      ['Surface', 'Event QR scan-to-join · guest QR check-in · admin QR reissue · seating-chart print pack'],
      ['Binding', 'regenerateInviteQr() rotates the token (UNIQUE per event); a leaked QR is invalidated by rotation'],
      ['All four readers honour it', 'join/[eventId]/page.tsx:26-35 · actions.ts:192-200,349-357 · [slug]/invite — all check revoked_at / expires_at'],
      ['⚠ Trace correction', 'events.qr_revoked_at NEVER EXISTED — zero hits across all 1,002 migrations. Revocation always lived on event_join_tokens. The finding cited a phantom column for 25 days.'],
      ['Audit trail', 'Flagged 2026-07-04 · fixed and re-verified 2026-07-30.'],
    ],
  },
  {
    id: 'F7',
    sev: 'amber',
    title: 'tier_state copied onto vendor_profiles with no sync',
    oneliner:
      'MITIGATED, not closed: expiry stamping + a login-driven sweep guard the sharp edge, but pairing tier_state with tier_expires_at is a CONVENTION, not an enforced invariant.',
    bindType: 'billing',
    bindEdge: ['TYPE-VENDORS', 'TYPE-BILLING'],
    fix: 'queued',
    fixLabel: 'Mitigated — drift class survives',
    status: 'mitigated',
    verifiedAt: '2026-07-30',
    verifiedEvidence:
      'origin/main@39f1ce0c3 · still denormalized with no re-sync trigger, but lib/sku-activation.ts:1280-1293 stamps tier_expires_at and migration 20270720243717_custom_plan_lapse_sweep.sql added sweep_vendor_tier_expiry',
    signalKey: 'tier-lapsed-badges',
    trace: [
      ['Surface', 'Vendor profile badge (Plus/Pro/Ultra pill)'],
      ['Still true', 'tier_state remains denormalized on vendor_profiles; NO database trigger re-syncs it'],
      ['New since 07-05', 'Pay-activation stamps tier_expires_at = start + 1 calendar month (vendor_plan_term_end, 20271360344805; was now+28d); a login-driven sweep fires from vendor-dashboard/layout.tsx:238 (write guard 20270920020000)'],
      ['The residual', 'Public readers are BUILT to pair the columns (v/[slug]/page.tsx:253-259,1516-1520 · vendorHoldsActivePaidSub · enterprise-vendor-gate.ts:32) — but any NEW reader of tier_state alone regresses silently. A convention cannot be enforced by review alone.'],
      ['Audit trail', 'Flagged 2026-07-04 · re-verified 2026-07-30 as mitigated. Live signal counts vendors currently wearing a lapsed badge.'],
    ],
  },
  {
    id: 'F8',
    sev: 'amber',
    title: 'Order ledger has no HUMAN-facing view',
    oneliner:
      'CHANGED: machines read order_ledger constantly (activation idempotency), but no admin surface displays it — the BIR/accounting reader gap stands.',
    bindType: 'order',
    fix: 'needsowner',
    fixLabel: 'Needs owner decision',
    status: 'open',
    verifiedAt: '2026-07-30',
    verifiedEvidence:
      'origin/main@39f1ce0c3 · `git grep order_ledger -- apps/web/app/admin` returns ONLY action files, all writers — zero display surfaces',
    trace: [
      ['Surface', 'Admin console → Finance (still no ledger view)'],
      ['⚠ Title was wrong', 'The old title said "never read". It IS read — by MACHINES: lib/sku-activation.ts:346,470,566,644,842,1225,1455,1592 use it as activation idempotency guards.'],
      ['⚠ Table name was wrong', 'The finding said order_ledger_entries. The real table is public.order_ledger (created 20260529020000_voucher_system_day1_5_spec_alignment.sql:170).'],
      ['Still true', 'No human can read it. admin/payments/actions.ts:39 confirms every admin payment transition appends, but nothing renders it.'],
      ['Audit trail', 'Flagged 2026-07-04 · re-scoped 2026-07-30. OWNER DECISION: build a minimal admin Finance ledger view now, or defer the reader to the 0026 BIR iteration?'],
    ],
  },
  {
    id: 'F9',
    sev: 'red',
    title: 'Service cards string-glued to the taxonomy (no FK)',
    oneliner:
      'vendor_services.category is a bare TEXT leaf key — a leaf rename silently orphans every card tagged with the old string.',
    bindType: 'service',
    bindEdge: ['TYPE-SERVICES', 'TYPE-TAXONOMY'],
    fix: 'needsowner',
    fixLabel: 'Needs owner decision',
    status: 'open',
    verifiedAt: '2026-07-30',
    verifiedEvidence:
      'origin/main@39f1ce0c3 · still no FK: vendor_services.category is TEXT (20261126000000_schedule_pools.sql:126 — "TEXT, taxonomy-keyed — never an enum"); 20270426250948:46 mirrors it for coverages',
    signalKey: 'orphan-service-categories',
    trace: [
      ['Surface', 'Vendor service-card builder · marketplace category filters · leaf-match engine'],
      ['Binding', 'vendor_services.category = bare TEXT — NO FK to any taxonomy table. Unchanged.'],
      ['Severity honestly LOWER than written', 'The writer validates app-side against lib/vendor-category-taxonomy.ts and throws "Unknown service category" (vendor-dashboard/services/actions.ts:108-120).'],
      ['A rename does NOT orphan', 'The admin taxonomy rename action changes label_en only, keeping the key stable (admin/taxonomy/actions.ts:242-264). Orphaning now requires a key-space change in code or migration.'],
      ['⚠ Description correction', 'category holds the legacy VendorCategory enum key mapped to tiles via tilesForVendorCategory — NOT a raw canonical_service_taxonomy.leaf_key as originally written.'],
      ['Audit trail', 'Flagged 2026-07-04 · re-verified STILL TRUE 2026-07-30. OWNER DECISION: commission a real lookup/FK, or accept app-side validation permanently? Live signal counts actual orphans.'],
    ],
  },
  {
    id: 'F10',
    sev: 'red',
    title: 'Off-platform receipt screenshots → PUBLIC bucket (NEW)',
    oneliner:
      'Couples’ bank-transfer receipts for off-platform vendor payments upload to the public media bucket BY DESIGN — same PII class F1 was raised for.',
    bindType: 'order',
    fix: 'needsowner',
    fixLabel: 'Needs owner decision · routed to security',
    status: 'open',
    verifiedAt: '2026-07-30',
    verifiedEvidence:
      'origin/main@39f1ce0c3 · vendor-itemization-card.tsx:670-679 uploads with bucket="media", pathPrefix="events/{eventId}/payment-proof"; setnayan-media is THE publicly-served bucket (booth-studio.ts:267 PUBLIC_MEDIA_BUCKET, served unsigned)',
    signalKey: 'public-receipt-refs',
    trace: [
      ['Surface', 'Couple budget → log a payment to an off-platform vendor → "Attach receipt (optional)"'],
      ['Binding', 'FileUpload bucket="media" → the one publicly-served R2 bucket, no signature required to fetch'],
      ['Home row', 'event_vendor_payments.proof_r2_key (column from 20260820000000_vendor_payment_methods.sql)'],
      ['Why it looks deliberate', 'The code comment frames these as "the host’s own record, not a Setnayan-verified proof" — but they are bank-transfer screenshots. Only protection is an unguessable UUID key.'],
      ['Audit trail', 'Found 2026-07-30 during the F1 re-audit. NOT the original F1 (that path is closed). OWNER DECISION: move to the private bucket + presigned display, or accept a documented posture. Existing objects are ALREADY public and need their own migration.'],
    ],
  },
  {
    id: 'F11',
    sev: 'amber',
    title: 'This console committed the F2 failure class itself',
    oneliner:
      'The Ugat billing card hardcoded a token rate — the exact "static price in code" mistake F2 exists to flag. Fixed in the same PR that found it.',
    bindType: 'billing',
    fix: 'done',
    fixLabel: 'Fixed — verified 2026-07-30',
    status: 'fixed',
    verifiedAt: '2026-07-30',
    verifiedEvidence:
      'origin/main@39f1ce0c3 · ugat-console.tsx hardcoded a per-token rate; the locked price moved (20270728100000_vendor_token_pack_reprice_200.sql) and the pack SALE was retired outright (20270910266901_retire_vendor_token_packs.sql, owner 2026-07-21)',
    trace: [
      ['Surface', 'Ugat console → TYPE-BILLING node card'],
      ['The irony', 'A panel whose job is flagging drift was itself printing a stale price. F2’s lesson, violated by F2’s own reporting surface.'],
      ['Fix', 'DELETE the rate row entirely — never print a static price. Relabel the tokens figure as dormant (sale retired 2026-07-21).'],
      ['Related stale copy', 'TYPE-BILLING blurb said "token packs (per member)"; TYPE-THREADS said "token-gated to answer" — answering was made free by 20270909586177.'],
      ['Audit trail', 'Found and fixed 2026-07-30 in the re-audit PR.'],
    ],
  },
];

export const UGAT_FINDINGS_BY_ID: Record<string, UgatFinding> = Object.fromEntries(
  UGAT_FINDINGS.map((f) => [f.id, f]),
);

/** Findings that roll up onto a given platform type node (ALL, incl. fixed history). */
export function findingsForType(type: UgatEntityType): UgatFinding[] {
  return UGAT_FINDINGS.filter((f) => f.bindType === type);
}

/**
 * Findings that still need attention — everything except `fixed`.
 *
 * The map overlay MUST use this rather than UGAT_FINDINGS, otherwise a closed
 * finding keeps painting a red edge forever. That is precisely the failure this
 * registry was rewritten to end: on 2026-07-30 six of nine findings were fixed
 * and the console was still showing all nine as live.
 */
export function openUgatFindings(): UgatFinding[] {
  return UGAT_FINDINGS.filter((f) => f.status !== 'fixed');
}

/**
 * Whole days since a finding was last verified.
 *
 * `nowMs` is injected, never read from Date.now() inside this module: the value
 * is computed once on the server and passed into the client console, so the
 * rendered staleness cannot hydration-mismatch.
 */
export function findingAgeDays(f: UgatFinding, nowMs: number): number {
  const verified = Date.parse(`${f.verifiedAt}T00:00:00Z`);
  if (Number.isNaN(verified)) return 0;
  return Math.max(0, Math.floor((nowMs - verified) / 86_400_000));
}

/**
 * True when an unresolved finding has gone unchecked past the staleness window.
 * Fixed findings are never stale — they are history, not a standing claim.
 */
export function isFindingStale(f: UgatFinding, nowMs: number): boolean {
  if (f.status === 'fixed') return false;
  return findingAgeDays(f, nowMs) > UGAT_FINDING_STALE_AFTER_DAYS;
}

/**
 * Canonical key for an unordered type-node pair.
 *
 * Exported because the derived-edges union and the console both need to dedupe
 * on the same key; an inline re-implementation of the sort-join is how the two
 * halves of an edge silently stop matching.
 */
export function edgeKey(a: string, b: string): string {
  return [a, b].sort().join('|');
}

/** The OPEN finding that marks a given type-node edge, if any. */
export function findingForEdge(a: string, b: string): UgatFinding | undefined {
  return openUgatFindings().find(
    (f) => f.bindEdge && edgeKey(...f.bindEdge) === edgeKey(a, b),
  );
}

/* ═════════════════════════════════════════════════════════════════════════
   JOINTS — the 12-chain audit (2026-07-04, verbatim). On the platform map a
   connection between two types is almost always ITSELF a table (a joint) with
   its own columns, writers and RLS guard. Static schema documentation: correct
   until the schema changes. Each joint is wired to a type-node edge pair.
   ═════════════════════════════════════════════════════════════════════════ */
export interface UgatJoint {
  id: string;
  chain: number;
  /** Type-node edge this joint documents (order-independent). */
  pair: [string, string];
  title: string;
  /** The implementing table, or null for a direct FK. */
  joint: string | null;
  cardinality: string;
  implementedBy: string;
  writtenBy: string;
  guardedBy: string;
  traps: string;
  /** Cross-reference to a health finding, if this joint has one. */
  healthId?: string;
  /**
   * Structural assertions this joint makes about the schema, checked against a
   * migration replay by tests/db/ugat-schema-claims.db.test.ts.
   *
   * REQUIRED, not optional — an unclaimed joint is the loophole. Three
   * references to non-existent columns (events.qr_revoked_at,
   * payment_inbox_messages, order_ledger_entries) sat in this registry looking
   * authoritative for 25 days precisely because nothing was checking.
   *
   * Author claims from the prod snapshot or the replay, NEVER from the prose
   * above — the prose is the thing that goes stale.
   */
  claims: UgatSchemaClaim[];
}

export const UGAT_JOINTS: UgatJoint[] = [
  {
    id: 'J1',
    claims: [
      { kind: 'table', table: 'event_members' },
      { kind: 'column', table: 'event_members', column: 'guest_id' },
      { kind: 'column', table: 'event_members', column: 'member_type' },
      // The trap: vendor_id exists as a column but is dead (no FK).
      { kind: 'no_fk', table: 'event_members', column: 'vendor_id' },
    ],
    chain: 1,
    pair: ['TYPE-USERS', 'TYPE-EVENTS'],
    title: 'User ↔ Event',
    joint: 'event_members',
    cardinality: 'Many-to-many · UNIQUE(event_id, user_id) — one membership row per (person, event)',
    implementedBy:
      'event_members — member_type ∈ couple / guest / vendor / coordinator. Its guest_id column is the durable user↔guest bond.',
    writtenBy: 'Event-creation spine · joinEventAction · acceptHostInvite · login guest-link',
    guardedBy: 'current_event_ids() — the RLS spine most event-scoped policies ride',
    traps: 'vendor_id column is dead — no FK, never wired. Don’t read it expecting a live vendor bond.',
  },
  {
    id: 'J2',
    claims: [
      { kind: 'table', table: 'guest_claims' },
      { kind: 'column', table: 'guest_claims', column: 'claimer_user_id' },
      { kind: 'column', table: 'guest_claims', column: 'target_guest_id' },
      // The whole point of this joint: a guest is NOT a user until they claim.
      { kind: 'no_column', table: 'guests', column: 'user_id' },
    ],
    chain: 2,
    pair: ['TYPE-USERS', 'TYPE-GUESTS'],
    title: 'Guest → User (claim)',
    joint: 'guest_claims',
    cardinality: 'One-to-one, eventually · UNIQUE(event, claimer) — one claim attempt per person per event',
    implementedBy:
      'guests has NO user_id column. Chain: guest_claims UNIQUE(event, claimer) — name-as-answer-key + email OTP → approval stamps event_members.guest_id.',
    writtenBy: 'Claim-flow submit handler (name match + OTP) → approval step writes event_members.guest_id',
    guardedBy: 'RLS: claimer must match the authenticated auth.uid(); approval gated to the claim owner or an admin',
    traps: 'The bond is NOT on guests itself — the durable link lives on event_members.guest_id, one hop away.',
  },
  {
    id: 'J3',
    claims: [
      { kind: 'fk', table: 'guests', column: 'event_id', references: 'events' },
      // The plus-one self-reference is ONE level deep (owner 2026-10-21: "a +1 of a guest cannot have their own +1").
      { kind: 'check', table: 'guests', name: 'a_plus_one_brings_no_one', mentions: 'plus_one_of_guest_id' },
      // The one-name copy the a_plus_ones_name_is_their_row triggers keep in step with the +1 rows (2026-10-26).
      { kind: 'column', table: 'guests', column: 'plus_one_name' },
      // 🧍 A role holder's proxy (owner 2026-10-27): ON the holder, naming the guest who stands in — the pair counts once.
      { kind: 'fk', table: 'guests', column: 'represented_by_guest_id', references: 'guests' },
      { kind: 'column', table: 'guests', column: 'proxy_named_by_guest' },
      // 🍽 "Not counted for ▾" (owner 2026-11-02): a guest left out of ONE booked service's supplier headcount.
      { kind: 'table', table: 'guest_not_counted_for' },
      { kind: 'fk', table: 'guest_not_counted_for', column: 'guest_id', references: 'guests' },
      { kind: 'fk', table: 'guest_not_counted_for', column: 'event_vendor_id', references: 'event_vendors' },
      // 🧮 Who a supplier counts (owner 2026-11-04): a rule per per-head booking — all · only · except over roles and groups.
      { kind: 'table', table: 'event_vendor_count_rules' },
      { kind: 'fk', table: 'event_vendor_count_rules', column: 'event_vendor_id', references: 'event_vendors' },
      { kind: 'column', table: 'event_vendor_count_rules', column: 'group_ids' },
      // 🎉 The parts a per-head service serves (20271370951016, owner 2026-11-30): the count follows the guests going to them.
      { kind: 'column', table: 'event_vendor_count_rules', column: 'chapter_ids' },
    ],
    chain: 3,
    pair: ['TYPE-EVENTS', 'TYPE-GUESTS'],
    title: 'Guest → Event',
    joint: null,
    cardinality: 'One-to-many · direct FK, no joint table needed',
    implementedBy:
      'Direct FK guests.event_id + personal qr_token per guest. Plus-one is a self-referencing guest row (plus_one_of_guest_id), one level only: a +1 brings no +1 — CHECK a_plus_one_brings_no_one (their own count stays 0) + trigger a_plus_one_has_no_plus_one (their bringer is never a +1). A guest’s +N IS their +1 rows: the a_plus_ones_count_is_their_rows triggers run guest_plus_one_seats_follow_count (same advisory lock as guest_plus_one_seat_mint) on every write of plus_one_count — missing TBA seats minted, only unnamed placeholders removed. And a guest’s one-name copy guests.plus_one_name IS their +1 rows: the a_plus_ones_name_is_their_row triggers run guest_plus_one_name_follows_rows whenever a NAMED +1 row appears, is removed, comes back (Undo), is renamed or moves — the copy is the oldest live named +1’s name or NULL; readers draw the rows, never the copy (2026-10-26). A role holder may send a PROXY (2026-10-27): guests.represented_by_guest_id on the holder names the guest who stands in (UNIQUE: one holder per proxy; trigger a_proxy_stands_in_for_a_role — role holders only, same event, no chains); trigger the_proxy_takes_the_seat moves event_seat_assignments with the link both ways; the holder is listed but not counted (countsTowardEvent / .is(REPRESENTED_BY, null) / the four SQL readers), and the proxy wears the role’s dress code and call time (effectiveRoleOf, lib/guest-proxy.ts). “Not counted for” (2026-11-02): guest_not_counted_for (guest × booked event_vendors row) leaves a guest out of THAT booking’s supplier headcount only — get_vendor_event_brief / get_vendor_catering_metrics / get_vendor_seat_plan read it as owner through guests_not_counted_for_services; no supplier can read the table. “Who they count” (2026-11-04): only a booking whose service card is priced per head (event_vendor_counts_per_head: vendor_services.pricing_basis = per_pax) takes a tick or a rule; guest_not_counted_for now accepts ANY non-archived booking of the event (a quote applies once booked — the readers hand the helper booked ones only); event_vendor_count_rules (one per booking: mode all | only | except, roles guest_role[], group_ids — a deleted group drops out by trigger) is folded into guests_not_counted_for_services through event_vendor_left_out, so the three readers honour it; the supplier reads numbers only (get_vendor_headcount_rule), the couple / helpers / admin read get_event_service_counts. households groups guests with ON DELETE SET NULL.',
    writtenBy: 'Guest-list add/import flows · CSV bulk import · plus-one add action',
    guardedBy: 'current_event_ids() — same RLS spine as chain 1',
    traps: 'Not every edge hides a table — this one is a plain FK. Don’t assume every line on this map is a joint.',
  },
  {
    id: 'J4',
    claims: [
      { kind: 'table', table: 'vendor_team_members' },
      // vendor_profile_id, NOT vendor_id — the obvious guess is wrong here.
      { kind: 'column', table: 'vendor_team_members', column: 'vendor_profile_id' },
      { kind: 'column', table: 'vendor_team_members', column: 'user_id' },
      // 🧑‍🤝‍🧑 2026-11-19 SIX SUPPLIER ROLES (migration supplier_six_roles): the role beside the rank, where it works,
      // and the shop's own word for each role.
      { kind: 'column', table: 'vendor_team_members', column: 'duty' },
      { kind: 'column', table: 'vendor_team_members', column: 'branch_id' },
      { kind: 'fk', table: 'vendor_team_members', column: 'branch_id', references: 'vendor_branches' },
      { kind: 'table', table: 'vendor_role_names' },
      { kind: 'fk', table: 'vendor_role_names', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'vendor_role_names', column: 'display_name' },
      // 🧑‍💼 2026-11-21 SUPPLIER ROLES d–h (migration supplier_roles_one_client_one_account_manager): a paused seat
      // (a smaller plan, owner 21 Nov — overturns ruling 5683) and the inquiry cuts a manager adjusted.
      { kind: 'column', table: 'vendor_team_members', column: 'deactivated_at' },
      { kind: 'column', table: 'vendor_team_members', column: 'paused_by_plan_at' },
      { kind: 'table', table: 'vendor_inquiry_split_cuts' },
      { kind: 'fk', table: 'vendor_inquiry_split_cuts', column: 'vendor_team_member_id', references: 'vendor_team_members' },
      { kind: 'fk', table: 'vendor_inquiry_split_cuts', column: 'vendor_service_id', references: 'vendor_services' },
    ],
    chain: 4,
    pair: ['TYPE-USERS', 'TYPE-VENDORS'],
    title: 'User ↔ Vendor org',
    joint: 'vendor_team_members',
    cardinality: 'Many-to-many · UNIQUE(org_id, user_id) — one membership row per (person, org)',
    implementedBy:
      'vendor_profiles.user_id is the founder FK (nullable — admin can pre-stage an unclaimed shop). Team roster is the joint: vendor_team_members. 🧑‍🤝‍🧑 2026-11-19: each seat holds ONE of six roles in `duty` (shop_manager · branch_manager · account_manager · marketing · event_crew · helper) and works at `branch_id` (NULL = main; always NULL for shop_manager / marketing). The rank in `role` (admin / agent / viewer) is DERIVED from duty by vendor_team_duty_rank_trg (shop_manager→admin, branch/account_manager→agent, the rest→viewer), so every current_vendor_ids(min_role) policy is unchanged. vendor_role_names holds the shop\'s own word for each role (per role per shop — not team_label, which is per person). A Branch Manager runs their branch\'s team (vendor_team_members_branch_manager_manage, via current_vendor_branch_manager_scopes()) and holds its cards (vendor_team_branch_manager_cards_trg); current_vendor_dayof_grant_event_ids() admits a client\'s Account / Branch Manager to its event day without a grant. 🧑‍💼 2026-11-21: a PAUSED seat is `deactivated_at` set (a smaller plan — the newest seats pause, the founder and the free Helper always stay; nothing is deleted); `paused_by_plan_at` marks a PLAN pause apart from a hand lock, so an upgrade brings back only those (server-only; lib/seat-pause.server.ts reconciles on each supplier visit). current_vendor_ids() and agent_assigned_service_ids() skip it, so a paused person cannot come into the shop until the plan has room; clearing it returns them. vendor_inquiry_split_cuts holds ONLY the inquiry cuts a manager adjusted (lib/inquiry-split.ts computes the rest from the shop\'s past clients); read by the shop, written by the server only.',
    writtenBy: 'Team invite accept flow · founder auto-insert on vendor registration',
    guardedBy: 'current_vendor_ids() — the vendor-side RLS spine',
    traps: 'A DB trigger enforces an ≥1-admin floor — you cannot remove the last admin row without first promoting someone else. Never write `role` by hand to change what someone can do — write `duty`; the rank follows it (a legacy write of `role` alone moves duty to that rank\'s nearest role).',
  },
  {
    id: 'J5',
    claims: [
      { kind: 'table', table: 'chat_threads' },
      { kind: 'column', table: 'chat_threads', column: 'event_id' },
      { kind: 'column', table: 'chat_threads', column: 'vendor_profile_id' },
      // Still present, but NO LONGER the reveal gate — see F5. The column
      // outliving its meaning is why the trap prose needed correcting.
      { kind: 'column', table: 'chat_threads', column: 'vendor_first_reply_at' },
      // 🧑‍💼 2026-11-21 — ONE client = ONE chat_threads row, so its ONE Account Manager lives here (roles d–h).
      { kind: 'fk', table: 'chat_threads', column: 'handled_by_member_id', references: 'vendor_team_members' },
      { kind: 'column', table: 'chat_threads', column: 'covering_member_id' },
      // 👥 2026-11-09 — the hosts' side of ONE conversation is stored as rows
      // (migration 20271330575424); current_thread_ids() reads it.
      { kind: 'table', table: 'chat_thread_members' },
      { kind: 'fk', table: 'chat_thread_members', column: 'thread_id', references: 'chat_threads' },
      { kind: 'fk', table: 'chat_thread_members', column: 'user_id', references: 'users' },
      { kind: 'column', table: 'chat_thread_members', column: 'left_at' },
      // 2026-11-09 (corpus 22ec04ab) — leaving keeps a note only its writer reads.
      {
        kind: 'check',
        table: 'chat_thread_members',
        name: 'chat_thread_members_left_note_is_short',
        mentions: 'left_note',
      },
      // ⏳ 2026-11-09 — a blocker's hold counts its shows per person (20271331503438).
      { kind: 'table', table: 'chat_blocker_shows' },
      { kind: 'fk', table: 'chat_blocker_shows', column: 'thread_id', references: 'chat_threads' },
      // # 2026-11-09 round 2 — a decision topic pins until settled; either side closes, anyone reopens (20271332497337).
      { kind: 'table', table: 'chat_decision_topics' },
      { kind: 'fk', table: 'chat_decision_topics', column: 'thread_id', references: 'chat_threads' },
      // 🗳 2026-11-11 — a message is filed under a decision; a chat holds ONE OPEN poll; one vote per person (20271338412990).
      { kind: 'table', table: 'chat_decision_messages' },
      { kind: 'fk', table: 'chat_decision_messages', column: 'topic_id', references: 'chat_decision_topics' },
      { kind: 'fk', table: 'chat_decision_messages', column: 'message_id', references: 'chat_messages' },
      // 💬 2026-11-20 — Unichat H1 (20271354347259): a sender edits or unsends their own message (the words before are
      // kept in chat_message_revisions, read by nobody in the chat); a voice note is a chat file with its length; and a
      // person sets their own "Remind me" on a message — one per person per message.
      { kind: 'column', table: 'chat_messages', column: 'edited_at' },
      { kind: 'column', table: 'chat_messages', column: 'unsent_at' },
      { kind: 'column', table: 'chat_messages', column: 'voice_seconds' },
      { kind: 'table', table: 'chat_message_revisions' },
      { kind: 'fk', table: 'chat_message_revisions', column: 'message_id', references: 'chat_messages' },
      { kind: 'fk', table: 'chat_message_revisions', column: 'thread_id', references: 'chat_threads' },
      { kind: 'column', table: 'chat_message_revisions', column: 'body_before' },
      { kind: 'table', table: 'chat_message_reminders' },
      { kind: 'fk', table: 'chat_message_reminders', column: 'message_id', references: 'chat_messages' },
      { kind: 'fk', table: 'chat_message_reminders', column: 'thread_id', references: 'chat_threads' },
      { kind: 'unique', table: 'chat_message_reminders', columns: ['message_id', 'user_id'] },
      { kind: 'column', table: 'chat_message_reminders', column: 'delivered_at' },
      { kind: 'table', table: 'chat_polls' },
      { kind: 'fk', table: 'chat_polls', column: 'thread_id', references: 'chat_threads' },
      { kind: 'fk', table: 'chat_polls', column: 'saved_decision_id', references: 'chat_decision_topics' },
      { kind: 'table', table: 'chat_poll_choices' },
      { kind: 'fk', table: 'chat_poll_choices', column: 'poll_id', references: 'chat_polls' },
      { kind: 'table', table: 'chat_poll_votes' },
      { kind: 'fk', table: 'chat_poll_votes', column: 'poll_id', references: 'chat_polls' },
      { kind: 'unique', table: 'chat_poll_votes', columns: ['poll_id', 'voter_user_id'] },
      // 🔒 2026-11-09 — a private message: two people, words only (20271329968207).
      { kind: 'fk', table: 'chat_messages', column: 'recipient_user_id', references: 'users' },
      {
        kind: 'check',
        table: 'chat_messages',
        name: 'chat_messages_private_is_words_only',
        mentions: 'recipient_user_id',
      },
      // 💬 2026-11-12 — EVENT GROUP CHATS: a thread is a supplier chat or an event group (no supplier); a private
      // line may go to several people, recipient_user_id stays the first of them (20271340374819).
      { kind: 'column', table: 'chat_threads', column: 'kind' },
      { kind: 'column', table: 'chat_threads', column: 'group_kind' },
      {
        kind: 'check',
        table: 'chat_threads',
        name: 'chat_threads_a_supplier_chat_has_a_supplier',
        mentions: 'vendor_profile_id',
      },
      { kind: 'column', table: 'chat_messages', column: 'recipient_user_ids' },
      {
        kind: 'check',
        table: 'chat_messages',
        name: 'chat_messages_recipients_agree',
        mentions: 'recipient_user_ids',
      },
    ],
    chain: 5,
    pair: ['TYPE-VENDORS', 'TYPE-THREADS'],
    title: 'Event ↔ Vendor (conversation)',
    joint: 'chat_threads',
    cardinality:
      'One-to-one per pair · UNIQUE(event_id, vendor_profile_id) — exactly one SUPPLIER thread, ever · plus the event\'s GROUP threads (kind = group, no supplier): one General, one per guest-list role, any number a host makes',
    implementedBy:
      'chat_threads UNIQUE(event, vendor). The HOSTS in a conversation are rows in chat_thread_members (2026-11-09: it starts with the host who asked; a host or coordinator adds hosts, the supplier cannot; a host may leave — left_at + an optional ≤200-char left_note only they can read (column grant) — and while left reads NO message of the thread, though their own member row stays readable so the list shows it greyed; a host rejoins themselves through chat_thread_add_host). Coordinators are NOT rows: every event_members coordinator is in every thread of the event and cannot leave. The supplier side stays derived from vendor_profiles + vendor_team_members. A chat_messages row with recipient_user_id is PRIVATE: sender, recipient and is_admin() only (a RESTRICTIVE policy), words only (CHECK chat_messages_private_is_words_only), recipient must be in the conversation. A decision topic files shared messages (chat_decision_messages — one open topic per message, never a private line) and a chat asks ONE OPEN poll at a time (chat_polls, partial unique index chat_polls_one_open_per_thread; 2–6 chat_poll_choices; chat_poll_votes one per person per poll, it moves); a closed poll is saved as the decision through chat_decision_open. 💬 2026-11-12 EVENT GROUP CHATS (20271340374819): chat_threads.kind = group carries no supplier (CHECK chat_threads_a_supplier_chat_has_a_supplier) and group_kind general (the hosts + attending guests, derived) · role (the hosts + the guests holding its roles, derived) · made (chat_thread_members rows only); chat_group_member_ids() is the one answer to who is in it, and member rows add or (left_at) remove people on top. Group rows are hidden from table reads (RESTRICTIVE chat_threads_groups_read_through_functions) and read through chat_group_list / chat_group_head / chat_group_members. A private line carries recipient_user_ids (several people; recipient_user_id = its first, CHECK chat_messages_recipients_agree).',
    writtenBy:
      'First-message-send handler (creates the thread row on first contact, either direction) · tg_chat_threads_seat_the_opener seats the asking host · chat_thread_add_host() / chat_thread_leave() post a system line each',
    guardedBy:
      'current_thread_ids() — live chat_thread_members rows UNION the event\'s coordinators — on chat_messages_member_read/insert, chat_threads_member_read and chat_thread_members_read; the vendor branches are unchanged. Groups: a third branch of current_thread_ids() (General / role, derived) and chat_group_create / _add / _leave (hosts make; hosts + coordinator add; hosts leave; General takes no supplier); chat_messages_group_rules refuses a supplier or a money card on a group line. Private rows: chat_messages_private_reaches_its_people (RESTRICTIVE — sender, recipients, an admin only inside an open vendor_disputes row) + chat_message_hearts_follow_the_message.',
    traps: 'Anonymity masks the vendor name/logo until they reply (vendor_first_reply_at gate) — but the thread LIST view leaks the logo early. See F5.',
    healthId: 'F5',
  },
  {
    /**
     * RESTORED 2026-07-30. This joint was in the corpus prototype and absent
     * from the slice-1 port; nothing in the code or git history explained why.
     * Three independent design reviews flagged the gap.
     *
     * ⚠ The brief that asked for its restoration described it as the
     * "VENDORS↔THREADS money side". That is WRONG — verified against live prod,
     * the foreign keys go to `events` and `vendor_profiles`. It is a
     * vendor↔EVENT bond. Restored against the schema, not against the request.
     */
    id: 'J6',
    claims: [
      { kind: 'table', table: 'vendor_event_unlocks' },
      { kind: 'fk', table: 'vendor_event_unlocks', column: 'event_id', references: 'events' },
      {
        kind: 'fk',
        table: 'vendor_event_unlocks',
        column: 'vendor_profile_id',
        references: 'vendor_profiles',
      },
      {
        kind: 'unique',
        table: 'vendor_event_unlocks',
        columns: ['vendor_profile_id', 'event_id'],
      },
      { kind: 'column', table: 'vendor_event_unlocks', column: 'tokens_burned' },
      { kind: 'column', table: 'vendor_event_unlocks', column: 'comp_reason' },
    ],
    chain: 6,
    pair: ['TYPE-VENDORS', 'TYPE-EVENTS'],
    title: 'Vendor → Event (paid unlock)',
    joint: 'vendor_event_unlocks',
    cardinality:
      'One unlock per pair · UNIQUE(vendor_profile_id, event_id) — a vendor unlocks a given event once, ever',
    implementedBy:
      'vendor_event_unlocks — the money side of vendor↔event access, distinct from J5 (the conversation) and J7 (the booking). Carries tokens_burned, a full refund path (refunded_at · refunded_tokens · refund_reason) and a separate comp_reason for admin-granted access. region_slug + band record the pricing tier at unlock time rather than re-deriving it later.',
    writtenBy: 'Vendor lead-unlock flow (dormant) · admin comp grants',
    guardedBy: 'current_vendor_ids() — the vendor-scoped RLS spine',
    traps:
      '🚫 DORMANT, and the prose that described this joint predated its retirement. Vendor token PURCHASE was retired 2026-07-21 and the wallet has always had zero real purchases, so tokens_burned is a currency nobody holds: prod carries 0 unlock rows, 0 burns, 0 comps. The table is live plumbing for a mechanism that is switched off — do NOT read a token cost here as a current price, and do not treat an empty unlock table as "no vendor has access". Access today comes from elsewhere; this path simply is not the one being used.',
  },
  {
    id: 'J7',
    claims: [
      { kind: 'table', table: 'event_vendors' },
      // THE trap this joint exists for: the column is NAMED vendor_id but holds
      // the BOOKING id, which is exactly why it carries no vendor FK.
      { kind: 'column', table: 'event_vendors', column: 'vendor_id' },
      { kind: 'column', table: 'event_vendors', column: 'category_key' },
      // ③0-c (2026-10-26): the coarse `event_vendors.category` a booking is stored with is
      // answered by the category's own row — no longer by a code map.
      { kind: 'column', table: 'service_categories', column: 'coarse_category' },
      // 2026-10-29: "one per event" is a switch on the category, and the booking's lock key is written from it.
      { kind: 'column', table: 'service_categories', column: 'one_per_event' },
      { kind: 'column', table: 'event_vendors', column: 'hard_single_group' },
    ],
    chain: 7,
    pair: ['TYPE-EVENTS', 'TYPE-VENDORS'],
    title: 'Event ↔ Vendor (booking)',
    joint: 'event_vendors',
    cardinality: 'Many-to-many · one booking row per (event, vendor-or-offplatform)',
    implementedBy:
      'event_vendors — 🔴 TRAP: its PK column is literally NAMED vendor_id but it is actually the BOOKING id, not a vendor reference.',
    writtenBy: 'Vendor-add flow on the couple dashboard · CSV import · admin-assisted booking entry',
    guardedBy: 'current_event_ids() for the couple side; vendor side reads via current_vendor_ids() when vendor_org_id is set',
    traps:
      'Org FK (vendor_org_id) is SET-NULL nullable — a booking can point at an off-platform vendor with no org row. category_key DOES have a real FK. The coarse `category` enum is resolved from service_categories.coarse_category (③0-c, 2026-10-26; read through getTaxonomy(), lib/vendor-branch-category.ts BRANCH_TO_VENDOR_CATEGORY is only the seed/fallback) — a NEW category inherits its group\'s most common sibling value on insert (trigger service_categories_inherit_coarse_category, ③0-c part 2; ties → first sibling by sort_order); one left with no value files its bookings under misc. Deleting a category a couple-side VendorCategory is anchored on is REFUSED (deletionWouldBreakCoupleLinks). ONE PER EVENT (owner 2026-10-29): `hard_single_group` is NOT generated any more — trigger event_vendors_one_per_event_key writes it on every insert/update from service_categories.one_per_event (the switched-on tier-2 category filed under the booking\'s coarse category), and flipping the switch re-keys the bookings (service_categories_one_per_event_follow); a flip ON that would put two confirmed bookings in one slot is refused by event_vendors_hard_single_lock_uniq. The app reads the same switch (lib/one-per-event.ts) — no list in code.',
  },
  {
    id: 'J8',
    claims: [
      { kind: 'table', table: 'vendor_service_attributes' },
      { kind: 'column', table: 'vendor_service_attributes', column: 'vendor_profile_id' },
      { kind: 'column', table: 'vendor_service_attributes', column: 'canonical_service' },
      // F9's core assertion, now machine-checked in BOTH directions: the day a
      // real FK lands here, this claim fails and the trap prose must be deleted
      // rather than left warning about a problem someone already fixed.
      { kind: 'no_fk', table: 'vendor_services', column: 'category' },
    ],
    chain: 8,
    pair: ['TYPE-SERVICES', 'TYPE-TAXONOMY'],
    title: 'Service card → Taxonomy',
    joint: 'vendor_service_attributes',
    cardinality: 'One-to-one per (org, canonical_service) — NOT keyed to the individual service row',
    implementedBy:
      'vendor_services.category is a bare TEXT leaf key, 🔴 NO FK — string-glued to the taxonomy. Refinement answers live in a SEPARATE joint, vendor_service_attributes, keyed by (org, canonical_service). schema_version_at_fill is the never-orphan version stamp.',
    writtenBy: 'Service-card builder → refinement questionnaire submit',
    guardedBy: 'current_vendor_ids() — org must own the service card being edited',
    traps: 'Card↔attributes join exists ONLY in application code — no DB-level FK ties a service row to its attribute row. A leaf rename can silently orphan the join.',
    healthId: 'F9',
  },
  {
    id: 'J9',
    claims: [
      { kind: 'table', table: 'event_software_activations_v2' },
      { kind: 'column', table: 'event_software_activations_v2', column: 'event_id' },
      // service_code, NOT service_key — orders uses service_key, activations
      // uses service_code, and the two are joined by string.
      { kind: 'column', table: 'event_software_activations_v2', column: 'service_code' },
      { kind: 'no_fk', table: 'orders', column: 'service_key' },
    ],
    chain: 9,
    pair: ['TYPE-SERVICES', 'TYPE-ORDERS'],
    title: 'Order → Event feature (activation)',
    joint: 'event_software_activations_v2',
    cardinality: 'One-to-one per (event, service_code) · UNIQUE — a feature activates once per event',
    implementedBy:
      'Chain: orders (user FK; event FK nullable; ⚠ service_key TEXT no-FK) → status=paid → joint event_software_activations_v2 UNIQUE(event, service_code) → eventSkuActive() gate → dashboard auto-show.',
    writtenBy: 'Payment-confirmed webhook / admin reconciliation approve action',
    guardedBy: 'eventSkuActive(event_id, service_code) read-gate — every dashboard surface calls this before rendering a paid feature',
    traps: '⚠ Duplicated copy events.setnayan_ai_active* is app-synced, not DB-synced — same drift risk as chain 10’s tier_state.',
  },
  {
    id: 'J10',
    claims: [
      { kind: 'table', table: 'vendor_subscriptions' },
      { kind: 'column', table: 'vendor_subscriptions', column: 'vendor_id' },
      { kind: 'column', table: 'vendor_subscriptions', column: 'tier' },
      { kind: 'column', table: 'vendor_subscriptions', column: 'status' },
    ],
    chain: 10,
    pair: ['TYPE-VENDORS', 'TYPE-BILLING'],
    title: 'Vendor → Subscription',
    joint: 'vendor_subscriptions',
    cardinality: 'One-to-one (current) · one active subscription row per org',
    implementedBy: 'vendor_subscriptions — ⚠ sku_code is TEXT with no FK to the billing catalog.',
    writtenBy: 'Subscription checkout confirm · admin comp-grant · renewal (after()/waitUntil)',
    guardedBy: 'current_vendor_ids() — org must own the subscription being read/modified',
    traps: '⚠ tier_state is DENORMALIZED onto vendor_profiles at write-time, app-synced, with NO DB trigger to re-copy on tier change. See F7.',
    healthId: 'F7',
  },
  {
    id: 'J13',
    claims: [
      { kind: 'table', table: 'onboarding_refinements' },
      // ⚠ CORRECTED 2026-07-30 by this very check, on its first run. The
      // registry said tile_id was an FK into `canonical_service_taxonomy`. It
      // is not, and could not be: that table's PK is on `canonical_service`,
      // and NOTHING in the schema references it at all. The real FK targets
      // `service_categories`. The joint's POINT still stands — couple picks are
      // FK-anchored where vendor cards are string-glued — but it was anchored
      // to a different table than the prose claimed for 25 days.
      {
        kind: 'fk',
        table: 'onboarding_refinements',
        column: 'tile_id',
        references: 'service_categories',
      },
      // P3 (2026-10-01): which categories an event TYPE books. Find a supplier,
      // the bench and the Suppliers plan list all read this one allow-list
      // (Admin › Event type › Scope categories); a service's own list is NULL =
      // inherit the tile. The "Chairs & tents" leaf hangs off a tier-1 parent.
      { kind: 'column', table: 'service_categories', column: 'applicable_event_types' },
      { kind: 'column', table: 'canonical_service_taxonomy', column: 'applicable_event_types' },
      {
        kind: 'fk',
        table: 'service_categories',
        column: 'parent_id',
        references: 'service_categories',
      },
    ],
    chain: 11,
    pair: ['TYPE-EVENTS', 'TYPE-TAXONOMY'],
    title: 'Event → Taxonomy (preferences)',
    joint: 'onboarding_refinements',
    cardinality: 'Many per event — one row per refinement pick made in onboarding',
    implementedBy:
      'onboarding_refinements.tile_id IS a real FK — into service_categories, NOT canonical_service_taxonomy (corrected 2026-07-30; the registry named the wrong table for 25 days). Preference picks land here and drive the leaf-match engine.',
    writtenBy: 'Couple onboarding quiz · preference picker on the dashboard',
    guardedBy: 'current_event_ids() — the event-scoped RLS spine',
    traps:
      'The two halves of matching have UNEQUAL integrity: couple picks are FK-anchored (this joint); vendor cards are string-glued (chain 8 · F9). ⚠ And the anchor is service_categories, NOT canonical_service_taxonomy, whose PK is on canonical_service, not tile_id. ⚠ CORRECTED 2026-08-28 (C2): "nothing references canonical_service_taxonomy" is no longer true — canonical_service_aliases.canonical_service now carries a real RESTRICT FK into it, the first anywhere in the schema. That does NOT soften F9: vendor_services.category is still bare, unvalidated TEXT with no FK of its own.',
  },
  {
    id: 'J14',
    claims: [
      { kind: 'table', table: 'community_members' },
      { kind: 'column', table: 'community_members', column: 'community_id' },
      { kind: 'column', table: 'community_members', column: 'role' },
      { kind: 'unique', table: 'community_members', columns: ['community_id', 'user_id'] },
      { kind: 'table', table: 'community_invite_tokens' },
    ],
    chain: 12,
    pair: ['TYPE-SAMAHAN', 'TYPE-USERS'],
    title: 'Group ↔ User (membership)',
    joint: 'community_members',
    cardinality:
      'Many-to-many · UNIQUE(community_id, user_id) — one membership row per (person, group)',
    implementedBy:
      'community_members — role ∈ organizer / member. Both FKs CASCADE: deleting the group or the auth user removes the row outright (no tombstone).',
    writtenBy:
      'Group create (creator seeded as organizer) · invite-token redemption at /samahan/join/[token]',
    guardedBy:
      'current_organizer_community_ids() — the organizer-scoped helper introduced with this cluster',
    traps:
      'The roster is PERSONAL DATA about third parties (RA 10173): an admin surface may show member TALLIES but must not enumerate identities without a stated basis. Note community_invite_tokens is UNIQUE per community and carries NO expiry — one live token per group, forever, until rotated.',
  },
  {
    id: 'J15',
    claims: [
      { kind: 'fk', table: 'events', column: 'community_id', references: 'communities' },
      { kind: 'table', table: 'communities' },
      // The rule that keeps a wedding owned by its couple. `mentions` pins the
      // column the constraint actually tests — the prose here said "event
      // class" for a column that has never existed, and nothing caught it
      // because no claim kind covered CHECKs until this one.
      {
        kind: 'check',
        table: 'events',
        name: 'events_community_class_consistency',
        mentions: 'event_type',
      },
    ],
    chain: 13,
    pair: ['TYPE-SAMAHAN', 'TYPE-EVENTS'],
    title: 'Group → Event (ownership)',
    joint: null,
    cardinality: 'One-to-many · direct FK, no joint table — events.community_id',
    implementedBy:
      'events.community_id REFERENCES communities(community_id) ON DELETE SET NULL. NULL = an event owned by its people rather than by a group — the default and the overwhelming majority. A WEDDING is owned by the couple, never by a group, and the CHECK below enforces that rather than leaving it to convention.',
    writtenBy: 'Event creation when the host picks a community-class event',
    guardedBy:
      'CHECK events_community_class_consistency — allows community_id only when event_type ∈ simple_event · corporate · travel · celebration · tournament · reunion · anniversary · concert · open_house · grand_opening · gala_night · date · hangout (widened 2026-10-28, 20271294233183, to match every community_eligible profile — "Your groups" in the create picker). A DB-level backstop the app gate cannot bypass. (Corrected 2026-07-30: this previously said "the event class"; there is no event_class column — the rule tests event_type.)',
    traps:
      'ON DELETE SET NULL means deleting a group SILENTLY orphans its events into personal ones rather than failing — the events survive, their ownership does not. The CHECK is the bypass-proof half; the app gate alone is not.',
  },
  {
    id: 'J16',
    claims: [
      { kind: 'table', table: 'paparazzi_seats' },
      { kind: 'fk', table: 'paparazzi_seats', column: 'event_id', references: 'events' },
      { kind: 'table', table: 'papic_photos' },
      { kind: 'fk', table: 'papic_photos', column: 'event_id', references: 'events' },
      {
        kind: 'fk',
        table: 'papic_photos',
        column: 'paparazzi_seat_id',
        references: 'paparazzi_seats',
      },
    ],
    chain: 14,
    pair: ['TYPE-PAPIC', 'TYPE-EVENTS'],
    title: 'Papic → Event (scoping)',
    joint: 'paparazzi_seats',
    cardinality: 'One-to-many · every seat, capture and mission is event-scoped',
    implementedBy:
      'paparazzi_seats is the HUB of the 17-table Papic cluster (6 inbound FKs) — not papic_photos. A SEAT is the unit of entitlement; captures hang off it. Both seats and papic_photos carry event_id ON DELETE CASCADE.',
    writtenBy:
      'Seat provisioning (free cameras, a guest\'s own camera) · seat re-issue · the capture upload path',
    guardedBy: 'current_event_ids() — the event-scoped RLS spine',
    traps:
      'Event deletion CASCADEs the entire Papic cluster — seats, captures, missions, usage counters — in one shot. There is no tombstone and no soft-delete: capture metadata is gone, not archived, which sits awkwardly beside the 5-year originals-retention promise.',
  },
  {
    id: 'J17',
    claims: [
      { kind: 'fk', table: 'paparazzi_seats', column: 'claimer_user_id', references: 'users' },
    ],
    chain: 15,
    pair: ['TYPE-PAPIC', 'TYPE-USERS'],
    title: 'Papic ↔ User (seat claim)',
    joint: 'paparazzi_seats',
    cardinality: 'One claimer per seat · a user may hold seats across several events',
    implementedBy:
      'paparazzi_seats.claimer_user_id REFERENCES users. A seat is claimed via a QR flow rather than username/password, so the claimer is bound at claim time, not at provisioning.',
    writtenBy: 'The seat-claim QR flow',
    guardedBy: 'Event-scoped seat tokens — a seat token only works for its bound event',
    traps:
      'ON DELETE NO ACTION, unlike event_id’s CASCADE: deleting a user who holds a seat FAILS rather than orphaning the seat. That is the safer default, but it is one of the FK classes behind the broken admin "Delete user" action.',
  },
  {
    id: 'J18',
    claims: [
      { kind: 'table', table: 'papic_guest_captures' },
      { kind: 'fk', table: 'papic_guest_captures', column: 'guest_id', references: 'guests' },
      // 🔒 The guest's saved answer to "Can the hosts feature your shots?" (owner 5 Dec 2026) — the consent record the
      // capture's consent_to_public is capped by.
      { kind: 'table', table: 'papic_guest_share_choices' },
      { kind: 'fk', table: 'papic_guest_share_choices', column: 'guest_id', references: 'guests' },
      { kind: 'fk', table: 'paparazzi_seats', column: 'guest_id', references: 'guests' },
      // `no_column`, NOT `no_fk`: the column does not exist at all, so a
      // "has no FK" claim would be vacuous — and the guard says so, which is how
      // this line got corrected. Asserting the ABSENCE is the real point (see
      // the trap below: papic_photos carries no guest bond whatsoever).
      { kind: 'no_column', table: 'papic_photos', column: 'guest_id' },
    ],
    chain: 16,
    pair: ['TYPE-PAPIC', 'TYPE-GUESTS'],
    title: 'Papic ↔ Guest (capture + seat holding)',
    joint: 'papic_guest_captures',
    cardinality: 'Many captures per guest · a guest may also hold a seat',
    implementedBy:
      'Two distinct bonds. papic_guest_captures.guest_id (CASCADE) is the guest-own-camera side — a guest’s own captures. paparazzi_seats.guest_id (NO ACTION) is a guest HOLDING a shooting seat. papic_guest_share_choices.guest_id (CASCADE) is the guest’s answer to \u201cCan the hosts feature your shots?\u201d — append-only, newest row wins, written only by papic_set_guest_share_choice (a turn-off clears consent_to_public on the guest’s captures) and read by lib/papic-share-choice.ts; the capture route features a shot only when that answer is yes. NOTE there is ONE product, Papic (owner-locked 2026-08-11, restated 2026-08-26); the `papic_guest_*` and `papic_one_*` table names predate that lock and are not product names.',
    writtenBy: 'Guest capture upload · seat assignment to a guest · POST /api/papic/guest-share-choice (the share answer)',
    guardedBy: 'current_event_ids() plus guest-scoped policies — guest scope is NOT couple scope',
    traps:
      'papic_photos has NO guest_id: tagging a photo to a guest is a SEPARATE relation, not a column on the photo. Reading papic_photos expecting a guest bond finds nothing. Also the two guest bonds disagree on delete behaviour — captures CASCADE, seats do not.',
  },
  {
    id: 'J19',
    claims: [
      { kind: 'fk', table: 'paparazzi_seats', column: 'paid_order_id', references: 'orders' },
      { kind: 'table', table: 'papic_one_orders' },
      { kind: 'fk', table: 'papic_one_orders', column: 'order_id', references: 'orders' },
      { kind: 'table', table: 'papic_guest_orders' },
      { kind: 'table', table: 'papic_event_point_grants' },
    ],
    chain: 17,
    pair: ['TYPE-PAPIC', 'TYPE-ORDERS'],
    title: 'Papic → Order (entitlement)',
    joint: 'papic_one_orders',
    cardinality:
      'One paying order per seat/grant · several order tables, one per purchase shape',
    implementedBy:
      'THREE parallel order bonds, one per purchase shape: paparazzi_seats.paid_order_id (a bought seat), papic_one_orders (a camera given its own shots — the table name predates the one-product lock), papic_guest_orders (the guest-purchased shape). papic_event_point_grants carries the capture-point allowance an order buys.',
    writtenBy: 'SKU activation on admin payment approval — never on purchase alone',
    guardedBy: 'requireAdmin on the activation path; order_ledger rows as idempotency guards',
    traps:
      'Entitlement activates on ADMIN APPROVAL, not on order creation — an ownership reader is not an active reader. And three separate order tables means "is Papic paid for?" has three answers depending on shape; there is no single column to read.',
  },
  {
    id: 'J20',
    claims: [
      { kind: 'table', table: 'papic_missions' },
      { kind: 'fk', table: 'papic_missions', column: 'vendor_id', references: 'event_vendors' },
    ],
    chain: 18,
    pair: ['TYPE-PAPIC', 'TYPE-VENDORS'],
    title: 'Papic ↔ Vendor (missions)',
    joint: 'papic_missions',
    cardinality: 'Many missions per booked vendor',
    implementedBy:
      'papic_missions.vendor_id references event_vendors — the BOOKING, not the vendor org (the same misleading column name as J7). The per-event sponsorship table that bonded the org directly was dropped 2026-09-18 (20271234083820); the Challenge is now the 28-day subscription on vendor_profiles.papic_challenge_expires_at.',
    writtenBy: 'Vendor mission authoring',
    guardedBy: 'current_vendor_ids() for the vendor side; event scope for the mission side',
    traps:
      '🔴 papic_missions.vendor_id is named like a vendor reference but points at event_vendors — a BOOKING id, exactly the J7 trap repeated. A join written against the vendor ORG instead of the booking silently returns nothing.',
  },
  {
    /**
     * A SUPPLIER'S OWN Papic — three tables, one meter, and it is not the host's.
     *
     * Owner 2026-09-05: *"vendors get 5% of the amount they paid for on booking
     * fee … they pay 500 pesos for 25 papic credits"*, and, asked what the
     * credits are for, *"base it all from the supplier's shots per event not from
     * what the host gives them."* So the supplier's credits are a DIFFERENT
     * ledger from the couple's pool (J-papic ↔ orders, papic_event_point_grants):
     * a grant here never reaches papic_event_pool_status and a host-side grant
     * never reaches here — tests/db/vendor-papic-credits-are-the-suppliers.db.test.ts.
     *
     * ⚠ GRANTS ARE APPEND-ONLY AND ALWAYS POSITIVE; THE SPEND SIDE IS NOT A
     * COUNTER HERE. Since 2026-11-23 the only thing that spends them is G3's
     * portfolio imports (vendor_papic_portfolio_photos.credits_spent). The
     * on-the-day camera (vendor_papic_captures) spends NOTHING: its limit is the
     * shop's PLAN (TIER_CAPS.eventPhotosPerEvent / eventVideos — Free · Verified
     * 10 photos, no videos; Plus and up no limit), counted from the captures.
     *
     * ⛔ vendor_papic_capture_grants (the Lite/Ltd/Unli TIER row) is DROPPED
     * (migration supplier_event_photo_limits, owner 2026-11-23) — the plan is
     * the only tier a supplier capture has.
     *
     * ⚠ NO WRITE POLICY ON THE LEDGER. A supplier that could INSERT a grant
     * could grant itself the pack. Writes are service-role only, from
     * lib/sku-activation.ts on admin payment approval (*"when we approve the
     * payment"*) — the booking-fee hook (5%, cap 1,000, no floor) and the
     * vendor_papic_portfolio_pack hook (25). Idempotent per (order_id, source)
     * by a partial UNIQUE INDEX.
     */
    id: 'J49',
    claims: [
      { kind: 'table', table: 'vendor_papic_portfolio_credit_grants' },
      { kind: 'table', table: 'vendor_papic_captures' },
      {
        kind: 'fk',
        table: 'vendor_papic_portfolio_credit_grants',
        column: 'vendor_profile_id',
        references: 'vendor_profiles',
      },
      {
        kind: 'fk',
        table: 'vendor_papic_portfolio_credit_grants',
        column: 'event_id',
        references: 'events',
      },
      {
        kind: 'fk',
        table: 'vendor_papic_portfolio_credit_grants',
        column: 'order_id',
        references: 'orders',
      },
      { kind: 'column', table: 'vendor_papic_portfolio_credit_grants', column: 'credits' },
      { kind: 'column', table: 'vendor_papic_portfolio_credit_grants', column: 'source' },
      {
        kind: 'check',
        table: 'vendor_papic_portfolio_credit_grants',
        name: 'vendor_papic_portfolio_credit_grants_credits_positive',
        mentions: 'credits',
      },
      {
        kind: 'check',
        table: 'vendor_papic_portfolio_credit_grants',
        name: 'vendor_papic_portfolio_credit_grants_source_allowed',
        mentions: 'source',
      },
      // The ₱ price is NOT on the ledger — since 2026-11-04 a shop buys the couple's
      // Papic packs (platform_retail_catalog_v2 PAPIC_GUEST* rows, order key
      // vendor_papic_pack__<code>); the ₱500 vendor_papic_portfolio_pack is retired.
      { kind: 'no_column', table: 'vendor_papic_portfolio_credit_grants', column: 'price_php' },
      // The captures the plan's event limit counts (photos, not hidden).
      { kind: 'fk', table: 'vendor_papic_captures', column: 'event_id', references: 'events' },
      { kind: 'column', table: 'vendor_papic_captures', column: 'media_type' },
      { kind: 'column', table: 'vendor_papic_captures', column: 'hidden_at' },
      // G3 — the private portfolio album a supplier IMPORTS into (never the
      // couple's to see), the one thing that spends the credit ledger above. A
      // FOURTH table, not a fourth spend-source on vendor_papic_captures,
      // because an import is not a camera event (no media_type, no clip
      // duration) — it is a finished photo the supplier already had.
      { kind: 'table', table: 'vendor_papic_portfolio_photos' },
      {
        kind: 'fk',
        table: 'vendor_papic_portfolio_photos',
        column: 'vendor_profile_id',
        references: 'vendor_profiles',
      },
      { kind: 'fk', table: 'vendor_papic_portfolio_photos', column: 'event_id', references: 'events' },
      { kind: 'column', table: 'vendor_papic_portfolio_photos', column: 'credits_spent' },
      { kind: 'column', table: 'vendor_papic_portfolio_photos', column: 'nsfw_checked' },
      { kind: 'column', table: 'vendor_papic_portfolio_photos', column: 'hidden_at' },
      {
        kind: 'check',
        table: 'vendor_papic_portfolio_photos',
        name: 'vendor_papic_portfolio_photos_credits_positive',
        mentions: 'credits_spent',
      },
      // The 7-day guest notice (owner 2026-10-03; built 2026-10-28): an album photo reaches the supplier's PUBLIC page
      // only through this row — published by `publish_supplier_page_photo` after `public_from`, pulled by a guest's
      // Remove or by ANY hide of the album row (trigger `a_hidden_album_photo_leaves_the_page`).
      { kind: 'table', table: 'supplier_page_photo_notices' },
      { kind: 'fk', table: 'supplier_page_photo_notices', column: 'photo_id', references: 'vendor_papic_portfolio_photos' },
      { kind: 'unique', table: 'supplier_page_photo_notices', columns: ['photo_id'] },
      { kind: 'column', table: 'supplier_page_photo_notices', column: 'public_from' },
      {
        kind: 'check',
        table: 'supplier_page_photo_notices',
        name: 'supplier_page_photo_notices_seven_days',
        mentions: 'public_from',
      },
      {
        kind: 'check',
        table: 'supplier_page_photo_notices',
        name: 'supplier_page_photo_notices_own_folder',
        mentions: 'page_ref',
      },
      // THE SHOP WALLET (owner 2026-10-23, option A — one shop wallet). Packs
      // land HERE now, not in one event's grant ledger: one signed, append-only
      // ledger per SHOP (no event column on the money-in side), spent on the
      // portfolio past the free 50 and on an event once that event's own pot is
      // empty. Spends go only through shop_papic_wallet_spend (locks the shop,
      // refuses what the balance cannot cover, one row per spend_ref) — and, for
      // the portfolio, shop_portfolio_commit, which writes portfolio_r2_keys and
      // the 'portfolio_spend' row in ONE transaction under the same lock.
      { kind: 'table', table: 'shop_papic_wallet_entries' },
      { kind: 'column', table: 'vendor_profiles', column: 'portfolio_r2_keys' },
      {
        kind: 'fk',
        table: 'shop_papic_wallet_entries',
        column: 'vendor_profile_id',
        references: 'vendor_profiles',
      },
      { kind: 'fk', table: 'shop_papic_wallet_entries', column: 'order_id', references: 'orders' },
      { kind: 'fk', table: 'shop_papic_wallet_entries', column: 'event_id', references: 'events' },
      { kind: 'column', table: 'shop_papic_wallet_entries', column: 'delta' },
      { kind: 'column', table: 'shop_papic_wallet_entries', column: 'kind' },
      { kind: 'column', table: 'shop_papic_wallet_entries', column: 'spend_ref' },
      {
        kind: 'check',
        table: 'shop_papic_wallet_entries',
        name: 'shop_papic_wallet_entries_sign_matches_kind',
        mentions: 'delta',
      },
      {
        kind: 'check',
        table: 'shop_papic_wallet_entries',
        name: 'shop_papic_wallet_entries_kind_allowed',
        mentions: 'kind',
      },
      // The wallet holds credits, never a price — the ₱ is the catalogue's.
      { kind: 'no_column', table: 'shop_papic_wallet_entries', column: 'price_php' },
      // 🎁 SUPPLIER GIFTS (owner 2026-11-04) — a SECOND shop ledger, kept apart from the wallet on purpose: gift
      // stock can only ever reach a couple's event. Bought in quantity (shop_gift_purchases, one row per gift order —
      // orders has no quantity), put on a quote (vendor_proposal_shop_gifts), and given into the event's SHARED
      // Papic pool only by shop_gift_deliver_for_booking when that couple's first payment clears.
      { kind: 'table', table: 'shop_gift_purchases' },
      { kind: 'fk', table: 'shop_gift_purchases', column: 'order_id', references: 'orders' },
      { kind: 'fk', table: 'shop_gift_purchases', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'shop_gift_purchases', column: 'quantity' },
      { kind: 'column', table: 'shop_gift_purchases', column: 'credits_each' },
      { kind: 'table', table: 'shop_gift_stock_entries' },
      { kind: 'fk', table: 'shop_gift_stock_entries', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'shop_gift_stock_entries', column: 'order_id', references: 'orders' },
      { kind: 'fk', table: 'shop_gift_stock_entries', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'shop_gift_stock_entries', column: 'proposal_id', references: 'vendor_proposals' },
      { kind: 'fk', table: 'shop_gift_stock_entries', column: 'pool_grant_id', references: 'papic_event_point_grants' },
      { kind: 'column', table: 'shop_gift_stock_entries', column: 'delta' },
      // 🎁 THE GIFT MOMENT'S CLAIM (owner 2026-11-14: "once the redeem is pressed they already claimed it … redeem
      // cannot duplicate"): one row per claimed gift, UNIQUE (source, ref_id) — a supplier gift keyed to the accepted
      // quote whose 'given' stock rows reached the event, a badge reward to its shop_badge_rewards row. Grants nothing
      // (the gift already landed); written only by gift_moment_claim.
      { kind: 'table', table: 'gift_moment_claims' },
      { kind: 'fk', table: 'gift_moment_claims', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'gift_moment_claims', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'check', table: 'gift_moment_claims', name: 'gift_moment_claims_source_allowed', mentions: 'source' },
      {
        kind: 'check',
        table: 'shop_gift_stock_entries',
        name: 'shop_gift_stock_entries_sign_matches_kind',
        mentions: 'delta',
      },
      // Stock is credits, never a price.
      { kind: 'no_column', table: 'shop_gift_stock_entries', column: 'price_php' },
      // 💎 Slice 2 (2026-11-05): Event Plus / Event Pro gifts are units in the same ledger; a given one names the
      // product the EVENT received (a second Plus becomes Pro) — read by event_comp_active_skus / event_has_comp_for_sku.
      { kind: 'column', table: 'shop_gift_stock_entries', column: 'unlocks_sku' },
      // 🔢📦 G1 (owner 2026-11-14): Papic stock is COUNTED IN PACKS — a Papic row names its pack and how many
      // (pack_code, packs; delta stays the credits), read per pack by shop_gift_pack_stock_status and given per pack by
      // shop_gift_deliver_for_booking. A BUY 10, GET 1 FREE bundle is a catalogue row saying which pack and how many
      // (bundle_of_service_code, bundle_quantity); its purchase records the count (packs_each) and its own code.
      { kind: 'column', table: 'shop_gift_stock_entries', column: 'pack_code' },
      { kind: 'column', table: 'shop_gift_stock_entries', column: 'packs' },
      {
        kind: 'check',
        table: 'shop_gift_stock_entries',
        name: 'shop_gift_stock_entries_packs_shape',
        mentions: 'packs',
      },
      { kind: 'column', table: 'shop_gift_purchases', column: 'packs_each' },
      { kind: 'column', table: 'shop_gift_purchases', column: 'bundle_code' },
      // 🛒 THE GIFT STORE (prototype v16, 2026-11-17): one order may carry many gifts — singles and 10 + 1 bundles —
      // paid once. Each item is a shop_gift_order_lines row (its catalogue price snapshotted; the line total is worked
      // out by the database); shop_gift_grant_order_lines lands each line ONCE as a bought stock row keyed
      // (order_id, kind, purchase_line_no) — the old single-gift path is line 0 — and shop_gift_reverse_order_lines
      // takes each back once. No order passes platform_settings.max_payment_php (owner: "We do not allow transactions
      // above 100,000.").
      { kind: 'table', table: 'shop_gift_order_lines' },
      { kind: 'fk', table: 'shop_gift_order_lines', column: 'order_id', references: 'orders' },
      { kind: 'fk', table: 'shop_gift_order_lines', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'shop_gift_order_lines', column: 'unit_price_php' },
      { kind: 'column', table: 'shop_gift_order_lines', column: 'line_total_php' },
      { kind: 'unique', table: 'shop_gift_order_lines', columns: ['order_id', 'line_no'] },
      {
        kind: 'check',
        table: 'shop_gift_order_lines',
        name: 'shop_gift_order_lines_bundle_matches_basis',
        mentions: 'bundle_code',
      },
      { kind: 'column', table: 'shop_gift_stock_entries', column: 'purchase_line_no' },
      { kind: 'column', table: 'platform_settings', column: 'max_payment_php' },
      { kind: 'column', table: 'platform_retail_catalog_v2', column: 'bundle_of_service_code' },
      { kind: 'column', table: 'platform_retail_catalog_v2', column: 'bundle_quantity' },
      // 🎁 GIFT FOR SERVICES (owner 2026-11-15): the gifts a supplier PICKS for the couple's event when they agree to
      // a booking — one row per Papic pack or plan, its list price frozen at the yes; every booking carries at least one
      // (20 Nov). NEVER on the booking-fee bill (16 Nov): a line is from stock (held, given at the couple's first
      // payment) or covered by ONE sent gift-store order line (gift_order_line_id, 21 Nov) — approved, it becomes a stock
      // hold; refused or refunded, it is cleared (cleared_at), never deleted. Written only by booking_gift_pick and the
      // order-line followers.
      { kind: 'table', table: 'booking_gift_lines' },
      { kind: 'fk', table: 'booking_gift_lines', column: 'event_vendor_id', references: 'event_vendors' },
      { kind: 'fk', table: 'booking_gift_lines', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'booking_gift_lines', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'booking_gift_lines', column: 'gift_order_line_id', references: 'shop_gift_order_lines' },
      { kind: 'column', table: 'booking_gift_lines', column: 'from_stock' },
      { kind: 'column', table: 'booking_gift_lines', column: 'price_centavos' },
      { kind: 'column', table: 'booking_gift_lines', column: 'cleared_at' },
      { kind: 'no_column', table: 'booking_gift_lines', column: 'charge_id' },
      {
        kind: 'check',
        table: 'booking_gift_lines',
        name: 'booking_gift_lines_stock_or_sent',
        mentions: 'gift_order_line_id',
      },
      { kind: 'table', table: 'vendor_proposal_shop_gifts' },
      { kind: 'fk', table: 'vendor_proposal_shop_gifts', column: 'proposal_id', references: 'vendor_proposals' },
      { kind: 'fk', table: 'vendor_proposal_shop_gifts', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'vendor_proposal_shop_gifts', column: 'credits' },
      // 🏅 BADGE REWARDS (owner 2026-11-05) — what each badge GAVE the shop, once per (shop, reward_key). Papic /
      // Event Plus / Event Pro land in the SAME gift stock as a 'badge_reward' row (badge_reward_id, UNIQUE); a quote
      // line paid from it is marked from_badge_reward and sits outside the 40% limit; a free booking fee is used by
      // booking_fee_open_lock_charge, which names it on the charge (booking_fee_charges.badge_reward_id, UNIQUE).
      { kind: 'table', table: 'shop_badge_rewards' },
      { kind: 'fk', table: 'shop_badge_rewards', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'shop_badge_rewards', column: 'used_on_charge_id', references: 'booking_fee_charges' },
      { kind: 'column', table: 'shop_badge_rewards', column: 'reward_key' },
      { kind: 'check', table: 'shop_badge_rewards', name: 'shop_badge_rewards_waiver_is_one', mentions: 'units' },
      // A reward is a count, never a price — the ₱ is the catalogue's.
      { kind: 'no_column', table: 'shop_badge_rewards', column: 'price_php' },
      { kind: 'fk', table: 'shop_gift_stock_entries', column: 'badge_reward_id', references: 'shop_badge_rewards' },
      { kind: 'fk', table: 'booking_fee_charges', column: 'badge_reward_id', references: 'shop_badge_rewards' },
      { kind: 'column', table: 'vendor_proposal_shop_gifts', column: 'from_badge_reward' },
      // ⏱ Badge upgrades (owner 2026-11-06): four weeks of an add-on for the shop itself, ready until Start —
      // shop_badge_upgrade_start extends the add-on's own vendor_profiles expiry. Never stock, never a price.
      { kind: 'table', table: 'shop_badge_upgrades' },
      { kind: 'fk', table: 'shop_badge_upgrades', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'shop_badge_upgrades', column: 'reward_key' },
      { kind: 'check', table: 'shop_badge_upgrades', name: 'shop_badge_upgrades_started_together', mentions: 'ends_at' },
      { kind: 'no_column', table: 'shop_badge_upgrades', column: 'price_php' },
      // 🎁 SETNAYAN GIFTS TO A SHOP (owner 2026-11-14) — gift stock (lands through shop_badge_reward_grant, key
      // 'setnayan_gift:<gift_id>', outside the 40% limit) or one 28-day block of the shop's own plan, which pauses the
      // plan it was on and hands it back (sweep_vendor_tier_expiry · setnayan_plan_gift_return). Claimed once:
      // claimed_at is set only while NULL. A count and a plan, never a price.
      { kind: 'table', table: 'setnayan_shop_gifts' },
      { kind: 'fk', table: 'setnayan_shop_gifts', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'setnayan_shop_gifts', column: 'claimed_at' },
      { kind: 'column', table: 'setnayan_shop_gifts', column: 'return_tier' },
      { kind: 'check', table: 'setnayan_shop_gifts', name: 'setnayan_shop_gifts_claim_whole', mentions: 'claim_choice' },
      { kind: 'no_column', table: 'setnayan_shop_gifts', column: 'price_php' },
    ],
    chain: 18,
    pair: ['TYPE-PAPIC', 'TYPE-VENDORS'],
    title: 'Papic ↔ Vendor (the supplier’s own credits, tier, captures and portfolio album)',
    joint: 'vendor_papic_portfolio_credit_grants',
    cardinality:
      'Many grant rows per (vendor, event) — one per approved booking-fee order, one per approved pack, any number of admin/comp rows · exactly one tier row per (vendor, event) · many captures · many portfolio-album imports',
    implementedBy:
      'vendor_papic_portfolio_credit_grants.(vendor_profile_id, event_id) → vendor_profiles + events, order_id → orders for the purchase; allowance = MAX(tier gift, SUM(grants.credits)) − points(vendor_papic_captures) − credits(vendor_papic_portfolio_photos), computed only by allowancePointsFor / captureAllowance in lib/vendor-papic-tier.ts plus the portfolio-spend fold in fetchVendorPapicPortfolioCredits (lib/vendor-papic-grants.ts)',
    writtenBy:
      'lib/sku-activation.ts on admin payment approval — grantVendorPapicCreditsForBookingFee inside the vendor_booking_fee__ hook (floor(fee × 5%), cap 1,000, no floor; only a status=paid charge earns) and grantVendorPapicPortfolioPack for vendor_papic_portfolio_pack (25→100 since 2026-09-06; since 2026-10-23 into shop_papic_wallet_entries, the SHOP wallet, not an event); since 2026-11-04 grantShopPapicPack for vendor_papic_pack__<PAPIC_GUEST code> (the couple’s packs, credits from papic_pass_tiers) — the ₱500 pack is retired — SHIPPED 2026-09-05; since 2026-11-04 grantShopGiftPurchase for vendor_gift__<PAPIC_GUEST code> (quantity × credits from shop_gift_purchases into shop_gift_stock_entries, reversed by reverseShopGiftPurchase) and since 2026-11-17 grantShopGiftCart for vendor_gift__GIFT_CART (the gift store: every shop_gift_order_lines row landed once by shop_gift_grant_order_lines, reversed by reverseShopGiftCart through shop_gift_reverse_order_lines), the quote lines by writeQuoteShopGifts inside sendCustomProposalCore (re-judged on send), and the gift into the event pool by shop_gift_deliver_for_booking from runDepositAcknowledgedEffects; since 2026-11-05 badge rewards by shop_badge_reward_grant (grantOwedBadgeRewards in lib/badge-rewards.server.ts — run by the request door GET /api/vendor/badges?view=facts, fetched after Today, Shop and Performance draw (never inside a page render, since 2026-11-08), by the admin’s manual award, and since 2026-11-15 from after() where a count moves (booking delivered/complete, review posted, partnership accepted, gift given) plus the daily badge-reward-sweep backstop, all through lib/badge-earned.server.ts, which tells the shop once per new grant (badge_earned); the one reward table is lib/badge-rewards.ts — since 2026-11-15 ONE tier ladder, four Papic packs (read from the catalogue) · Event Plus · Event Pro · Event Ultra (the real plan: an earned-only event_ultra gift, delivered like Event Pro, migration 20271348181787); a claim is a gift_moment_claims row, never stock) into shop_badge_rewards plus a badge_reward stock row, and since 2026-11-06 the badge’s 4-week personal upgrade by shop_badge_upgrade_grant in the same sweep (grantOwedBadgeUpgrades, lib/badge-upgrades.server.ts) into shop_badge_upgrades, started by the supplier through shop_badge_upgrade_start (startBadgeUpgrade, Shop › Promote › Your upgrades), and a free booking fee is spent by booking_fee_open_lock_charge on the shop’s next fee-bearing booking; the tier row by admin comp; captures by /api/vendor/papic-capture; portfolio imports by /api/vendor/papic-portfolio-import (G3, SHIPPED 2026-09-06) — the vendor’s OWN RLS client mints the row (booked-event insert policy), the credit check happens in the route, and the background NSFW screen runs on the service-role admin client so a session can never rewrite its own screen result',
    guardedBy:
      'ledger: SELECT for the owning vendor (current_vendor_profile_ids) or admin, NO write policy, anon revoked, authenticated holds SELECT only; partial UNIQUE (order_id, source) WHERE order_id IS NOT NULL; the couple has no read on it at all — a supplier’s credits are not the host’s to see. Portfolio album: SELECT + INSERT for the owning vendor on a BOOKED event (current_vendor_booked_event_ids), no UPDATE/DELETE for authenticated, anon revoked — pinned by tests/db/vendor-papic-portfolio-is-not-the-host-gallery.db.test.ts',
    traps:
      'The partial UNIQUE on (order_id, source) is an INDEX, not a constraint, so it is invisible to pg_constraint and cannot be claimed above — verify with \\d vendor_papic_portfolio_credit_grants. fetchVendorPapicCreditsGranted returns NULL on a failed read and allowancePointsFor treats null as "unproven" (falls back to the tier gift): a reader that coalesces null to 0 is wrong in the same way, but a reader that shows null as "0 credits" tells a supplier who earned 1,000 that they hold nothing. The 50-point Lite gift is a 2026-07-22 lock the 2026-09-05 "no floor" ruling did not mention — allowancePointsFor keeps it as a MAX and the PR body asks the owner; do not treat the tier number as the credit balance. The video-at-800 threshold (2026-08-26) was re-priced, not moved, by the 2026-09-06 pack repricing (₱5/credit again) and stays UNCHANGED. ⚠ vendor_papic_portfolio_photos is a THIRD spend surface on the SAME meter as vendor_papic_captures — a reader that computes "left" from only one of the two under-reports what a supplier can still spend after using the other door.',
  },
  {
    /**
     * The person graph's own edge: a relation between two PEOPLE, not between
     * two guests and not between two accounts. It survives the event that
     * created it — `created_by_event_id` records provenance, it does not scope
     * the bond. That is the difference between a family tree and a guest list.
     */
    id: 'J21',
    claims: [
      { kind: 'table', table: 'person_connections' },
      { kind: 'fk', table: 'person_connections', column: 'from_person_id', references: 'people' },
      { kind: 'fk', table: 'person_connections', column: 'to_person_id', references: 'people' },
      { kind: 'column', table: 'person_connections', column: 'relation' },
    ],
    chain: 1,
    pair: ['TYPE-PERSON', 'TYPE-PERSON'],
    title: 'Person ↔ Person',
    joint: 'person_connections',
    cardinality: 'Many-to-many, directed — `relation` names the direction (parent-of, not sibling-of)',
    implementedBy: 'person_connections — from_person_id → to_person_id with a named relation',
    writtenBy: 'generate_event_connections · the people surface',
    guardedBy: 'person-connection forgery test (tests/db/person-connections-forgery.db.test.ts)',
    traps:
      'created_by_event_id is PROVENANCE, not scope. Filtering the graph by it turns a durable family tree back into a per-event guest list.',
  },
  {
    /**
     * Stewardship: an ACCOUNT looks after a BRANCH of the person graph. The
     * steward is a user; the thing stewarded is a person. Both ends differ from
     * ownership, and neither end is a guest.
     */
    id: 'J22',
    claims: [
      { kind: 'table', table: 'person_stewardships' },
      { kind: 'fk', table: 'person_stewardships', column: 'steward_user_id', references: 'users' },
      { kind: 'fk', table: 'person_stewardships', column: 'branch_person_id', references: 'people' },
      { kind: 'column', table: 'person_stewardships', column: 'kind' },
    ],
    chain: 2,
    pair: ['TYPE-USERS', 'TYPE-PERSON'],
    title: 'User ↔ Person (stewardship)',
    joint: 'person_stewardships',
    cardinality: 'Many-to-many — a user may steward several branches; a branch may have several stewards',
    implementedBy: 'person_stewardships — steward_user_id looks after branch_person_id',
    writtenBy: 'the people surface',
    guardedBy: 'RLS on person_stewardships',
    traps:
      'Stewarding a branch is NOT owning the people in it. A steward may curate; the claim bond (people.claimed_by_user_id) is what makes a person someone.',
  },
  {
    /**
     * Guardian-held dependents — an account holds a record for someone who has
     * no account of their own (a child, an elder).
     *
     * ⚠ THE TRAP IS THE CASCADE, NOT A MISSING KEY.
     * `owner_user_id` DOES have a foreign key — to `auth.users(id)`, with
     * **ON DELETE CASCADE**. Deleting the guardian's account therefore DELETES
     * every dependent record they hold. For a guardian-held record about a
     * child or an elder that is a destructive default, and it is invisible from
     * the `public` schema: a constraint scan filtered to `table_schema='public'`
     * returns nothing for this table and reads as "no integrity at all".
     *
     * That is exactly the mistake this joint's first draft made — it asserted
     * `no_fk` and the claim guard rejected it against the replayed schema. The
     * annotation now records the real shape, and the `column` claims below fail
     * if either column is renamed away.
     */
    id: 'J23',
    claims: [
      { kind: 'table', table: 'dependents' },
      { kind: 'column', table: 'dependents', column: 'dependent_id' },
      { kind: 'column', table: 'dependents', column: 'relationship' },
      { kind: 'column', table: 'dependents', column: 'owner_user_id' },
    ],
    chain: 2,
    pair: ['TYPE-USERS', 'TYPE-PERSON'],
    title: 'User → Dependent (guardian-held)',
    joint: 'dependents',
    cardinality: 'One-to-many — a guardian holds several dependents; a dependent has one owner',
    implementedBy: 'dependents — owner_user_id holds the record, relationship names the tie',
    writtenBy: 'the dependents surface',
    guardedBy: 'RLS, plus an FK to auth.users — see the trap for what that FK does on delete',
    traps:
      'owner_user_id → auth.users ON DELETE CASCADE: deleting the guardian DELETES the dependent records. A constraint scan scoped to schema `public` shows none of this and reads as "no integrity at all".',
  },
  {
    /** A package is a TREE: items hang off the package, options off an item, and
     *  an item can hang off an option (`parent_option_id`). That recursion is
     *  the "pick a lunch, then pick its drink" shape. */
    id: 'J24',
    claims: [
      { kind: 'table', table: 'vendor_package_items' },
      { kind: 'fk', table: 'vendor_package_items', column: 'package_id', references: 'vendor_packages' },
      { kind: 'table', table: 'vendor_package_item_options' },
      { kind: 'fk', table: 'vendor_package_item_options', column: 'item_id', references: 'vendor_package_items' },
      { kind: 'fk', table: 'vendor_package_items', column: 'parent_option_id', references: 'vendor_package_item_options' },
    ],
    chain: 1,
    pair: ['TYPE-PACKAGE', 'TYPE-PACKAGE'],
    title: 'Package → items → options',
    joint: 'vendor_package_items',
    cardinality: 'Tree — a package has items, an item has options, an option can carry further items',
    implementedBy: 'vendor_package_items.package_id + .parent_option_id · vendor_package_item_options.item_id',
    writtenBy: 'the vendor package builder',
    guardedBy: 'package-option-branching.db.test.ts',
    traps: 'Flattening this to a list loses the branch. An item reached via parent_option_id is CONDITIONAL on that option being chosen.',
  },
  {
    /** The ONLY path from a package to a proposal, and it is optional. */
    id: 'J25',
    claims: [
      { kind: 'table', table: 'vendor_proposal_templates' },
      { kind: 'fk', table: 'vendor_proposal_templates', column: 'default_package_id', references: 'vendor_packages' },
      { kind: 'fk', table: 'vendor_proposals', column: 'template_id', references: 'vendor_proposal_templates' },
    ],
    chain: 2,
    pair: ['TYPE-PACKAGE', 'TYPE-PROPOSAL'],
    title: 'Package → Proposal (via template)',
    joint: 'vendor_proposal_templates',
    cardinality: 'Optional many-to-one — template_id is NULLABLE, so a proposal may have no package at all',
    implementedBy: 'vendor_proposals.template_id → vendor_proposal_templates.default_package_id → vendor_packages',
    writtenBy: 'the proposal maker',
    guardedBy: 'nothing enforces that a proposal HAS a package — by design',
    traps: 'A freehand proposal is first-class. Code that assumes every proposal has a package behind it is wrong for the nullable case.',
  },
  {
    /** A proposal keeps changing after it is sent. */
    id: 'J26',
    claims: [
      { kind: 'table', table: 'proposal_amendments' },
      { kind: 'fk', table: 'proposal_amendments', column: 'base_proposal_id', references: 'vendor_proposals' },
      { kind: 'table', table: 'proposal_amendment_items' },
      { kind: 'fk', table: 'proposal_amendment_items', column: 'amendment_id', references: 'proposal_amendments' },
    ],
    chain: 2,
    pair: ['TYPE-PROPOSAL', 'TYPE-PROPOSAL'],
    title: 'Proposal → Amendment',
    joint: 'proposal_amendments',
    cardinality: 'One-to-many — a proposal accrues amendments, each with its own line items',
    implementedBy: 'proposal_amendments.base_proposal_id + proposal_amendment_items.amendment_id',
    writtenBy: 'the proposal maker',
    guardedBy: 'RLS on both tables',
    traps: 'The BASE proposal row is not the agreement — the agreement is the base plus every amendment. Reading the base alone understates it.',
  },
  {
    /**
     * 🚨 THE BREAK IN THE DEAL CHAIN.
     *
     * A contract binds to the BOOKING and the MONEY and carries no reference to
     * the proposal it came from. The `no_column` claim below asserts that
     * absence, so this annotation fails the day a link is added — which the
     * owner has decided it should be (2026-08-01).
     */
    id: 'J27',
    claims: [
      { kind: 'table', table: 'vendor_contracts' },
      { kind: 'fk', table: 'vendor_contracts', column: 'event_vendor_id', references: 'event_vendors' },
      { kind: 'fk', table: 'vendor_contracts', column: 'order_id', references: 'orders' },
      { kind: 'no_column', table: 'vendor_contracts', column: 'proposal_id' },
    ],
    chain: 3,
    pair: ['TYPE-PROPOSAL', 'TYPE-CONTRACT'],
    title: 'Proposal → Contract (MISSING)',
    joint: 'vendor_contracts',
    cardinality: 'NOT IMPLEMENTED — there is no column joining these two',
    implementedBy: 'nothing. The contract reaches the booking (event_vendor_id) and the order (order_id) only.',
    writtenBy: 'the contract upload / e-sign flow',
    guardedBy: 'nothing — the bond does not exist to guard',
    traps: 'Proposals are AMENDABLE after sending, so "what did they agree to?" is unanswerable from a signed contract. The order amount is the only trace and cannot tell an original package from an amended one that totals the same.',
  },
  {
    /** Reviews fold under Vendor rather than standing alone (owner, 2026-08-01). */
    id: 'J28',
    claims: [
      { kind: 'table', table: 'vendor_reviews' },
      { kind: 'fk', table: 'vendor_reviews', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'vendor_reviews', column: 'event_id', references: 'events' },
    ],
    chain: 2,
    pair: ['TYPE-VENDORS', 'TYPE-EVENTS'],
    title: 'Vendor ↔ Event (review)',
    joint: 'vendor_reviews',
    cardinality: 'One review per (vendor, event) — the event is what earns the right to review',
    implementedBy: 'vendor_reviews — scoped to the event the couple actually booked',
    writtenBy: 'the couple, post-event',
    guardedBy: 'RLS + vendor-verified-stamp-integrity.db.test.ts',
    traps: 'override_admin_id exists — an admin can override a review. Any rating average that ignores it reports something the vendor page does not show.',
  },
  {
    /**
     * ⭐ GUEST REVIEWS (owner, 6 Nov 2026) — what a guest who was THERE saw. A separate store from J28 on purpose: the
     * shop's overall is the hosts' (couple + co-hosts) only, and a guest review must never move it.
     */
    id: 'J61',
    claims: [
      { kind: 'table', table: 'vendor_guest_reviews' },
      { kind: 'fk', table: 'vendor_guest_reviews', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'vendor_guest_reviews', column: 'service_id', references: 'vendor_services' },
      { kind: 'fk', table: 'vendor_guest_reviews', column: 'capture_id', references: 'papic_guest_captures' },
      { kind: 'unique', table: 'vendor_guest_reviews', columns: ['vendor_profile_id', 'event_id', 'guest_id'] },
      { kind: 'column', table: 'vendor_guest_reviews', column: 'hidden_at' },
      // The host review now names its card too ("For <card>"), the same way.
      { kind: 'fk', table: 'vendor_reviews', column: 'service_id', references: 'vendor_services' },
    ],
    chain: 2,
    pair: ['TYPE-VENDORS', 'TYPE-GUESTS'],
    title: 'Vendor ↔ Guest (guest review)',
    joint: 'vendor_guest_reviews',
    cardinality: 'One review per (vendor, event, guest) — a door check-in or a received scanner claim earns it',
    implementedBy:
      'vendor_guest_reviews (event_id + guest_id → guests CASCADE · service_id → vendor_services SET NULL · capture_id → papic_guest_captures SET NULL) + vendor_guest_review_stats (the guests’ own line). Read on the service role by lib/guest-reviews.ts for /v/[slug], Shop › Page › Reviews and Admin › Reviews',
    writtenBy:
      'ONLY vendor_guest_review_submit (SECURITY DEFINER, service role) via submitGuestReview — the QR door (/v/[slug]/guest-review) and, next, the scanner pop-up (#7291). The shop’s one reply: vendor_guest_review_reply. Hide/show: Admin › Reviews',
    guardedBy:
      'No INSERT/UPDATE grant to any browser role; the writer re-checks guest_checkins (or supplier_scan_claims state = received), the booking, the card and the shot · tests/db/host-and-guest-reviews.db.test.ts',
    traps:
      'vendor_trusted_review_stats reads vendor_reviews ONLY — keep it that way: blending guests in would let a shop with a QR at the door outrank one without, for reasons unrelated to how it plans. A hidden guest review leaves the page and the stats view but stays in the table.',
  },
  {
    /**
     * 🚨 THE POOL SWITCH. `is_active` is what an operator flips to close a pool,
     * and until 2026-08-01 `acquire_schedule_pools()` filtered on it in the
     * VALIDATION loop but not in the INSERT — so a closed pool skipped every
     * gate and still took bookings. Fixed in migration 20271028166046.
     *
     * ⚠ `daily_booking_capacity` is checked ONLY inside that function. No
     * constraint and no exclusion index enforces it, so any write that does not
     * route through the function is unbounded.
     */
    id: 'J29',
    claims: [
      { kind: 'table', table: 'vendor_schedule_pools' },
      { kind: 'column', table: 'vendor_schedule_pools', column: 'is_active' },
      { kind: 'column', table: 'vendor_schedule_pools', column: 'daily_booking_capacity' },
      { kind: 'fk', table: 'vendor_calendar_day_states', column: 'pool_id', references: 'vendor_schedule_pools' },
      { kind: 'fk', table: 'vendor_calendar_blocks', column: 'pool_id', references: 'vendor_schedule_pools' },
      { kind: 'table', table: 'vendor_schedule_pool_categories' },
      { kind: 'table', table: 'vendor_schedule_calendar_services' },
      // 2026-10-14: "Not available" repeats + hours, and an outside booking's time (migration 20271269411264).
      { kind: 'column', table: 'vendor_calendar_blocks', column: 'repeat_rule' },
      { kind: 'column', table: 'vendor_calendar_blocks', column: 'repeat_until' },
      { kind: 'column', table: 'vendor_calendar_blocks', column: 'day_part' },
      { kind: 'column', table: 'vendor_calendar_blocks', column: 'client_time' },
      // 2026-10-14 🏛 halls: a pool may be a venue's hall; a card may use several (lifts the 06-20 one-schedule lock).
      { kind: 'column', table: 'vendor_schedule_pools', column: 'is_hall' },
      { kind: 'table', table: 'vendor_service_halls' },
      { kind: 'fk', table: 'vendor_service_halls', column: 'pool_id', references: 'vendor_schedule_pools' },
    ],
    chain: 1,
    pair: ['TYPE-AVAILABILITY', 'TYPE-VENDORS'],
    title: 'Pool → gates (blocks · day states)',
    joint: 'vendor_schedule_pools',
    cardinality: 'One-to-many — a pool accrues blocks and day states that close its dates',
    implementedBy: 'vendor_calendar_blocks.pool_id + vendor_calendar_day_states.pool_id',
    writtenBy: 'the vendor calendar surface · acquire_schedule_pools()',
    guardedBy: 'pool-bypass-and-oauth-block.db.test.ts (the is_active half)',
    traps: 'blocks.pool_id is ON DELETE SET NULL and NULL means ORG-WIDE — deleting a pool converts its scoped blocks into blocks that close the date for ALL of the vendor\u2019s pools. day_states cascades instead. The two differ. A REPEATING block\u2019s stored range is only its first day — read it through calendar_block_on_day / lib/not-available.ts, never by the range; only day_part=all_day closes a date. A card with vendor_service_halls rows is on EXACTLY those halls, never also its category pool.',
  },
  {
    /**
     * 🚨 THE DATE IS COPIED, NOT DERIVED. `booked_date` duplicates
     * `events.event_date` with no FK, no trigger and no generated column keeping
     * them in step. The project's own fixture instructions are the proof: moving
     * the test event's date needs TWO updates, one per table.
     */
    id: 'J30',
    claims: [
      { kind: 'table', table: 'vendor_schedule_pool_bookings' },
      { kind: 'column', table: 'vendor_schedule_pool_bookings', column: 'booked_date' },
      { kind: 'fk', table: 'vendor_schedule_pool_bookings', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'vendor_schedule_pool_bookings', column: 'event_vendor_id', references: 'event_vendors' },
    ],
    chain: 2,
    pair: ['TYPE-AVAILABILITY', 'TYPE-EVENTS'],
    title: 'Booking ↔ Event (the held date)',
    joint: 'vendor_schedule_pool_bookings',
    cardinality: 'One booking per (pool, event_vendor) while released_at IS NULL',
    implementedBy: 'vendor_schedule_pool_bookings — the row that holds the day',
    writtenBy: 'acquire_schedule_pools() · release_schedule_pools()',
    guardedBy: 'the partial unique index on (pool_id, event_vendor_id) WHERE released_at IS NULL',
    traps: 'booked_date drifts from events.event_date whenever a couple reschedules by any path that does not release+acquire. ALSO: event_vendor_id references event_vendors(VENDOR_ID) \u2014 the column name and the target PK name differ, so joining on matching names is wrong.',
  },
  {
    /**
     * GEOGRAPHY's only enforced edge — the one FK in the whole database that
     * points at `regions`. Asserted precisely because it is the exception: if a
     * second one ever lands, that is good news worth noticing.
     */
    id: 'J31',
    claims: [
      { kind: 'table', table: 'regions' },
      { kind: 'column', table: 'regions', column: 'burn_band' },
      { kind: 'fk', table: 'wedding_destinations', column: 'region_code', references: 'regions' },
    ],
    chain: 1,
    pair: ['TYPE-GEOGRAPHY', 'TYPE-EVENTS'],
    title: 'Region → destinations (the only enforced region link)',
    joint: 'wedding_destinations',
    cardinality: 'Many-to-one — destinations sit in a region',
    implementedBy: 'wedding_destinations.region_code → regions.slug ON UPDATE CASCADE',
    writtenBy: 'the destinations seed',
    guardedBy: 'the FK itself — and it is the ONLY one',
    traps: 'Every other region reference in the schema is unenforced TEXT (events.region, vendor_profiles.hq_region, the market and pricing bands). Slugs are SHORT form (c-luzon, davao, car); long form (central_luzon, davao_region) matches nothing and is what mis-keyed the retired token_burn_bands.',
  },
  {
    /**
     * 🚨 THE BADGE IS NOT IN THE VERIFICATION TABLES. What the product reads is
     * `vendor_profiles.verification_state`; nothing syncs it from either
     * verification table, and the three carry three different status
     * vocabularies. Same shape as tiles-vs-categories, on the trust surface.
     *
     * ⚠ Deleting an account CASCADES BOTH TABLES AWAY — auth.users → users →
     * vendor_profiles → here, with no soft-delete column anywhere. The KYC
     * record does not survive the account, which collides with the retention
     * obligation.
     */
    id: 'J32',
    claims: [
      { kind: 'table', table: 'vendor_verification_applications' },
      { kind: 'table', table: 'vendor_verifications' },
      { kind: 'column', table: 'vendor_profiles', column: 'verification_state' },
    ],
    chain: 2,
    pair: ['TYPE-VENDORS', 'TYPE-VENDORS'],
    title: 'Vendor → verification (badge lives elsewhere)',
    joint: 'vendor_verification_applications',
    cardinality: 'Unbounded — NEITHER table is unique on vendor_profile_id, so "the vendor\u2019s application" is undefined',
    implementedBy: 'two generations of the same flow coexisting with no link between them',
    writtenBy: 'the vendor verification surface',
    guardedBy: 'nothing syncs verification_state — it is set by application code',
    traps: 'A .single() on vendor_profile_id will start throwing the moment a vendor submits twice. Neither table is the badge; vendor_profiles.verification_state is.',
  },
  {
    /**
     * Instagram folds under VENDOR (no node of its own: 3 tables, zero
     * connections, one never-completed handshake — mapping it would be mapping
     * speculation). Recorded because two of its shapes bite.
     */
    id: 'J33',
    claims: [
      { kind: 'table', table: 'vendor_ig_connections' },
      { kind: 'table', table: 'vendor_ig_media' },
      { kind: 'no_column', table: 'vendor_ig_media', column: 'vendor_ig_connection_id' },
      { kind: 'fk', table: 'vendor_ig_oauth_state', column: 'initiated_by', references: 'users' },
    ],
    chain: 3,
    pair: ['TYPE-VENDORS', 'TYPE-VENDORS'],
    title: 'Vendor → Instagram (media outlives the connection)',
    joint: 'vendor_ig_connections',
    cardinality: 'One connection per vendor — but NOT one vendor per Instagram account',
    implementedBy: 'vendor_ig_connections, with media hanging off the vendor rather than the connection',
    writtenBy: 'the Instagram connect flow',
    guardedBy: 'a unique index on vendor_profile_id only',
    traps: 'Revoking or deleting a connection unpublishes NOTHING \u2014 vendor_ig_media has no link to it (asserted above), so every synced post keeps rendering. And ig_user_id has no unique constraint, so two vendors can claim the same Instagram account.',
  },
  {
    /**
     * Branches, coverage and services fold under VENDOR — no node of their own.
     * Two of the three are empty and none carries a lifecycle VENDOR lacks.
     *
     * 🚨 'COVERAGE' HOLDS NO GEOGRAPHY. Despite the name it is
     * `canonical_service` + `event_types[]` + `faiths[]` — the matching
     * vocabulary, not a service area. The `no_column` claim below pins that,
     * because filing it next to branches under a "coverage area" heading is the
     * obvious and wrong reading, and the name invites it.
     *
     * ⚠ SILENT UNTYPING. `vendor_services.coverage_id` is NULLABLE with ON
     * DELETE SET NULL, and `vendor_services` has no canonical_service column —
     * so the coverage row IS the service's type. Delete a coverage and every
     * service under it survives as a TYPELESS row rather than raising.
     */
    id: 'J34',
    claims: [
      { kind: 'table', table: 'vendor_branches' },
      { kind: 'table', table: 'vendor_coverages' },
      { kind: 'table', table: 'vendor_services' },
      { kind: 'no_column', table: 'vendor_coverages', column: 'region_slug' },
      { kind: 'fk', table: 'vendor_branches', column: 'parent_vendor_profile_id', references: 'vendor_profiles' },
      // 🏬 PAPERS FIRST, ONE AT A TIME (owner 8 Dec 2026): a branch is a request until Setnayan accepts its OWN Business
      // Permit and BIR 2303 (`vendor_branch_papers`, written by the branch request action, read by the supplier's
      // upload place and /admin/verify). One open request per shop (`vendor_branches_one_request_at_a_time`).
      { kind: 'column', table: 'vendor_branches', column: 'review_state' },
      { kind: 'check', table: 'vendor_branches', name: 'vendor_branches_review_state_known', mentions: 'review_state' },
      { kind: 'table', table: 'vendor_branch_papers' },
      { kind: 'fk', table: 'vendor_branch_papers', column: 'branch_id', references: 'vendor_branches' },
      { kind: 'fk', table: 'vendor_branch_papers', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'vendor_coverages', column: 'vendor_profile_id', references: 'vendor_profiles' },
      // THE SEAL AND PLATE's private clean copy (owner 2026-11-04 "perfect applt that watermark"): one row per MARKED
      // public photo a shop published on its cards / portfolio, paired with its unmarked original in the PRIVATE
      // verification bucket so the shop can be re-marked when it gains or loses Verified. Owner/admin RLS, no anon.
      { kind: 'table', table: 'supplier_photo_originals' },
      { kind: 'fk', table: 'supplier_photo_originals', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'unique', table: 'supplier_photo_originals', columns: ['public_ref'] },
      { kind: 'column', table: 'supplier_photo_originals', column: 'frame' },
      { kind: 'check', table: 'supplier_photo_originals', name: 'supplier_photo_originals_refs_chk', mentions: 'original_ref' },
      { kind: 'check', table: 'supplier_photo_originals', name: 'supplier_photo_originals_mark_kind_chk', mentions: 'mark_kind' },
    ],
    chain: 2,
    pair: ['TYPE-VENDORS', 'TYPE-SERVICES'],
    title: 'Vendor → branches · coverage · services',
    joint: 'vendor_coverages',
    cardinality: 'One vendor, many branches and coverage rows; UNIQUE (vendor_profile_id, canonical_service) on coverage',
    implementedBy: 'vendor_branches + vendor_coverages, both hanging off vendor_profiles',
    writtenBy: 'the vendor profile + branches surfaces',
    guardedBy: 'RLS — there is no public read policy on either, so neither is visible to discovery',
    traps: 'vendor_coverages is WHAT a vendor serves, not WHERE. Geography lives on vendor_profiles (hq_region, radii) and vendor_branches (city, lat/lon, radius) \u2014 two parallel copies nothing reconciles. Also: branch_subscription_active defaults to TRUE, so any direct INSERT creates a fully active PAID branch for free.',
  },
  {
    /**
     * The seam between the roster and the room — and where the soft-delete
     * asymmetry lives.
     *
     * 🚨 `guests` is SOFT-deleted (`deleted_at`); `event_seat_assignments` has
     * NO such column (both verified). The FK is ON DELETE CASCADE, so it never
     * fires on a soft delete, and the only automatic seat-release trigger fires
     * on `rsvp_status = 'declined'` — not on removal. A removed guest therefore
     * leaves an assignment the editor's guest list cannot account for, while the
     * chair-uniqueness index keeps that chair permanently occupied.
     *
     * LATENT, NOT LIVE: 4 soft-deleted guests exist and none holds a seat.
     */
    id: 'J35',
    claims: [
      { kind: 'table', table: 'event_seat_assignments' },
      { kind: 'fk', table: 'event_seat_assignments', column: 'guest_id', references: 'guests' },
      { kind: 'fk', table: 'event_seat_assignments', column: 'table_id', references: 'event_tables' },
      { kind: 'no_column', table: 'event_seat_assignments', column: 'deleted_at' },
      { kind: 'column', table: 'guests', column: 'deleted_at' },
    ],
    chain: 2,
    pair: ['TYPE-SEATPLAN', 'TYPE-GUESTS'],
    title: 'Seat ↔ Guest (the soft-delete seam)',
    joint: 'event_seat_assignments',
    cardinality: 'One guest per chair — UNIQUE (event_id, table_id, seat_number)',
    implementedBy: 'event_seat_assignments — the row that puts a person in a chair',
    writtenBy: 'the seating editor · auto-arrange',
    guardedBy: 'the chair-uniqueness index; NOT by anything that reacts to a soft delete',
    traps: 'Removing a guest is a SOFT delete, so the CASCADE never fires and the chair stays occupied by someone the guest list no longer shows. Also: nothing requires the assignment\u2019s event_id to match its table\u2019s event_id — no composite FK, no CHECK — and the chair-uniqueness index is keyed on event_id, so a divergent one would defeat it.',
  },
  {
    /**
     * The room itself, and the publish gate that decides whether a guest sees
     * any of it. Enforcement lives in RPC bodies, never in a policy.
     */
    id: 'J36',
    claims: [
      { kind: 'table', table: 'event_floor_plan' },
      { kind: 'column', table: 'event_floor_plan', column: 'published_at' },
      { kind: 'table', table: 'event_walkthrough_zones' },
      { kind: 'column', table: 'event_walkthrough_zones', column: 'published_at' },
      { kind: 'fk', table: 'event_tables', column: 'walkthrough_zone_id', references: 'event_walkthrough_zones' },
      { kind: 'table', table: 'event_floor_booths' },
      { kind: 'table', table: 'event_floor_signs' },
      { kind: 'table', table: 'event_seating_constraints' },
      { kind: 'table', table: 'seating_editor_locks' },
      { kind: 'fk', table: 'seating_editor_locks', column: 'holder_user_id', references: 'users' },
    ],
    chain: 1,
    pair: ['TYPE-SEATPLAN', 'TYPE-EVENTS'],
    title: 'Seat Plan → the room (geometry · zones · locks)',
    joint: 'event_floor_plan',
    cardinality: 'One floor plan per event; many zones, booths, signs and tables within it',
    implementedBy: 'event_floor_plan + event_walkthrough_zones + event_floor_booths/signs',
    writtenBy: 'the seating editor (one file writes geometry AND placement)',
    guardedBy: 'published_at, checked ONLY inside public_seat_lookup / public_venue_scene',
    traps: 'TWO publish gates, not one, and neither is enforced by any RLS policy \u2014 a new reader that forgets the check fails OPEN. seating_editor_locks.holder_user_id references auth.users (CROSS-SCHEMA): a constraint scan filtered to schema public reports this table as having one FK and misses a CASCADE onto a user.',
  },
  {
    /**
     * Blocks nest, and one deletion reaches further than the prefix suggests.
     */
    id: 'J37',
    claims: [
      { kind: 'table', table: 'event_schedule_blocks' },
      { kind: 'fk', table: 'event_schedule_blocks', column: 'parent_block_id', references: 'event_schedule_blocks' },
      { kind: 'table', table: 'event_schedule_suggestions' },
      { kind: 'fk', table: 'event_schedule_suggestions', column: 'block_id', references: 'event_schedule_blocks' },
      { kind: 'fk', table: 'event_schedule_suggestions', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'vendor_block_scripts', column: 'block_id', references: 'event_schedule_blocks' },
      // 📖 A moment's parallel tasks (20271300072429) — one per person, supplier or crew; a supplier's task names the
      // booking (event_vendors), the same id responsible_vendor_ids carries.
      { kind: 'table', table: 'event_schedule_tasks' },
      { kind: 'fk', table: 'event_schedule_tasks', column: 'block_id', references: 'event_schedule_blocks' },
      { kind: 'fk', table: 'event_schedule_tasks', column: 'vendor_id', references: 'event_vendors' },
      // …or a guest group ("Bridesmaids") — the groups a moment's who can name.
      { kind: 'fk', table: 'event_schedule_tasks', column: 'group_id', references: 'guest_groups' },
      { kind: 'table', table: 'guest_groups' },
      { kind: 'column', table: 'event_schedule_blocks', column: 'call_lead_minutes' },
      // ✉ A guest's answer per invitation chapter (20271301452824) — guests.rsvp_status stays the overall answer.
      { kind: 'table', table: 'guest_chapter_replies' },
      { kind: 'fk', table: 'guest_chapter_replies', column: 'block_id', references: 'event_schedule_blocks' },
      { kind: 'fk', table: 'guest_chapter_replies', column: 'guest_id', references: 'guests' },
      { kind: 'column', table: 'event_schedule_blocks', column: 'on_invitation' },
      // 👥 A couple-added chapter's guest part and a host's "Required" (20271370448938, owner 2026-11-30): the chapter's own settings; the guest's answers stay in guest_chapter_replies.
      { kind: 'column', table: 'event_schedule_blocks', column: 'guest_part' },
      { kind: 'column', table: 'event_schedule_blocks', column: 'required' },
      // ✉ A guest taken OFF one invitation chapter (20271302948959, owner 2026-11-02 "Invited to") — the exception; no row =
      // invited. A row drops that guest's answer to it and the database refuses a later one.
      { kind: 'table', table: 'guest_chapter_not_invited' },
      { kind: 'fk', table: 'guest_chapter_not_invited', column: 'block_id', references: 'event_schedule_blocks' },
      { kind: 'fk', table: 'guest_chapter_not_invited', column: 'guest_id', references: 'guests' },
      // 🤝 The supplier's part (20271300619930): + My moment names its chapter; Seen / Confirm my times are one row per
      // supplier org per event; Auto-agree is the event's own setting.
      { kind: 'fk', table: 'event_schedule_suggestions', column: 'proposed_parent_block_id', references: 'event_schedule_blocks' },
      { kind: 'table', table: 'event_supplier_schedule_marks' },
      { kind: 'fk', table: 'event_supplier_schedule_marks', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'events', column: 'supplier_requests_auto_agree' },
      // 📇 A task's contact (20271303218631) — a name and phone for someone who is not a supplier (the bridal-car
      // driver). Its own table, read only by the host, the coordinator and that moment's crew.
      { kind: 'table', table: 'event_schedule_task_contacts' },
      { kind: 'fk', table: 'event_schedule_task_contacts', column: 'task_id', references: 'event_schedule_tasks' },
      { kind: 'fk', table: 'event_schedule_task_contacts', column: 'block_id', references: 'event_schedule_blocks' },
      // 📖 A NEW event waiting for its four default chapters (20271306532960, owner 2026-11-03) — one marker per event,
      // left by a trigger on every events INSERT, claimed once by the app seed (lib/schedule-seed.server.ts).
      { kind: 'table', table: 'event_default_chapters_pending' },
      { kind: 'fk', table: 'event_default_chapters_pending', column: 'event_id', references: 'events' },
      // 🏛 The venue booking that HOLDS a chapter's hours (20271307658341) — set only by apply_venue_hours; while set the
      // host's change to its start/end/ingress/egress is refused (they ask the venue).
      { kind: 'fk', table: 'event_schedule_blocks', column: 'hours_vendor_id', references: 'event_vendors' },
    ],
    chain: 2,
    pair: ['TYPE-RUNOFSHOW', 'TYPE-VENDORS'],
    title: 'Block → suggestions · scripts · tasks',
    joint: 'event_schedule_blocks',
    cardinality: 'A tree of blocks (top-level = a chapter, child = a moment); vendors attach suggestions and scripts to a block; a moment holds parallel tasks',
    implementedBy: 'parent_block_id for nesting; suggestions + vendor_block_scripts + event_schedule_tasks hang off a block; a supplier\u2019s Seen / Confirm my times / CHANGE LOCK (locked_at) in event_supplier_schedule_marks \u2014 while locked, the *_part_lock triggers refuse a host change to that supplier\u2019s moments and crew lines; guest_chapter_replies answers a chapter on the invitation; guest_chapter_not_invited takes one guest off one (default: every guest on every chapter)',
    writtenBy: 'the run-of-show editor · advance_schedule_block (SECURITY DEFINER) · a supplier\u2019s request, applied by the host\u2019s one accept path (lib/schedule-suggestion-decide.server.ts) or at once under events.supplier_requests_auto_agree · supplier_mark_schedule (seen \u00b7 confirm \u00b7 lock \u00b7 unlock) / withdraw_schedule_request (SECURITY DEFINER)',
    guardedBy: 'a DB-enforced single-live-block invariant; six RLS policies, ~one per role',
    traps: 'Deleting a block CASCADES INTO vendor_block_scripts \u2014 the emcee\u2019s written script for that moment is destroyed, and blocks have no soft-delete. Deleting a chapter (a top-level block) cascades through its moments into their event_schedule_tasks too (and each task\u2019s event_schedule_task_contacts row with it). event_floor_plan.cocktail_schedule_block_id merely SET NULLs, so the two behave differently. An audit scoped to the event_schedule_% prefix sees neither.',
  },
  {
    /**
     * 🔑 THE BOND THAT PROVES PANOOD AND LIVE STUDIO ARE ONE SYSTEM.
     * A COMPOSITE foreign key — unusual in this schema — pinning a roam zone to
     * a camera operator AND the event together, so a zone can never point at an
     * operator on a different event. It is also the family's only inbound bond,
     * and it crosses the two name prefixes. Asserted because if the rename is
     * ever finished, this claim is what tells whoever does it that the two
     * halves are joined.
     */
    id: 'J38',
    claims: [
      { kind: 'table', table: 'panood_camera_operators' },
      { kind: 'table', table: 'live_studio_roam_zones' },
      { kind: 'fk', table: 'live_studio_roam_zones', column: 'event_id', references: 'events' },
      { kind: 'column', table: 'panood_camera_operators', column: 'camera_index' },
      { kind: 'no_fk', table: 'panood_camera_operators', column: 'claimer_user_id' },
    ],
    chain: 1,
    pair: ['TYPE-LIVESTUDIO', 'TYPE-LIVESTUDIO'],
    title: 'Camera operator ↔ roam zone (across the rename)',
    joint: 'live_studio_roam_zones',
    cardinality: 'Composite — (camera_operator_id, event_id), so a zone cannot borrow an operator from another event',
    implementedBy: 'live_studio_roam_zones.(camera_operator_id, event_id) → panood_camera_operators.(id, event_id)',
    writtenBy: 'the roam zone editor',
    guardedBy: 'the composite FK itself — event scoping is enforced, not merely conventional',
    traps: 'The panood_/live_studio_ split is a RENAME, not a boundary. claimer_user_id is a data-subject key with NO FK and no erasure coverage \u2014 it is named in export-coverage-guardrail.test.ts as TODO(RA10173-backlog). Do NOT drop this table on a name grep; it is a canary in two security suites.',
  },
  {
    /**
     * The control plane, and the two things it routes by that nothing enforces.
     *
     * ⚠ CAMERA IDENTITY IS FREE TEXT. `program_source` / `preview_source` hold
     * `'cam' || camera_index` with no FK and no CHECK (verified), so nothing at
     * the database level keeps a routed source pointing at a camera that
     * exists. Latent, not live: every one of the 16 live moments was joined
     * against the operators and all resolve on their own event. It stays latent
     * only because both allocators ever APPEND — camera_index is never
     * renumbered and never hard-deleted.
     *
     * ⚠ THE CHANNEL POOL IS SETNAYAN-OWNED (owner-locked 2026-07-26, reversing
     * the couple-owns-the-channel model). `checked_out_event_id` SET NULLs on
     * event delete, which returns the channel to the pool rather than orphaning
     * it — the right behaviour for a shared resource.
     */
    id: 'J39',
    claims: [
      { kind: 'table', table: 'panood_control_state' },
      { kind: 'fk', table: 'panood_control_state', column: 'active_moment_id', references: 'panood_moments' },
      { kind: 'no_fk', table: 'panood_control_state', column: 'program_source' },
      { kind: 'table', table: 'live_studio_roam_channel_pool' },
      { kind: 'fk', table: 'live_studio_roam_channel_pool', column: 'checked_out_event_id', references: 'events' },
      { kind: 'table', table: 'panood_broadcasts' },
      { kind: 'table', table: 'panood_screens' },
      { kind: 'table', table: 'panood_moments' },
      { kind: 'table', table: 'live_studio_channel_grants' },
      { kind: 'table', table: 'live_studio_highlights' },
      { kind: 'table', table: 'live_studio_overlay_settings' },
      { kind: 'table', table: 'live_studio_roam_streams' },
      { kind: 'table', table: 'live_studio_channel_oauth_state' },
      // S8 (build-sessions/encoder/S8.md): single-use nonce for the desktop
      // encoder's hosted-channel stream-key handoff. Same shape and posture as
      // live_studio_channel_oauth_state above — added here rather than as a
      // new joint, since it is one more artifact of this same control-room →
      // channel-pool relationship, not a new subsystem.
      { kind: 'table', table: 'live_studio_encoder_claims' },
      { kind: 'fk', table: 'live_studio_encoder_claims', column: 'broadcast_id', references: 'panood_broadcasts' },
      // S5 (build-sessions/encoder/S5.md): single-use, 60s-TTL nonce that
      // authorizes ONE Tauri encoder_start call, closing the gap that
      // capabilities/default.json's remote.urls grant is origin-scoped, not
      // session-scoped. Same posture as live_studio_encoder_claims above —
      // added here, not as a new joint, for the same reason.
      { kind: 'table', table: 'live_studio_encoder_tokens' },
      { kind: 'fk', table: 'live_studio_encoder_tokens', column: 'broadcast_id', references: 'panood_broadcasts' },
      { kind: 'fk', table: 'live_studio_encoder_tokens', column: 'event_id', references: 'events' },
    ],
    chain: 2,
    pair: ['TYPE-LIVESTUDIO', 'TYPE-EVENTS'],
    title: 'Control room → cameras · moments · the channel pool',
    joint: 'panood_control_state',
    cardinality: 'One control state per event; one channel checked out of a shared Setnayan-owned pool',
    implementedBy: 'panood_control_state routes program/preview; the pool lends a channel per event',
    writtenBy: 'the control room (control-room.tsx) · the setup flow',
    guardedBy: 'RLS per event; the routed source is guarded by NOTHING',
    traps: 'panood_broadcasts has held ZERO rows for its entire existence while control_state shows the room driven live twice \u2014 the YouTube leg has never completed in prod. Its only writer sits behind three YouTube API calls that must all succeed. Downstream readers handle the empty table correctly and none mis-bills.',
  },
  {
    id: 'J40',
    claims: [
      { kind: 'table', table: 'samahan_stories' },
      { kind: 'fk', table: 'samahan_stories', column: 'community_id', references: 'communities' },
      {
        kind: 'unique',
        table: 'samahan_stories',
        columns: ['community_id', 'user_id', 'hour_bucket'],
      },
      { kind: 'column', table: 'samahan_stories', column: 'expires_at' },
      { kind: 'column', table: 'samahan_stories', column: 'screened_at' },
    ],
    chain: 12,
    pair: ['TYPE-SAMAHAN', 'TYPE-USERS'],
    title: 'Group \u2194 User (24-hour stories)',
    joint: 'samahan_stories',
    cardinality:
      'Many-to-many, rate-shaped: UNIQUE(community_id, user_id, hour_bucket) \u2014 one story per member per group per clock hour (the Setlog rhythm, owner 2026-08-24)',
    implementedBy:
      'samahan_stories \u2014 browser-transcoded web720 clip + poster frame in R2, expires_at = created_at + 24h. The read policy carries expires_at > now(), so expiry is enforced by RLS the moment the clock passes; the cron-free samahan-story-sweep (lib/samahan-stories.ts) then deletes the R2 objects FIRST and the row LAST.',
    writtenBy:
      'POST /api/samahan/story only (service role, after a member check through the caller\u2019s own session and a SYNCHRONOUS NSFW screen of the poster frame \u2014 a flagged post never gets a row)',
    guardedBy:
      'No authenticated INSERT/UPDATE/DELETE \u2014 grants revoked, no policies. Author take-down goes through DELETE /api/samahan/story so files and row move together.',
    traps:
      'Rows are PRE-screened by construction (screened_at NOT NULL) \u2014 do not add an unscreened state or an async screen here; the whole design is that no unscreened row can exist. And a failed R2 delete keeps the row on purpose (the sweep retries) \u2014 \u201crow present past expiry\u201d is the retry queue, not a bug.',
  },
  {
    id: 'J41',
    claims: [
      { kind: 'table', table: 'samahan_messages' },
      { kind: 'fk', table: 'samahan_messages', column: 'community_id', references: 'communities' },
      { kind: 'column', table: 'samahan_messages', column: 'deleted_at' },
    ],
    chain: 12,
    pair: ['TYPE-SAMAHAN', 'TYPE-USERS'],
    title: 'Group \u2194 User (Usapan \u2014 the group chat)',
    joint: 'samahan_messages',
    cardinality: 'Many-to-many \u00b7 one row per message; no thread table \u2014 a group IS the room',
    implementedBy:
      'samahan_messages \u2014 body + soft `deleted_at`. \u26d4 Deliberately NOT chat_threads: that table is a couple\u2013vendor BOOKING NEGOTIATION (event_id NOT NULL, vendor_profile_id NOT NULL, inquiry_status, agreed_price_centavos, locked_at), and a group has neither an event nor a vendor. The 2026-07-15 plan owner-locked \u201creuse 0019 chat\u201d; reading the live table out of prod is what overturned it.',
    writtenBy:
      'postSamahanMessage / deleteSamahanMessage (group actions) \u2014 user-scoped client, RLS is the gate',
    guardedBy:
      'INSERT policy demands user_id = auth.uid() AND membership (nobody posts in another member\u2019s voice); UPDATE policy scopes take-down to the author; samahan_messages_author_field_guard freezes every field except deleted_at.',
    traps:
      'Take-down is SOFT \u2014 readers MUST filter `deleted_at IS NULL`; a query that forgets shows messages their authors withdrew. Retention follows the 5-year CHAT rule via purge_expired_chat \u2014 no new sweep was added, and adding one would be a second definition of when a message is old. What a member has READ is samahan_reads (J57), never the samahan_message notices \u2014 those are collapsed hourly and cleared only by \u201cMark read\u201d.',
  },
  {
    id: 'J57',
    claims: [
      { kind: 'table', table: 'samahan_reads' },
      { kind: 'fk', table: 'samahan_reads', column: 'community_id', references: 'communities' },
      { kind: 'column', table: 'samahan_reads', column: 'last_read_at' },
    ],
    chain: 12,
    pair: ['TYPE-SAMAHAN', 'TYPE-USERS'],
    title: 'Group \u2194 User (what you have read \u2014 group unread)',
    joint: 'samahan_reads',
    cardinality: 'One marker per (group, member); none until the member first opens the group',
    implementedBy:
      'samahan_reads.last_read_at (owner 2026-10-28, \u201cGROUP UNREAD\u201d). samahan_unread_counts() counts other members\u2019 live messages newer than the marker \u2014 or than joined_at when there is none \u2014 for every group in ONE call; People \u203a Groups draws a bold line + count badge and the pinned row\u2019s \u201cN unread\u201d door (lib/people-group-rows.ts).',
    writtenBy:
      'mark_samahan_read(community_id) \u2014 called from the browser (MarkGroupRead, the group page\u2019s layout) when the group opens and when it is left; one small write, never a live connection',
    guardedBy:
      'Pattern A (self), READ-only over REST (SELECT grant + self policy; no INSERT/UPDATE grant). The one write is mark_samahan_read() (SECURITY DEFINER), which writes only the caller\u2019s own marker and refuses a group they are not in. tests/db/samahan-unread-is-yours.db.test.ts.',
    traps:
      'A missing marker counts from joined_at, NOT the epoch \u2014 otherwise every old group lights with its whole history the day this shipped. A refused count is \u201cCouldn\u2019t load\u201d on the row, never a 0.',
  },
  {
    /**
     * WHOSE PHOTO IS THIS \u2014 the half of the chain that makes the other half
     * worth building (MB10).
     *
     * \u26a0 `uploaded_by` IS NOT THE CREDIT. It is the user account that pushed
     * the bytes; a couple reads a SHOP ("Bloom & Vine"), and one user may hold
     * more than one shop. Deriving the shop from the uploader at read time
     * would be a guess that renders identically to a fact, so
     * `vendor_profile_id` is its own column and the CHECK below refuses a
     * gallery row without it.
     *
     * \u26a0 THE SLOT IS IN `asset_subtype` AND THERE IS DELIBERATELY NO
     * `slot_key` COLUMN \u2014 claimed as a no_column, so a later "let us just add
     * slot_key" turns this joint red rather than quietly creating a second
     * source of truth for what a photo depicts.
     *
     * \u26a0 THE WARRANTY GATE IS KEYED ON `approved_at`, NOT ON INSERT. Public
     * read is `approved_at IS NOT NULL AND retired_at IS NULL`, so the CHECK
     * and the policy open the same door: an un-warranted draft may exist and
     * can never become publicly readable. MB11 captures the warranty at
     * upload; the columns landed here so MB11 is not a second migration.
     */
    id: 'J45',
    claims: [
      { kind: 'table', table: 'moodboard_library_assets' },
      { kind: 'table', table: 'moodboard_asset_color_ranges' },
      {
        kind: 'fk',
        table: 'moodboard_library_assets',
        column: 'vendor_profile_id',
        references: 'vendor_profiles',
      },
      {
        kind: 'fk',
        table: 'moodboard_library_assets',
        column: 'uploaded_by',
        references: 'users',
      },
      {
        kind: 'fk',
        table: 'moodboard_asset_color_ranges',
        column: 'asset_id',
        references: 'moodboard_library_assets',
      },
      { kind: 'column', table: 'moodboard_library_assets', column: 'asset_type' },
      { kind: 'column', table: 'moodboard_library_assets', column: 'asset_subtype' },
      { kind: 'column', table: 'moodboard_library_assets', column: 'approved_at' },
      { kind: 'column', table: 'moodboard_library_assets', column: 'retired_at' },
      { kind: 'column', table: 'moodboard_library_assets', column: 'rights_warranted_at' },
      { kind: 'column', table: 'moodboard_library_assets', column: 'rights_warranty_version' },
      // The slot lives in asset_subtype. Claiming the ABSENCE is what stops a
      // second column for one fact from arriving unnoticed.
      { kind: 'no_column', table: 'moodboard_library_assets', column: 'slot_key' },
      {
        kind: 'check',
        table: 'moodboard_library_assets',
        name: 'moodboard_library_assets_asset_type_check_v3',
        mentions: 'asset_type',
      },
      {
        kind: 'check',
        table: 'moodboard_library_assets',
        name: 'moodboard_library_assets_supplier_gallery_shape',
        mentions: 'rights_warranted_at',
      },
      {
        kind: 'check',
        table: 'moodboard_library_assets',
        name: 'moodboard_library_assets_rights_warranty_paired',
        mentions: 'rights_warranty_version',
      },
    ],
    chain: 20,
    pair: ['TYPE-GALLERY', 'TYPE-VENDORS'],
    title: 'Library photo \u2194 Vendor (the credit a couple reads)',
    joint: 'moodboard_library_assets',
    cardinality:
      'Many photos per shop \u00b7 exactly one shop per supplier-gallery photo (the CHECK requires it); NULL shop on every other asset type, which is Setnayan\u2019s own imagery',
    implementedBy:
      'moodboard_library_assets.vendor_profile_id \u2192 vendor_profiles, with asset_type = \'supplier_gallery\' marking the creditable slice and asset_subtype carrying the inspiration slot',
    writtenBy:
      'the vendor upload page (app/vendor-dashboard/moodboard-library) \u2014 still gated to reception_decor as of this row; MB11 widens it to the supplying trades and captures the warranty',
    guardedBy:
      'RLS Pattern D \u2014 public read of approved-and-not-retired rows, vendor insert/update of their own (uploaded_by = auth.uid(), source = \'stylist_upload\'), admin all; plus moodboard_library_assets_supplier_gallery_shape, which refuses an approved gallery row with no shop or no rights warranty; the slot is held by the trigger moodboard_library_assets_subtype_is_a_part (asset_subtype must be an inspiration_parts key \u2014 an FK cannot, the column is polymorphic)',
    traps:
      'asset_subtype means something DIFFERENT per asset_type (\'church\' for a venue_scene, \'bride\' for a figure_attire, an inspiration slot key for supplier_gallery), so every reader must pin asset_type first \u2014 grep `asset_type` under apps/web before adding one that does not. ON DELETE CASCADE on vendor_profile_id means deleting a shop deletes its gallery rows \u2014 SET NULL would fail the shape CHECK and, because users \u2192 vendor_profiles already cascades, would BLOCK account deletion. The storage objects are NOT swept by that cascade. The admin library page lists every asset_type and casts to its own three-value union; a fourth value reaching it renders the raw key.',
  },
  {
    /**
     * THE PICK \u2014 a library photo becomes a tile on one couple\u2019s board, and
     * the credit survives the copy (MB10).
     *
     * \u26a0 THIS ROW USED TO LIE, AND THE LIE WAS INVISIBLE. `applyMoodboardTemplate`
     * has copied library photos into inspiration slots since the theme gallery
     * shipped, writing them as `source_kind = 'url_paste'` \u2014 a Setnayan library
     * asset permanently recorded as something the couple pasted off the
     * internet \u2014 because \'url_paste\' was the closer of the only two modes that
     * existed. Nothing rendered differently, which is why it lasted.
     *
     * \u26a0 THE BICONDITIONAL IS THE WIRING GUARD.
     * `event_inspiration_assets_gallery_pick_has_provenance` asserts
     * `(source_kind = 'gallery_pick') = (library_asset_id IS NOT NULL)`. A
     * future edit that drops the id cannot merely lose the credit quietly \u2014 the
     * INSERT fails. A correct query and a correct component can each pass their
     * own tests while the line between them is cut; this is that line, held in
     * the database.
     *
     * \u26a0 THE BOARD ROW DOES NOT COPY THE SHOP. There is no
     * `vendor_profile_id` here and J46 claims that absence: the credit is
     * resolved THROUGH library_asset_id every time it is rendered, so a shop
     * that renames itself renames itself on every board at once.
     */
    id: 'J46',
    claims: [
      { kind: 'table', table: 'event_inspiration_assets' },
      {
        kind: 'fk',
        table: 'event_inspiration_assets',
        column: 'library_asset_id',
        references: 'moodboard_library_assets',
      },
      {
        kind: 'fk',
        table: 'event_inspiration_assets',
        column: 'event_id',
        references: 'events',
      },
      {
        kind: 'fk',
        table: 'event_inspiration_assets',
        column: 'added_by_user_id',
        references: 'users',
      },
      { kind: 'column', table: 'event_inspiration_assets', column: 'source_kind' },
      { kind: 'column', table: 'event_inspiration_assets', column: 'slot_key' },
      { kind: 'column', table: 'event_inspiration_assets', column: 'slot_position' },
      { kind: 'column', table: 'event_inspiration_assets', column: 'removed_at' },
      // The credit is resolved through the library asset, never denormalised
      // onto the board row \u2014 claimed so a "just copy the shop name" shortcut
      // fails here first.
      { kind: 'no_column', table: 'event_inspiration_assets', column: 'vendor_profile_id' },
      {
        kind: 'check',
        table: 'event_inspiration_assets',
        name: 'event_inspiration_assets_source_kind_check_v5',
        mentions: 'supplier_suggestion',
      },
      {
        kind: 'check',
        table: 'event_inspiration_assets',
        name: 'event_inspiration_assets_gallery_pick_has_provenance',
        mentions: 'library_asset_id',
      },
      // MB9's third provenance (a pick out of another couple's shared render) was
      // DROPPED with the retired render schema (20271289858095): the column, its
      // FK to event_renders, its biconditional CHECK and 'render_pick' in
      // source_kind (_v5) all went. Claimed so it cannot quietly come back.
      { kind: 'no_column', table: 'event_inspiration_assets', column: 'source_render_id' },
      // 🧩 Step ② (PLAN admin_inspiration_groups_2026-10-25): the 29-key CHECK became an FK into inspiration_parts.
      { kind: 'fk', table: 'event_inspiration_assets', column: 'slot_key', references: 'inspiration_parts' },
      // 🖼⏱ THE OWNERS' 24-HOUR UNDO (owner 2026-10-30, 20271299051148): every write to a board row by someone who is
      // not an owner is recorded HERE by the table's own trigger — the before/after of each row it touched — and the
      // owners undo it as themselves (undo_mood_board_change, SECURITY INVOKER). Coordinators APPLY; there is no
      // approval queue on a change, so `approved_at` is claimed as an absence. A supplier's ASK stays the suggestion.
      { kind: 'table', table: 'event_mood_board_changes' },
      { kind: 'fk', table: 'event_mood_board_changes', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'event_mood_board_changes', column: 'suggestion_id', references: 'event_inspiration_suggestions' },
      { kind: 'column', table: 'event_mood_board_changes', column: 'touched' },
      { kind: 'column', table: 'event_mood_board_changes', column: 'actor_label' },
      { kind: 'column', table: 'event_mood_board_changes', column: 'first_row_at' },
      { kind: 'column', table: 'event_mood_board_changes', column: 'undone_at' },
      { kind: 'no_column', table: 'event_mood_board_changes', column: 'approved_at' },
      {
        kind: 'check',
        table: 'event_mood_board_changes',
        name: 'event_mood_board_changes_kind_chk',
        mentions: 'keep',
      },
    ],
    chain: 20,
    pair: ['TYPE-GALLERY', 'TYPE-EVENTS'],
    title: 'Library photo \u2194 Event (the pick, and the credit that survives it)',
    joint: 'event_inspiration_assets',
    cardinality:
      'One row per (event, slot_key, slot_position) among ACTIVE rows \u2014 one slot per inspiration_parts row \u00d7 3 photos; removed rows do not count toward it, so a slot can be re-filled',
    implementedBy:
      'event_inspiration_assets.library_asset_id \u2192 moodboard_library_assets, paired with source_kind = \'gallery_pick\' by a CHECK biconditional',
    writtenBy:
      'applyGalleryPick (the couple\u2019s picker) and applyMoodboardTemplate (theme seeding) \u2014 both in studio/mood-board/actions.ts (applyRenderPick, MB9\u2019s shared-render pick, was deleted with Mood Board renders 2026-10-26, and its column, FK and source_kind value were dropped by 20271289858095 \u2014 prod held 0 render_pick rows); uploadMoodboardSlot writes the couple\u2019s OWN photos, which carry no id and no credit',
    guardedBy:
      'RLS \u2014 any event member reads; only the hosts (member_type couple, current_couple_event_ids) and a seat the hosts set to Mood Board Edit (current_moderator_area_levels(\'mood_board\') = edit, 20271297714074 \u2014 the server actions ask can_change_mood_board_photos first) insert/update, admin all, and UPDATE is column-granted to removed_at/slot_key/slot_position only (20271297469032); plus the provenance biconditional and the FK event_inspiration_assets_slot_key_is_a_part \u2192 inspiration_parts (20271288430455 \u2014 it replaced the 29-key slot CHECK; a part holding a photo cannot be deleted)',
    traps:
      'The one-row-per-cell rule is a PARTIAL UNIQUE INDEX (WHERE removed_at IS NULL), not a constraint, so it is invisible to pg_constraint and cannot be claimed above \u2014 verify with \\d event_inspiration_assets. Removal is SOFT (removed_at), so every read must filter it; a count that forgets tells a couple they saved photos they deleted. library_asset_id is ON DELETE CASCADE, so HARD-deleting a library photo (deleteAsset / deleteStylistAsset, which also remove the storage object) removes the tile from every board holding it. RETIRING one (retired_at) does not touch this FK at all and the tile keeps rendering, credited \u2014 the two paths behave completely differently and the UI copy for them must not be shared.',
  },
  {
    /**
     * 🤝🖼 A BOOKED SUPPLIER'S PHOTO WAITS FOR THE COUPLE'S KEEP (owner 2026-10-19, DECISION_LOG "SUPPLIERS ADD
     * INSPIRATION BY THEIR CATEGORY — EVERY PART, ATTIRE INCLUDED" + "FIVE CONTROLLER RECOMMENDATIONS APPROVED" item 4,
     * option (b); migration 20271279311294).
     *
     * ⚠ THE BOARD'S INSERT POLICY DID NOT MOVE. A supplier still cannot write event_inspiration_assets; its photo lives
     * HERE until the couple keeps it, and the Keep is a SECURITY DEFINER function that writes the board row with
     * source_kind = 'supplier_suggestion' paired to from_suggestion_id by a CHECK biconditional (J46's shape).
     */
    id: 'J54',
    claims: [
      { kind: 'table', table: 'event_inspiration_suggestions' },
      { kind: 'fk', table: 'event_inspiration_suggestions', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'event_inspiration_suggestions', column: 'event_vendor_id', references: 'event_vendors' },
      { kind: 'fk', table: 'event_inspiration_suggestions', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'event_inspiration_suggestions', column: 'shop_label' },
      { kind: 'column', table: 'event_inspiration_suggestions', column: 'slot_key' },
      { kind: 'column', table: 'event_inspiration_suggestions', column: 'state' },
      {
        kind: 'check',
        table: 'event_inspiration_suggestions',
        name: 'event_inspiration_suggestions_screened_has_photo',
        mentions: 'image_url',
      },
      { kind: 'fk', table: 'event_inspiration_assets', column: 'from_suggestion_id', references: 'event_inspiration_suggestions' },
      {
        kind: 'check',
        table: 'event_inspiration_assets',
        name: 'event_inspiration_assets_suggestion_has_provenance',
        mentions: 'from_suggestion_id',
      },
    ],
    chain: 20,
    pair: ['TYPE-VENDORS', 'TYPE-EVENTS'],
    title: 'Booked supplier \u2194 Event board (a suggested photo, kept by the couple)',
    joint: 'event_inspiration_suggestions',
    cardinality:
      'Up to three WAITING per (event, part, shop) \u2014 counted inside vendor_begin_inspiration_suggestion under an advisory lock; any number kept, declined or withdrawn',
    implementedBy:
      'event_inspiration_suggestions.event_vendor_id \u2192 event_vendors (the booking) + vendor_profile_id \u2192 vendor_profiles, the shop name kept in shop_label as it read; a Keep writes event_inspiration_assets.from_suggestion_id \u2192 this row',
    writtenBy:
      'suggestInspirationPhoto (app/vendor-dashboard/clients/[eventId]/mood-board/suggestion-actions.ts: vendor_begin_inspiration_suggestion under the supplier\u2019s session, then the content screen, then the service-role move to waiting) and the couple\u2019s keep/decline/undo (studio/mood-board/suggestion-actions.ts \u2192 couple_decide_inspiration_suggestion, couple_undo_kept_inspiration_suggestion)',
    guardedBy:
      'RLS at CREATE TABLE \u2014 couple read (current_couple_event_ids), booking read (current_vendor_event_vendor_ids), admin all; NO insert/update/delete for authenticated. Booking, fee, trade (inspiration_suggestion_services \u2014 since \u24620-b read off the tables; since \u2462a the part\u2019s rows in inspiration_part_services, 20271291224109) and the 3-waiting cap are decided in SQL; tests/db/a-supplier-suggests-only-to-its-own-parts.db.test.ts holds the map and each refusal',
    traps:
      'inspiration_suggestion_services READS THE LINK TABLE (\u24620-b, \u2462a) \u2014 an admin who links or unlinks a service moves it with no migration; a re-home does NOT (the home is the heading, the services are the door). One thing stays written in it on purpose: WHICH parts take a suggestion (the couple Studio\u2019s photo parts, a code structure; the db test holds it). A row in \'screening\' is opened but has no photo yet and never reaches the couple; one older than ten minutes stops counting toward the cap. Keep on a full part answers \'full\' and writes nothing unless a position is named; the replaced photo is soft-deleted and Undo restores it only into a still-free place.',
  },
  {
    /**
     * 📸 A COUPLE'S OWN PHOTO WAITS FOR THE SUPPLIER'S APPROVE (owner 2026-10-30, DECISION_LOG "A CUSTOMER'S PHOTO
     * SHARED TO A SUPPLIER'S INSPIRATION — THE SUPPLIER APPROVES, IT SYNCS TO THEIR SERVICE CARD …"; migration
     * 20271297221336). J54's mirror: J54 carries a shop's photo TO the couple's board; this carries the couple's own
     * board photo TO one of a linked shop's service cards.
     */
    id: 'J58',
    claims: [
      { kind: 'table', table: 'couple_photo_shares' },
      { kind: 'fk', table: 'couple_photo_shares', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'couple_photo_shares', column: 'inspiration_id', references: 'event_inspiration_assets' },
      { kind: 'fk', table: 'couple_photo_shares', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'couple_photo_shares', column: 'vendor_service_id', references: 'vendor_services' },
      { kind: 'fk', table: 'couple_photo_shares', column: 'shared_by_user_id', references: 'users' },
      { kind: 'column', table: 'couple_photo_shares', column: 'credit_line' },
      { kind: 'column', table: 'couple_photo_shares', column: 'consent_version' },
      { kind: 'column', table: 'couple_photo_shares', column: 'snapshot_r2_key' },
      { kind: 'check', table: 'couple_photo_shares', name: 'couple_photo_shares_audience_allowed', mentions: 'audience' },
      { kind: 'check', table: 'couple_photo_shares', name: 'couple_photo_shares_published_iff_approved', mentions: 'public_key' },
      { kind: 'check', table: 'couple_photo_shares', name: 'couple_photo_shares_public_key_shape', mentions: 'public_key' },
      { kind: 'check', table: 'couple_photo_shares', name: 'couple_photo_shares_state_allowed', mentions: 'state' },
      { kind: 'check', table: 'couple_photo_shares', name: 'couple_photo_shares_a_couple_says_a_couple', mentions: 'credit_line' },
      // ✓ The "Verified booking" mark is DERIVED at read from event_vendors (couple_photo_share_is_verified_booking,
      // migration 20271309527923) — never a stored column a door could set.
      { kind: 'no_column', table: 'couple_photo_shares', column: 'verified_booking' },
    ],
    chain: 20,
    pair: ['TYPE-EVENTS', 'TYPE-VENDORS'],
    title: 'Couple\u2019s own photo \u2194 Supplier\u2019s service card (shared, approved by the shop)',
    joint: 'couple_photo_shares',
    cardinality:
      'At most ONE live (waiting or approved) share per (board photo, shop) \u2014 a partial unique index; any number declined or withdrawn',
    implementedBy:
      'couple_photo_shares.inspiration_id \u2192 event_inspiration_assets (the couple\u2019s file_upload) + vendor_service_id \u2192 vendor_services (the card) + vendor_profile_id \u2192 vendor_profiles (the shop that answers); the credit line and consent version are frozen on the row',
    writtenBy:
      'couplePhotoShare (app/_actions/couple-photo-share-actions.ts) \u2014 op send / take_back \u2192 couple_share_photo_with_supplier, couple_withdraw_photo_share (the couple\u2019s sheet); op answer \u2192 vendor_answer_couple_photo (Shop \u203a Services); read publicly ONLY through service_card_couple_photos (app/v/[slug] via lib/couple-photo-share.server.ts)',
    guardedBy:
      'RLS at CREATE TABLE \u2014 couple read (current_couple_event_ids), shop read (current_vendor_profile_ids), admin all; NO insert/update/delete for authenticated and nothing for anon. Uploader + own-upload + linked shop + consent decided in SQL; tests/db/a-couples-photo-reaches-a-card-only-when-approved.db.test.ts holds each refusal',
    traps:
      'NEVER SERVE THE BOARD ROW (security review #7089): event_inspiration_assets is editable by every event member, so the share SNAPSHOTS the upload\u2019s r2_key at share time and Approve publishes a server-made COPY at public_key = couple-looks/<share_id>.<ext> (no event id, no file name); the card reads only that. Any change to the board row\u2019s picture, uploader, kind or removal WITHDRAWS the live share (trigger couple_photo_shares_follow_the_board), and a_board_photo_keeps_its_provenance refuses rewriting the uploader (NULL by erasure only), the kind or the suggestion origin; a supplier suggestion key (inspiration/<event>/suggestions/ or any event_inspiration_suggestions.r2_key) is never shareable. Withdrawn/declined copies are deleted by the action and swept by reconcileCoupleLooks (lib/couple-photo-share.server.ts). WHO SEES IT (owner 2026-10-30): audience hosts \u00b7 exclusive \u00b7 private \u00b7 public; the cached public read (service_card_couple_photos) is PUBLIC only, a signed-in viewer\u2019s extra photos come from viewer_service_card_couple_photos after the page (signed URLs; non-public copies live in the private bucket); PRIVATE FAILS CLOSED to Exclusive until \u201cthe people around me\u201d has a resolver. OPEN (owner): whether an approved photo uses the shop\u2019s paid page-photo room \u2014 as built it does not (COUPLE_PHOTOS_USE_PAGE_ROOM in lib/couple-photo-share.ts). \u2713 VERIFIED BOOKING (Supplier front page 2026-11-06): both card reads return verified_booking, DERIVED at read by couple_photo_share_is_verified_booking (migration 20271309527923) \u2014 TRUE only while the event\u2019s own event_vendors row names the shop at contracted / deposit_paid / delivered / complete, not archived, not voided for fraud, not a self-booking; the share door still accepts any LINKED shop, so a shop only on the couple\u2019s list shows the photo with NO mark. Never store it.',
  },
  {
    /**
     * 🔗🖼 A SUPPLIER'S INSPIRATION PHOTO NAMES ITS SERVICE CARD (owner 2026-10-30, DECISION_LOG "A SUPPLIER'S
     * INSPIRATION PHOTO IS CONNECTED FOUR WAYS — ITS SERVICE CARD · THE EVENT · THE SUPPLIER'S WEBSITE · THE
     * CATEGORY/SERVICE POOL"; migration 20271297295494).
     *
     * ⚠ THE CARD IS HELD TO THE SHOP BY A TRIGGER, NOT A CHECK. `inspiration_card_is_the_shops_own` refuses a card of
     * another shop on both tables (and a card on a non-gallery library row) but never raises on a NULL, so the
     * ON DELETE SET NULL cascades stay SET NULL — a CHECK naming the column would turn them into RESTRICT.
     */
    id: 'J59',
    claims: [
      { kind: 'fk', table: 'moodboard_library_assets', column: 'vendor_service_id', references: 'vendor_services' },
      { kind: 'fk', table: 'event_inspiration_suggestions', column: 'vendor_service_id', references: 'vendor_services' },
      { kind: 'fk', table: 'moodboard_library_assets', column: 'source_suggestion_id', references: 'event_inspiration_suggestions' },
      { kind: 'column', table: 'moodboard_library_assets', column: 'source_event_id' },
      // One fact, one column: the card is vendor_service_id on both tables — no second spelling.
      { kind: 'no_column', table: 'moodboard_library_assets', column: 'service_id' },
    ],
    chain: 20,
    pair: ['TYPE-GALLERY', 'TYPE-SERVICES'],
    title: 'Inspiration photo \u2194 Service card (the look a card offers)',
    joint: 'moodboard_library_assets',
    cardinality:
      'Many photos per card \u00b7 at most one card per photo (NULL = the shop only, card-optional) \u00b7 at most one pool photo per Mood Board suggestion (partial UNIQUE on source_suggestion_id)',
    implementedBy:
      'moodboard_library_assets.vendor_service_id and event_inspiration_suggestions.vendor_service_id \u2192 vendor_services (ON DELETE SET NULL); moodboard_library_assets.source_suggestion_id \u2192 event_inspiration_suggestions (the pool copy of a suggestion, with source_event_id = the suggestion\u2019s event)',
    writtenBy:
      'uploadStylistAsset and importEditorialMediaToGallery (app/vendor-dashboard/moodboard-library/actions.ts \u2014 the latter also takes a suggestionId, routed to importSuggestionToGallery) after verifyCardForPart (lib/inspiration-card-link.server.ts); suggestInspirationPhoto on the service-role move to waiting',
    guardedBy:
      'the trigger inspiration_card_is_the_shops_own (the card is the row\u2019s own shop; library rows must be supplier_gallery); no INSERT/UPDATE grant on either new column for anon/authenticated; SELECT on vendor_service_id granted (the link shows on the supplier\u2019s page); source_suggestion_id withheld like source_event_id; tests/db/an-inspiration-photo-names-its-own-card.db.test.ts',
    traps:
      'A suggestion\u2019s pool copy is EVENT-LINKED (source_event_id set) yet COUNTS toward the per-category quota (countSuggestionPool) \u2014 countBackCatalogue alone no longer is the whole used side. The page (/v/[slug]) shows a look only when its card is live there or it has none (the design\u2019s liveLooks).',
  },
  {
    /**
     * THE SIGN-OFF AND THE FREEZE ARE ONE ACT (MB12).
     *
     * 🔑 THIS JOINT EXISTS TO CLAIM A WIRE, NOT A TABLE. Two separate writes —
     * “mark the row agreed” and “stop that part re-deriving” — have two seams,
     * and both are invisible:
     *
     *   · agreed with no freeze → the couple edits their five majors and the
     *     supplier’s agreed design quietly becomes a different design. Nothing
     *     renders differently. The supplier builds what they agreed to and it is
     *     wrong on the day.
     *   · frozen with no agreement → a role stops following the majors for a
     *     reason no surface can name.
     *
     * `vendor_agree_to_part` does both in one function body, i.e. one
     * transaction, and `vendor_answer_part_reopen` welds the release the same
     * way. `events_hold_part_finalization_freeze` is the backstop for every
     * OTHER writer of `events.role_palette` — the board’s debounced save, a
     * theme apply, the onboarding wizard, an admin repair — because a guard on
     * one writer is a guard on one writer.
     *
     * ⚠ THE FREEZE LIVES IN MB5’s MECHANISM, NOT A NEW ONE. Agreeing writes the
     * snapshot’s colours into `events.role_palette.touched_roles` and
     * `.room_dressing`, which `deriveBoard` and `resolveRoomDressing` already
     * refuse to overwrite. There is no second definition of “frozen” anywhere,
     * and that is deliberate: two definitions would each pass their own suite.
     *
     * ⚠ AND THE ONE-LIVE-HANDSHAKE RULE IS A PARTIAL UNIQUE INDEX, so it is
     * invisible to pg_constraint and cannot be claimed below — verify it with
     * \d moodboard_part_finalizations.
     */
    id: 'J47',
    claims: [
      { kind: 'table', table: 'moodboard_part_finalizations' },
      {
        kind: 'fk',
        table: 'moodboard_part_finalizations',
        column: 'event_id',
        references: 'events',
      },
      {
        kind: 'fk',
        table: 'moodboard_part_finalizations',
        column: 'vendor_id',
        references: 'event_vendors',
      },
      { kind: 'column', table: 'moodboard_part_finalizations', column: 'state' },
      { kind: 'column', table: 'moodboard_part_finalizations', column: 'design_snapshot' },
      { kind: 'column', table: 'moodboard_part_finalizations', column: 'expires_at' },
      { kind: 'column', table: 'moodboard_part_finalizations', column: 'reopen_state' },
      { kind: 'column', table: 'moodboard_part_finalizations', column: 'reopen_expires_at' },
      { kind: 'column', table: 'moodboard_part_finalizations', column: 'frozen_palette_keys' },
      { kind: 'column', table: 'moodboard_part_finalizations', column: 'frozen_dressing_fields' },
      // 🔑 CLAIMED AS AN ABSENCE. The finalized/frozen fact is NEVER a boolean
      // on this row: it is `state`, and the freeze it implies lives in
      // events.role_palette. A `is_frozen` column added here would be a second
      // source of truth that can disagree with the palette, so this claim turns
      // that edit red rather than letting it ship.
      { kind: 'no_column', table: 'moodboard_part_finalizations', column: 'is_frozen' },
      // 🔑 AND SO IS THIS ONE. Copying event_vendors.status onto the row is the
      // shape that would let “a booking outranks any marker” creep back in.
      { kind: 'no_column', table: 'moodboard_part_finalizations', column: 'status' },
      {
        kind: 'check',
        table: 'moodboard_part_finalizations',
        name: 'moodboard_part_finalizations_state_chk',
        mentions: 'state',
      },
      {
        kind: 'check',
        table: 'moodboard_part_finalizations',
        name: 'moodboard_part_finalizations_part_id_shape',
        mentions: 'part_id',
      },
      {
        kind: 'check',
        table: 'moodboard_part_finalizations',
        name: 'moodboard_part_finalizations_answer_coherent',
        mentions: 'agreed_at',
      },
      {
        kind: 'check',
        table: 'moodboard_part_finalizations',
        name: 'moodboard_part_finalizations_reopen_needs_agreement',
        mentions: 'reopen_state',
      },
    ],
    chain: 21,
    pair: ['TYPE-SIGNOFF', 'TYPE-EVENTS'],
    title: 'Design sign-off ↔ Event (the agreement, and the freeze welded to it)',
    joint: 'moodboard_part_finalizations',
    cardinality:
      'At most ONE pending-or-agreed row per (event, part) — a part is one design; closed rounds (declined / cancelled / expired) accumulate as history and free the slot for a fresh ask',
    implementedBy:
      'moodboard_part_finalizations.state (the booking handshake’s five values at a second scope) + events.role_palette.touched_roles / .room_dressing, which is where the freeze actually lives',
    writtenBy:
      'seven SECURITY DEFINER RPCs and nothing else — request_part_finalization / cancel_part_finalization_request / request_part_reopen / cancel_part_reopen_request (the couple) and vendor_agree_to_part / vendor_decline_part / vendor_answer_part_reopen (the supplier). authenticated holds NO insert, update or delete on the table',
    guardedBy:
      'RLS Pattern B read half (event members read; the ASKED booking reads via current_vendor_event_vendor_ids; admin all) · no authenticated write policy at all · request_part_finalization refuses unless event_vendors.status is one of the four CONFIRMED values · guard_moodboard_part_finalization materialises the 48-hour fuse on every transition into pending · events_hold_part_finalization_freeze re-asserts the freeze on every write to events.role_palette',
    traps:
      'The one-live-handshake rule is a PARTIAL UNIQUE INDEX (WHERE state IN (\'pending\',\'agreed\')), invisible to pg_constraint — verify with \\d. Expiry is LAZY: a lapsed ask keeps state=\'pending\' until somebody presses Agree or Decline, so any count of "waiting" must compare expires_at itself rather than trusting the state. An expired RE-OPEN leaves the part FROZEN — silence is not consent in either direction. And the two RPCs that touch both tables write the ROW FIRST and the palette SECOND on purpose: reassert_part_finalization_freeze reads AGREED rows, so the order decides what the backstop sees.',
  },
  {
    /**
     * A STANDING GRANT, A WRITE THAT GOES THROUGH A DOOR, AND AN UNDO — MB16.
     *
     * 🔑 THIS JOINT CLAIMS THE WIRING, AND THE WIRING IS THE WHOLE FEATURE.
     * Three connections, each of which fails invisibly if it comes loose:
     *
     *   · GRANT → WRITE. `apply_colour_change` refuses without an ACTIVE row in
     *     the named domain. Hiding the control instead would leave the RPC open
     *     to anybody who kept a tab from before the revoke.
     *   · WRITE → NOTICE. There is NO per-change approval in this mechanism, by
     *     owner ruling — so the notification is the only thing that tells a
     *     couple their colours moved. `colour_changed_in_lane` is on
     *     EMAIL_ENABLED_TYPES and out of MARKETING_GATED_EMAIL_TYPES; a notice
     *     with no allowlist entry reaches nobody, which is the gap MB8 found on
     *     payments and the six lock_request_* types found before that.
     *   · WRITE → HISTORY → UNDO. `reject_colour_change` operates on the logged
     *     row, so a change that was not logged cannot be undone. That is why
     *     `apply_colour_change` READS THE ROW BACK before logging: MB12's
     *     freeze trigger reverts an agreed part's colour inside the same
     *     statement and the UPDATE still reports success, so a logged-but-never-
     *     applied change would give the couple an undo for something that never
     *     happened.
     *
     * ⚠ AND THE THREE CONTROLS ARE INDEPENDENT BY ABSENCE. Rejecting cannot
     * revoke and revoking cannot erase, because neither function contains a
     * statement naming the other's table.
     * `lib/colour-access-controls-are-independent.test.ts` reads the bodies out
     * of the migration and fails if either one gains such a statement.
     *
     * ⚠ THE COORDINATOR HALF IS A SECOND TABLE, `event_colour_grants_coordinator`, and
     * it cannot be claimed here — a joint names ONE joint table. Its composite
     * FK to `event_members (event_id, user_id)` is what makes removing a
     * delegate revoke their colour access, and it is claimed by its own row in
     * the claims list below.
     */
    id: 'J48',
    claims: [
      { kind: 'table', table: 'event_colour_grants' },
      { kind: 'table', table: 'event_colour_grants_coordinator' },
      { kind: 'table', table: 'event_colour_changes' },
      { kind: 'fk', table: 'event_colour_grants', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'event_colour_grants', column: 'vendor_id', references: 'event_vendors' },
      { kind: 'fk', table: 'event_colour_changes', column: 'event_id', references: 'events' },
      { kind: 'column', table: 'event_colour_grants', column: 'domain' },
      { kind: 'column', table: 'event_colour_grants', column: 'is_active' },
      { kind: 'column', table: 'event_colour_grants', column: 'revoked_at' },
      { kind: 'column', table: 'event_colour_grants_coordinator', column: 'user_id' },
      { kind: 'column', table: 'event_colour_grants_coordinator', column: 'domain' },
      { kind: 'column', table: 'event_colour_grants_coordinator', column: 'is_active' },
      { kind: 'column', table: 'event_colour_changes', column: 'old_value' },
      { kind: 'column', table: 'event_colour_changes', column: 'new_value' },
      { kind: 'column', table: 'event_colour_changes', column: 'reverted_at' },
      { kind: 'column', table: 'event_colour_changes', column: 'actor_label' },
      // 🔑 CLAIMED AS AN ABSENCE. The couple's undo lives on the CHANGE, never
      // on the grant — a `revoked_by_reject` column here would be exactly the
      // coupling the owner ruled against, and it would be a second source of
      // truth that can disagree with is_active.
      { kind: 'no_column', table: 'event_colour_grants', column: 'reverted_at' },
      // 🔑 AND SO IS THIS. A grant does not carry an approval queue: "once
      // granted, no per-change approval" is the ruling, and a pending/approved
      // column on the change log is the shape that would quietly reintroduce
      // one.
      { kind: 'no_column', table: 'event_colour_changes', column: 'approved_at' },
      {
        kind: 'check',
        table: 'event_colour_grants',
        name: 'event_colour_grants_domain_chk',
        mentions: 'domain',
      },
      {
        kind: 'check',
        table: 'event_colour_grants',
        name: 'event_colour_grants_revocation_dated',
        mentions: 'revoked_at',
      },
      {
        kind: 'check',
        table: 'event_colour_grants_coordinator',
        name: 'event_colour_grants_coordinator_domain_chk',
        mentions: 'domain',
      },
      {
        kind: 'check',
        table: 'event_colour_changes',
        name: 'event_colour_changes_value_shape',
        mentions: 'new_value',
      },
      {
        kind: 'check',
        table: 'event_colour_changes',
        name: 'event_colour_changes_palette_has_prior',
        mentions: 'old_value',
      },
      {
        kind: 'check',
        table: 'event_colour_changes',
        name: 'event_colour_changes_revert_dated',
        mentions: 'reverted_at',
      },
    ],
    chain: 21,
    pair: ['TYPE-COLOURGRANT', 'TYPE-EVENTS'],
    title: 'Colour access ↔ Event (a standing grant, a logged write, and one undo)',
    joint: 'event_colour_grants',
    cardinality:
      'One row per (event, booking, DOMAIN) — a stylist’s single on-screen switch is two rows (decor + main_colours), and the coordinator half is one row per (event, user, domain) in event_colour_grants_coordinator. Revocation flips is_active; rows are never deleted',
    implementedBy:
      'events.role_palette, written by apply_colour_change (SECURITY DEFINER) and by nothing else on this path — the couple keeps their own RLS route through couple_can_update_event, which is unchanged',
    writtenBy:
      'four SECURITY DEFINER RPCs and nothing else — set_vendor_colour_access / set_coordinator_colour_access / reject_colour_change (the couple) and apply_colour_change (the grant holder). authenticated holds NO insert, update or delete on any of the three tables',
    guardedBy:
      'RLS Pattern B read half on all three (event members read; the granted BOOKING reads its own row via current_vendor_event_vendor_ids; admin all) · no authenticated write policy anywhere · colour_access_caller_is_couple refuses a NULL auth.uid() rather than failing open to a server context · colour_domains_for_category resolves the lane IN SQL so no caller can widen it · colour_domain_covers refuses a target outside the granted domain · event_colour_grants_coordinator_membership_fk CASCADEs from event_members, so removing a delegate revokes their access with no code doing it',
    traps:
      'apply_colour_change READS THE ROW BACK after the UPDATE: MB12’s events_hold_part_finalization_freeze reverts an agreed part’s colour inside the same statement and the UPDATE still reports success, so without the read-back the log would carry a change that never happened. A palette slot is CHANGED and never CREATED (no_such_slot) — that is what lets reject be an in-place restore instead of an array splice. And event_colour_changes.vendor_id is ON DELETE SET NULL with deliberately NO companion CHECK requiring it: SET NULL onto a CHECKed column makes the FK behave like RESTRICT while claiming SET NULL, and deleting the booking would fail with a constraint error nobody could place.',
  },
  {
    /**
     * The march ↔ the guest list — two entities that must never write each
     * other (owner 2026-10-01: "guests' own data (+1, partner link, role, side)
     * is untouched by any march edit and vice versa").
     *
     * 🔑 CLAIMED AS ABSENCES TOO. A `couple` column on the march would be the
     * exact coupling the owner ruled out ("the pair in the wedding march does not
     * mean they are a couple"); the composite FK is what makes a walker a guest
     * OF THIS EVENT without trusting every writer to check.
     */
    id: 'J50',
    claims: [
      { kind: 'table', table: 'march_walks' },
      { kind: 'column', table: 'march_walks', column: 'walk_no' },
      { kind: 'column', table: 'march_walks', column: 'place_in_walk' },
      { kind: 'fk', table: 'march_walks', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'march_walks', column: 'guest_id', references: 'guests' },
      { kind: 'unique', table: 'march_walks', columns: ['event_id', 'guest_id'] },
      { kind: 'no_column', table: 'march_walks', column: 'couple_with_guest_id' },
      { kind: 'no_column', table: 'march_walks', column: 'deleted_at' },
      { kind: 'column', table: 'guests', column: 'pair_with_guest_id' },
      /* 🚶 The "Not walking" tray (owner 2026-10-06): a guest with a role who does not walk. */
      { kind: 'table', table: 'march_not_walking' },
      { kind: 'fk', table: 'march_not_walking', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'march_not_walking', column: 'guest_id', references: 'guests' },
      { kind: 'unique', table: 'march_not_walking', columns: ['event_id', 'guest_id'] },
      { kind: 'no_column', table: 'march_not_walking', column: 'walk_no' },
      /* 🏷 The couple's OWN march groups (owner 2026-10-29, "if they have a custom way of marching they can customize
         it"): a named group (march_groups), and the walk row saying who walks in it (march_walks.march_group) — the
         march only, never a guest column and never printed. */
      { kind: 'table', table: 'march_groups' },
      { kind: 'fk', table: 'march_groups', column: 'event_id', references: 'events' },
      { kind: 'unique', table: 'march_groups', columns: ['event_id', 'group_key'] },
      { kind: 'column', table: 'march_groups', column: 'label' },
      { kind: 'column', table: 'march_walks', column: 'march_group' },
      { kind: 'no_column', table: 'guests', column: 'march_group' },
    ],
    chain: 2,
    pair: ['TYPE-MARCH', 'TYPE-GUESTS'],
    title: 'Wedding March ↔ Guest (a walk is not a couple)',
    joint: 'march_walks',
    cardinality: 'One walk row per guest per event; a walk = the rows sharing a walk_no (1, 2 or more people)',
    implementedBy: 'march_walks — composite FK (event_id, guest_id) → guests ON DELETE CASCADE',
    writtenBy: 'join_entourage_line · swap_entourage_places · set_entourage_order · unpair_guest · set_march_walking (the "Not walking" tray: march_not_walking, never also a march_walks row) · set_march_group (into / out of the couple\u2019s own march_groups, which the Event Hub draft\u2019s Apply makes, names and deletes — guests/march-group-step.ts) — all SECURITY INVOKER, all writing the march\u2019s own tables only (the Maker\u2019s Wedding March)',
    guardedBy: 'RLS on march_walks — the hosts (current_couple_event_ids, never the member-wide current_event_ids) + admin + a guest-list editor; the public invitation reads it with the service role',
    traps: 'guests is SOFT-deleted, so the CASCADE fires only on a real delete: a removed guest keeps a walk row, and readers drop them because they read through guests WHERE deleted_at IS NULL. guests.pair_with_guest_id + entourage_order still EXIST but are retired for the march — nothing writes them; a reader that still asks them gets frozen 2026-10-01 data.',
  },
  {
    /**
     * 🗓 A CLASHING DATE GOES TO THE SUPPLIER IN CONFLICT (owner 2026-10-01;
     * migration 20271259875335). The couple's ask to move their date, and each
     * conflicting booked supplier's answer — Move · Unlock (or the couple's Drop
     * after 3 days). It moves a BOOKING (J7), never invents a second booking
     * state: Unlock is the couple's own Undo done for them (status →
     * considering), and the money goes to the force-majeure admin path with the
     * booking's own terms on it.
     */
    id: 'J51',
    claims: [
      { kind: 'table', table: 'event_date_change_requests' },
      { kind: 'table', table: 'event_date_change_answers' },
      { kind: 'fk', table: 'event_date_change_requests', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'event_date_change_answers', column: 'request_id', references: 'event_date_change_requests' },
      { kind: 'fk', table: 'event_date_change_answers', column: 'event_vendor_id', references: 'event_vendors' },
      { kind: 'fk', table: 'event_date_change_answers', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'event_date_change_answers', column: 'money_flag_id', references: 'force_majeure_flags' },
      { kind: 'column', table: 'event_date_change_requests', column: 'proposed_date' },
      { kind: 'column', table: 'event_date_change_requests', column: 'state' },
      { kind: 'column', table: 'event_date_change_answers', column: 'answer' },
      { kind: 'column', table: 'event_date_change_answers', column: 'due_at' },
      // 🔑 CLAIMED AS AN ABSENCE: the request never carries an amount. Money
      // follows the booking's own terms (an admin case), never a figure here.
      { kind: 'no_column', table: 'event_date_change_answers', column: 'refund_php' },
    ],
    chain: 7,
    pair: ['TYPE-EVENTS', 'TYPE-VENDORS'],
    title: 'Event ↔ booked supplier (a date change: Move · Unlock)',
    joint: 'event_date_change_requests',
    cardinality:
      'One OPEN request per event (partial unique index) · one answer row per conflicting booking (a package\'s anchor + cascade rows answer together, keyed by vendor_profile_id)',
    implementedBy:
      'event_date_change_requests (the date asked for, who asked, open → withdrawn | applied) + event_date_change_answers (asked → moved | unlocked | dropped, due_at = asked + 3 days). The date itself goes live only through the event\'s one date door, updateEventDate (dateApplyClearance; owner 2026-11-05 "it shouldn\'t rely on the hub" — never the Maker\'s Apply), and events_booked_dates_follow_the_event moves each held supplier\'s calendar block and pool reservation with it',
    writtenBy:
      'three SECURITY DEFINER functions and nothing else — ask_event_date_change (the couple) · answer_event_date_change (the supplier) · settle_event_date_change (the couple: withdraw / wait / drop / applied) — plus the internal date_change_release_booking both Unlock and Drop run. authenticated holds SELECT only',
    guardedBy:
      'RLS: couple via current_couple_event_ids() (never current_event_ids(), which returns guests), supplier via current_vendor_ids() / current_vendor_profile_ids(), admin via is_admin() · a-clashing-date-goes-to-the-supplier.db.test.ts',
    traps:
      'An unlocked booking is NOT deleted — it walks back to considering and keeps its payment log, because force_majeure_flags.event_vendor_id CASCADEs and the admin case must survive. The case is flag_type \'other\', never \'vendor_cancellation\' (that one counts against the supplier in vendor-activity). A supplier\'s answer is keyed on the vendor_profile_id stamped AT ASK TIME, matched to current_vendor_profile_ids().',
  },
  {
    /**
     * 🎁 THE E-GIFTS WISH LIST (owner 2026-10-08, DECISION_LOG "E-GIFTS WISH
     * LIST"; migration 20271266228704). What the couple would love, and what a
     * guest SAYS they sent toward it through the couple's own GCash or bank:
     * *"when people send gcash, they also give screenshot of their payment and
     * the vallue and their message for the couple. this will be the way to
     * measure."* Gifts add up per wish, and a wish is marked got *"when amount
     * is reached."*
     *
     * 🔑 A RECORD IS A CLAIM, NEVER MONEY. Setnayan holds nothing: there is no
     * order, no ledger and no settlement state on either table — claimed below
     * as ABSENCES, so the day someone adds one this joint goes red and the
     * question gets asked.
     */
    id: 'J52',
    claims: [
      { kind: 'table', table: 'event_wish_items' },
      { kind: 'table', table: 'event_gift_records' },
      { kind: 'fk', table: 'event_wish_items', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'event_gift_records', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'event_gift_records', column: 'wish_item_id', references: 'event_wish_items' },
      { kind: 'fk', table: 'event_gift_records', column: 'giver_guest_id', references: 'guests' },
      { kind: 'column', table: 'event_wish_items', column: 'price_php' },
      { kind: 'column', table: 'event_wish_items', column: 'got_at' },
      { kind: 'column', table: 'event_wish_items', column: 'got_by' },
      { kind: 'check', table: 'event_wish_items', name: 'event_wish_items_got_pair_check', mentions: 'got_by' },
      { kind: 'column', table: 'event_gift_records', column: 'amount_php' },
      { kind: 'column', table: 'event_gift_records', column: 'screenshot_r2_key' },
      { kind: 'column', table: 'event_gift_records', column: 'giver_name' },
      { kind: 'column', table: 'event_gift_records', column: 'removed_at' },
      { kind: 'unique', table: 'event_wish_items', columns: ['public_id'] },
      { kind: 'unique', table: 'event_gift_records', columns: ['public_id'] },
      // 🔑 CLAIMED AS ABSENCES: nothing here is an order, a verification or a payout.
      { kind: 'no_column', table: 'event_gift_records', column: 'order_id' },
      { kind: 'no_column', table: 'event_gift_records', column: 'verified_at' },
      { kind: 'no_column', table: 'event_gift_records', column: 'received_at' },
      { kind: 'no_column', table: 'event_gift_records', column: 'status' },
      // A record has no author account: a guest is a guest row, never a login.
      { kind: 'no_column', table: 'event_gift_records', column: 'user_id' },
      // The ways to give are the sibling this hangs beside, not a parent it points at.
      { kind: 'table', table: 'event_egift_methods' },
      { kind: 'no_column', table: 'event_gift_records', column: 'egift_method_id' },
    ],
    chain: 3,
    pair: ['TYPE-EVENTS', 'TYPE-GUESTS'],
    title: 'Event ↔ Guest (a wish, and a gift a guest says they sent)',
    joint: 'event_gift_records',
    cardinality:
      'Many wishes per event · many gift records per wish (several guests add up on one) · a record with no wish is "Any gift"',
    implementedBy:
      'event_wish_items (name · optional price_php · photo · link · note · sort_order · got_at + got_by auto|host) + event_gift_records (amount_php · screenshot_r2_key · message · giver_name · giver_guest_id → guests SET NULL · wish_item_id → event_wish_items SET NULL · removed_at = the couple’s soft Remove). The sums are lib/wish-list.ts (sumSent · reachedPrice)',
    writtenBy:
      'Wishes: the hosts, live, from Studio › E-Gifts › Wish list. Records: ONLY the server — a guest’s "I sent it" passes the recognition rule and is inserted with the service role; authenticated holds SELECT + UPDATE on records (correct the amount · move it · soft-remove) and no INSERT or DELETE. got_at/got_by are written by those actions, never by a trigger',
    guardedBy:
      'RLS on both: the event_egift_methods_host_all predicate (accepted, not-removed moderators · legacy couple member · is_admin()) FOR ALL TO authenticated; NO anon policy and NO anon grant — guest pages read wishes and per-wish sums with the service role behind the published gate · the-wish-list-is-the-hosts-alone.db.test.ts',
    traps:
      'A record is what a guest SAID, so no reader may call it received, paid, verified or funded. A removed record (removed_at) still exists and must be left out of every sum. A wish with price_php NULL never marks itself got. event_gift_records.wish_item_id is a single-column FK — nothing in the table ties it to the SAME event, so every reader filters on event_id as well. Deleting a wish keeps its gifts (they fall back to "Any gift"). Public ids: wishes S89H- (a letter chat_threads also uses), records S89Y- (the E-Gifts letter, shared with event_egift_methods) — all 26 letters are taken, the letter is a reading aid and never a key.',
  },
  {
    /**
     * 📝 "ADD YOUR OWN" — THE COUPLE'S OWN RECORD OF A SUPPLIER (promoted from
     * the concept baseline 2026-10-12, suppliers step 2, the moment it gained a
     * claim: migration 20271267252894). The record a couple keeps for a supplier
     * who is not on Setnayan; `event_vendors.manual_vendor_id` points at it. It
     * gains a link to a SHOP: `leak_match_vendor_profile_id`, the Setnayan shop
     * the record matches (its name, or a price within the owner's 10 % of a quote
     * this event got) — read by fee rule B in `booking_fee_attribution_for`.
     */
    id: 'J53',
    claims: [
      { kind: 'table', table: 'event_manual_vendors' },
      { kind: 'fk', table: 'event_manual_vendors', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'event_manual_vendors', column: 'leak_match_vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'event_vendors', column: 'manual_vendor_id', references: 'event_manual_vendors' },
      { kind: 'column', table: 'event_manual_vendors', column: 'business_name' },
      { kind: 'column', table: 'event_manual_vendors', column: 'created_at' },
      { kind: 'column', table: 'platform_settings', column: 'fee_leak_price_tolerance' },
      { kind: 'column', table: 'vendor_invites', column: 'first_opened_at' },
    ],
    chain: 7,
    pair: ['TYPE-EVENTS', 'TYPE-VENDORS'],
    title: 'Event → a supplier the couple brought (their own record)',
    joint: 'event_manual_vendors',
    cardinality:
      'One record per supplier the couple typed in · at most one matched shop per record (leak_match_vendor_profile_id, nullable)',
    implementedBy:
      'event_manual_vendors (business_name · contact_person · contact_number · address + pin · photo · created_at · leak_match_vendor_profile_id → vendor_profiles SET NULL) ← event_vendors.manual_vendor_id. The claim link (vendor_invites, first_opened_at) is how the supplier walks in and becomes event_vendors.marketplace_vendor_id.',
    writtenBy:
      'addManualSupplier (the four-step "Add your own" walk and the eight-field sheet) · updateSelfAddedSupplier (the record sheet) · the match stamp ONLY by stampManualLeakMatch with the service role',
    guardedBy:
      'event_manual_vendors_host_all (couple members + accepted moderators + admin) · guard_manual_vendor_leak_match (a couple session can neither set nor clear the stamp) · add-your-own-fee-rule.db.test.ts',
    traps:
      'The stamp BILLS NOBODY: booking_fee_open_lock_charge still skips a row with no marketplace_vendor_id, so a matched-but-unclaimed record is attributed, never charged. Rule B counts a view only if it came from a sourced surface BEFORE the record was made (vendor_profile_views.viewed_at < event_manual_vendors.created_at); a match dismissed with "Not them?" is never stamped. Couples are never told any of it (owner 2026-10-12).',
  },
  {
    /**
     * Inspiration parts ↔ the taxonomy (PLAN `admin_inspiration_groups_2026-10-25` step ①). A part's
     * suppliers are tier-2 categories — its home plus "also from" — never a list of its own.
     *
     * 🔑 STEP ② FLIPPED THE PHOTO CLAIMS: the board's 29-key CHECK (`event_inspiration_assets_slot_key_check_v3`)
     * is gone and `event_inspiration_assets.slot_key` is an FK into inspiration_parts; the supplier gallery's
     * polymorphic `asset_subtype` is held by the trigger `moodboard_library_assets_subtype_is_a_part`.
     */
    id: 'J55',
    claims: [
      { kind: 'table', table: 'inspiration_parts' },
      { kind: 'table', table: 'inspiration_part_categories' },
      { kind: 'fk', table: 'inspiration_parts', column: 'home_category_id', references: 'service_categories' },
      { kind: 'fk', table: 'inspiration_part_categories', column: 'slot_key', references: 'inspiration_parts' },
      { kind: 'fk', table: 'inspiration_part_categories', column: 'category_id', references: 'service_categories' },
      { kind: 'unique', table: 'inspiration_part_categories', columns: ['slot_key', 'category_id'] },
      { kind: 'column', table: 'inspiration_parts', column: 'hidden' },
      { kind: 'column', table: 'inspiration_part_categories', column: 'sort_order' },
      { kind: 'check', table: 'inspiration_parts', name: 'inspiration_parts_part_has_a_home', mentions: 'home_category_id' },
      { kind: 'fk', table: 'event_inspiration_assets', column: 'slot_key', references: 'inspiration_parts' },
      { kind: 'no_column', table: 'inspiration_parts', column: 'deleted_at' },
    ],
    chain: 20,
    pair: ['TYPE-INSPIRATION-PARTS', 'TYPE-TAXONOMY'],
    title: 'Inspiration part ↔ Taxonomy (a part is filled by tier-2 categories)',
    joint: 'inspiration_part_categories',
    cardinality: 'Each part: one home category (NOT NULL unless kind = system) + zero or more also-categories; a category fills many parts',
    implementedBy: 'inspiration_parts.home_category_id → service_categories ON DELETE RESTRICT · inspiration_part_categories (slot_key, category_id, sort_order) — slot_key CASCADE, category_id RESTRICT',
    writtenBy: 'migration 20271287668170 (the seed, generated from MOODBOARD_SLOT_KEYS + MOODBOARD_SLOT_TRADES by scripts/gen-inspiration-parts-seed.ts); the admin\u2019s Categories page from step ③ (not built yet)',
    guardedBy: 'RLS — authenticated SELECT only (anon holds no grant; no write policy — writes go through the service role, as /admin/categories writes service_categories) · trigger inspiration_part_category_is_tier_2 on both tables · inspiration_parts_before_update (the key is permanent) · inspiration_parts_refuse_delete_with_photos (SECURITY DEFINER, counts both photo tables) · tests/db/inspiration-parts-seed-equals-the-consts.db.test.ts',
    traps: 'Since ③a (20271291224109) inspiration_part_categories is NOT READ by the app: getInspirationParts() reads the view inspiration_part_categories_derived (derived from inspiration_part_services, J56), and the trigger inspiration_part_services_keep_categories rewrites this table from the same derivation on every link or re-home, only so a revert of the app stays correct \u2014 ③c drops it. Since ③0-b no reader defaults to the consts (lib/no-part-reader-silently-reads-the-seed.test.ts). The also-categories\u2019 ORDER is data (the first tile a shop matches is the one printed on the credit), so a reader must ORDER BY sort_order. `palette` is kind = system with no home and is hidden: no shop fills it.',
  },
  {
    /**
     * 🌳 A PART LINKS SERVICES (③a — owner 2026-10-26, DECISION_LOG "APPROVED — BUILD THE TAXONOMY" decision (3); corpus
     * PLAN `admin_taxonomy_four_levels_2026-10-26` § 3). One row per (part, canonical_service): the SAME key a shop puts
     * on its service card, so "who may add a photo to this part" is answered by what a shop already says about itself —
     * no category hop. The part keeps exactly one HOME category (its heading); its other categories are DERIVED from
     * these rows (`inspiration_part_categories_derived`).
     *
     * 🔑 BACKFILLED BYTE-IDENTICAL: each part's home + also-categories expanded to their services (385 rows on the
     * replay; the same 385 measured read-only on prod, 2026-10-26) — tests/db/part-eligibility-is-unchanged-by-the-move.db.test.ts.
     */
    id: 'J56',
    claims: [
      { kind: 'table', table: 'inspiration_part_services' },
      { kind: 'fk', table: 'inspiration_part_services', column: 'slot_key', references: 'inspiration_parts' },
      { kind: 'fk', table: 'inspiration_part_services', column: 'canonical_service', references: 'canonical_service_taxonomy' },
      { kind: 'unique', table: 'inspiration_part_services', columns: ['slot_key', 'canonical_service'] },
      { kind: 'column', table: 'inspiration_part_services', column: 'sort_order' },
      // The home stays ONE category on the part — the link table never names a category.
      { kind: 'no_column', table: 'inspiration_part_services', column: 'category_id' },
    ],
    chain: 20,
    pair: ['TYPE-INSPIRATION-PARTS', 'TYPE-TAXONOMY'],
    title: 'Inspiration part ↔ Service (who may add a photo — the services a shop sells)',
    joint: 'inspiration_part_services',
    cardinality: 'Many-to-many: a part links zero or more services (zero is a gap, not an error — the home is still required); a service feeds many parts',
    implementedBy: 'inspiration_part_services (slot_key → inspiration_parts ON DELETE CASCADE, canonical_service → canonical_service_taxonomy ON DELETE RESTRICT, sort_order = the credit’s order) · view inspiration_part_categories_derived (security_invoker) over inspiration_part_derived_categories_all()',
    writtenBy: 'migration 20271291224109 (the backfill, into an empty table only); the admin’s Categories page Services ▾ from ③b (not built yet) — through the service role',
    guardedBy: 'RLS at CREATE TABLE — authenticated SELECT only (anon no grant; no write policy) · triggers inspiration_part_services_keep_categories + inspiration_parts_rehome_keeps_categories double-write inspiration_part_categories · tests/db/part-eligibility-is-unchanged-by-the-move.db.test.ts (old = new, the derivation, the double write, RLS, FKs) · tests/db/a-supplier-suggests-only-to-its-own-parts.db.test.ts (the suggestion door reads these rows)',
    traps: 'Re-homing a part moves its HEADING, not its door: who may add a photo is these rows alone. A service added to the taxonomy reaches NO part until an admin links it. The derived categories are “every service linked” first, then a linked service’s own tile — NOT the plan’s literal “home ∪ tile_id of the services”, which would have renamed the trades of all 11 attire parts on ship day (the Filipiniana & Barongs cross-view has no tile of its own). The cross-view’s ten keys still live in inspiration_category_service_pairs() until ③0-a writes them as secondary_tiles rows.',
  },
  {
    /**
     * 👀 WHO'S HERE (owner 2026-10-29: *"which guest is viewing the event hub?"*; migration 20271295895751). The Event
     * Hub's opens, as the event's team sees them on Home: a guest NAMED only through their own pass, everyone else a
     * number per quarter-hour. The dashboard half (the team on it now) is Realtime presence and stores nothing.
     *
     * 🔑 CLAIMED AS ABSENCES: the stranger counter has no person, cookie, hash or device column — the day someone adds
     * one this joint goes red and the privacy question gets asked again.
     */
    id: 'J58',
    claims: [
      { kind: 'table', table: 'hub_guest_views' },
      { kind: 'table', table: 'hub_visitor_buckets' },
      { kind: 'fk', table: 'hub_guest_views', column: 'guest_id', references: 'guests' },
      { kind: 'fk', table: 'hub_guest_views', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'hub_visitor_buckets', column: 'event_id', references: 'events' },
      { kind: 'column', table: 'hub_guest_views', column: 'last_seen_at' },
      { kind: 'column', table: 'hub_visitor_buckets', column: 'bucket_start' },
      { kind: 'column', table: 'hub_visitor_buckets', column: 'opens' },
      { kind: 'check', table: 'hub_visitor_buckets', name: 'hub_visitor_buckets_quarter_chk', mentions: 'bucket_start' },
      { kind: 'no_column', table: 'hub_visitor_buckets', column: 'guest_id' },
      { kind: 'no_column', table: 'hub_visitor_buckets', column: 'user_id' },
      { kind: 'no_column', table: 'hub_visitor_buckets', column: 'visitor' },
      { kind: 'no_column', table: 'hub_guest_views', column: 'user_id' },
    ],
    chain: 3,
    pair: ['TYPE-EVENTS', 'TYPE-GUESTS'],
    title: 'Event ↔ Guest (who is viewing the Event Hub — Today › Who’s here)',
    joint: 'hub_guest_views',
    cardinality:
      'One row per guest (their last open, moved at most once per 30 minutes) · one counter per event per quarter-hour for everyone else · both kept a day',
    implementedBy:
      'hub_guest_views (guest_id PK → guests CASCADE · event_id · last_seen_at) + hub_visitor_buckets (event_id · bucket_start = a 15-minute bin · opens). Read by event_hub_viewers(event, window) — SECURITY INVOKER, one call, the Home card (home-whos-here-card.tsx). The team half is the private presence channel event-team:{event_id} (event-team-presence.tsx, joined once by the event layout), authorised by event_team_presence_can_access()',
    writtenBy:
      'ONLY record_hub_view(event, guest) — SECURITY DEFINER, service role only — from POST /api/hub/seen, which the hub page fires once after it draws (hub-seen-beacon.tsx, once per device per 30 minutes). The guest id comes from the verified pass, never the body; the team’s own looks are dropped',
    guardedBy:
      'RLS at CREATE TABLE: SELECT for the team (current_couple_event_ids ∪ current_moderator_event_ids) and, for a named row, only where the caller may read that guest (the guests policies); no INSERT/UPDATE/DELETE grant to any browser role · tests/db/who-is-viewing-the-hub.db.test.ts · lib/whos-here.test.ts',
    traps:
      'The card’s window is the debounce (30 min), never less — a 15-minute window would drop a guest who is still looking. The beacon path is exempt from the hub cache-bust cookie (HUB_BUST_EXEMPT_PATHS); without it every open would cost that guest their cached hub. HUB_VIEWS_DISABLED=1 is the kill switch.',
  },
  {
    /**
     * 📷 PAPIC SHOOTS INTO A CHAPTER (owner 2026-11-01, DECISION_LOG "THE PAPIC CARD ON HOME SHOOTS INTO A CHAPTER";
     * migration 20271300249267). A capture — a guest's or a seat camera's — belongs to a chapter (a top-level schedule
     * block); the host's two acts on a chapter (Start now, the card's pick) sit beside it. The window is the chapter's own
     * start → end and who may shoot is its own photo_who — no second copy of either.
     */
    id: 'J60',
    claims: [
      { kind: 'table', table: 'papic_chapter_captures' },
      { kind: 'fk', table: 'papic_chapter_captures', column: 'block_id', references: 'event_schedule_blocks' },
      { kind: 'fk', table: 'papic_chapter_captures', column: 'guest_capture_id', references: 'papic_guest_captures' },
      { kind: 'fk', table: 'papic_chapter_captures', column: 'seat_photo_id', references: 'papic_photos' },
      { kind: 'fk', table: 'papic_chapter_captures', column: 'event_id', references: 'events' },
      { kind: 'check', table: 'papic_chapter_captures', name: 'papic_chapter_captures_one_capture', mentions: 'seat_photo_id' },
      { kind: 'table', table: 'papic_chapter_windows' },
      { kind: 'fk', table: 'papic_chapter_windows', column: 'block_id', references: 'event_schedule_blocks' },
      { kind: 'column', table: 'papic_chapter_windows', column: 'opened_early_at' },
      { kind: 'column', table: 'papic_chapter_windows', column: 'picked' },
      // One fact, one column: who may shoot is the chapter's own photo rule, and its window its own times.
      { kind: 'column', table: 'event_schedule_blocks', column: 'photo_who' },
      { kind: 'no_column', table: 'papic_chapter_windows', column: 'photo_who' },
      { kind: 'no_column', table: 'papic_chapter_windows', column: 'start_at' },
    ],
    chain: 21,
    pair: ['TYPE-PAPIC', 'TYPE-RUNOFSHOW'],
    title: 'Papic capture → Chapter (the chapter Papic shoots into)',
    joint: 'papic_chapter_captures',
    cardinality: 'A capture may sit in more than one chapter (how = added, Memories — Step 7); one picked chapter per event',
    implementedBy:
      'papic_chapter_captures (block_id → event_schedule_blocks CASCADE · guest_capture_id → papic_guest_captures CASCADE · seat_photo_id → papic_photos CASCADE, exactly one) + papic_chapter_windows (block_id PK · opened_early_at · picked). Read by papic_event_chapters(event) — SECURITY INVOKER, one call — for the Home card (papic-chapter-row.tsx) and the cameras (papicCameraChapter)',
    writtenBy:
      'Links: ONLY the capture lanes, on the service role — /api/papic/guest-capture (record) and recordSeatCapture — after papic_chapter_capture_refusal said yes at the shutter. Windows: the couple, from the card (studio/papic/chapter-actions.ts)',
    guardedBy:
      'A BEFORE trigger re-asks papic_chapter_capture_refusal for every captured link (the window, judged by the capture’s own captured_at, and the chapter’s photo_who); no INSERT grant on the links to any browser role; windows written by the couple only (RLS) · tests/db/papic-shoots-into-a-chapter.db.test.ts · lib/papic-chapter.test.ts',
    traps:
      'Deleting a CHAPTER deletes its links, never a photo — they fall back to Unsorted (ruled 1 Nov). A refused chapter never loses a shot when the camera was open anyway: it lands event-wide (papicChapterCaptureDecision). Not yet: the photo-URL membership check, Memories by chapter, and the moment-delete count (Step 7).',
  },
  {
    /**
     * 🎟 A SUPPLIER'S SCAN CLAIMS A GUEST'S SERVICE (migration 20271320327933). One function writes every claim
     * (`supplier_scan_claim`, SECURITY DEFINER) after asking the shop, the booking, the booked service, the scanner and
     * the guest; the number moves under the counter row's lock in the same transaction.
     */
    id: 'J61',
    claims: [
      { kind: 'table', table: 'supplier_scan_settings' },
      { kind: 'fk', table: 'supplier_scan_settings', column: 'coverage_id', references: 'vendor_coverages' },
      { kind: 'fk', table: 'supplier_scan_settings', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'check', table: 'supplier_scan_settings', name: 'supplier_scan_settings_mode_check', mentions: 'mode' },
      // ✍ The supplier's one line on each guest's stub, per service (20271381536499, owner 2026-12-08): written by the
      // shop through this table's own RLS (set_stub_line), read by event_claim_stub_services; one stub line at most.
      { kind: 'column', table: 'supplier_scan_settings', column: 'stub_line' },
      { kind: 'check', table: 'supplier_scan_settings', name: 'supplier_scan_settings_stub_line_check', mentions: 'stub_line' },
      { kind: 'table', table: 'supplier_scan_counters' },
      { kind: 'fk', table: 'supplier_scan_counters', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'supplier_scan_counters', column: 'coverage_id', references: 'vendor_coverages' },
      { kind: 'table', table: 'supplier_scan_claims' },
      { kind: 'fk', table: 'supplier_scan_claims', column: 'coverage_id', references: 'vendor_coverages' },
      { kind: 'fk', table: 'supplier_scan_claims', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'supplier_scan_claims', column: 'scan_number' },
      { kind: 'check', table: 'supplier_scan_claims', name: 'supplier_scan_claims_method_check', mentions: 'method' },
      // Souvenirs: the couple's own record, extended — never a second souvenir table.
      { kind: 'fk', table: 'guest_souvenir_claims', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'guest_souvenir_claims', column: 'coverage_id', references: 'vendor_coverages' },
      { kind: 'column', table: 'guest_souvenir_claims', column: 'scan_number' },
      // The claim keeps no copy of the guest's name — the first name is read live (supplier_scan_first_name).
      { kind: 'no_column', table: 'supplier_scan_claims', column: 'guest_name' },
      // Ordered → Received (slice 2): the claim's state, and "#0042 is ready" as ONE guest's line in the one channel.
      { kind: 'check', table: 'supplier_scan_claims', name: 'supplier_scan_claims_state_check', mentions: 'state' },
      { kind: 'column', table: 'supplier_scan_claims', column: 'ready_at' },
      { kind: 'column', table: 'coordinator_broadcasts', column: 'target_guest_id' },
      { kind: 'check', table: 'coordinator_broadcasts', name: 'coordinator_broadcasts_supplier_is_one_guest', mentions: 'target_guest_id' },
      // Group session (slice 3): one shot = one number for everyone in it, with its prints.
      { kind: 'table', table: 'supplier_scan_sessions' },
      { kind: 'fk', table: 'supplier_scan_sessions', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'supplier_scan_sessions', column: 'coverage_id', references: 'vendor_coverages' },
      { kind: 'fk', table: 'supplier_scan_claims', column: 'session_id', references: 'supplier_scan_sessions' },
      { kind: 'check', table: 'supplier_scan_sessions', name: 'supplier_scan_sessions_state_check', mentions: 'state' },
      { kind: 'column', table: 'supplier_scan_sessions', column: 'prints' },
      // Roaming (slice 4) is the same shot with no station — one CHECK names both.
      { kind: 'check', table: 'supplier_scan_sessions', name: 'supplier_scan_sessions_mode_check', mentions: 'mode' },
      // ⭐ Slice 5: a guest's optional review after "received" is written into the ONE guest-review store
      // (vendor_guest_reviews, owner 2026-11-06); the scanner keeps only its "Not now" — one row per event · guest · shop.
      { kind: 'table', table: 'supplier_scan_review_skips' },
      // 📸 A shot holds its photos (27 Dec 2026): a supplier's own camera per person per event, and which shot a photo is
      // of. ONE writer, supplier_shot_record: shop wallet spend + papic_photos row + this link + the guests' tags, or none.
      { kind: 'table', table: 'supplier_shot_cameras' },
      { kind: 'fk', table: 'supplier_shot_cameras', column: 'seat_id', references: 'paparazzi_seats' },
      { kind: 'fk', table: 'supplier_shot_cameras', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'table', table: 'supplier_shot_photos' },
      { kind: 'fk', table: 'supplier_shot_photos', column: 'photo_id', references: 'papic_photos' },
      { kind: 'fk', table: 'supplier_shot_photos', column: 'session_id', references: 'supplier_scan_sessions' },
      // Sent · Seen: the guests' tags on those photos, and when each guest first opened it in Memories of you.
      { kind: 'column', table: 'photo_tags', column: 'seen_at' },
      { kind: 'fk', table: 'supplier_scan_review_skips', column: 'vendor_profile_id', references: 'vendor_profiles' },
    ],
    chain: 22,
    pair: ['TYPE-SUPPLIER-SCANS', 'TYPE-GUESTS'],
    title: 'Supplier scan → Guest (one claim, one shared number)',
    joint: 'supplier_scan_claims',
    cardinality: 'Once and Ordered → Received: one claim per guest per service per event (partial unique); Unlimited: a claim per scan; Group session: one number per shot (supplier_scan_sessions), one claim per guest per shot. The number is per service per event and kept through ordered → ready → received',
    implementedBy:
      'supplier_scan_claims (composite (event_id, guest_id) → guests CASCADE · coverage_id → vendor_coverages · scan_number from supplier_scan_counters) — or, for a souvenir service (supplier_scan_is_souvenir), the couple’s guest_souvenir_claims row with vendor_profile_id · coverage_id · scan_number',
    writtenBy:
      'ONLY supplier_scan_claim(event, coverage, token, method) — SECURITY DEFINER, called by app/_actions/supplier-scan-actions.ts (op claim) from the Event Hub’s Scanner view. Settings: the shop, under its own RLS (op set_scanner, Shop › Services). Ready: supplier_scan_ready(event, service, number) — moves the number’s ordered claims to ready AND writes one coordinator_broadcasts row per guest (target_guest_id, sender_role supplier; the words built in SQL). Removal: Setnayan admin only (op admin_remove, audited)',
    guardedBy:
      'supplier_scan_shop_for: the shop’s owner/team or its live day-of grantee, then supplier_scan_service_booked (the booked rule, written once, 20271381536499): booked (booked_event_vendor_statuses()), the service among the booking’s requested services when it names any, scanner ON; the token a listed guest of THIS event · no browser write policy on claims or counters · suppliers have no SELECT on claims (counts via supplier_scan_tally) · tests/db/a-supplier-scan-claims-once.db.test.ts · lib/supplier-scan.test.ts',
    traps:
      'A guest’s review after “received” is NOT a scanner table: the pop-up writes through the one guest-review writer (submitGuestReview → vendor_guest_review_submit, which admits a received supplier_scan_claims row for that shop) into vendor_guest_reviews — one store, one “From guests” section, public at once, admin Hide/Show (owner 2026-11-06). The scanner keeps only supplier_scan_review_skips (“Not now”, service role). A souvenir is ONE pile per event (guest_souvenir_claims.guest_id is UNIQUE): the couple’s desk and a souvenir supplier count the same giveaway, so two different souvenir suppliers at one event would share it. A removal leaves its number unused — the gap is the visible mark of a correction. 🎟 The guest’s claim stubs (owner 2026-12-07) are NOT a table: event_claim_stub_services(event) — service role only, asking the same supplier_scan_service_booked — lists the booked services with the scanner on (“To claim”), each with its shop’s own logo and saved crop (vendor_profiles.logo_url, for the stub’s face; owner 2026-12-08), and lib/guest-claim-stubs.server.ts joins it to the guest’s own claims (readGuestScanNumbers) and the supplier’s moment through the guests’ schedule fence; on the event day the guest’s phone asks the same reader again through /api/guest/stubs (the guest’s own session, no-store) so a stub tears while they look. The supplier reads only the guest’s FIRST name (owner 2026-11-05), from supplier_scan_first_name — the booked shop, only after its claim is recorded; a host-approved coordinator sees the full name only because the action re-reads the guest row under their own RLS.',
  },
  {
    /**
     * 📝 A SHOP'S FORMS REACH ONE EVENT'S ANSWERS (THE ONE BUILD lane C3, migration 20271325118550). A shop keeps a
     * library of forms; a form is sent to ONE event (by hand from the client's Forms page, or on booking for the cards
     * it is linked to), and the couple answers in the shipped `event_question_answers`.
     */
    id: 'J62',
    claims: [
      { kind: 'table', table: 'vendor_forms' },
      { kind: 'fk', table: 'vendor_forms', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'vendor_forms', column: 'retired_at' },
      // 📋 Piece 3a (20271340142149): an edit from a client's page saves a NEW form kept with that event.
      { kind: 'column', table: 'vendor_forms', column: 'in_library' },
      { kind: 'fk', table: 'vendor_forms', column: 'for_event_id', references: 'events' },
      { kind: 'fk', table: 'vendor_forms', column: 'edited_from_form_id', references: 'vendor_forms' },
      { kind: 'fk', table: 'vendor_questions', column: 'form_id', references: 'vendor_forms' },
      { kind: 'column', table: 'vendor_questions', column: 'item_kind' },
      { kind: 'column', table: 'vendor_questions', column: 'answer_type' },
      { kind: 'column', table: 'vendor_questions', column: 'is_required' },
      { kind: 'check', table: 'vendor_questions', name: 'vendor_questions_item_kind_chk', mentions: 'item_kind' },
      { kind: 'check', table: 'vendor_questions', name: 'vendor_questions_answer_type_chk', mentions: 'answer_type' },
      { kind: 'table', table: 'vendor_form_service_links' },
      { kind: 'fk', table: 'vendor_form_service_links', column: 'form_id', references: 'vendor_forms' },
      { kind: 'fk', table: 'vendor_form_service_links', column: 'vendor_service_id', references: 'vendor_services' },
      { kind: 'table', table: 'event_form_sends' },
      { kind: 'fk', table: 'event_form_sends', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'event_form_sends', column: 'form_id', references: 'vendor_forms' },
      { kind: 'fk', table: 'event_form_sends', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'event_form_sends', column: 'thread_id', references: 'chat_threads' },
    ],
    chain: 7,
    pair: ['TYPE-VENDORS', 'TYPE-EVENTS'],
    title: 'Shop → its forms → the event’s answers',
    joint: 'event_form_sends',
    cardinality: 'A shop has many forms (vendor_forms); a form is many vendor_questions rows (form_id); a form is sent to an event at most once (PK event_id, form_id) and linked to many of the shop’s cards (vendor_form_service_links)',
    implementedBy:
      'vendor_forms (the library, one per shop row) · vendor_questions.form_id (the form’s items, with item_kind · answer_type · is_required) · vendor_form_service_links (form ↔ card) · event_form_sends (which forms reached which event, and by whom)',
    writtenBy:
      'formsAction (app/vendor-dashboard/forms/actions.ts — op save · use · send · retire) under the shop’s own RLS; sendLinkedFormsForBooking — lib/vendor-forms-on-booking.server.ts, reached only through runDepositAcknowledgedEffects once the deposit is acknowledged — service role, for the forms linked to the booked cards',
    guardedBy:
      'vendor_forms_owner_all / vendor_form_service_links_owner_all (the shop, or admin) · event_form_sends_vendor_insert (the shop, sent_by supplier, with a thread to that event) · vendor_forms_sent_couple_select + event_question_answers_form_sent_vendor_select (only a SENT form is read across the pair) · tests/db/a-form-reaches-only-its-event.db.test.ts · Piece 3a: vendor_forms_event_scope_guard + event_form_sends_own_event_guard + vendor_form_service_links_in_library_guard (an event-only form is sent only into its event, links to no card, and a library form leaves only by retiring) · tests/db/an-edited-form-stays-with-its-event.db.test.ts',
    traps:
      'vendor_questions.form_id NULL is the SHIPPED question set (the pre-forms questions) — every shipped reader filters it, and a reader that forgets returns a form’s items as if they were the shop’s standing questions. A retired form (retired_at set) leaves the library and is never sent on booking — both readers filter retired_at IS NULL (lib/vendor-forms.server.ts, lib/vendor-forms-on-booking.server.ts).',
  },
  {
    /**
     * 🗂 THE TAXONOMY SUGGESTS FORMS (THE ONE BUILD lane C3, migration 20271325118550). Admin keeps form templates and
     * which category suggests which; a shop starts a form from one (`vendor_forms.from_template_key`).
     */
    id: 'J63',
    claims: [
      { kind: 'table', table: 'form_templates' },
      { kind: 'fk', table: 'form_templates', column: 'updated_by', references: 'users' },
      { kind: 'table', table: 'category_form_suggestions' },
      { kind: 'fk', table: 'category_form_suggestions', column: 'category_id', references: 'service_categories' },
      { kind: 'fk', table: 'category_form_suggestions', column: 'template_key', references: 'form_templates' },
      { kind: 'column', table: 'vendor_forms', column: 'from_template_key' },
    ],
    chain: 8,
    pair: ['TYPE-SERVICES', 'TYPE-TAXONOMY'],
    title: 'Category → suggested forms',
    joint: 'category_form_suggestions',
    cardinality: 'Many-to-many · PK (category_id, template_key) — a category suggests many templates; a template is suggested by many categories',
    implementedBy: 'form_templates (template_key PK, items, is_active) · category_form_suggestions (category ↔ template, sort_order)',
    writtenBy: 'formSuggestionsAction (app/admin/categories/form-suggestion-actions.ts — op template_new · suggest_add · suggest_remove), admin only, service role',
    guardedBy: 'form_templates_admin_write / category_form_suggestions_admin_write (is_admin) · authenticated holds SELECT only (INSERT/UPDATE/DELETE revoked)',
    traps:
      'vendor_forms.from_template_key is a plain TEXT copy, not an FK — a shop’s form keeps its items when the template changes or is retired; nothing reads it back yet (Root map never-read).',
  },
  {
    /**
     * 🚩 A SUPPLIER'S REPORT SAYS WHERE IT CAME FROM (THE ONE BUILD lane C3, migration 20271325290605). The client's
     * Report page writes into the ONE admin inbox (`help_messages`), with the shop and the event it was sent from.
     */
    id: 'J64',
    claims: [
      { kind: 'fk', table: 'help_messages', column: 'origin_vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'help_messages', column: 'origin_event_id', references: 'events' },
      { kind: 'column', table: 'help_messages', column: 'origin_page' },
      { kind: 'check', table: 'help_messages', name: 'help_messages_origin_page_chk', mentions: 'origin_page' },
    ],
    chain: 7,
    pair: ['TYPE-VENDORS', 'TYPE-EVENTS'],
    title: 'Shop → report on an event → admin inbox',
    joint: 'help_messages',
    cardinality: 'Many reports per shop per event; each one help_messages row (origin_* NULL for a /help message)',
    implementedBy: 'help_messages.origin_vendor_profile_id · origin_event_id · origin_page (both FKs ON DELETE SET NULL)',
    writtenBy: 'submitSupplierReport (app/vendor-dashboard/clients/[eventId]/report-actions.ts), with an in-app supplier_report notice to admins (no email)',
    guardedBy:
      'the help_messages_origin_guard trigger (guard_help_message_origin): a row WITH an origin must name the caller’s OWN shop and an event that shop has a chat_threads row with, and its user_id is forced to the signed-in caller · help_messages_origin_page_chk · tests/db/a-report-names-only-your-shop.db.test.ts',
    traps:
      'help_messages is also the public /help inbox: help_messages_anyone_insert (WITH CHECK true, admits anon) is load-bearing, so a POLICY cannot guard the new columns (policies are OR’ed) — the trigger is the guard. A row with no origin (every /help insert) passes it untouched.',
  },
  {
    /**
     * 🔖 A BOOKED QR CARRIES THE WHOLE PURCHASE (Supplier Build 2 lane E, migration 20271328327292; DECISION_LOG
     * 2026-11-03). A shop issues a Booked QR (`vendor_locked_qr_tokens`) with its quote lines; the couple's scan
     * (`vendor_claim_locked_qr`) books the shop onto the event AND copies those lines, as stored, into ONE accepted
     * `vendor_proposals` row that names the code it came from. That FK is what made the token table spine-referenced.
     */
    id: 'J65',
    claims: [
      { kind: 'table', table: 'vendor_locked_qr_tokens' },
      { kind: 'fk', table: 'vendor_locked_qr_tokens', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'vendor_locked_qr_tokens', column: 'quote_line_items' },
      { kind: 'column', table: 'vendor_locked_qr_tokens', column: 'client_name' },
      { kind: 'fk', table: 'vendor_proposals', column: 'locked_qr_token_id', references: 'vendor_locked_qr_tokens' },
    ],
    chain: 2,
    pair: ['TYPE-VENDORS', 'TYPE-PROPOSAL'],
    title: 'Shop → Booked QR → accepted quote (copied at the scan)',
    joint: 'vendor_locked_qr_tokens',
    cardinality: 'A shop issues many codes; each code is claimed once and writes at most ONE accepted quote (vendor_proposals.locked_qr_token_id is UNIQUE)',
    implementedBy:
      'vendor_locked_qr_tokens.vendor_profile_id · .quote_line_items · vendor_proposals.locked_qr_token_id (ON DELETE SET NULL), written by vendor_claim_locked_qr step (c2)',
    writtenBy: 'the shop’s Booked QR generator (issueLockedQr) writes the code; vendor_claim_locked_qr (SECURITY DEFINER) writes the quote',
    guardedBy:
      'vendor_proposals_locked_qr_token_uniq (one code, one quote) · the a_quote_names_its_booked_qr_only_by_the_claim trigger (a browser role may not set or change locked_qr_token_id) · tests/db/booked-qr-claim-copies-the-quote.db.test.ts',
    traps:
      'A code issued before #34 has no lines and writes NO quote — never invent one from the Total. The claim supersedes the shop’s earlier live quotes on the event first, so exactly one accepted quote states the deal; a reader that assumes the conversation wrote the accepted quote is wrong for a QR booking.',
  },
  {
    /**
     * 🔔 A NOTICE IS ADDRESSED TO A PERSON, AND MAY KNOW ITS EVENT (iteration 0028; event_id from migration
     * 20271238868040 "notifications know their event"). Before this joint `notifications` was on no node, so both
     * notification screens — the couple's /dashboard/notifications and the supplier's /vendor-dashboard/notifications —
     * sat unmapped on the Root map.
     *
     * 🔑 CLAIMED AS AN ABSENCE TOO: there is no vendor_id. A supplier's notices are their own as a PERSON (read by
     * user_id = auth.uid()), never the shop's — a team member does not see another member's bell.
     */
    id: 'J66',
    claims: [
      { kind: 'table', table: 'notifications' },
      { kind: 'fk', table: 'notifications', column: 'user_id', references: 'users' },
      { kind: 'fk', table: 'notifications', column: 'event_id', references: 'events' },
      { kind: 'column', table: 'notifications', column: 'type' },
      { kind: 'column', table: 'notifications', column: 'related_url' },
      { kind: 'column', table: 'notifications', column: 'read_at' },
      { kind: 'no_column', table: 'notifications', column: 'vendor_id' },
      { kind: 'no_column', table: 'notifications', column: 'thread_id' },
    ],
    chain: 1,
    pair: ['TYPE-USERS', 'TYPE-EVENTS'],
    title: 'User ↔ Event (a notice to one person, about one event or none)',
    joint: 'notifications',
    cardinality: 'Many notices per person; each names at most one event (event_id is NULL for a notice about no event)',
    implementedBy:
      'notifications (user_id → users ON DELETE CASCADE · event_id → events ON DELETE SET NULL · type · title · body · related_url · read_at). Read by fetchOwnNotifications (lib/notifications.ts) on both notification screens',
    writtenBy:
      'ONLY emitNotification (lib/notification-emit.ts), on the service role — there is no INSERT policy. The recipient flips read_at (notification-actions.ts: mark one / mark all read)',
    guardedBy:
      'RLS: notifications_recipient_read (SELECT) and notifications_recipient_update (UPDATE), both user_id = auth.uid(); no INSERT or DELETE policy for any browser role',
    traps:
      'event_id is SET NULL, not CASCADE, on purpose — deleting an event keeps its order and payment notices (sever_event_connections avoided exactly that sweep). Rows from before 20271238868040 got event_id only where related_url carried a real event uuid, so a NULL event_id does not prove a notice is about no event.',
  },
  {
    /**
     * ✋ A SUPPLIER PROPOSES; A HOST OR THE COORDINATOR DECIDES (owner 8 Nov 2026: *"only coordinator and hosts has the
     * final say. so any supplier that is not a coordinator still has to request a host or coordinator to accept the
     * change"*; migrations 20271329284628 · 20271329978605 · 20271330396757 · 20271331202840). A booked supplier asks
     * for parts (`event_access_requests`, now answerable by the booked coordinator when the asker is not one), and a
     * granted non-coordinator's edit to the guest list, the seat plan or the suppliers is a row here until accepted.
     */
    id: 'J67',
    claims: [
      { kind: 'table', table: 'event_change_requests' },
      { kind: 'fk', table: 'event_change_requests', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'event_change_requests', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'event_change_requests', column: 'payload' },
      { kind: 'check', table: 'event_change_requests', name: 'event_change_requests_payload_ok', mentions: 'payload' },
      { kind: 'check', table: 'event_change_requests', name: 'event_change_requests_op_in_area', mentions: 'area' },
      { kind: 'column', table: 'event_access_requests', column: 'answerable_by_coordinator' },
      // 🧭 Seat follows card (owner 30 Nov 2026): the booked card is the link `booking_is_a_coordinators` reads.
      { kind: 'fk', table: 'event_vendors', column: 'service_id', references: 'vendor_services' },
      { kind: 'fk', table: 'event_moderators', column: 'opened_by_event_vendor_id', references: 'event_vendors' },
    ],
    chain: 2,
    pair: ['TYPE-VENDORS', 'TYPE-EVENTS'],
    title: 'Booked supplier → asks for parts · proposes changes → a host or the coordinator decides',
    joint: 'event_change_requests',
    cardinality: 'Many asks and many proposed changes per supplier per event; each change names ONE guest, table move or supplier row',
    implementedBy:
      'event_access_requests.answerable_by_coordinator (forced at ask time) · event_change_requests (area · op · target_id · whitelisted payload) · moderator_area_level caps a supplier seat at view (supplier_proposes_only_for)',
    writtenBy:
      'askHostForAccess (the ask) · answerAccessRequest → answer_area_access_request (the answer, host or coordinator) · changeRequestAction (propose / withdraw / answer → answer_event_change_request, applied in place)',
    guardedBy:
      'is_booked_coordinator (the ONE coordinator fact, per booking: booking_is_a_coordinators — the shop list OR the booked card) · tests/db/the-seat-follows-the-booked-card.db.test.ts · the stamp_access_request_answerer trigger · change_request_payload_ok CHECK · answer_* refuse the asker/proposer and a Limited seat · tests/db/a-supplier-proposes-the-coordinator-decides.db.test.ts',
    traps:
      'A wedding_planner_external SEAT is not the coordinator — the answer door wrote that role for every supplier it let in; the booking is (booked AND booking_is_a_coordinators: the shop’s services OR the card booked, event_vendors.service_id → vendor_services.category — owner 30 Nov 2026 "seat follows card"; asking only the shop list left a lights shop’s booked coordinator card with no seat). A capped seat still STORES edit: read moderator_area_level, never permissions_json, or a screen will promise a write the database refuses.',
  },
  {
    /**
     * 🃏 SERVICE CARD CHECKS — FIX BEFORE CREATE (owner 2026-10-26, DECISION_LOG "SERVICE CARD CHECKS — FIX BEFORE
     * CREATE" + "ONE PHOTO, ONE SERVICE CARD" + "NO PRICE CHECK ON SERVICE CARDS AT ALL"; migration
     * …_service_card_checks_fix_before_create, rebuilt from the stale #6956 whose J57 was taken; J65 went to the Booked QR, J66 to notifications, J67 to event_change_requests #7405). The shipped maker draws
     * each problem on its row and keeps Create / Save shut; the save re-checks and REFUSES — nothing is held or queued.
     * Three checks: claim words (`card_claim_words`, admin data, with a per-shop allowance), the card matches its
     * service (the live taxonomy + reviewed aliases — no new data), and one photo = one service card: a cover/showcase
     * hash names the CARD it is on (`vendor_image_hashes.vendor_service_id`), so a photo already on another card — any
     * shop, this one included — is refused. "It's mine — report it" is a note on the repost-watch row, read as a list.
     */
    id: 'J68',
    claims: [
      { kind: 'table', table: 'card_claim_words' },
      { kind: 'column', table: 'card_claim_words', column: 'phrase' },
      { kind: 'table', table: 'card_claim_word_allowances' },
      { kind: 'fk', table: 'card_claim_word_allowances', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'card_claim_word_allowances', column: 'phrase', references: 'card_claim_words' },
      { kind: 'fk', table: 'vendor_image_hashes', column: 'vendor_service_id', references: 'vendor_services' },
      { kind: 'fk', table: 'vendor_image_hashes', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'check', table: 'vendor_image_hashes', name: 'vendor_image_hashes_surface_check', mentions: 'service_showcase' },
      { kind: 'column', table: 'vendor_image_flags', column: 'supplier_reported_at' },
      { kind: 'column', table: 'vendor_image_flags', column: 'supplier_report_note' },
      { kind: 'unique', table: 'vendor_image_flags', columns: ['flagged_r2_ref', 'source_r2_ref'] },
      { kind: 'no_column', table: 'vendor_services', column: 'held' },
      { kind: 'no_column', table: 'platform_settings', column: 'card_price_band_tolerance' },
    ],
    chain: 2,
    pair: ['TYPE-VENDORS', 'TYPE-SERVICES'],
    title: 'Service card → the checks before Create (claim words · its service · one photo, one card)',
    joint: 'vendor_image_hashes.vendor_service_id',
    cardinality:
      'A photo (by pHash within the admin-set Hamming threshold) is on at most one service card across every shop; each cover/showcase hash names its card (nullable — portfolio and moodboard hashes, dropped photos and deleted cards name none) · a shop holds at most one allowance per word · one report per photo pair (UNIQUE flagged_r2_ref, source_r2_ref)',
    implementedBy:
      'card_claim_words (phrase PK, lower-case, admin-only RLS, seeded with six) · card_claim_word_allowances (vendor_profile_id, phrase) PK, admin-only, CASCADE with the word or the shop · vendor_image_hashes.vendor_service_id → vendor_services ON DELETE SET NULL (a deleted card frees its photos), backfilled for existing cover hashes · vendor_image_flags.supplier_reported_at + supplier_report_note (≤200) · surface service_showcase',
    writtenBy:
      'the seed (the owner\u2019s six words) · the words + allowances editor on /admin/repost-watch (app/admin/repost-watch/actions.ts) · commitVendorService after() — hashAndScanVendorImages names the card on the cover AND showcase hashes, releaseCardPhotos frees a dropped photo · reportCardPhotoAction ("It\u2019s mine — report it", app/vendor-dashboard/services/card-check-actions.ts)',
    guardedBy:
      'RLS: card_claim_words + card_claim_word_allowances admin-only (the maker\u2019s page and the save read them with the service role); vendor_image_hashes / vendor_image_flags admin-only as before · the save re-asks cardCheckRefusal before save_vendor_service · tests/db/a-claim-word-list-is-admin-only.db.test.ts · tests/db/one-photo-one-card-schema.db.test.ts · lib/service-card-checks.test.ts · app/vendor-dashboard/services/the-card-checks-run-before-create.test.ts',
    traps:
      'No price anything — the owner removed it (no column, no setting). A hash blocks another card only while it NAMES one: a hash made before this rule names its card only if the backfill matched its cover; an unhashed or unreadable photo is "unchecked" and lets the card through (fail-open, said on the row). The maker\u2019s photo verdict never carries the other shop — the report action re-asks the match server-side.',
  },
  {
    /**
     * 📁 A SHOP FILES AN EVENT (Piece 3b, migration 20271339773560 · DECISION_LOG 2026-11-12). One stored copy per file
     * per shop (supplier_media, content hash); per event a shop files photos/videos under QUOTED services, documents in
     * "This booking", maps portfolio photos (a pointer, no copy) and collects chat files and links.
     */
    id: 'J69',
    claims: [
      { kind: 'table', table: 'supplier_media' },
      { kind: 'fk', table: 'supplier_media', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'supplier_media', column: 'content_sha256' },
      { kind: 'column', table: 'supplier_media', column: 'taken_at' },
      { kind: 'table', table: 'event_supplier_files' },
      { kind: 'fk', table: 'event_supplier_files', column: 'event_id', references: 'events' },
      { kind: 'fk', table: 'event_supplier_files', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'event_supplier_files', column: 'vendor_service_id', references: 'vendor_services' },
      { kind: 'fk', table: 'event_supplier_files', column: 'media_id', references: 'supplier_media' },
      { kind: 'column', table: 'event_supplier_files', column: 'couple_decision' },
      { kind: 'column', table: 'event_supplier_files', column: 'counts' },
    ],
    chain: 7,
    pair: ['TYPE-VENDORS', 'TYPE-EVENTS'],
    title: 'Shop → its files for one event (quoted services · This booking · mapped portfolio)',
    joint: 'event_supplier_files',
    cardinality:
      'A shop stores each file ONCE (supplier_media UNIQUE shop × sha256); an event holds many event_supplier_files rows per shop; the same stored copy counts for at most ONE row anywhere (partial unique index counts_once); a portfolio photo maps at most once per event',
    implementedBy:
      'supplier_media (the one stored copy, its EXIF taken_at) · event_supplier_files (grp service | booking | linked | unfiled | links; counts · dedupe_of · couple_decision) · the view event_supplier_photos_listed (the ONE listing rule) · couple_decide_supplier_file (the couple’s only write)',
    writtenBy:
      'supplierFilesAction (app/vendor-dashboard/clients/[eventId]/files-actions.ts — op prepare · file · map · refile · remove) under the shop’s own RLS; coupleFilesAction (app/dashboard/[eventId]/vendors/[vendorId]/workspace/files-decide-actions.ts) through couple_decide_supplier_file',
    guardedBy:
      'guard_event_supplier_file (a thread with the event · a service of THIS event’s sent/seen/accepted quote · the shop’s own card and copy · taken_at copied from the copy · counts recomputed every write) · guard_supplier_media_own_folder · column grants (the supplier never writes counts/taken_at/couple_decision) · tests/db/a-supplier-files-an-event-under-its-quoted-services.db.test.ts',
    traps:
      'A portfolio photo shared into a client’s chat or Files is a MAPPING (grp linked, portfolio_ref) — never a supplier_media row and never counted. The listing rule is a VIEW, not a stored flag: a moved event date or a couple’s Hide applies at once. Photos on a portfolio from before this piece have no hash, so a re-upload of one is only caught once it is put on the portfolio through a hashed path (in_portfolio).',
  },
  {
    /**
     * 🏷 THE OFFER CARD (Quote + negotiation · Piece 1 · PR-4, owner 2026-11-12). A supplier drops one of their own
     * Offer Maker offers into the conversation with a Good-until day; the couple taps Apply and the PROPOSAL gets a
     * new version carrying the offer as its own named line. The chat row is the marker (the offered_service_id
     * precedent); "applied" is never a column — it is a later version whose line_items[].offer_id names the offer.
     */
    id: 'J70',
    claims: [
      { kind: 'fk', table: 'chat_messages', column: 'vendor_offer_id', references: 'vendor_offers' },
      { kind: 'column', table: 'chat_messages', column: 'offer_good_until' },
      { kind: 'fk', table: 'vendor_offers', column: 'vendor_profile_id', references: 'vendor_profiles' },
      // Applied is derived from the version's lines, never stored on the message or the quote.
      { kind: 'no_column', table: 'chat_messages', column: 'offer_applied_at' },
      { kind: 'no_column', table: 'vendor_proposals', column: 'applied_offer_id' },
    ],
    chain: 1,
    pair: ['TYPE-THREADS', 'TYPE-PROPOSAL'],
    title: 'Thread → Proposal (an offer dropped in the chat, applied as the quote’s next version)',
    joint: 'chat_messages.vendor_offer_id',
    cardinality:
      'A message names at most one offer (nullable BIGINT → vendor_offers.id, ON DELETE SET NULL) · one apply per offer per quote: the next version carries exactly one line with that offer_id, and an offer never stacks with another on the same quote',
    implementedBy:
      'chat_messages.vendor_offer_id + offer_good_until (migration 20271339379038) · apply_dropped_offer() writes vendor_proposals (a new row with the predecessor’s status) and supersedes the predecessor · lib/offer-drop.ts derives open / applied / expired / ended',
    writtenBy:
      'the drop: the supplier’s own insert (app/_components/chat/cards/offer-calls.ts · dropOfferIntoChat) · the apply: app/_actions/offer-card-actions.ts applyDroppedOffer → apply_dropped_offer (service role only), priced by offersForQuote',
    guardedBy:
      'trigger chat_messages_offer_is_this_suppliers (CARD_NOT_THIS_CONVERSATION · OFFER_NOT_YOURS · OFFER_NEEDS_GOOD_UNTIL · words-only private lines) · apply_dropped_offer refusals (OFFER_DROP_EXPIRED · OFFER_ENDED · NOT_THE_COUPLE · NO_LIVE_QUOTE · QUOTE_EXPIRED · DEAL_LOCKED · ALREADY_APPLIED · NOT_BETTER · BAD_VERSION · PAID_ROW_CHANGED) · tests/db/a-dropped-offer-is-a-card-the-couple-applies.db.test.ts · lib/offer-drop.test.ts',
    traps:
      'vendor_offers keys on id BIGSERIAL (its public_id is the S89D- text the line_items carry), so the marker is BIGINT, not UUID. A couple reads only a switched-on offer of a published shop: an ended offer is unreadable to them, so the card reads "ended" from a set marker it cannot follow — never "removed". The apply writes the SAME status the predecessor had (sent stays sent, accepted stays accepted) and supersedes directly — supersede_prior_vendor_proposals is the supplier’s door and would reset an acceptance.',
  },
  {
    /**
     * 💎 THE EVENT PLAN — Event Plus · Event Pro · Event Ultra (Ultra: owner 2026-11-13, "EVENT ULTRA APPROVED — BUILD
     * IT"). One order per plan; what it unlocks is read off that order, never minted as rows per part.
     */
    id: 'J71',
    claims: [
      { kind: 'column', table: 'platform_retail_catalog_v2', column: 'included_papic_credits' },
      { kind: 'column', table: 'platform_retail_catalog_v2', column: 'fullres_extra_keep_days' },
      { kind: 'check', table: 'platform_retail_catalog_v2', name: 'platform_retail_catalog_v2_fullres_extra_keep_days_nonneg', mentions: 'fullres_extra_keep_days' },
      { kind: 'column', table: 'papic_event_point_grants', column: 'source' },
      { kind: 'column', table: 'orders', column: 'service_key' },
    ],
    chain: 1,
    pair: ['TYPE-EVENTS', 'TYPE-ORDERS'],
    title: 'Event → Order (the plan: Event Plus · Event Pro · Event Ultra)',
    joint: 'orders.service_key',
    cardinality:
      'One plan order per event (EVENT_PLUS · COUPLE_WEBSITE_PRO · EVENT_ULTRA); each refused once owned (order-charge-authority, iap-actions). A higher plan includes the lower one.',
    implementedBy:
      'platform_retail_catalog_v2 rows (price · included_papic_credits · fullres_extra_keep_days, admin-managed) · lib/sku-activation.ts activateEventPlan (Setnayan AI + credits topped up to the row) · lib/entitlements.ts SKU_OWNERSHIP_ALIASES (an EVENT_ULTRA order confers COUPLE_WEBSITE_PRO, LIVE_STUDIO and the Pro alias lists; PATIKTOK_COMPILER left 2026-11-20, retired) · papic_events_past_fullres_clock (adds the largest fullres_extra_keep_days of any paid/fulfilled order, or — since 2026-11-15 — of a plan a SUPPLIER GAVE the event (a given shop_gift_stock_entries row’s unlocks_sku), so a supplier-gifted Ultra is full Ultra; an admin comp keeps the plain 3 months) · lib/event-ultra-gates.ts (canvas prints)',
    writtenBy:
      'the couple checkout and the App Store purchase (`com.setnayan.app.event_plus` · `event_pro` · `event_ultra`) → admin approval runs the activation hook; migration 20271344860040 adds the Ultra row',
    guardedBy:
      'lib/event-ultra.test.ts · tests/db/event-ultra-keeps-originals-12-months.db.test.ts · app/_components/frontdoor/the-plan-prices-come-from-the-list.test.ts · lib/iap/products.test.ts',
    traps:
      'Aliases are NOT transitive: a list that confers something with COUPLE_WEBSITE_PRO must name EVENT_ULTRA too (event-ultra.test.ts holds it). The extra hold reads only APPROVED orders — a pending Ultra keeps nothing longer. Canvas prints are in Ultra but no surface sells them until the Our Day poster ships; a Pro bought before CANVAS_LEFT_PRO_AT keeps canvas.',
  },
  {
    /**
     * 🏷 A FILES PHOTO TAGGED TO INSPIRATIONS (migration 20271345380761 · DECISION_LOG 2026-11-14). The tag IS the shipped
     * inspiration record (moodboard_library_assets, supplier_gallery, the part in asset_subtype) made from a Files photo:
     * one new pointer back to that photo, one row per (photo, part). The slot stays in asset_subtype — J45's no_column
     * on slot_key still holds.
     */
    id: 'J72',
    claims: [
      { kind: 'fk', table: 'moodboard_library_assets', column: 'event_file_id', references: 'event_supplier_files' },
      { kind: 'unique', table: 'moodboard_library_assets', columns: ['asset_subtype', 'event_file_id'] },
      { kind: 'no_column', table: 'moodboard_library_assets', column: 'slot_key' },
      { kind: 'no_column', table: 'moodboard_library_assets', column: 'event_file_slot_key' },
    ],
    chain: 7,
    pair: ['TYPE-GALLERY', 'TYPE-EVENTS'],
    title: 'Files photo → its inspirations (one row per photo × part, shown only while the shop shows the photo)',
    joint: 'moodboard_library_assets.event_file_id',
    cardinality:
      'A Files photo (event_supplier_files, grp service, kind photo) has 0..n inspiration rows, at most one per part (UNIQUE event_file_id × asset_subtype); every other library row has NULL',
    implementedBy:
      'moodboard_library_assets.event_file_id → event_supplier_files ON DELETE SET NULL · trigger inspiration_tag_follows_its_files_photo (copies source_event_id + vendor_service_id from the photo; a part its card offers in inspiration_part_services; photos only) · public read policy + inspiration_photo_is_on_the_shop (the view event_supplier_photos_listed) · retire_tags_of_a_files_photo · inspiration_tag_event_lines (type · venue · month, also-in)',
    writtenBy:
      'importEditorialMediaToGallery’s Files arm (app/vendor-dashboard/moodboard-library/actions.ts → storeScreenedAsset: screen · watermark · store · scan, approved_at NULL) from the Files board (event-files-board.tsx); untag through eventFilesAction op untag (app/_actions/event-files-actions.ts)',
    guardedBy:
      'tests/db/a-tagged-files-photo-shows-in-inspiration-only-when-the-shop-does.db.test.ts (card parts · nothing before the shop shows it · one per photo × part · no public read of source_event_id/event_file_id · removed → retired) · column grants (event_file_id: service role only)',
    traps:
      'Never DELETE a tag that was ever approved — event_inspiration_assets.library_asset_id CASCADES, so a delete takes the tile off every saved board; untag RETIRES. The shop page reads on the service role, which skips the policy, so it filters by the listing view itself (lib/inspiration-tags.server.ts). The gate is LIVE: a Hide or a moved date takes the tag off at once — never copy “shown” into a column.',
  },
  {
    /**
     * 📏 THE SUPPLIER STORAGE METER COUNTS EVERYTHING THE SHOP OWNS (owner 2026-11-23, migration 20271360925434). The
     * plan is a storage size; the meter is every stored file (live) plus every row naming the shop (measured nightly),
     * split Photos & video · Files · Records, against one number per plan (the chat & documents room dropped 23 Nov).
     */
    id: 'J73',
    claims: [
      { kind: 'table', table: 'supplier_stored_files' },
      { kind: 'fk', table: 'supplier_stored_files', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'supplier_stored_files', column: 'released_at' },
      { kind: 'column', table: 'supplier_stored_files', column: 'evidence' },
      { kind: 'table', table: 'supplier_storage_records' },
      { kind: 'fk', table: 'supplier_storage_records', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'column', table: 'supplier_storage_records', column: 'chat_bytes' },
    ],
    chain: 7,
    pair: ['TYPE-VENDORS', 'TYPE-BILLING'],
    title: 'Shop → what it stores against its plan (Photos & video · Files · Records)',
    joint: 'vendor_storage_breakdown',
    cardinality:
      'A shop has 0..n ledger rows (one per object it uploaded that no other table sizes; PK object_ref) and 0..1 records row (its data as last measured); every table naming the shop is counted unless supplier_storage_record_sources leaves it out with a reason',
    implementedBy:
      'supplier_stored_files (uploads with no other size: vendors/ · vendor-payment-qr/ · vendor-originals/ · handovers · suggestions · the marked public copy) · supplier_storage_records (pg_column_size of every row naming the shop, chat apart) · supplier_storage_record_sources · supplier_storage_measure_records (the nightly claimed job supplier-storage-records, cron-free — lib/supplier-storage-measure.server.ts; one shop on its first look) · vendor_storage_files · vendor_storage_breakdown (THE read) · vendor_storage_used_bytes (the total, for the filing backstop) · supplier_storage_is_media (twin of isMediaContentType)',
    writtenBy:
      'recordShopUpload from /api/upload (after the PUT is signed, `ledger` roots only — lib/supplier-storage.ts SHOP_UPLOAD_ROOTS) and recordServerShopUpload (handover, mood-board suggestion, supplier-photo-publish); releaseDeletedShopUpload from the two delete choke points (the cleanup executor and the public-asset delete in lib/storage.ts); supplier_storage_measure_records (the job, and vendor_storage_breakdown on a never-measured shop)',
    guardedBy:
      'tests/db/the-meter-counts-every-shop-table.db.test.ts (every shop table counted or left out with a reason · a new table counted by default · booking rows through event_vendors · a new shop reads a few KB · every file in its kind · media twin · service role only) · lib/supplier-storage.test.ts (the gate: only photos and video past the plan wait; documents and evidence never refused) · lib/the-meter-counts-every-upload-root.test.ts (every upload root is a counted shop root or a named non-shop root)',
    traps:
      'Never ledger a supplier-files/ upload: its size is on supplier_media and it would count twice. Records are MEASURED, not live — a page view never rescans (owner: "never a scan per page view"); the nightly job refreshes. A signed upload that never completed still counts until its object is deleted (the presign is the only moment the size is known). Only photos and video are refused: a document, a chat file or evidence past the plan still goes in (owner 23 Nov, the room dropped) — the database backstop skips them too.',
  },
  {
    /**
     * 👗 A GOWN DESIGN LIVES IN THE CHAT (gown maker port step B1, migration 20271365509280; DECISION_LOG 2026-11-27
     * "Gown maker port: the build plan" + "owner answers"). Built as the cake maker is: a bride designs from her chat
     * with a gown shop and Sends; the design is a row keyed to that thread, the designer's tape a row beside it. The
     * QR share (#8387, folded in) is the second way in: a shop-made design with a share code and no thread yet.
     */
    id: 'J74',
    claims: [
      { kind: 'table', table: 'gown_designs' },
      { kind: 'fk', table: 'gown_designs', column: 'thread_id', references: 'chat_threads' },
      { kind: 'fk', table: 'gown_designs', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'gown_designs', column: 'locked_token', references: 'vendor_locked_qr_tokens' },
      { kind: 'column', table: 'gown_designs', column: 'body' },
      { kind: 'column', table: 'gown_designs', column: 'quantities' },
      { kind: 'column', table: 'gown_designs', column: 'estimate_centavos' },
      // The owner rule this joint exists to hold: no cost line is ever stored on the row a bride can read.
      { kind: 'no_column', table: 'gown_designs', column: 'cost_lines' },
      { kind: 'check', table: 'gown_designs', name: 'gown_designs_in_a_chat_or_shared' },
      { kind: 'table', table: 'gown_fittings' },
      { kind: 'fk', table: 'gown_fittings', column: 'design_id', references: 'gown_designs' },
    ],
    chain: 4,
    pair: ['TYPE-THREADS', 'TYPE-VENDORS'],
    title: 'Chat → the gown design a bride sent (and the designer’s tape)',
    joint: 'gown_designs',
    cardinality:
      'A thread has 0..n designs (one per Send); a design has 0..1 fittings row (the designer’s tape). A QR-shared design has a share code and no thread until a scan posts it into a chat',
    implementedBy:
      'gown_designs (config · body · measures · quantities · the one estimate; share_code / share_as / locked_token for the QR share) · gown_fittings (the tape, PK design_id) · trigger gown_designs_shop_is_the_threads (a design’s shop is its chat’s shop, which the shop arm of the read policy rests on)',
    writtenBy:
      'The server only, in the gown_tool op of supplierScan (step B3: send, fit); the QR share’s writer is the step after B8 (ported from #8387). No signed-in session holds a write grant',
    guardedBy:
      'tests/db/gown-maker-keeps-her-numbers-private.db.test.ts (a bride reads her own design and no other · a guest of the same event, another couple and another shop read nothing · the tape is the shop’s only · no money column beyond the one estimate · no client writes · caps · shop = chat’s shop)',
    traps:
      'Her body numbers are personal data: stored only on Send, read by the event’s hosts and that shop. NEVER store a cost line on gown_designs — the bride can read the row; the server prices quantities for the shop at read time. A guest of the event is kept out twice (the policy asks current_couple_event_ids, and chat_threads’ own RLS) — narrowing one does not open the other, widening both does.',
  },
  {
    /**
     * 👗 A SHOP SETS UP ITS ATTIRE MAKER ONCE (gown maker port step B1, migration 20271365509280). The Toolkit's paid
     * "Attire Maker" (SKU vendor_tool_attire_tool, priced as the Cake Maker: DECISION_LOG 2026-11-23 "Top-band tools",
     * owner 2026-11-27 "paid"). Options are one jsonb row per shop, as the Cake Maker's; fabrics, laces and looks are
     * rows because they carry photos; every fabric points at the admin-edited type registry.
     */
    id: 'J75',
    claims: [
      { kind: 'table', table: 'vendor_gown_makers' },
      { kind: 'fk', table: 'vendor_gown_makers', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'table', table: 'vendor_gown_fabrics' },
      { kind: 'fk', table: 'vendor_gown_fabrics', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'fk', table: 'vendor_gown_fabrics', column: 'type_id', references: 'gown_fabric_types' },
      { kind: 'column', table: 'vendor_gown_fabrics', column: 'price_per_metre_centavos' },
      { kind: 'column', table: 'vendor_gown_fabrics', column: 'tile_cm' },
      { kind: 'table', table: 'vendor_gown_looks' },
      { kind: 'fk', table: 'vendor_gown_looks', column: 'vendor_profile_id', references: 'vendor_profiles' },
      { kind: 'table', table: 'gown_fabric_types' },
      { kind: 'column', table: 'gown_fabric_types', column: 'render_as' },
    ],
    chain: 7,
    pair: ['TYPE-VENDORS', 'TYPE-BILLING'],
    title: 'Shop → its Attire Maker setup (price list · fabrics and lace · looks)',
    joint: 'vendor_gown_makers',
    cardinality:
      'A shop has 0..1 options row and 0..n fabrics, laces and looks; every fabric points at 0..1 registry type (NULL = not said; renders as crepe)',
    implementedBy:
      'vendor_gown_makers (options jsonb: price list in centavos, pricing mode, labour hours, seam allowances) · vendor_gown_fabrics (per-metre price NULL = unpriced; tile_cm = the true size of the repeat tile, NULL = not printed) · vendor_gown_looks (a saved GownConfig + photo) · gown_fabric_types (the registry, seeded with the prototype’s 15, verified = FALSE)',
    writtenBy:
      'The server only, in the gown_tool op of supplierScan (steps B3–B5: save, fabric_save, look_save); gown_fabric_types by Setnayan admin only (owner Q4) through the admin console (step B5b)',
    guardedBy:
      'tests/db/gown-maker-keeps-her-numbers-private.db.test.ts (the shop’s rows are the shop’s; a bride in its chat and another shop read none of them directly · no client writes · the registry is read by anyone signed in · a type a fabric uses cannot be deleted · the SKU is priced as the Cake Maker)',
    traps:
      'A bride sees a shop’s fabrics and looks only through the server’s open read, which drops the per-metre price — never widen these policies to the chat’s members. The SKU row copies the Cake Maker’s price at migration time; a later price change is an admin edit of BOTH rows, never a typed amount.',
  },
  {
    /**
     * 🆓 THE MAKER'S FREE WEEK (owner 2026-12-01, DECISION_LOG 4f25fbd1 · af68afbf · 723109bc; drawing specs
     * prototypes/maker_free_trial_card_on_file_2026-12-01). One tap, nothing asked: a ₱0 order of the maker's month SKU
     * marked `trial`, which the maker gate opens like any paid term until 00:00 Manila on day 8.
     */
    id: 'J76',
    claims: [{ kind: 'column', table: 'orders', column: 'trial' }],
    chain: 4,
    pair: ['TYPE-VENDORS', 'TYPE-ORDERS'],
    title: 'Shop → a maker’s free 7-day trial (an order marked trial)',
    joint: 'orders.trial',
    cardinality: 'A shop has 0..1 trial order per maker, ever (orders_one_trial_per_maker); it is the maker’s month SKU at ₱0',
    implementedBy:
      'orders.trial · trigger orders_trial_is_a_free_maker_month · orders_stamp_maker_term (the trial case: ends 00:00 Manila on day 8) · maker_trials_due_for_email (the day-4 and last-day emails) · subscriptions_due_for_renewal_reminder skips trials',
    writtenBy:
      'The server only: storeAction op=trial (app/vendor-dashboard/shop/store/store-actions.ts, startTrial) through compOrderRowFor on the money-writer client',
    guardedBy:
      'tests/db/maker-free-trial.db.test.ts (once per maker per shop · ends at 00:00 Manila on day 8 · opens the maker gate · never reminded as a renewal) · lib/maker-free-trial.test.ts (the Toolkit states)',
    traps:
      'A trial is status paid at ₱0, so every reader of "paid maker orders" must decide whether a trial counts: the gate opens it (by design), the renewal reminder must not. Never delete a trial order — it is what makes the trial once only.',
  },
];

const UGAT_JOINT_PAIR_INDEX: Record<string, UgatJoint[]> = {};
for (const j of UGAT_JOINTS) {
  const k = edgeKey(...j.pair);
  (UGAT_JOINT_PAIR_INDEX[k] ??= []).push(j);
}

/** All joints that document a given type-node edge (order-independent). */
export function jointsForEdge(a: string, b: string): UgatJoint[] {
  return UGAT_JOINT_PAIR_INDEX[edgeKey(a, b)] ?? [];
}

/* ═════════════════════════════════════════════════════════════════════════
   PLATFORM EDGES — the lines drawn on the type-level map. Derived from each
   type node's `edges`, de-duped on the unordered endpoint pair (so a reciprocal
   verb doesn't draw twice), keeping the first verb seen. Pure — no DOM.
   ═════════════════════════════════════════════════════════════════════════ */
export interface UgatPlatformEdge {
  from: string;
  to: string;
  verb: string;
}

export function platformEdges(): UgatPlatformEdge[] {
  const present = new Set(UGAT_TYPES.map((t) => t.id));
  const seen = new Set<string>();
  const out: UgatPlatformEdge[] = [];
  for (const node of UGAT_TYPES) {
    for (const eg of node.edges) {
      if (!present.has(eg.to)) continue;
      const k = edgeKey(node.id, eg.to);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ from: node.id, to: eg.to, verb: eg.verb });
    }
  }
  return out;
}
