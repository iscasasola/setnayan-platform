/**
 * Vendor tier capability matrix — the SINGLE SOURCE OF TRUTH in code for the
 * owner-provided tier grid.
 *
 * `tier_state` enum on vendor_profiles = free | verified | solo | pro | enterprise.
 * free + verified are legacy states kept for backward compatibility.
 * The three marketed tiers are Supplier Plus · Pro · Ultra, billed monthly (prices: vendor_billing_catalog, never here).
 * (Prices shown for reference only — the live figures are read from
 * vendor_billing_catalog; this file only carries capability caps, not prices.)
 *
 * Numeric caps use `Infinity` for "Unlimited" and `0` for "✗ / none".
 */

/**
 * ⛔ NO `custom`. The Custom supplier plan was RETIRED FROM THE APP on 2026-11-06 (owner: *"from the app"*,
 * DECISION_LOG), reversing the 2026-08-27 "hide, not retire" ruling. It was deleted, not hidden: no tier key, no
 * caps row, no label, no price fallback, no route. The database refuses `tier_state = 'custom'` too. Held by
 * `the-custom-plan-is-retired.test.ts` — do not add it back; Ultra's add-ons are the way past Ultra.
 */
export const VENDOR_TIERS = ['free', 'verified', 'solo', 'pro', 'enterprise'] as const;
export type VendorTier = (typeof VENDOR_TIERS)[number];

/**
 * The tiers an admin may SET on one vendor from a dropdown — the list
 * `setVendorTier` validates against, and the list both tier `<select>`s are
 * built from. ONE constant, because the two used to disagree.
 *
 * 🚨 THE BUG THIS EXISTS TO END (found by a post-merge audit 2026-09-05). The
 * dropdowns on /admin/gifts and /admin/vendors/[id]/plan were built from
 * `VENDOR_TIERS` (six options) while `setVendorTier` validated against its own
 * private four — so choosing **Supplier Plus**, the cheapest paid tier and the natural
 * comp, threw `Invalid tier.` as an unhandled server-action error: the form
 * contents lost, the vendor unchanged, and nothing on screen explaining why.
 * A list you can pick from and a list that is accepted must be the same list,
 * so now they are literally the same constant.
 *
 * `solo` IS settable: it is a real `tier_state` enum value (migration
 * 20270221294989), `solo_vendor_monthly` is a live catalogue SKU, and a cohort
 * deal can already promote vendors to it (`PROMOTABLE_VENDOR_TIERS`). Denying
 * it to a single named vendor was an accident, not a decision.
 */
export const VENDOR_TIER_SETTABLE = ['free', 'verified', 'solo', 'pro', 'enterprise'] as const;
export type SettableVendorTier = (typeof VENDOR_TIER_SETTABLE)[number];

// Video calls REMOVED 2026-06-09 (owner). ChatLevel is text-only now — no
// 'chat_video'; Enterprise chat == Pro/Verified. The 2026-05-16 "video
// meetings retired" lock stands.
export type ChatLevel = 'none' | 'chat';
export type SchedulingMode = 'manual' | 'hybrid';
/**
 * hidden = ✗ (no marketplace presence) · screen = anonymized screen name · true = real business name day-1 ·
 * verified = the real business name ONCE THE SHOP IS VERIFIED (`vendor_profiles.verification_state = 'verified'`).
 *
 * `verified` is the Free plan's mode (owner 2026-10-23). The tier alone never reveals a Free shop — an unverified
 * shop stays a placeholder on surfaces whose query is not verification-gated — and the reveal comes from
 * `is_verified` at `resolveVendorDisplayName`, which already shows a verified Free shop's real name day-1. So
 * `isTrueNameTier()` stays `false` for it, by construction (it asks `=== 'true'`).
 */
export type NameMode = 'hidden' | 'screen' | 'true' | 'verified';
export type WebsiteMode = 'basic' | 'custom';

/**
 * External-visibility ladder (Vendor_Monetization_Model_LOCKED_2026-07-25 § 8 —
 * "SEO/GEO/AEO is BUNDLED into the subscription, never an add-on"):
 *
 *   'basic'    — Free · Verified. Basic indexability: the /v/[slug] page is
 *                crawlable and carries the core LocalBusiness identity graph
 *                (name · url · description · image · city · breadcrumb). FREE
 *                FOR EVERYONE, deliberately — it also feeds Setnayan's own SEO,
 *                so we never de-index a vendor to sell a tier.
 *   'enhanced' — Supplier Plus and up. Enhanced SEO + GEO: the local/entity enrichment that
 *                lets Google and local-pack surfaces match the vendor against
 *                category + place queries (`knowsAbout` service entities).
 *   'aeo'      — Pro+. Answer-Engine Optimization: the machine-answerable OFFER
 *                graph (`hasOfferCatalog` · `makesOffer` · `priceRange`) that AI
 *                answer engines quote verbatim, plus priority sitemap weight.
 *   'priority' — Ultra (`enterprise`). Everything in 'aeo' plus the top sitemap
 *                priority band ("Priority + AEO" in the locked matrix).
 *
 * Monotonic by construction — see `SEO_LEVEL_RANK` + the ladder tests.
 */
export type VendorSeoLevel = 'basic' | 'enhanced' | 'aeo' | 'priority';

/*
 * ════════════════════════════════════════════════════════════════════════════
 * ⚖ PLANS PRICE REACH, NEVER INCOME — owner 2026-10-23 (DECISION_LOG), verbatim:
 *   "their price differences is based on their type of business reach and not
 *    their capability to maximize the app features that return us income. We
 *    want everybody to be able to give us booking fee. let them create at least
 *    3 per category."
 *
 * Every plan earns Setnayan the same way — the booking fee — so nothing that
 * leads to a booking is rationed by plan any more:
 *   · bookings a day      — NO plan limit on a SHOP's day. The supplier's own daily-capacity
 *                           setting governs (`vendor_schedule_pools.
 *                           daily_booking_capacity`, DEFAULT 1, CHECK 1..500 since 2026-11-18).
 *                           ⚠ AMENDED 2026-11-06 for ONE CARD's day (owner, "BOOKINGS PER DATE PER
 *                           SERVICE IS A PLAN ALLOWANCE": *"Supplier Plus has 1 per date/service, pro has 3 per
 *                           date/service, ultra has 5 per date/service"*) — the per-card
 *                           `vendor_services.daily_capacity` is capped by
 *                           `TIER_CAPS[t].bookingsPerDatePerService`. Free/Verified: 1 each, like Supplier Plus
 *                           (owner click 2026-11-06, "BOOKINGS PER DATE PER SERVICE — FREE AND VERIFIED").
 *   · answering couples   — NO weekly limit, on any plan, Free included.
 *   · service cards       — SUPERSEDED 2026-11-04 (owner, "SUPPLIER PLAN ALLOWANCES": *"service cards free 1,
 *                           solo 3, pro 10, ultra unlimited"*). Cards per category are a plan allowance again —
 *                           `TIER_CAPS[t].servicesPerLeaf`. The 23 Oct "at least 3 per category" floor is retired.
 *   · couples per date    — {@link WHITELIST_PER_DATE_ALL_PLANS} on every plan (the SQL
 *                           twin is `vendor_tier_limit(…,'whitelist_per_date')`).
 *   · portfolio photos    — NO plan limit since 2026-11-23 (owner: *"Yes, drop it"*). The shop's storage
 *                           (`TierCaps.storageBytes`) is the only limit, like every other file it holds.
 *   · distance reach      — NOT a plan allowance since 2026-11-19 (owner: *"unlock the range. not
 *                           plan dependend anymore"*). Unverified = 0 km; verified = the shop's own
 *                           range on every plan (`reachCeilingKm`, lib/vendor-service-radius.ts).
 * What a plan still buys is REACH: categories, team seats, SEO
 * level, own web address, and the business tools / insights.
 * Held by `plans-price-reach-not-income.test.ts`.
 * ════════════════════════════════════════════════════════════════════════════
 */

/**
 * The most bookings a day a supplier may set on one calendar — the SQL CHECK on
 * `vendor_schedule_pools.daily_booking_capacity` (1..500 since 2026-11-18, ruling 18: *"Yes, 500"*; was 1..50). NOT a plan limit: it is the same on every plan, and it is
 * the only ceiling on the supplier's own daily-capacity setting (owner 2026-10-23).
 */
export const DAILY_CAPACITY_MAX = 500;

/*
 * ⛔ `MIN_SERVICES_PER_LEAF` (= 3, "at least 3 per category", owner 2026-10-23) was RETIRED 2026-11-04. The owner's
 * "SUPPLIER PLAN ALLOWANCES" ruling made cards per category a plan allowance again — Free·Verified 1 · Supplier Plus 3 ·
 * Pro 10 · Ultra unlimited — so a constant claiming one floor for every plan would now be false. Read
 * `TIER_CAPS[tier].servicesPerLeaf`; never re-add a shared floor.
 */

/**
 * The most couples a shop may take off its waiting list for one date — the column CHECK on
 * `vendor_profiles.max_waitlist_acceptances` (0..10). Since 2026-11-18 (ruling 32: *"waitlist no limit on every plan"*)
 * every plan's allowance IS this number, so the shop's own setting is the only limit.
 */
export const WAITLIST_SETTING_MAX = 10;

/** Couples a shop may hold for one date — the same on every plan (owner 2026-10-23). */
export const WHITELIST_PER_DATE_ALL_PLANS = 5;

/*
 * ⛔ NO PORTFOLIO PHOTO CAP. `PORTFOLIO_FREE_BASE` (50), `portfolioPhotoCap`, `capPortfolioRefs` and the "More photos
 * with Papic credits is coming soon" refusal were RETIRED 2026-11-23 (owner, DECISION_LOG "THE 50-PHOTO PORTFOLIO CAP IS
 * DROPPED — STORAGE IS THE ONLY LIMIT": *"Yes, drop it"*). A portfolio photo is a stored file like any other: the plan's
 * storage (`TierCaps.storageBytes`) is the only ceiling, on every plan. The personal invite's 100
 * (`vendor_profiles.portfolio_photo_allowance`) stopped being a limit with it — the column is retired, never deleted.
 * Held by `supplier-event-photo-limits.test.ts`; do not add a portfolio count back.
 */

/**
 * 📸 SUPPLIER EVENT CAPTURES — PER (SHOP, EVENT), BY PLAN (owner 2026-11-23, DECISION_LOG rows "FREE SUPPLIERS: 10 PHOTOS
 * PER EVENT, NO VIDEOS" + "PLUS GETS UNLIMITED EVENT PHOTOS AND VIDEOS TOO", the last one winning):
 *   Free 10 photos, no videos · Verified 10 photos, no videos · Plus · Pro · Ultra no limit on photos or videos — the
 *   shop's storage is their only ceiling.
 * The numbers live ONLY in `TIER_CAPS` (`eventPhotosPerEvent` · `eventVideos`); the gate is `isPaidSize` (= Plus and up,
 * `isTierAtLeast(tier, FIRST_PAID_SIZE)`), and a test holds the two together. A supplier's captures NEVER spend the
 * couple's Papic credits — they are the shop's own lane (`vendor_papic_captures`).
 */
export const EVENT_PHOTOS_FREE_PLANS = 10;

export interface TierCaps {
  /*
   * ⛔ NO `serviceRadiusKm`. Reach is not a plan allowance since 2026-11-19 (owner, verbatim: *"ok unlock the range.
   * not plan dependend anymore."* · *"Free Unverified account will have a range of 0km."*). An unverified shop reaches
   * 0 km; a verified shop on ANY plan sets its own range. The rule lives in ONE place — `reachCeilingKm` in
   * lib/vendor-service-radius.ts — and reads the shop's verification, never its tier. Held by
   * `reach-is-not-a-plan-allowance.test.ts`; do not add a reach number back to a plan.
   */
  /**
   * SERVICE CARDS IN TOTAL, across every category the shop covers (owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS") — Free 1 ·
   * Verified 3 · Plus 15 · Pro and Ultra no limit (storage is their only ceiling). Replaces the per-category allowance (`servicesPerLeaf`, retired): cards are counted like
   * Fiverr counts gigs, categories are capped separately ({@link TierCaps.parentCategories}). Counts every card but a "Copy to another branch".
   * GRANDFATHERED: a shop already above its total keeps every card; only a NEW card past it is refused. Admin-editable
   * as `vendor_plan_contents.key = 'service_cards_total'`. Infinity = no limit.
   */
  serviceCardsTotal: number;
  /** Chat capability. 'chat' = text, on EVERY plan (Free included since 2026-10-23); 'none' is no longer used. Video removed 2026-06-09. */
  chat: ChatLevel;
  /** Distinct MAIN categories (of the 12 tier-1 groups) the shop may list under. Infinity = unlimited — every paid plan (owner 2026-11-22 "FINAL LADDER"). */
  parentCategories: number;
  /** People beyond the owner (owner 2026-11-22 "FINAL LADDER"): 0 · 0 · 2 · no limit · no limit. Infinity = unlimited, 0 = none. */
  agentAccounts: number;
  /**
   * BRANCHES beyond the main shop (owner 2026-11-22 "FINAL LADDER"): Free · Verified · Plus 0, Pro and Ultra no limit (Infinity) — every branch
   * belongs to the same registered business. No plan buys extra branches any more ({@link canBuyExtraBranches}). The SQL
   * twin is `vendor_tier_limit(…,'branches_included')` (NULL = no limit), held in step by `vendor-plan-allowances.db.test.ts`.
   */
  branchesIncluded: number;
  scheduling: SchedulingMode;
  /** Appears in marketplace search — every plan once verified (owner 2026-10-23). The queries gate on `verification_state`, never on tier. */
  marketplaceSearchable: boolean;
  nameMode: NameMode;
  /**
   * Bookable slots/day as a PLAN limit — `Infinity` on every plan since 2026-10-23 (no plan limit). The supplier's
   * own daily-capacity setting is what governs; the database's CHECK (1..500) is the only ceiling on that setting.
   */
  slotsPerDay: number;
  /** Slots are time-bounded (am/pm split → effective slots double). */
  slotsTimeBounded: boolean;
  /** In-app customer inquiries the vendor may answer per rolling week — `Infinity` on every plan (owner 2026-10-23; the inbox has been ungated since 2026-07-24). */
  inAppCustomersPerWeek: number;
  /**
   * Whether answering an in-app inquiry burns tokens.
   * OWNER 2026-06-07 (reissued sheet): only PRO/ENTERPRISE pay — FREE-VERIFIED
   * answers its 10/week FREE (gate ✗); FREE can't answer at all (moot). This
   * reverted the earlier same-day "verified also pays" choice.
   */
  inAppGated: boolean;
  /**
   * Token cost to import/sync an outside customer. 0 for all tiers — import
   * is FREE (owner 2026-06-30; the free CRM on-ramp + viral acquisition
   * engine, retiring the old 1-token import fee). Kept as a field for the
   * tier matrix's shape; not read for gating.
   */
  importCustomerTokenCost: number;
  /**
   * PHOTOS A SUPPLIER MAY TAKE AT ONE EVENT (per shop, per event — owner 2026-11-23): Free 10 · Verified 10 · Plus, Pro
   * and Ultra no limit (Infinity — storage is the only ceiling). Read through `eventCaptureRule`, never directly at a gate.
   */
  eventPhotosPerEvent: number;
  /** May a supplier film clips at an event? Free and Verified no; Plus, Pro and Ultra yes (owner 2026-11-23). */
  eventVideos: boolean;
  /**
   * BACK-CATALOGUE photos the shop may put into the couple-facing moodboard
   * supplier gallery (MB11), PER CATEGORY (MB19) — the field used to be named
   * `galleryBackCatalogPhotos` and counted ACCOUNT-WIDE, which was a lie
   * nothing went red over: the number in this field means "photos per
   * category", so the name says so. It is NOT the portfolio (which has no
   * count at all since 2026-11-23 — storage is its only limit):
   *
   *   · `galleryBackCatalogPhotosPerCategory` = how much of your archive, IN
   *     EACH inspiration category, we push into OTHER people's inspiration
   *     boards. A shop holding 20 Flowers photos may still upload to Tables.
   *
   * Only BACK-CATALOGUE counts — a photo delivered on a celebration the shop
   * was actually booked for (`moodboard_library_assets.source_event_id IS NOT
   * NULL`) is never rationed, at any tier or category.
   *
   * 🔑 OWNER DECISION 2026-09-04: back-catalogue uploads are OPEN TO EVERY
   * TIER, free included, capped at 20 per vendor PER CATEGORY they cover —
   * "all their previous work can be uploaded to us, until we have enough data
   * of our own." This retires the earlier PRO 20 / ENTERPRISE 100
   * account-wide ladder (MB11 brief, 2026-09-03) — free/verified/solo used to
   * read 0 here and could not back-catalogue at all.
   *
   * Enforced as a check on NEW INSERTS only (see the server action), so rows
   * created under a looser ladder are grandfathered by construction and no
   * rescue migration is ever needed.
   */
  galleryBackCatalogPhotosPerCategory: number;
  /**
   * Eligible to be tagged in editorial (the showcase credit chip — logo +
   * /v/[slug] link). RETIRED AS A TIER DISTINCTION 2026-07-16 (owner-ratified
   * Simplicity Canon rule 2, Creator_Economy_Discount_Collab_Build_Plan:
   * "Being credited in a story is always free — editorial or chapter, any
   * tier. You never pay to be named in a story."). Now TRUE for every tier;
   * kept as a field so the matrix shape (and any external read) is unchanged.
   * Pro keeps its other perks. Name display still respects the hybrid-
   * anonymity mechanic at the read sites (resolveVendorDisplayName).
   */
  editorialTagged: boolean;
  /**
   * EDITORIAL FEATURES — the GROWTH row of the locked matrix
   * (Vendor_Monetization_Model_LOCKED_2026-07-25 § 1: "Vendor favorites ·
   * Editorial features | — | favorites | ✓ | ✓") → **Pro+**.
   *
   * ⚠ THIS IS NOT `editorialTagged`, and the distinction is load-bearing:
   *   • `editorialTagged` = being CREDITED in a couple's story (logo + /v link).
   *     ALWAYS FREE at every tier — owner-ratified Simplicity Canon rule 2
   *     (2026-07-16): "You never pay to be named in a story." Untouched here.
   *   • `editorialFeatures` = Setnayan proactively FEATURING/promoting the
   *     vendor editorially (§ 8's "AI-surfaced featuring"), i.e. the vendor is
   *     eligible to be picked for a Setnayan-authored feature slot.
   *
   * Deliberately NOT wired to any credit path — doing so would break rule 2.
   * Shipped as the SSOT cap + `canUseEditorialFeatures()` helper so the
   * featuring surface (when it exists) reads the matrix instead of inventing a
   * tier check. See the changelog fragment's owner-decision note.
   */
  editorialFeatures: boolean;
  /**
   * External visibility bundled into the subscription — see {@link VendorSeoLevel}.
   * Basic indexability is FREE for every tier; Supplier Plus buys GEO enrichment, Pro
   * buys AEO + priority sitemap, Ultra buys the top priority band.
   * Read through `vendorSeoPlan()` (lib/vendor-seo-tier.ts), never directly at a
   * render site, so the flag-dark fallback stays in exactly one place.
   */
  seoLevel: VendorSeoLevel;
  /**
   * 🔒 TRUE FOR EVERY TIER, PERMANENTLY — owner ruling, re-confirmed 2026-08-09:
   * reviews are **never** ranked, hidden or unlocked by what a vendor pays.
   *
   * These two flags used to gate reviews by tier: a Free shop showed no star
   * average and no review list at all, and Free + Verified hid every written
   * review body. The public tier table even advertised "Full written reviews
   * shown" as a paid perk, and a Free vendor's page told couples "Reviews
   * unlock when this vendor upgrades their Setnayan plan."
   *
   * That is a paid vendor's reputation looking better than an unpaid one's for
   * money rather than merit — the exact thing the merit-first ranking lock
   * exists to prevent. Settled while **production held ZERO reviews and two
   * vendors** (checked, 2026-08-09), so nothing a couple ever saw changes. It
   * would have been expensive to undo after the first real review.
   *
   * The fields are kept rather than deleted so the shape stays stable for the
   * tier matrix and so `reviews-are-never-tiered.test.ts` has something to pin.
   * If you are about to set either to `false`, you are reversing an owner lock.
   */
  reviewStarsCounted: boolean;
  /** See above — never tiered. */
  reviewCommentsViewable: boolean;
  website: WebsiteMode;
  /**
   * The shop's OWN web address (its own domain → its Setnayan page). Supplier Plus · Pro · Ultra (owner 2026-11-04, "SUPPLIER
   * PLAN ALLOWANCES": *"website applies to solo as well"*). Until then it was Pro+ and ALSO stood in for the Pro page
   * parts — those now read {@link TierCaps.premiumPage}, so giving Supplier Plus its address does not give it the Pro page.
   */
  customWebsiteName: boolean;
  /**
   * The Pro page parts on the public shop page: the chosen cover photo, the pinned review, editorial picks and the
   * two-column layout. Pro+. Split out of `customWebsiteName` 2026-11-04 (see above) with the SAME values it had.
   */
  premiumPage: boolean;
  /** Inquire link surfaced. True for all tiers. */
  inquireLink: boolean;
  /**
   * HYBRID feature gates (owner 2026-07-01). The audit found most Supplier Plus/Pro
   * benefits were built but ungated; the hybrid decision gates the premium few
   * and keeps the ops spine free. Enforced flag-dark via
   * isVendorFeatureGateEnabled() — see lib/vendor-feature-gate.ts.
   */
  /**
   * Demand Radar + Price-Position / cross-business market intelligence surface.
   * **PRO-AND-UP** — owner 2026-07-11, re-confirmed by the locked monetization
   * matrix (Vendor_Monetization_Model_LOCKED_2026-07-25 § 1 GROW row: "Market
   * intel (Demand Radar + price-position) | — | — | ✓ | ✓"). This is the only
   * class of analytics derived from OTHER businesses' aggregate (de-identified +
   * min-N) data. Own-business analytics never gate here.
   * (History: briefly Enterprise-only under the 2026-07-01 My Performance
   * tiering; the 2026-07-11 reversal to Pro+ stands and is now matrix-locked.)
   */
  marketIntel: boolean;
  /** Reverse-image theft-watch surface. Pro+. */
  theftWatch: boolean;
  /**
   * BASIC own-business performance — My Performance access + Health composite +
   * Grow recs + basic Momentum (count, Monthly/Annual). Supplier Plus and up (the free snapshot
   * panel on Home stays free).
   */
  performanceTrends: boolean;
  /**
   * ADVANCED own-business analytics — ROI attribution, Funnel, daily + revenue
   * Momentum, and the inquiry-handling / conversion / catalog / reputation
   * detail families. Pro+ (owner 2026-07-01 My Performance tiering: "basic
   * information analytics will be for pro; more complex will be for enterprise").
   */
  performanceAdvanced: boolean;
  /** Supplier Plus business back-office (earnings analytics + recap sharing). Supplier Plus and up (2026-07-01 beef-up). */
  soloBusinessTools: boolean;
  /**
   * FORM MEDIA BY PLAN (owner 2026-10-28, DECISION_LOG row of that name, verbatim: *"Upload for pro and ultra .Video
   * links for solo, pro, and ultra"*). On the Form Maker: UPLOADED files on a form item (photo, video, PDF) = Pro +
   * Ultra; a VIDEO LINK item = Supplier Plus + Pro + Ultra. Customers' answers stay free for everyone. A locked control names
   * the plan it needs ({@link firstPlanWith}), never a dead button.
   */
  formMediaUploads: boolean;
  formVideoLinks: boolean;
  /*
   * ⛔ `calls` (in-thread 1:1 voice/video calls, Supplier Plus and up) was REMOVED 2026-11-04 (owner, "SUPPLIER PLAN ALLOWANCES":
   * the stale `calls` capability is removed). In-app calls were retired 2026-10-28 ("remove both voice and video
   * call"); a meeting is In-person or Virtual on the proposer's own app, for booked suppliers on every plan — no plan
   * buys it, so there is no cap to read.
   */
  /**
   * WHITELIST — how many ACCEPTED-BUT-NOT-YET-LOCKED customers the vendor may
   * hold for ONE date (owner 2026-08-09). Their live pipeline for that day:
   * couples they have answered and are still pursuing, before anyone locks in.
   * Informational demand, never a hold on the date
   * (Service_Schedule_and_Quotation_Flow_2026-06-02 § T1.1).
   *
   * ⚠ NOT the `whitelist` calendar DAY STATE (a vendor-set "approve-first" day).
   * Same word, different feature; the day state is not capped.
   */
  whitelistPerDate: number;
  /**
   * WAITLIST — how many queued couples the vendor may ACCEPT off the waitlist
   * for one taken date (owner 2026-08-09). `0` = the plan has no waitlist at
   * all, and `waitlist_enabled` is forced off for it.
   * Supersedes the flat per-vendor 1..3 setting.
   */
  waitlistAcceptances: number;
  /*
   * ⛔ `bookingsPerDatePerService` was REMOVED 2026-11-18 (owner, "SUPPLIER PLANS REBUILT", ruling 17: *"a cake business
   * can handle 30 cakes in a day. So they need to purchase unlimited from us. I think that is wrong pricing."*). Bookings
   * per date are NO LONGER a plan limit on any plan: the shop's own number governs (`vendor_services.daily_capacity`,
   * `vendor_schedule_pools.daily_booking_capacity` up to {@link DAILY_CAPACITY_MAX}). Do not add a plan cap back —
   * every booking pays the booking fee.
   */
  /**
   * CARD MAKER LEVEL (owner 2026-11-18, ruling 33 "CARD MAKER PER PLAN LOCKED"): `false` = the Basic maker only (card
   * info, flat/per-person/per-hour price, what's included; a plain number per day; no offers, pay plans or saved forms)
   * — Free (unverified). `true` = the full Detailed maker with all 7 Availability styles — Verified and every paid plan.
   * Cards already made are kept when a shop drops a plan.
   */
  cardMakerDetailed: boolean;
  /** Card maker units view: Floor plan (rooms and tables) — every paid plan (owner 2026-11-22 "FINAL LADDER": every tool on every paid size). Grid is on every plan. */
  floorPlanUnits: boolean;
  /**
   * 🧰 PAID WIDGETS — the plans a BOUGHT paid widget (Cake Maker · Song bank · Papic challenge · 3D plan) works on
   * (owner a02673ac, 23 Nov 2026: bought AND on Plus, Pro or Ultra; the plan alone no longer includes it). The SQL twin
   * is `vendor_pro_tools_included`; the whole answer is `vendor_store_tool_open`. A shop that drops to Free or Verified
   * keeps what it bought and its saved work; the widget locks ("Works again when you subscribe").
   */
  specialTools: boolean;
  /**
   * 🛠 THE MAKERS (Cake · Gown "Attire Maker" · Shoe) — the plans a PAID maker term works on (owner 2026-12-01, specs
   * DECISION_LOG e3d4af51: *"it needs to be under Pro and Ultra"*). Plus does not open a maker, though it still opens the
   * other paid widgets (`specialTools`). The SQL twin is `vendor_maker_plan_open`; the whole answer is
   * `vendor_store_tool_open`. A Setnayan admin opens every maker free (Admin › Studio › Makers), never through this.
   */
  makers: boolean;
  /**
   * STORAGE — the stored files a shop may keep, in bytes (owner 2026-11-22 "FINAL LADDER": the plans ARE storage sizes; sizes fixed by owner 2026-11-23
   * "SUPPLIER SIZES FIXED": "free should only be 50 clients compressed photos" · "Pro is 256Gb · Ultra is 1TB"; no chat &
   * documents room, "Yes, drop it"; Pro and Ultra cut by owner 2026-12-08/09 "SUPPLIER PRO = 250 GB, ULTRA = 750 GB": "make pro 250Gb and ultra 750Gb"):
   * Free 50 MB · Verified 1 GB · Plus 50 GB · Pro 250 GB · Ultra 750 GB. Every plan has one now; `null` stays in the type only for an unreadable
   * row and is never a plan value.
   *
   * GB are 1,000,000,000 bytes — the GB the supplier reads (`storageWords`, lib/downgrade-limits.ts) — so "1 GB" on the
   * Plan is exactly this number. What counts: each stored copy (`supplier_media`) that a filed event file still points
   * at, once (`vendor_storage_used_bytes`). The paid packs `vendor_storage_5/10/15gb` are priced and INACTIVE; they add
   * nothing here.
   *
   * The SQL twin is `vendor_tier_limit(…,'storage_mb')` in whole MB (50 · 1,000 · 50,000 · 250,000 · 750,000); the database refuses new
   * bytes past it (`enforce_supplier_storage_allowance`). Held in step by `supplier-storage-allowance.db.test.ts`.
   * GRANDFATHERED: nothing already stored is ever touched — only the next new file past the allowance is refused.
   */
  storageBytes: number | null;
}

/** One storage GB, as the supplier reads it (decimal — see `TierCaps.storageBytes`). */
export const STORAGE_GB = 1_000_000_000;
/** One storage MB (decimal). Free is 50 MB (owner 2026-11-23: "it is only for them to experience it"); the SQL twin counts whole MB. */
export const STORAGE_MB = 1_000_000;

export const TIER_CAPS: Record<VendorTier, TierCaps> = {
  free: {
    storageBytes: 50 * STORAGE_MB, // owner 2026-11-23 "SUPPLIER SIZES FIXED": "free should only be 50 clients compressed photos", a trial, not a plan to stay on (was 256 MB) — every file the shop holds counts
    whitelistPerDate: WHITELIST_PER_DATE_ALL_PLANS, // 2026-10-23 — same on every plan (was 1)
    waitlistAcceptances: WAITLIST_SETTING_MAX, // owner 2026-11-18 "SUPPLIER PLANS REBUILT": the waitlist is a lead — no plan limit; the shop sets its own number, up to 10
    serviceCardsTotal: 1, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": live cards 1 · 3 · 15 · no limit · no limit
    chat: 'chat', // 2026-10-23 — every plan answers couples (the inbox was ungated 2026-07-24)
    parentCategories: 1, // owner 2026-11-18 "SUPPLIER PLANS REBUILT": main categories 1 · 1 · 2 · 8 · all 12 · all 12
    agentAccounts: 0, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": people beyond the owner 0 · 0 · 2 · no limit · no limit
    branchesIncluded: 0, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": branches besides the main shop 0 · 0 · 0 · no limit · no limit (one registered business)
    scheduling: 'manual',
    marketplaceSearchable: true, // once verified — the queries gate on verification_state (2026-10-23)
    nameMode: 'verified', // real name once verified (2026-10-23) — see NameMode
    slotsPerDay: Infinity, // no plan limit — the supplier's own daily capacity governs (2026-10-23)
    slotsTimeBounded: false,
    inAppCustomersPerWeek: Infinity, // no weekly limit (2026-10-23)
    inAppGated: false,
    importCustomerTokenCost: 0,
    eventPhotosPerEvent: EVENT_PHOTOS_FREE_PLANS, // owner 2026-11-23: "if they are free. they will be limited to 10 photos per event only. no videos."
    eventVideos: false,
    galleryBackCatalogPhotosPerCategory: 20, // MB19 — per category, every tier; event-linked is never counted
    marketIntel: false,
    theftWatch: false,
    performanceTrends: false, // owner 2026-11-18 "SUPPLIER PLANS REBUILT": basic graphs from Verified; unverified Free sees none
    performanceAdvanced: false,
    soloBusinessTools: false,
    formMediaUploads: false, // owner 2026-11-22 "FINAL LADDER": every tool on every paid size — not on the free plans
    cardMakerDetailed: false, // owner 2026-11-18 "SUPPLIER PLANS REBUILT" (ruling 33): Free = Basic maker only; Verified and up = Detailed + all 7 Availability styles
    floorPlanUnits: false, // owner 2026-11-22 "FINAL LADDER": Floor plan view on every paid size; Grid for all
    specialTools: false, // a paid widget works only on a paid plan, and only once bought (owner a02673ac, 23 Nov)
    makers: false, // a maker opens only on Pro or Ultra (owner 2026-12-01, DECISION_LOG e3d4af51)
    formVideoLinks: false, // owner 2026-11-22 "FINAL LADDER": every tool on every paid size
    editorialTagged: true, // always free (Simplicity Canon rule 2 · 2026-07-16)
    editorialFeatures: false, // proactive editorial featuring — Pro+ (§ 1 GROW)
    seoLevel: 'basic', // basic indexability is free for all (§ 8)
    reviewStarsCounted: true,
    reviewCommentsViewable: true,
    website: 'basic',
    customWebsiteName: false,
    premiumPage: false,
    inquireLink: true,
  },
  // Verified — legacy FREE tier kept for backward compatibility. RETUNED
  // 2026-06-25 (owner-approved) so the ladder is strictly monotonic
  // Free < Verified < Supplier Plus: parentCategories 3→1, agentAccounts 1→0, and
  // inAppGated false→true (verified now burns tokens per in-app answer — but
  // still keeps its 10/week cap, enforced in unlock_vendor_event). ⚠ The 10/week
  // cap and the 2-per-category edge are GONE (owner 2026-10-23, "plans price reach,
  // not income"): Supplier Plus is better on reach and tools, never on how much a shop may sell.
  verified: {
    storageBytes: 1 * STORAGE_GB, // owner 2026-11-23 "SUPPLIER SIZES FIXED": Verified 1 GB (was 2 GB) — every file the shop holds counts
    // OWNER 2026-08-29 — verified gets its OWN pair, 2 / 1. It used to clone the
    // FREE numbers (1 / 0) because the 2026-08-09 grid gave four numbers for five
    // tiers and `verified` was the row the build had to invent. Asked directly, the
    // owner answered *"we already had a table for this"* — so the table wins. Both
    // moves WIDEN, and free <= verified <= solo still holds on both keys (solo's
    // waitlist is also 1), which the ladder test asserts.
    whitelistPerDate: WHITELIST_PER_DATE_ALL_PLANS, // 2026-10-23 — same on every plan (was 2)
    waitlistAcceptances: WAITLIST_SETTING_MAX, // owner 2026-11-18 "SUPPLIER PLANS REBUILT": the waitlist is a lead — no plan limit; the shop sets its own number, up to 10
    serviceCardsTotal: 3, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": live cards 1 · 3 · 15 · no limit · no limit
    chat: 'chat',
    parentCategories: 1, // owner 2026-11-18 "SUPPLIER PLANS REBUILT": main categories 1 · 1 · 2 · 8 · all 12 · all 12
    agentAccounts: 0, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": people beyond the owner 0 · 0 · 2 · no limit · no limit
    branchesIncluded: 0, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": branches besides the main shop 0 · 0 · 0 · no limit · no limit (one registered business)
    scheduling: 'hybrid',
    marketplaceSearchable: true,
    // NAME IS NEVER GATED (owner "open it up" lock · Vendor_Subscription_Ladder_
    // 2026-07-22 §3). Was 'screen' (anonymized until first chat reply / upgrade)
    // — the name paywall. A `verified` vendor is a real, verified business on the
    // free plan; couples must always see who's there, so the real business name
    // shows day-1 on every tier. Paid tiers buy PROMINENCE + REACH (radius,
    // seats, categories, market intel), never the name itself.
    nameMode: 'true',
    marketIntel: false,
    theftWatch: false,
    performanceTrends: true, // owner 2026-11-18 "SUPPLIER PLANS REBUILT": basic graphs from Verified; unverified Free sees none
    performanceAdvanced: false,
    soloBusinessTools: false,
    formMediaUploads: false, // owner 2026-11-22 "FINAL LADDER": every tool on every paid size — not on the free plans
    cardMakerDetailed: true, // owner 2026-11-18 "SUPPLIER PLANS REBUILT" (ruling 33): Free = Basic maker only; Verified and up = Detailed + all 7 Availability styles
    floorPlanUnits: false, // owner 2026-11-22 "FINAL LADDER": Floor plan view on every paid size; Grid for all
    specialTools: false, // a paid widget works only on a paid plan, and only once bought (owner a02673ac, 23 Nov)
    makers: false, // a maker opens only on Pro or Ultra (owner 2026-12-01, DECISION_LOG e3d4af51)
    formVideoLinks: false, // owner 2026-11-22 "FINAL LADDER": every tool on every paid size
    slotsPerDay: Infinity, // no plan limit (2026-10-23; was 1)
    slotsTimeBounded: false,
    inAppCustomersPerWeek: Infinity, // no weekly limit (2026-10-23; was 10)
    inAppGated: true,
    importCustomerTokenCost: 0,
    eventPhotosPerEvent: EVENT_PHOTOS_FREE_PLANS, // owner 2026-11-23: Verified takes Free's number (a ₱0 plan) — 10 photos, no videos
    eventVideos: false,
    galleryBackCatalogPhotosPerCategory: 20, // MB19 — per category, every tier; event-linked is never counted
    editorialTagged: true, // always free (Simplicity Canon rule 2 · 2026-07-16)
    editorialFeatures: false, // proactive editorial featuring — Pro+ (§ 1 GROW)
    seoLevel: 'basic', // basic indexability is free for all (§ 8)
    reviewStarsCounted: true,
    reviewCommentsViewable: true,
    website: 'custom',
    customWebsiteName: false,
    premiumPage: false,
    inquireLink: true,
  },
  // Supplier Plus — the entry-level paid tier, billed monthly (price from vendor_billing_catalog).
  // One category, one operator + one helper. Real name shown day-1 (paid).
  // Token-burn model same as Pro/Enterprise (inAppGated = true). One agent seat
  // (owner 2026-07-02 — Supplier Plus now sits one seat above Free · Verified's 0).
  solo: {
    storageBytes: 50 * STORAGE_GB, // owner 2026-11-23 "SUPPLIER SIZES FIXED": Plus 50 GB (was 128 GB) — every file the shop holds counts
    whitelistPerDate: WHITELIST_PER_DATE_ALL_PLANS, // 2026-10-23 (was 3)
    waitlistAcceptances: WAITLIST_SETTING_MAX, // owner 2026-11-18 "SUPPLIER PLANS REBUILT": the waitlist is a lead — no plan limit; the shop sets its own number, up to 10
    serviceCardsTotal: 15, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": live cards 1 · 3 · 15 · no limit · no limit
    marketIntel: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    theftWatch: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    performanceTrends: true, // owner 2026-11-18 "SUPPLIER PLANS REBUILT": basic graphs from Verified; unverified Free sees none
    performanceAdvanced: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    soloBusinessTools: true,
    formMediaUploads: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    cardMakerDetailed: true, // owner 2026-11-18 "SUPPLIER PLANS REBUILT" (ruling 33): Free = Basic maker only; Verified and up = Detailed + all 7 Availability styles
    floorPlanUnits: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    specialTools: true, // a paid widget bought in the Toolkit works on this plan (owner a02673ac, 23 Nov; was "included")
    makers: false, // a maker opens only on Pro or Ultra (owner 2026-12-01, DECISION_LOG e3d4af51)
    formVideoLinks: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    chat: 'chat',
    parentCategories: Infinity, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": no category cap on a paid size
    agentAccounts: 2, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": people beyond the owner 0 · 0 · 2 · no limit · no limit
    branchesIncluded: 0, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": branches besides the main shop 0 · 0 · 0 · no limit · no limit (one registered business)
    scheduling: 'hybrid',
    marketplaceSearchable: true,
    nameMode: 'true',
    slotsPerDay: Infinity, // no plan limit (2026-10-23; was 1)
    slotsTimeBounded: true, // owner 2026-11-22 "SAME FEATURES IN EVERY SIZE" (was Pro and up)
    inAppCustomersPerWeek: Infinity,
    inAppGated: true,
    importCustomerTokenCost: 0,
    eventPhotosPerEvent: Infinity, // owner 2026-11-23 "PLUS GETS UNLIMITED EVENT PHOTOS AND VIDEOS TOO" — storage is the only limit
    eventVideos: true,
    galleryBackCatalogPhotosPerCategory: 20, // MB19 — per category, every tier; event-linked is never counted
    editorialTagged: true, // always free (Simplicity Canon rule 2 · 2026-07-16)
    editorialFeatures: true, // owner 2026-11-22 "SAME FEATURES IN EVERY SIZE" (was Pro and up)
    // Every paid size has the same visibility (owner 2026-11-22 "SAME FEATURES IN EVERY SIZE"): the top band, AEO
    // included. Was ENHANCED for Plus, AEO for Pro, PRIORITY for Ultra.
    seoLevel: 'priority',
    reviewStarsCounted: true,
    reviewCommentsViewable: true,
    website: 'custom',
    customWebsiteName: true, // owner 2026-11-04 "SUPPLIER PLAN ALLOWANCES": "website applies to solo as well" (was false)
    premiumPage: true, // owner 2026-11-22 "SAME FEATURES IN EVERY SIZE" (was Pro and up)
    inquireLink: true,
  },
  pro: {
    storageBytes: 250 * STORAGE_GB, // owner 2026-12-09 "SUPPLIER PRO = 250 GB, ULTRA = 750 GB": "make pro 250Gb" (was 256 GB) — every file the shop holds counts
    whitelistPerDate: WHITELIST_PER_DATE_ALL_PLANS,
    waitlistAcceptances: WAITLIST_SETTING_MAX, // owner 2026-11-18 "SUPPLIER PLANS REBUILT": the waitlist is a lead — no plan limit; the shop sets its own number, up to 10
    // Market intel (cross-business Demand Radar + Price-Position) is PRO-AND-UP
    // (owner 2026-07-11 — supersedes the 2026-07-01 "Enterprise-only" call, which
    // the marketing copy had already been advertising as a Pro benefit). Pro also
    // keeps the full OWN-business analytics via performanceAdvanced.
    marketIntel: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    theftWatch: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    performanceTrends: true, // owner 2026-11-18 "SUPPLIER PLANS REBUILT": basic graphs from Verified; unverified Free sees none
    performanceAdvanced: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    soloBusinessTools: true,
    formMediaUploads: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    cardMakerDetailed: true, // owner 2026-11-18 "SUPPLIER PLANS REBUILT" (ruling 33): Free = Basic maker only; Verified and up = Detailed + all 7 Availability styles
    floorPlanUnits: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    specialTools: true, // a paid widget bought in the Toolkit works on this plan (owner a02673ac, 23 Nov; was "included")
    makers: true, // a maker opens only on Pro or Ultra (owner 2026-12-01, DECISION_LOG e3d4af51)
    formVideoLinks: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    serviceCardsTotal: Infinity, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": live cards 1 · 3 · 15 · no limit · no limit
    chat: 'chat',
    parentCategories: Infinity, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": no category cap on a paid size
    agentAccounts: Infinity, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": people beyond the owner 0 · 0 · 2 · no limit · no limit
    branchesIncluded: Infinity, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": branches besides the main shop 0 · 0 · 0 · no limit · no limit (one registered business)
    scheduling: 'hybrid',
    marketplaceSearchable: true,
    nameMode: 'true',
    slotsPerDay: Infinity, // no plan limit (2026-10-23; was 3)
    slotsTimeBounded: true,
    inAppCustomersPerWeek: Infinity,
    inAppGated: true,
    importCustomerTokenCost: 0,
    eventPhotosPerEvent: Infinity, // owner 2026-11-23 "PLUS GETS UNLIMITED EVENT PHOTOS AND VIDEOS TOO" — storage is the only limit
    eventVideos: true,
    galleryBackCatalogPhotosPerCategory: 20, // MB19 — per category, every tier; event-linked is never counted
    editorialTagged: true,
    editorialFeatures: true, // GROW row unlocks at Pro (§ 1)
    // Every paid size has the same visibility (owner 2026-11-22 "SAME FEATURES IN EVERY SIZE"; was AEO).
    seoLevel: 'priority',
    reviewStarsCounted: true,
    reviewCommentsViewable: true,
    website: 'custom',
    customWebsiteName: true,
    premiumPage: true,
    inquireLink: true,
  },
  // Enterprise is now a BOUNDED "larger range", not truly unlimited (owner
  // 2026-07-01, alongside the ₱4,999→₱7,999 reprice — 28-day fee finalized at
  // ₱7,999 on 2026-07-10). The four scale axes are
  // finite. (The negotiated "Custom" tier that sat above it was retired from the
  // app 2026-11-06 — Ultra's add-ons are the way past Ultra.) Left unbounded: parentCategories ("all
  // categories" — taxonomy-bounded already) + servicesPerLeaf + inApp volume.
  enterprise: {
    storageBytes: 750 * STORAGE_GB, // owner 2026-12-08/09 "SUPPLIER PRO = 250 GB, ULTRA = 750 GB": "Ultra same price. make it 750Gb" (was 1 TB) — every file the shop holds counts
    whitelistPerDate: WHITELIST_PER_DATE_ALL_PLANS, // 2026-10-23 (was 10)
    waitlistAcceptances: WAITLIST_SETTING_MAX, // owner 2026-11-18 "SUPPLIER PLANS REBUILT": the waitlist is a lead — no plan limit; the shop sets its own number, up to 10
    marketIntel: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    theftWatch: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    performanceTrends: true, // owner 2026-11-18 "SUPPLIER PLANS REBUILT": basic graphs from Verified; unverified Free sees none
    performanceAdvanced: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    soloBusinessTools: true,
    formMediaUploads: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    cardMakerDetailed: true, // owner 2026-11-18 "SUPPLIER PLANS REBUILT" (ruling 33): Free = Basic maker only; Verified and up = Detailed + all 7 Availability styles
    floorPlanUnits: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    specialTools: true, // a paid widget bought in the Toolkit works on this plan (owner a02673ac, 23 Nov; was "included")
    makers: true, // a maker opens only on Pro or Ultra (owner 2026-12-01, DECISION_LOG e3d4af51)
    formVideoLinks: true, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": every tool on every paid size
    serviceCardsTotal: Infinity, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": live cards 1 · 3 · 15 · no limit · no limit
    chat: 'chat',
    parentCategories: Infinity, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": no category cap on a paid size
    agentAccounts: Infinity, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": people beyond the owner 0 · 0 · 2 · no limit · no limit
    branchesIncluded: Infinity, // owner 2026-11-22 "FINAL LADDER" + "STARTER BUSINESS": branches besides the main shop 0 · 0 · 0 · no limit · no limit (one registered business)
    scheduling: 'hybrid',
    marketplaceSearchable: true,
    nameMode: 'true',
    slotsPerDay: Infinity, // no plan limit (2026-10-23; was 8)
    slotsTimeBounded: true,
    inAppCustomersPerWeek: Infinity,
    inAppGated: true,
    importCustomerTokenCost: 0,
    eventPhotosPerEvent: Infinity, // owner 2026-11-23 "PLUS GETS UNLIMITED EVENT PHOTOS AND VIDEOS TOO" — storage is the only limit
    eventVideos: true,
    galleryBackCatalogPhotosPerCategory: 20, // MB19 — per category, every tier; event-linked is never counted
    editorialTagged: true,
    editorialFeatures: true, // GROW row unlocks at Pro (§ 1)
    // Every paid size has the same visibility (owner 2026-11-22 "SAME FEATURES IN EVERY SIZE").
    seoLevel: 'priority',
    reviewStarsCounted: true,
    reviewCommentsViewable: true,
    website: 'custom',
    customWebsiteName: true,
    premiumPage: true,
    inquireLink: true,
  },
};

/**
 * What a plan costs a month, in PHP — ONLY the two free plans, whose price is the word "free" and not a catalogue row.
 * A paid plan is `null` here on purpose: its price lives in `vendor_billing_catalog` (read via getVendorPrices), and a
 * failed read says "Couldn't read", never a typed fallback (owner 2026-11-22 "FINAL LADDER": monthly only, no yearly, no add-ons).
 */
export const TIER_PRICE_PHP = {
  free: { monthly: 0 },
  verified: { monthly: 0 },
  solo: { monthly: null },
  pro: { monthly: null },
  enterprise: { monthly: null },
} as const satisfies Record<VendorTier, { monthly: number | null }>;

export const TIER_LABEL: Record<VendorTier, string> = {
  free: 'Free',
  verified: 'Free · Verified',
  // ⚖ Owner 2026-11-14 ("SIMPLER SUPPLIER PLANS … NAMED PLUS · PRO · ULTRA (NO "SUPPLIER")"): *"maybe remove the
  // Supplier and just label them as plus pro and ultra?"*. The internal keys (`solo` · `pro` · `enterprise`) and every
  // SKU id stay unchanged — only the words move. The couple side keeps "Event Plus/Pro/Ultra".
  // `no-enterprise-plan-name.test.ts` holds that `enterprise` is never shown.
  solo: 'Plus',
  pro: 'Pro',
  enterprise: 'Ultra',
};

/**
 * Ordinal rank of a tier on the value ladder (Free 0 … Ultra 4). Use this for
 * "this tier or higher" gates instead of hard `tier === 'enterprise'` equality.
 * `verified` outranks `free` but is still a free tier; the paid ladder is
 * solo < pro < enterprise.
 */
const TIER_RANK: Record<VendorTier, number> = {
  free: 0,
  verified: 1,
  solo: 2,
  pro: 3,
  enterprise: 4,
};

export function tierRank(tier: string | null | undefined): number {
  return TIER_RANK[asVendorTier(tier)];
}

/** True when `tier` is at or above `min` on the value ladder. */
export function isTierAtLeast(
  tier: string | null | undefined,
  min: VendorTier,
): boolean {
  return tierRank(tier) >= TIER_RANK[min];
}

/**
 * 💾 THE FIRST PAID SIZE — owner 2026-11-22, DECISION_LOG "SUPPLIER PLANS MIRROR ICLOUD+: ONE PRODUCT, SAME FEATURES IN
 * EVERY SIZE": every paid size (Plus, Pro, Ultra) has every supplier feature; only storage differs (and Plus keeps its
 * starter limits on live cards, people and branches, which TIER_CAPS holds). A feature that opened on Pro or Ultra
 * opens here, so the next ladder change moves every gate at once.
 */
export const FIRST_PAID_SIZE: VendorTier = 'solo';

/** Is this a paid size (Plus, Pro or Ultra — and anything above)? Every paid-only feature gate reads this. */
export function isPaidSize(tier: string | null | undefined): boolean {
  return isTierAtLeast(tier, FIRST_PAID_SIZE);
}

/**
 * May this tier buy paid EXTRA team seats beyond its base cap? No plan (owner 2026-11-22 "FINAL LADDER": no add-ons — Pro and Ultra have no
 * people limit, Plus has its 2). Still asked by team/actions.ts (`buyExtraSeat`) + the invite guard, so a stale
 * door refuses on the server.
 */
export function canBuyExtraSeats(_tier: string | null | undefined): boolean {
  return false;
}

/**
 * May this tier BUY branches beyond its included ones? No plan (owner 2026-11-22 "FINAL LADDER": no add-ons — Pro and Ultra have no branch
 * limit; `vendor_additional_branch` is retired in the catalogue). Still asked by branches/actions.ts, so a stale
 * door refuses on the server.
 */
export function canBuyExtraBranches(_tier: string | null | undefined): boolean {
  return false;
}

/*
 * ULTRA ADD-ONS — RETIRED AS PURCHASES (owner 2026-11-14, DECISION_LOG "SIMPLER SUPPLIER PLANS", item 3): Ultra's
 * higher limits are built in (all 16 categories · 30 cards each · 10 bookings a day per service · waiting list 3), so
 * +1 category · +1 service card · +1 waiting-list place · +1 booking per date are no longer sold on ANY plan. Only the
 * extra seat and the extra branch stayed until owner 2026-11-22 "FINAL LADDER" retired them too (`canBuyExtraSeats` / `canBuyExtraBranches` above).
 * ⚠ A shop that ALREADY bought one keeps it until it runs out (item 11) — that is {@link holdsBoughtExtras}, never these.
 */

/** May this tier buy +1 main category? No plan, since 2026-11-14 (Ultra includes all 16). */
export function canBuyExtraCategories(_tier: string | null | undefined): boolean {
  return false;
}

/** May this tier buy +1 service card? No plan, since 2026-11-14 (the ₱990-per-10 pack, ruling 39, is not built yet). */
export function canBuyExtraServiceCards(_tier: string | null | undefined): boolean {
  return false;
}

/** May this tier buy +1 wait-list place per date? No plan, since 2026-11-14. */
export function canBuyExtraWaitlist(_tier: string | null | undefined): boolean {
  return false;
}

/** May this tier buy +1 booking per date? No plan, since 2026-11-14 (Ultra includes 10 a day per service). */
export function canBuyExtraBookingsPerDate(_tier: string | null | undefined): boolean {
  return false;
}

/**
 * Do this plan's bought "+1" counts still count? Ultra — the only plan that could buy them. They are added on top of
 * the plan until the paid orders behind them run out (the activation hook recomputes the counts from paid orders);
 * the database's `service_card_daily_limit` adds them on the same rule.
 */
export function holdsBoughtExtras(tier: string | null | undefined): boolean {
  return isTierAtLeast(tier, 'enterprise');
}

/**
 * Does this plan have branches at all (Pro and Ultra: no limit, owner 2026-11-22 "FINAL LADDER")? What decides whether a branch picker /
 * manager is worth reading for.
 */
export function planHasBranches(tier: string | null | undefined): boolean {
  return tierCaps(tier).branchesIncluded > 0 || canBuyExtraBranches(tier);
}

/**
 * How many MORE included (fee-free) branches this plan may add, given how many live included branches the shop
 * already holds. Never negative: a shop already over a lowered allowance keeps every branch it has (they stay live —
 * owner 2026-11-04, "shops already over the limit keep their branches, but can't add more") and simply has 0 left.
 */
export function includedBranchesLeft(tier: string | null | undefined, includedInUse: number): number {
  return Math.max(0, tierCaps(tier).branchesIncluded - Math.max(0, includedInUse));
}

/**
 * The first MARKETED plan (Verified · Supplier Plus · Pro · Ultra) whose caps pass `has` — what "Comes with Supplier Plus" says.
 * Read from the table, never typed, so moving a feature down a rung moves every sentence with it. Null when no
 * marketed plan has it.
 */
export function firstPlanWith(has: (c: TierCaps) => boolean): VendorTier | null {
  for (const t of ['verified', 'solo', 'pro', 'enterprise'] as const) if (has(TIER_CAPS[t])) return t;
  return null;
}

/**
 * The allowance the LOWEST plan that includes a counted feature gives — e.g.
 * the first tier with any team seats, or any waitlist places. Read from the
 * table above, never typed in, so it follows every owner edit to the ladder.
 * Used by `vendorAllowance()` (lib/vendor-feature-gate.ts) while the plan
 * paywall is switched off. 0 only if no plan includes the feature at all.
 */
export function entryTierAllowance(key: 'agentAccounts' | 'waitlistAcceptances'): number {
  const ladder = [...VENDOR_TIERS].sort((a, b) => TIER_RANK[a] - TIER_RANK[b]);
  for (const t of ladder) {
    const v = TIER_CAPS[t][key];
    if (v > 0) return v;
  }
  return 0;
}

/** Normalize an arbitrary string (or null) to a VendorTier, defaulting to 'free'. */
export function asVendorTier(raw: string | null | undefined): VendorTier {
  return (VENDOR_TIERS as readonly string[]).includes(raw ?? '')
    ? (raw as VendorTier)
    : 'free';
}

export function tierCaps(tier: string | null | undefined): TierCaps {
  return TIER_CAPS[asVendorTier(tier)];
}

/**
 * TRUE when the tier shows the real business name day-1 (the `isPaidTier` reveal
 * flag passed to resolveVendorDisplayName). Per the "open it up" lock
 * (Vendor_Subscription_Ladder_2026-07-22 §3) a vendor's name is NEVER gated, so
 * every couple-facing tier resolves 'true' here; only the internal unverified
 * `free` state may still carry the anonymized placeholder. Derive from the
 * `nameMode` cap — never hardcode a tier set (that was the vendor-cards.ts bug).
 */
export function isTrueNameTier(tier: string | null | undefined): boolean {
  return tierCaps(tier).nameMode === 'true';
}

/** Can this tier receive/answer in-app inquiries at all? Every plan can (owner 2026-10-23). */
export function canAcceptInAppInquiries(tier: string | null | undefined): boolean {
  return tierCaps(tier).inAppCustomersPerWeek > 0;
}

/**
 * EXACT TIME SLOTS ARE ON EVERY PLAN (owner 2026-10-14, DECISION_LOG 🧑‍🤝‍🧑 call 3: *"Time slots open to all plans
 * (were Enterprise-only)"*, kept by ✅ "APPROVE"). Until then only Enterprise could plot named time windows; every
 * plan may now — Free included. The function stays so every caller keeps one place to ask; there is no SQL tier gate
 * on slots and none is added. `time-slots-are-on-every-plan.test.ts` holds it.
 */
export function canPlotTimeSlots(_tier: string | null | undefined): boolean {
  return true;
}

/**
 * HYBRID feature gates (owner 2026-07-01). The premium-few gate up to their
 * tier; the ops spine stays free. These read the caps above; enforcement is
 * flag-dark behind isVendorFeatureGateEnabled() (lib/vendor-feature-gate.ts) so
 * the founder + demo/test vendors (all tier_state='free' today) aren't locked
 * out until paid vendors exist in prod.
 */
export function canSeeMarketIntel(tier: string | null | undefined): boolean {
  return tierCaps(tier).marketIntel; // Demand Radar + Price-Position (Pro-and-up · 2026-07-11)
}
export function canSeeTheftWatch(tier: string | null | undefined): boolean {
  return tierCaps(tier).theftWatch; // reverse-image theft watch (Pro+)
}
export function canSeePerformanceTrends(tier: string | null | undefined): boolean {
  return tierCaps(tier).performanceTrends; // My Performance access + basic Momentum (Supplier Plus and up); snapshot panel stays free
}
export function canSeePerformanceAdvanced(tier: string | null | undefined): boolean {
  return tierCaps(tier).performanceAdvanced; // ROI + Funnel + daily/revenue Momentum + detail families (Pro+)
}
export function canUseSoloBusinessTools(tier: string | null | undefined): boolean {
  return tierCaps(tier).soloBusinessTools; // earnings dashboard + recap sharing (Supplier Plus and up)
}

/**
 * GROWTH row of the locked matrix — proactive EDITORIAL FEATURING (Pro+).
 *
 * ⚠ Not the editorial CREDIT chip: being named/credited in a couple's story is
 * free at every tier forever (Simplicity Canon rule 2 · `editorialTagged`). This
 * helper answers only "is this vendor eligible to be picked for a Setnayan-
 * authored feature slot?".
 */
export function canUseEditorialFeatures(tier: string | null | undefined): boolean {
  return tierCaps(tier).editorialFeatures; // Pro-and-up (locked matrix § 1 GROW)
}

/**
 * WHITELIST cap — accepted-but-not-yet-locked customers the vendor may hold for
 * ONE date. {@link WHITELIST_PER_DATE_ALL_PLANS} on every plan (owner 2026-10-23; was
 * Free 1 · Verified 2 · Supplier Plus 3 · Pro 5 · Enterprise 10 from 2026-08-09).
 *
 * Enforcement lives in the DATABASE (`enforce_vendor_whitelist_per_date`,
 * migration 20271121655918), because accepting is reachable from the vendor
 * inbox, the admin demo console and any future surface, and a per-date count is
 * racy client-side. This helper exists so a UI can show the number and warn
 * BEFORE the vendor hits the wall — never as the gate itself.
 */
export function vendorWhitelistPerDate(tier: string | null | undefined): number {
  return tierCaps(tier).whitelistPerDate;
}

/**
 * WAITLIST cap — queued couples the vendor may accept for one taken date.
 * Free·Verified 0 · Supplier Plus 0 · Pro 1 · Ultra 5 (owner 2026-11-04, "SUPPLIER PLAN
 * ALLOWANCES"; was Free 0 · Verified 1 · Supplier Plus 1 · Pro 3 · Ultra 5). `0` means the
 * plan has no waitlist at all. Couples a shop already accepted stay accepted — the
 * cap is counted only when it picks another (`pickWaitlistCouple`).
 */
export function vendorWaitlistAcceptances(tier: string | null | undefined): number {
  return tierCaps(tier).waitlistAcceptances;
}

/** Does this plan include the Booked-Out Waitlist at all? (Free does not.) */
export function canUseWaitlist(tier: string | null | undefined): boolean {
  return vendorWaitlistAcceptances(tier) > 0;
}

/**
 * Ordinal rank of the external-visibility ladder, so "at least enhanced" is a
 * comparison instead of a set membership (the same lesson as `TIER_RANK`: a
 * hardcoded tier set is what broke `canPlotTimeSlots`).
 */
export const SEO_LEVEL_RANK: Record<VendorSeoLevel, number> = {
  basic: 0,
  enhanced: 1,
  aeo: 2,
  priority: 3,
};

/** The tier's bundled external-visibility level (§ 8). Never a price — a level. */
export function vendorSeoLevel(tier: string | null | undefined): VendorSeoLevel {
  return tierCaps(tier).seoLevel;
}

/** True when the tier's SEO level is at or above `min`. */
export function isSeoLevelAtLeast(
  tier: string | null | undefined,
  min: VendorSeoLevel,
): boolean {
  return SEO_LEVEL_RANK[vendorSeoLevel(tier)] >= SEO_LEVEL_RANK[min];
}

/** A plan's name in a ladder: the legacy `verified` tier reads "Verified"; the rest read their marketed label. */
const reachName = (t: VendorTier) => (t === 'verified' ? 'Verified' : TIER_LABEL[t]);

/**
 * 🗂 HOW MANY CATEGORIES EACH PLAN RUNS, IN WORDS — read from `TIER_CAPS.parentCategories`, never typed (owner, the
 * 2026-11-06 /open-shop gate walk: the plan limit said at the primary-service pick, "How many categories you can run
 * depends on your plan ⓘ"). The plans a new shop can be on, in order — Free · Verified · Supplier Plus · Pro · Ultra (Custom is
 * retired from the app, DECISION_LOG 2026-11-06). Neighbouring plans with the same number share one line.
 */
const CATEGORY_LADDER: readonly VendorTier[] = ['free', 'verified', 'solo', 'pro', 'enterprise'];

export function categoryLadder(): { plan: string; categories: string }[] {
  const out: { plans: string[]; n: number }[] = [];
  for (const t of CATEGORY_LADDER) {
    const n = TIER_CAPS[t].parentCategories;
    const last = out[out.length - 1];
    if (last && last.n === n) last.plans.push(reachName(t));
    else out.push({ plans: [reachName(t)], n });
  }
  return out.map(({ plans, n }) => ({
    // "Plus, Pro and Ultra" — one plain list once every paid size shares a number (2026-11-22).
    plan: plans.length > 1 ? `${plans.slice(0, -1).join(', ')} and ${plans[plans.length - 1]}` : plans[0]!,
    categories: Number.isFinite(n) ? `${n} ${n === 1 ? 'category' : 'categories'}` : 'every category',
  }));
}

/** The capture rule for one supplier at one event — read from `TIER_CAPS`, never typed at a gate. */
export type EventCaptureRule = {
  /** Photos this shop may take at one event. `null` = no limit (storage is the only ceiling). */
  photoLimit: number | null;
  /** May this shop film clips at an event? */
  videos: boolean;
  /** The plan that lifts the limit, by its label — "Plus" (the first paid size). `null` when nothing is limited. */
  liftedBy: string | null;
};

/**
 * 📸 What a supplier may capture at ONE event on this plan (owner 2026-11-23): Free · Verified 10 photos and no videos;
 * Plus · Pro · Ultra no limit, storage only. The ONE reader of `eventPhotosPerEvent` / `eventVideos` — the capture route,
 * the on-the-day screen and its badge all ask here, so the screen a supplier SEES and the gate they GET cannot drift.
 */
export function eventCaptureRule(tier: string | null | undefined): EventCaptureRule {
  const c = tierCaps(tier);
  const photoLimit = Number.isFinite(c.eventPhotosPerEvent) ? Math.max(0, Math.floor(c.eventPhotosPerEvent)) : null;
  const limited = photoLimit !== null || !c.eventVideos;
  return { photoLimit, videos: c.eventVideos, liftedBy: limited ? TIER_LABEL[FIRST_PAID_SIZE] : null };
}
