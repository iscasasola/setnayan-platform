/**
 * V1 vendor-taxonomy metadata map. Powers the public marketplace at
 * `/explore`, the dashboard planning grid, and the admin taxonomy viewer.
 *
 * 2026-05-31 — Shrunk from the 12-folder / ~196-tile structure to a
 * **10-parent / ~53-tile** wedding taxonomy (design lock:
 * `Vendor_Taxonomy_Shrink_2026-05-30.md`; CLAUDE.md decision log
 * 2026-05-30/31 "Vendor taxonomy shrink" rows). The shrink is a RE-GROUPING:
 *
 *   - The same ~200 canonical_service keys stay in the DB and in vendors'
 *     `services[]` arrays — NOTHING is re-tagged. Each canonical just gets
 *     re-pointed to one of 10 PARENTS plus one of ~53 visible TILES.
 *   - A tile groups several canonicals into one shopping decision (e.g.
 *     Bride's Attire = custom gown + rental + Filipiniana + modest variants).
 *     Religion / tradition / rental / dietary / shoot-type / cart-type are
 *     FACETS underneath a tile, never their own tile.
 *   - Officiants + pre-marriage paperwork LEAVE the marketplace
 *     (`marketplaceHidden`): officiants auto-resolve from the ceremony venue
 *     (Card 04, shipped 2026-05-29); paperwork lives in the Setnayan AI
 *     wizard. The keys stay in the map so admin/lookup consumers don't drop
 *     them into "Unmapped".
 *
 *     ⚠ 2026-08-27 — HIDDEN IS NOT THE SAME AS UNFILED, and for 30 of these
 *     rows the two were conflated for three months. They carried a folder and
 *     NO tile, so `/admin/taxonomy?view=unfiled` listed them as work nobody
 *     had done — while the four branches that are their exact homes
 *     (`officiants` · `counseling_seminars` · `wedding_paperwork` ·
 *     `travel_honeymoon`, created in the admin console 2026-07-03) sat empty.
 *     Every one now names its tile. NOTHING about their visibility changed:
 *     all 30 keep `marketplaceHidden`, and every consumer that could surface
 *     them (`/explore` via deriveBuckets, the /open-shop picker via
 *     getCoverageTaxonomy, the vendor profile picker) drops a hidden leaf
 *     BEFORE it ever looks at the tile. Filing is bookkeeping, not exposure.
 *   - Setnayan first-party services fold UNDER their parent's tiles as an
 *     option (flagged `setnayan`), never as a standalone "★ Setnayan" tile.
 *
 * The DB table (canonical_service_schemas) has no folder/tile/phase column,
 * so this placement lives in code. Add a row here whenever a canonical is
 * added to the DB or the admin viewer drops it into "Unmapped".
 *
 * The legacy `MegaMenuColumn` (pre-2026-05-20) alias is kept below so any
 * straggler import still compiles; `WeddingFolder` now names the 10 parents.
 */

// ─── 10 parents ─────────────────────────────────────────────────────────────
/**
 * The 10 marketplace parents, ordered as the wedding's build sequence:
 * the place → who runs it → what's served → how it looks → the show →
 * capturing it → how you look → the extras → the paper → getting there.
 * (Locked 2026-05-31.) Browse order ≠ booking urgency — Photo & Video
 * (Documentary, #6) still books early via the Setnayan AI deadlines.
 */
export type WeddingFolder =
  | 'venue'
  | 'planning'
  | 'feast'
  | 'design'
  | 'program'
  | 'documentary'
  | 'look'
  | 'booths'
  | 'prints'
  // Gifts, Giveaways & Souvenirs — its own group (owner, 7 Nov 2026; T1).
  | 'gifts_giveaways'
  | 'transport'
  // ── Non-wedding event-type families (gap leaves, 2026-07-20 ·
  //    Whats_Next_Suite_AI_Pricing §gap-leaves) ──
  | 'experience'
  | 'dining'
  | 'logistics_safety'
  | 'insurance'
  | 'specialty'
  // ── A wake's own trades (2026-08-27). Same shape as the gap-leaf families
  //    above: a folder that is not a wedding's, living in a vocabulary whose
  //    name predates the product having more than one kind of event.
  | 'farewell';

/** Canonical render order for the catalog (parent tabs). */
export const WEDDING_FOLDER_ORDER: ReadonlyArray<WeddingFolder> = [
  'venue',
  'planning',
  'feast',
  'design',
  'program',
  'documentary',
  'look',
  'booths',
  'prints',
  'gifts_giveaways',
  'transport',
  'experience',
  'dining',
  'logistics_safety',
  'insurance',
  'specialty',
  // A wake's own trades — last, so no celebration's catalog changes shape.
  'farewell',
];

/**
 * Long human-readable label rendered as the parent section heading.
 *
 * 2026-08-12 — CUSTOMER WORDS, not our internal ones (owner-approved, redesign
 * Session 3). The folder KEYS and `WEDDING_FOLDER_SLUG` are deliberately
 * UNCHANGED, so every `?folder=` link, anchor and saved URL still resolves —
 * this is a display rename with no address cost.
 *
 * ⚠ THIS CONSTANT IS NOT THE ONLY SOURCE THESE WORDS RENDER FROM. The live
 * marketplace catalog reads `service_categories.label_en` / `label_short` from
 * the DB via `getTaxonomy()` (lib/taxonomy-db.ts) and only falls back here when
 * that read is empty or errors. Editing this file alone leaves the catalog
 * headings on the OLD words while the icon-tile strip — which reads this
 * constant directly — shows the new ones: one page, two vocabularies, and no
 * error anywhere. The DB rows are moved in lockstep by migration
 * `20271135090000_friendly_category_labels.sql`, regenerated from here via
 * `scripts/gen-taxonomy-seed.ts`. Change one, change both.
 */
export const WEDDING_FOLDER_LABEL: Record<WeddingFolder, string> = {
  farewell: 'Funeral & Memorial',
  venue: 'Venues & Simbahan',
  planning: 'Coordinators',
  feast: 'Catering & Cakes',
  design: 'Styling, Flowers & Lights',
  program: 'Hosts, Music & Program',
  documentary: 'Photo & Video',
  look: 'Gowns, Barong & HMUA',
  booths: 'Booths, Food Carts & Bars',
  prints: 'Invitations & Prints',
  gifts_giveaways: 'Gifts, Giveaways & Souvenirs',
  transport: 'Bridal Cars & Transport',
  experience: 'Guest experiences',
  dining: 'Dining extras',
  logistics_safety: 'Logistics & safety',
  insurance: 'Insurance & protection',
  specialty: 'Specialty',
};

/**
 * Short label rendered in the icon-tile strip + autocomplete dropdown.
 *
 * Shortened forms of WEDDING_FOLDER_LABEL — these sit in a 44pt chip and as the
 * "in <place>" hint on a search row, so they must stay THUMB-WIDTH. Same
 * lockstep rule as the long labels above: the DB carries its own copy.
 */
export const WEDDING_FOLDER_SHORT_LABEL: Record<WeddingFolder, string> = {
  farewell: 'Funeral',
  venue: 'Venues',
  planning: 'Coordinators',
  feast: 'Catering',
  design: 'Styling',
  program: 'Hosts & music',
  documentary: 'Photo & Video',
  look: 'Gowns & HMUA',
  booths: 'Booths & carts',
  prints: 'Invitations',
  gifts_giveaways: 'Gifts',
  transport: 'Bridal cars',
  experience: 'Experiences',
  dining: 'Dining',
  logistics_safety: 'Logistics',
  insurance: 'Insurance',
  specialty: 'Specialty',
};

/** URL slug for catalog scroll-anchoring + `?folder=` scoping. */
export const WEDDING_FOLDER_SLUG: Record<WeddingFolder, string> = {
  farewell: 'farewell',
  venue: 'venue',
  planning: 'planning',
  feast: 'feast',
  design: 'design',
  program: 'program',
  documentary: 'documentary',
  look: 'look',
  booths: 'booths',
  prints: 'prints',
  gifts_giveaways: 'gifts-giveaways',
  transport: 'transport',
  experience: 'experience',
  dining: 'dining',
  logistics_safety: 'logistics-safety',
  insurance: 'insurance',
  specialty: 'specialty',
};

// ─── ~53 tiles ──────────────────────────────────────────────────────────────
/**
 * The shopping tiles. Each tile groups one or more canonical_services
 * into a single decision.
 *
 * Most are couple-visible. TWO are ADMIN-ONLY filing cabinets, flagged
 * `marketplace_hidden` on their `service_categories` row: `officiants` and
 * `counseling_seminars`. They exist so the 25 deliberately-unsold canonicals
 * under them have a home in the tree instead of piling up in the admin's
 * "Unfiled" tray — see the 2026-08-27 note at the top of this file.
 *
 * `wedding_paperwork` and `travel_honeymoon` were in that set for one day and
 * the owner opened them on 2026-08-27; `wedding_paperwork` moved from the
 * `venue` folder to `planning` in the same change, because a couple hunting
 * for someone to expedite a marriage licence does not open "Venues & churches".
 *
 * `filipiniana_barongs` is a CROSS-VIEW (the same terno/barong vendors as the
 * attire tiles, cross-listed onto it through `secondary_tiles`), not a separate
 * bucket.
 */
export type WeddingTile =
  // VENUE
  | 'reception'
  | 'ceremony_venue'
  | 'officiants'
  | 'counseling_seminars'
  | 'wedding_paperwork'
  // PLANNING
  | 'coordinator'
  | 'date_specialist'
  | 'travel_honeymoon'
  // FEAST
  | 'cake'
  | 'catering'
  | 'stations'
  | 'crew_meals'
  // DESIGN
  | 'stylist_decorator'
  | 'florist'
  | 'lights_sound'
  | 'dance_floor'
  | 'outdoor'
  // Chairs & tents (2026-10-01) — the rental a family books for a home wake or
  // a backyard birthday. Scoped wake · birthday · simple_event in the DB.
  | 'chairs_tents'
  | 'fireworks'
  | 'led_wall'
  | 'digital_services'
  // PROGRAM
  | 'live_band'
  | 'choir'
  | 'orchestra'
  | 'wedding_singer'
  | 'dj'
  | 'choreographer'
  | 'performers'
  | 'host_mc'
  | 'av_production'
  | 'speaker_talent'
  | 'kids_entertainer'
  // DOCUMENTARY
  | 'photo_video'
  | 'editorial'
  | 'livestream'
  // LOOK
  | 'brides_attire'
  | 'grooms_attire'
  | 'womens_attire'
  | 'mens_attire'
  | 'filipiniana_barongs'
  | 'hmua'
  | 'grooming'
  | 'wellness_fitness'
  | 'jewelleries_accessories'
  // Ceremony essentials (2026-11-07) — the arrhae, cord, veil, candles, Bible,
  // pillows and rosary of a Filipino church wedding. DB: migration 20271321738256.
  | 'ceremony_essentials'
  // BOOTHS
  | 'mobile_bar'
  | 'coffee_espresso'
  | 'mocktail'
  | 'food_truck'
  | 'dessert'
  | 'massage_chair'
  | 'food_cart'
  | 'photo_booth'
  | 'perfume_bar'
  | 'arcade_games'
  | 'henna_tattoo'
  | 'mini_nail_bar'
  | 'tarot_astrology_palmistry'
  | 'caricature_calligraphy_painting'
  | 'engraving_embroidery'
  // PRINTS
  | 'printing'
  | 'souvenir_giveaways'
  | 'trophies_awards'
  // TRANSPORT
  | 'bridal_car'
  | 'guest_shuttle'
  | 'escort'
  // TRANSPORT (travel — getting around on a trip, not ferrying guests to a venue)
  | 'transfers_rentals'
  // VENUE (travel + wedding — where you SLEEP, not where the reception is held)
  | 'accommodation'
  // EXPERIENCE (travel)
  | 'tour_activity'
  | 'tour_guide'
  // DINING (reservation geometry — NOT catering)
  | 'restaurant_reservation'
  // LOGISTICS & SAFETY (tournament + large events)
  | 'referee_official'
  | 'event_medic'
  /*
    ── THE HOME FOR A SUPPLIER WE COULD NOT CLASSIFY (2026-09-22) ───────────
    `misc` is the FALLBACK VendorCategory: `eventVendorCategoryForCardKind`
    returns it for an unknown trade, and `vendorCategoryForLeaf` returns it for
    an unknown leaf. So it is what a couple's SELF-ADDED supplier is stamped
    with whenever we cannot name their trade.

    It had no tile of its own, so `shortlist-taxonomy.ts` pinned it to
    **`escort`** — a tier-2 tile under **Cars & transport**. Measured on
    production 2026-09-22: `Seda Hotel` and `Saysay Live Band & Hosting` are
    both `event_vendors.category = 'misc'` on a live wedding, which filed a
    HOTEL and a BAND under "Cars & transport › Escort". Visible, and in the
    last place a couple would look.

    This tile is that home, and it IS `marketplace_hidden` — which is safe, and
    I had that backwards at first. `buildShortlistFolders` qualifies all three
    of its scope filters with `vendors.length === 0`, under a stated invariant:
    "A COUPLE'S EXISTING PICK MUST NEVER VANISH FROM THEIR OWN SHORTLIST." So a
    hidden tile is dropped only while EMPTY. That is exactly the behaviour this
    tile wants: nobody can browse for "Everything else" (it holds no canonical
    service, so it would be a fake door in the catalogue), and the moment a
    couple files a supplier there it appears on their bench.

    ⚠ It is the FIRST hidden tile — `shortlist-taxonomy.ts` still says "No tile
    is hidden today (no-op)" beside that branch. The branch is now live.
  */
  | 'everything_else'
  // INSURANCE & PROTECTION
  | 'event_insurance'
  | 'personal_accident_insurance'
  | 'travel_insurance'
  // SPECIALTY
  | 'reveal_element'
  // FAREWELL — a wake's own trades (2026-08-27)
  // ⚠ The type is called WeddingTile and these are not weddings. That name was
  // already outgrown before this: tour_guide, referee_official and travel
  // insurance live here too. What keeps a crematorium off a couple's Shortlist
  // is the tile's own `applicable_event_types` scope, NOT its absence from this
  // union — a missing tile drops the pick SILENTLY, which is the exact defect
  // this file's coverage test was written after.
  | 'funeral_home'
  | 'cremation'
  | 'memorial_park';

/**
 * ADMIN-ONLY TILES — branches that are never OFFERED for browsing.
 *
 * ⚠ Four of the five are also never rendered to a couple at all. The fifth,
 * `everything_else`, is: it appears on their bench the moment it holds one of
 * their own self-added suppliers. See its entry in the set below.
 *
 * These four exist to give the ~30 deliberately-unsold canonicals under them
 * (every celebrant, the pre-marriage seminars, the marriage paperwork, the
 * honeymoon planners) a HOME IN THE TREE. Before 2026-08-27 those services
 * carried a folder and no tile at all, so `/admin/taxonomy?view=unfiled` listed
 * them as 30 pieces of work nobody had done, while these four branches sat
 * empty three rows away. Filing them is bookkeeping — see the 2026-08-27 note
 * at the top of this file.
 *
 * 🔑 THIS SET IS WHY THEY ARE NOT "DEAD TILES". `taxonomy-tile-reachability.
 * test.ts` fails a tile that resolves to zero canonicals, because a visible
 * empty shelf is a whole trade couples cannot find. That reasoning does not
 * apply to a branch nothing renders — but the guard could not tell the two
 * apart, because the DB expresses the difference (`service_categories.
 * marketplace_hidden`) and the constant had NO WAY TO SAY IT: `fallbackSnapshot`
 * hard-coded `hiddenCategories: {}`. So the moment one DB read hiccuped, every
 * consumer trusting that snapshot would have treated these four as ordinary
 * visible branches. This set closes both holes from one declaration, and it is
 * DERIVED rather than allowlisted — a fifth admin-only branch is covered the
 * day it is added, and un-hiding one turns it straight back into a dead-tile
 * failure.
 *
 * ⚠ Membership here is NOT how a leaf is hidden. A canonical's own
 * `marketplaceHidden` does that, independently, and is what every marketplace
 * consumer actually reads.
 */
export const ADMIN_ONLY_TILES: ReadonlySet<WeddingTile> = new Set([
  // ⚖ OWNER RULING 2026-08-27 — asked which of these four should become things
  // a supplier can list and a couple can book, he opened two and kept two shut:
  //
  //   officiants          SHUT · *"for priest (there are rules) so this needs
  //                        to be under their church (which is at the ceremony
  //                        venue)."* A priest is not shopped for; they come
  //                        with the parish, and `officiant-auto-resolve.ts`
  //                        has surfaced exactly that since 2026-05-30.
  //   counseling_seminars SHUT · not asked about, so not moved. Pre-Cana and
  //                        the rest attach to the rite the same way the
  //                        officiant does. Reopening it is his call, not a
  //                        tidy-up.
  //   wedding_paperwork   OPENED · *"marriage-paper helper yes"*.
  //   travel_honeymoon    OPENED · *"honeymoon planner yes"*.
  'officiants',
  'counseling_seminars',
  /*
    ── `everything_else` (2026-09-22) — A FILING CABINET, WITH ONE DIFFERENCE ──
    It belongs here for the same reason the four above do: it holds no canonical
    service, so it is a branch nobody can browse, and `taxonomy-tile-
    reachability.test.ts` would otherwise call it a dead tile. Membership is
    also what hides it in `fallbackSnapshot()` — closing exactly the hole this
    docblock describes, where one hiccuped DB read would have shown it as an
    ordinary visible branch.

    ⚠ THE DIFFERENCE, STATED RATHER THAN GLOSSED: the heading above says
    "branches a couple never sees, and never should." That is true of the other
    four and NOT of this one. A couple sees this tile the moment one of their
    own self-added suppliers is filed under it, because `buildShortlistFolders`
    qualifies its hidden-tile filter with `vendors.length === 0`. Hidden means
    "not offered for browsing" here, not "never rendered" — and that qualifier
    is the whole reason a hotel the couple typed in is still findable.
    `lib/a-self-added-supplier-has-a-home.test.ts` fails if it is removed.
  */
  'everything_else',
] as const);

/** Tile → its parent. */
/**
 * 🔀 THE MERGED CATEGORIES — T1 part 2 (owner, 16 Nov 2026: "make the taxonomy go live now"; spec
 * TAXONOMY_PH_FULL_2026-11-07.md; migration 20271350082350). Each key is a category that was folded WHOLE into
 * its value: its services, its couples' suppliers, its inspiration parts and its "what couples choose" cards all
 * moved, and the row stays in the database HIDDEN with `merged_into_category_id` pointing here — never deleted,
 * so an old id still names where it went. A merged category holds no service by design, so the dead-tile guards
 * skip these exactly like ADMIN_ONLY_TILES; `fallbackSnapshot()` hides them; `forwardTile()` is the one reader.
 */
export const MERGED_TILES: Readonly<Partial<Record<WeddingTile, WeddingTile>>> = {
  mens_attire: 'womens_attire', // → Entourage & Sponsors
  wedding_singer: 'live_band', // → Live Band & Singers
  mocktail: 'mobile_bar',
  dessert: 'food_cart',
  food_truck: 'food_cart',
  mini_nail_bar: 'massage_chair', // → Pampering
  perfume_bar: 'massage_chair',
  henna_tattoo: 'massage_chair',
  outdoor: 'chairs_tents', // → Rentals & Special Effects
  fireworks: 'chairs_tents',
  dance_floor: 'chairs_tents',
  transfers_rentals: 'guest_shuttle', // → Van / Coaster Rental
  av_production: 'speaker_talent', // → Speakers & AV
};

/** The category an id now lives in: itself, or — for a merged category — where it was merged. */
export function forwardTile<T extends string>(tile: T): T | WeddingTile {
  return (MERGED_TILES as Record<string, WeddingTile | undefined>)[tile] ?? tile;
}

export const TILE_PARENT: Record<WeddingTile, WeddingFolder> = {
  reception: 'venue',
  ceremony_venue: 'venue',
  officiants: 'venue',
  counseling_seminars: 'venue',
  wedding_paperwork: 'planning',
  coordinator: 'planning',
  date_specialist: 'planning',
  travel_honeymoon: 'planning',
  cake: 'feast',
  catering: 'feast',
  stations: 'feast',
  crew_meals: 'feast',
  stylist_decorator: 'design',
  florist: 'design',
  lights_sound: 'design',
  dance_floor: 'design',
  outdoor: 'design',
  chairs_tents: 'design',
  fireworks: 'design',
  led_wall: 'design',
  digital_services: 'design',
  live_band: 'program',
  choir: 'program',
  orchestra: 'program',
  wedding_singer: 'program',
  dj: 'program',
  choreographer: 'program',
  performers: 'program',
  host_mc: 'program',
  av_production: 'program',
  speaker_talent: 'program',
  kids_entertainer: 'program',
  photo_video: 'documentary',
  editorial: 'documentary',
  livestream: 'documentary',
  brides_attire: 'look',
  grooms_attire: 'look',
  womens_attire: 'look',
  mens_attire: 'look',
  filipiniana_barongs: 'look',
  hmua: 'look',
  grooming: 'look',
  wellness_fitness: 'look',
  jewelleries_accessories: 'look',
  ceremony_essentials: 'look',
  mobile_bar: 'booths',
  coffee_espresso: 'booths',
  mocktail: 'booths',
  food_truck: 'booths',
  dessert: 'booths',
  massage_chair: 'booths',
  food_cart: 'booths',
  photo_booth: 'booths',
  perfume_bar: 'booths',
  arcade_games: 'booths',
  henna_tattoo: 'booths',
  mini_nail_bar: 'booths',
  tarot_astrology_palmistry: 'booths',
  caricature_calligraphy_painting: 'booths',
  engraving_embroidery: 'booths',
  printing: 'prints',
  souvenir_giveaways: 'gifts_giveaways', // T1 (owner 7 Nov): its own group
  trophies_awards: 'prints',
  bridal_car: 'transport',
  guest_shuttle: 'transport',
  escort: 'transport',
  transfers_rentals: 'transport',
  accommodation: 'venue',
  tour_activity: 'experience',
  tour_guide: 'experience',
  restaurant_reservation: 'dining',
  referee_official: 'logistics_safety',
  event_medic: 'logistics_safety',
  everything_else: 'logistics_safety',
  event_insurance: 'insurance',
  personal_accident_insurance: 'insurance',
  travel_insurance: 'insurance',
  reveal_element: 'specialty',
  funeral_home: 'farewell',
  cremation: 'farewell',
  memorial_park: 'farewell',
};

/** Tile render order (grouped by parent, in parent order). */
export const WEDDING_TILE_ORDER: ReadonlyArray<WeddingTile> = [
  // VENUE
  'reception',
  'ceremony_venue',
  'officiants',
  'counseling_seminars',
  'accommodation',
  // PLANNING
  'coordinator',
  'date_specialist',
  'travel_honeymoon',
  'wedding_paperwork',
  // FEAST
  'cake',
  'catering',
  'stations',
  'crew_meals',
  // DESIGN
  'stylist_decorator',
  'florist',
  'lights_sound',
  'dance_floor',
  'outdoor',
  'chairs_tents',
  'fireworks',
  'led_wall',
  'digital_services',
  // PROGRAM
  'live_band',
  'choir',
  'orchestra',
  'wedding_singer',
  'dj',
  'choreographer',
  'performers',
  'host_mc',
  'av_production',
  'speaker_talent',
  'kids_entertainer',
  // DOCUMENTARY
  'photo_video',
  'editorial',
  'livestream',
  // LOOK
  'brides_attire',
  'grooms_attire',
  'womens_attire',
  'mens_attire',
  'filipiniana_barongs',
  'hmua',
  'grooming',
  'wellness_fitness',
  'jewelleries_accessories',
  'ceremony_essentials',
  // BOOTHS
  'mobile_bar',
  'coffee_espresso',
  'mocktail',
  'food_truck',
  'dessert',
  'massage_chair',
  'food_cart',
  'photo_booth',
  'perfume_bar',
  'arcade_games',
  'henna_tattoo',
  'mini_nail_bar',
  'tarot_astrology_palmistry',
  'caricature_calligraphy_painting',
  'engraving_embroidery',
  // PRINTS
  'printing',
  'souvenir_giveaways',
  'trophies_awards',
  // TRANSPORT
  'bridal_car',
  'guest_shuttle',
  'escort',
  'transfers_rentals',
  // EXPERIENCE
  'tour_activity',
  'tour_guide',
  // DINING
  'restaurant_reservation',
  // LOGISTICS & SAFETY
  'referee_official',
  'event_medic',
  // Last within the folder — a fallback is never a suggestion.
  'everything_else',
  // INSURANCE & PROTECTION
  'event_insurance',
  'personal_accident_insurance',
  'travel_insurance',
  // SPECIALTY
  'reveal_element',
  // FAREWELL
  'funeral_home',
  'cremation',
  'memorial_park',
];

/** Tile heading + card label. */
export const WEDDING_TILE_LABEL: Record<WeddingTile, string> = {
  funeral_home: 'Funeral Home',
  cremation: 'Cremation',
  memorial_park: 'Memorial Park',
  reception: 'Reception Venues',
  ceremony_venue: 'Ceremony Venues',
  officiants: 'Officiants',
  counseling_seminars: 'Counseling & Seminars',
  wedding_paperwork: 'Documents',
  coordinator: 'Coordinators & Planners',
  date_specialist: 'Date & Feng Shui',
  travel_honeymoon: 'Travel & Honeymoon',
  cake: 'Cakes & Desserts',
  catering: 'Catering',
  stations: 'Live Stations',
  crew_meals: 'Crew Meals',
  stylist_decorator: 'Stylist / Decorator',
  florist: 'Florist',
  lights_sound: 'Lights & Sounds',
  dance_floor: 'Dance Floor',
  outdoor: 'Outdoor',
  chairs_tents: 'Rentals & Special Effects',
  fireworks: 'Fireworks',
  led_wall: 'LED Wall',
  digital_services: 'Digital Services',
  live_band: 'Live Band & Singers',
  choir: 'Choir & Strings',
  orchestra: 'Orchestra',
  wedding_singer: 'Wedding Singer',
  dj: 'DJ',
  choreographer: 'Dance Instructors & Choreographers',
  performers: 'Cultural Performers',
  host_mc: 'Host',
  av_production: 'AV / Production',
  speaker_talent: 'Speakers & AV',
  kids_entertainer: "Kids' Party Entertainers",
  photo_video: 'Photo & Video',
  editorial: 'Editorial',
  livestream: 'Livestream',
  brides_attire: 'Gowns & Couturiers',
  grooms_attire: 'Barong & Suits',
  womens_attire: 'Entourage & Sponsors',
  mens_attire: "Men's Attire",
  filipiniana_barongs: 'Filipiniana & Barongs',
  hmua: 'Hair & Make-up (HMUA)',
  grooming: 'Grooming',
  wellness_fitness: 'Spa & Wellness',
  jewelleries_accessories: 'Jewellers & Accessories',
  ceremony_essentials: 'Ceremony Essentials',
  mobile_bar: 'Mobile Bar',
  coffee_espresso: 'Coffee Cart',
  mocktail: 'Mocktail',
  food_truck: 'Food Truck',
  dessert: 'Dessert',
  massage_chair: 'Pampering',
  food_cart: 'Food Carts',
  photo_booth: 'Photobooths',
  perfume_bar: 'Perfume Bar',
  arcade_games: 'Games',
  henna_tattoo: 'Henna / Tattoo',
  mini_nail_bar: 'Mini Nail Bar',
  tarot_astrology_palmistry: 'Tarot / Astrology / Palmistry',
  caricature_calligraphy_painting: 'Live Art',
  engraving_embroidery: 'Make & Take',
  printing: 'Invitations & Signage',
  souvenir_giveaways: 'Gifts, Giveaways & Souvenirs',
  trophies_awards: 'Trophies & Medals',
  bridal_car: 'Bridal Car',
  guest_shuttle: 'Van / Coaster Rental',
  escort: 'Escort',
  transfers_rentals: 'Transfers & Rentals',
  accommodation: 'Hotels & Resorts',
  tour_activity: 'Tours & Activities',
  tour_guide: 'Tour Guide',
  restaurant_reservation: 'Restaurant (Reservation)',
  referee_official: 'Referees / Officials',
  event_medic: 'Medic, Staff & Security',
  everything_else: 'Everything else',
  event_insurance: 'Event Insurance',
  personal_accident_insurance: 'Personal Accident',
  travel_insurance: 'Travel Insurance',
  reveal_element: 'Reveal Element',
};

/** URL slug for tile-scoped vendor-grid (`?tile=`). */
export const WEDDING_TILE_SLUG: Record<WeddingTile, string> = {
  funeral_home: 'funeral-homes',
  cremation: 'cremation',
  memorial_park: 'memorial-parks',
  reception: 'reception',
  ceremony_venue: 'ceremony-venue',
  officiants: 'officiants',
  counseling_seminars: 'counseling-seminars',
  wedding_paperwork: 'wedding-paperwork',
  coordinator: 'coordinator',
  date_specialist: 'date-specialist',
  travel_honeymoon: 'travel-honeymoon',
  cake: 'cake',
  catering: 'catering',
  stations: 'stations',
  crew_meals: 'crew-meals',
  stylist_decorator: 'stylist-decorator',
  florist: 'florist',
  lights_sound: 'lights-sound',
  dance_floor: 'dance-floor',
  outdoor: 'outdoor',
  chairs_tents: 'chairs-tents',
  fireworks: 'fireworks',
  led_wall: 'led-wall',
  digital_services: 'digital-services',
  live_band: 'live-band',
  choir: 'choir',
  orchestra: 'orchestra',
  wedding_singer: 'wedding-singer',
  dj: 'dj',
  choreographer: 'choreographer',
  performers: 'performers',
  host_mc: 'host-mc',
  av_production: 'av-production',
  speaker_talent: 'speaker-talent',
  kids_entertainer: 'kids-entertainer',
  photo_video: 'photo-video',
  editorial: 'editorial',
  livestream: 'livestream',
  brides_attire: 'brides-attire',
  grooms_attire: 'grooms-attire',
  womens_attire: 'womens-attire',
  mens_attire: 'mens-attire',
  filipiniana_barongs: 'filipiniana-barongs',
  hmua: 'hmua',
  grooming: 'grooming',
  wellness_fitness: 'wellness-fitness',
  jewelleries_accessories: 'jewelleries-accessories',
  ceremony_essentials: 'ceremony-essentials',
  mobile_bar: 'mobile-bar',
  coffee_espresso: 'coffee-espresso',
  mocktail: 'mocktail',
  food_truck: 'food-truck',
  dessert: 'dessert',
  massage_chair: 'massage-chair',
  food_cart: 'food-cart',
  photo_booth: 'photo-booth',
  perfume_bar: 'perfume-bar',
  arcade_games: 'arcade-games',
  henna_tattoo: 'henna-tattoo',
  mini_nail_bar: 'mini-nail-bar',
  tarot_astrology_palmistry: 'tarot-astrology-palmistry',
  caricature_calligraphy_painting: 'caricature-calligraphy-painting',
  engraving_embroidery: 'engraving-embroidery',
  printing: 'printing',
  souvenir_giveaways: 'souvenir-giveaways',
  trophies_awards: 'trophies-awards',
  bridal_car: 'bridal-car',
  guest_shuttle: 'guest-shuttle',
  escort: 'escort',
  transfers_rentals: 'transfers-rentals',
  accommodation: 'accommodation',
  tour_activity: 'tour-activity',
  tour_guide: 'tour-guide',
  restaurant_reservation: 'restaurant-reservation',
  referee_official: 'referee-official',
  event_medic: 'event-medic',
  everything_else: 'everything-else',
  event_insurance: 'event-insurance',
  personal_accident_insurance: 'personal-accident-insurance',
  travel_insurance: 'travel-insurance',
  reveal_element: 'reveal-element',
};

/** Tiles grouped under each parent (derived from WEDDING_TILE_ORDER). */
export const WEDDING_TILES_BY_PARENT: Record<WeddingFolder, WeddingTile[]> =
  (() => {
    const map: Record<WeddingFolder, WeddingTile[]> = {
      farewell: [],
      venue: [],
      planning: [],
      feast: [],
      design: [],
      program: [],
      documentary: [],
      look: [],
      booths: [],
      prints: [],
      gifts_giveaways: [],
      transport: [],
      experience: [],
      dining: [],
      logistics_safety: [],
      insurance: [],
      specialty: [],
    };
    for (const tile of WEDDING_TILE_ORDER) {
      map[TILE_PARENT[tile]].push(tile);
    }
    return map;
  })();

/*
 * `filipiniana_barongs` is a cross-view, not a primary bucket: its services keep their primary
 * role tile (Bride's / Groom's / Women's / Men's Attire) AND are cross-listed onto Filipiniana &
 * Barongs through `secondary_tiles` (the ten entries above). It used to be a hand list here
 * (`FILIPINIANA_BARONG_CANONICALS`) force-set onto the tile in vendor-counts.ts, which no admin
 * could edit and which the database did not hold; ③0-a (2026-10-26) made it ordinary cross-listing
 * rows — migration `one_source_filipiniana_cross_view` — so the cross-view is edited where every
 * other cross-listing is, in /admin/categories.
 */

// ─── Legacy alias (pre-2026-05-20) ──────────────────────────────────────────
// Kept so any straggler import still compiles. New code: WeddingFolder above.
export type MegaMenuColumn = 1 | 2 | 3 | 4 | 5;
export const MEGA_MENU_COLUMN_LABEL: Record<MegaMenuColumn, string> = {
  1: 'Capture (Visual)',
  2: 'Music & Entertainment',
  3: 'Food & Beverage',
  4: 'Look — Attire / Beauty / Decor',
  5: 'Ceremony · Coordination · Logistics · Stationery · Travel',
};

/**
 * Phase tags from the master taxonomy doc. Used for the launch-phase badge
 * in the admin viewer. Not exhaustively typed — admins may see a stray
 * string if a new phase value isn't pre-declared here.
 */
export type TaxonomyPhase =
  | 'V1.1 base'
  | 'V1.1.1'
  | 'V1.1.2'
  | 'V1.1.3'
  | 'V1.1.4'
  | 'V1.1.5'
  | 'V1.1.6'
  | 'V1.2'
  | 'V1.3'
  | 'V1.4'
  | 'V1.5+';

/**
 * Faith vocabulary — TITLE-CASE keys, the client-side mirror of `faith_vocab`
 * (the DB source of truth, seeded identically). NEVER lowercase these: the
 * marketplace religion filter compares with strict `===`. `Civil` is the
 * civil/no-religion key (matches civil-officiant canonicals only).
 */
export const WEDDING_FAITH_KEYS = [
  'Catholic',
  'Christian',
  'Born Again',
  'INC',
  'Muslim',
  'Jewish',
  'Chinese',
  'Cultural',
  'Aglipayan',
  'LDS',
  'SDA',
  'JW',
  'Hindu',
  'Sikh',
  'Buddhist',
  'Orthodox',
  'Civil',
] as const;

export type WeddingFaithKey = (typeof WEDDING_FAITH_KEYS)[number];

export type TaxonomyEntry = {
  /** Parent placement (10-parent model, since 2026-05-31). */
  folder: WeddingFolder;
  /**
   * Tile this canonical rolls up into. REQUIRED IN PRACTICE — every row in
   * `TAXONOMY_MAP` names one, and `tests/db/every-service-has-a-tile.db.test.ts`
   * fails if a row in the live table does not. It stays optional in the type
   * only because the DB column is nullable; a new entry without a tile is the
   * defect that test exists to catch.
   *
   * ⚠ A tile is NOT a promise of visibility. `marketplaceHidden` decides that,
   * independently, and TWO tiles (officiants · counseling_seminars) are
   * themselves admin-only — see ADMIN_ONLY_TILES for the 2026-08-27 ruling that
   * opened the other two.
   */
  tile?: WeddingTile;
  /**
   * 🔀 The category this service sat in before T1 part 2 folded that category WHOLE into `tile` (MERGED_TILES;
   * migration 20271350082350). Read by one thing: the inspiration parts that keep exactly the shops they had through
   * the merge (`fallbackInspirationParts`) — so "Entourage & Sponsors" does not hand the Bridesmaids board to every
   * tailor. Never a second home: search, Find and every shelf read `tile`.
   */
  mergedFrom?: WeddingTile;
  /**
   * Pulled from the public marketplace. The key stays in the map so admin +
   * lookup consumers resolve it, but the catalog never renders it as a tile
   * and the vendor-grid never queries it. Officiants auto-resolve from the
   * ceremony venue (Card 04); paperwork lives in the Setnayan AI wizard.
   */
  marketplaceHidden?: true;
  phase: TaxonomyPhase;
  /**
   * Surfaces conditionally per events.ceremony_type — null = everyone.
   * Reserved for genuinely faith-restricted SERVICES (officiants / seminars /
   * counseling) — never food or cultural items (de-faith lock, 2026-06-11).
   */
  faith?: WeddingFaithKey;
  /** PH-specific category WedMeGood structurally lacks. */
  ph?: true;
  /** First-party Setnayan service insert (rendered as an option, never a tile). */
  setnayan?: true;
  /** Rental variant of a category (facet). */
  rental?: true;
  /** Dietary attribute (facet, pre-set by the couple's faith). */
  dietary?: 'halal' | 'alcohol_free';
  /** Filipiniana / cultural attire or decor (tradition facet). */
  tradition?: true;
  /**
   * Tiles the service ALSO surfaces under beyond its primary `tile`. PH
   * reality: hotels (accommodation) bundle catering, so they cross-list into
   * the Catering tile. Bucketing consumers emit the canonical into both the
   * primary tile and every secondary tile.
   */
  secondary_tiles?: ReadonlyArray<WeddingTile>;
};

/**
 * canonical_service → metadata. Add a row whenever a row is added to
 * canonical_service_schemas; the admin viewer drops unmapped keys into an
 * "Unmapped" bucket so you can spot drift.
 *
 * 200 entries (197 carried over from the 12-folder map + 3 new:
 * `orchestra`, `fireworks_pyro`, `led_video_wall`). The same canonical KEYS
 * are unchanged — vendors keep their `services[]` tags; this is a re-grouping.
 */
export const TAXONOMY_MAP: Record<string, TaxonomyEntry> = {
  // ════════════════════════════════════════════════════════════════════
  // FAREWELL — a wake's own trades (owner 2026-08-27: yes, we list them)
  // ════════════════════════════════════════════════════════════════════
  // ⚠ WITHOUT THESE THE THREE FAREWELL TILES ARE DEAD SHELVES. Marketplace
  // search short-circuits on zero canonicals and the vendor picker prunes the
  // branch, so the trade becomes unfindable with no error anywhere — which is
  // the opposite of the ruling. `KNOWN_DEAD_TILES` was the other door and is
  // the wrong one: its own guard says an entry there records a known-BROKEN
  // shelf and is not a way to make the test green.
  //
  // 🇵🇭 `body_repatriation` is not padding. A Filipino family burying an OFW
  // is arranging exactly this, and no wedding-shaped taxonomy would ever have
  // produced it.
  funeral_chapel: { folder: 'farewell', tile: 'funeral_home', phase: 'V1.5+', ph: true },
  wake_package: { folder: 'farewell', tile: 'funeral_home', phase: 'V1.5+', ph: true },
  casket: { folder: 'farewell', tile: 'funeral_home', phase: 'V1.5+' },
  urn: { folder: 'farewell', tile: 'funeral_home', phase: 'V1.5+' },
  embalming_preparation: { folder: 'farewell', tile: 'funeral_home', phase: 'V1.5+' },
  hearse_funeral_transport: { folder: 'farewell', tile: 'funeral_home', phase: 'V1.5+' },
  body_repatriation: { folder: 'farewell', tile: 'funeral_home', phase: 'V1.5+', ph: true },
  cremation_service: { folder: 'farewell', tile: 'cremation', phase: 'V1.5+' },
  columbarium_niche: { folder: 'farewell', tile: 'cremation', phase: 'V1.5+', ph: true },
  memorial_lot: { folder: 'farewell', tile: 'memorial_park', phase: 'V1.5+', ph: true },
  interment_service: { folder: 'farewell', tile: 'memorial_park', phase: 'V1.5+' },
  mausoleum: { folder: 'farewell', tile: 'memorial_park', phase: 'V1.5+', ph: true },
  // ════════════════════════════════════════════════════════════════════
  // VENUE — Reception + Ceremony are venue_directory / venue_setting backed.
  //   Officiants + pre-marriage + paperwork stay in the map but are
  //   marketplaceHidden (officiant auto-resolves from the ceremony venue;
  //   paperwork → Setnayan AI wizard).
  // ════════════════════════════════════════════════════════════════════
  catholic_priest:                   { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.1 base', faith: 'Catholic' },
  civil_judge:                       { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.1 base' },
  civil_mayor:                       { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.1 base' },
  civil_justice_of_peace:            { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.1 base' },
  inc_minister:                      { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.3', faith: 'INC' },
  born_again_pastor:                 { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.2', faith: 'Born Again' },
  charismatic_pastor:                { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.2', faith: 'Christian' },
  mainline_protestant_pastor:        { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.2', faith: 'Christian' },
  muslim_imam:                       { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.4', faith: 'Muslim' },
  cultural_tribal_elder:             { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.5+', faith: 'Cultural' },
  jewish_rabbi:                      { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.2', faith: 'Jewish' },
  aglipayan_priest:                  { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.2', faith: 'Aglipayan', ph: true },
  lds_officiant:                     { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.2', faith: 'LDS' },
  sda_pastor:                        { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.2', faith: 'SDA' },
  jw_elder:                          { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.2', faith: 'JW' },
  hindu_pandit:                      { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.2', faith: 'Hindu' },
  sikh_granthi:                      { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.2', faith: 'Sikh' },
  buddhist_monk:                     { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.2', faith: 'Buddhist' },
  orthodox_priest:                   { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.2', faith: 'Orthodox' },
  christian_premarital_counseling:   { folder: 'venue', tile: 'counseling_seminars', marketplaceHidden: true, phase: 'V1.2', faith: 'Christian' },
  officiant_priest_minister:         { folder: 'venue', tile: 'officiants', marketplaceHidden: true, phase: 'V1.1 base' },
  pre_cana_seminar:                  { folder: 'venue', tile: 'counseling_seminars', marketplaceHidden: true, phase: 'V1.2', ph: true, faith: 'Catholic' },
  cfo_seminar:                       { folder: 'venue', tile: 'counseling_seminars', marketplaceHidden: true, phase: 'V1.2', ph: true },
  inc_counseling:                    { folder: 'venue', tile: 'counseling_seminars', marketplaceHidden: true, phase: 'V1.3', ph: true, faith: 'INC' },
  muslim_pre_wedding_counseling:     { folder: 'venue', tile: 'counseling_seminars', marketplaceHidden: true, phase: 'V1.4', ph: true, faith: 'Muslim' },
  marriage_license_expediting:       { folder: 'planning', tile: 'wedding_paperwork', phase: 'V1.2', ph: true },
  apostille_dfa_authentication:      { folder: 'planning', tile: 'wedding_paperwork', phase: 'V1.3', ph: true },
  // ── ACCOMMODATION (tile `accommodation`) — where you SLEEP ────────────────
  // Re-shelved off `reception` 2026-08-01 (travel vertical). `accommodation`
  // was already tagged ['travel','wedding'] in the DB but sat on the wedding
  // RECEPTION-VENUE tile, which travel never reaches — so a hotel could declare
  // it and no travel host would ever be shown a shelf it sits on (the mirror of
  // the date/hangout dead end fixed in 20271027794853). Its own tile claims
  // ['travel','wedding'], so wedding keeps the guest-room-block case unchanged.
  // The catering cross-list stays ("most hotels also provide catering", owner
  // directive 2026-05-22).
  accommodation:                     { folder: 'venue', tile: 'accommodation', phase: 'V1.1 base', secondary_tiles: ['catering'], marketplaceHidden: true },
  // Travel-only specifics beside the generic above — the same generic+specific
  // shape `reception_venue` has beside `hotel_ballroom`.
  hotel_stay:                        { folder: 'venue', tile: 'accommodation', phase: 'V1.2' },
  resort_stay:                       { folder: 'venue', tile: 'accommodation', phase: 'V1.2' },
  guesthouse_homestay:               { folder: 'venue', tile: 'accommodation', phase: 'V1.2', ph: true },
  vacation_rental:                   { folder: 'venue', tile: 'accommodation', phase: 'V1.2', rental: true },

  // ── CEREMONY VENUE (tile `ceremony_venue`) — dead-tile fix, 2026-07-21 ──
  // Owner, verbatim: "ceremony venue are the religious locations for different
  // religions." So these are the ROOMS, not the celebrants — orthogonal to the
  // marketplaceHidden officiant rows above (a parish rents the church; the
  // priest is a separate booking that auto-resolves from it).
  //
  // The faith tag is one-to-one with `faith_vocab` / WEDDING_FAITH_KEYS. This
  // deliberately WIDENS the de-faith carve-out documented on `TaxonomyEntry.
  // faith` ("officiants / seminars / counseling") to places of worship, on the
  // grounds that a mosque's faith is intrinsic to the building, not a
  // preference imposed on a neutral service. Food and cultural items stay
  // un-tagged as before.
  //
  // ⚠ `ceremony_venue_booking` MUST stay faith-NULL. passesFaithFilter is
  // include-only and `events.ceremony_type` defaults to 'catholic', so without
  // an untagged anchor a couple who never picked a rite would see only the
  // Catholic room — and a non-wedding event (empty faith set) would see an
  // empty shelf, i.e. the exact defect this change closes.
  ceremony_venue_booking:            { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.1 base' },
  catholic_church_venue:             { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.1 base', faith: 'Catholic' },
  christian_church_venue:            { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.2', faith: 'Christian' },
  born_again_church_venue:           { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.2', faith: 'Born Again', marketplaceHidden: true },
  inc_kapilya_venue:                 { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.3', faith: 'INC', ph: true },
  aglipayan_church_venue:            { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.2', faith: 'Aglipayan', ph: true },
  orthodox_church_venue:             { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.2', faith: 'Orthodox', marketplaceHidden: true },
  sda_church_venue:                  { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.2', faith: 'SDA', marketplaceHidden: true },
  kingdom_hall_venue:                { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.2', faith: 'JW', marketplaceHidden: true },
  lds_temple_venue:                  { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.2', faith: 'LDS', marketplaceHidden: true },
  mosque_venue:                      { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.4', faith: 'Muslim' },
  synagogue_venue:                   { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.2', faith: 'Jewish', marketplaceHidden: true },
  hindu_temple_venue:                { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.2', faith: 'Hindu', marketplaceHidden: true },
  gurdwara_venue:                    { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.2', faith: 'Sikh', marketplaceHidden: true },
  buddhist_temple_venue:             { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.2', faith: 'Buddhist', marketplaceHidden: true },
  cultural_ceremony_site:            { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.5+', faith: 'Cultural', ph: true, marketplaceHidden: true },
  civil_ceremony_venue:              { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.1 base', faith: 'Civil' },

  // ── RECEPTION VENUE (tile `reception`) — the semantic half of the fix ──
  // Before this, `reception` resolved to exactly ONE canonical and it was
  // `accommodation` (lodging), so a function hall had to mis-tag itself as a
  // hotel to surface at all. `accommodation` is untouched — it keeps its
  // catering cross-list for the hotel room-block case.
  //
  // No `secondary_tiles: ['catering']` on `hotel_ballroom` here: cross-listing
  // is its own owner decision (`accommodation` is the only cross-lister in the
  // whole map, under the 2026-05-22 directive) and is deliberately deferred.
  reception_venue:                   { folder: 'venue', tile: 'reception', phase: 'V1.1 base' },
  function_hall:                     { folder: 'venue', tile: 'reception', phase: 'V1.1 base', ph: true },
  events_place:                      { folder: 'venue', tile: 'reception', phase: 'V1.1 base', ph: true },
  hotel_ballroom:                    { folder: 'venue', tile: 'reception', phase: 'V1.1 base' },
  garden_reception_venue:            { folder: 'venue', tile: 'reception', phase: 'V1.1 base' },
  resort_reception_venue:            { folder: 'venue', tile: 'reception', phase: 'V1.1 base' },

  // ════════════════════════════════════════════════════════════════════
  // PLANNING — Coordinator / Planner (one tile; faith + service-type facets).
  // ════════════════════════════════════════════════════════════════════
  wedding_coordination:              { folder: 'planning', tile: 'coordinator', phase: 'V1.1 base' },
  wedding_planner_partial:           { folder: 'planning', tile: 'coordinator', phase: 'V1.2' },
  day_of_coordinator:                { folder: 'planning', tile: 'coordinator', phase: 'V1.1 base' },
  destination_wedding_specialist:    { folder: 'planning', tile: 'coordinator', phase: 'V1.2' },
  pamamanhikan_coordinator:          { folder: 'planning', tile: 'coordinator', phase: 'V1.2', ph: true },
  despedida_planner:                 { folder: 'planning', tile: 'coordinator', phase: 'V1.2', ph: true },
  sponsor_coordinator:               { folder: 'planning', tile: 'coordinator', phase: 'V1.2', ph: true },
  gender_separated_reception_coordinator: { folder: 'planning', tile: 'coordinator', phase: 'V1.4', faith: 'Muslim', marketplaceHidden: true },
  religious_venue_coordinator:       { folder: 'planning', tile: 'coordinator', phase: 'V1.3', ph: true },
  inc_wedding_coordinator:           { folder: 'planning', tile: 'coordinator', phase: 'V1.3', faith: 'INC' },
  mahr_coordination:                 { folder: 'planning', tile: 'coordinator', phase: 'V1.4', faith: 'Muslim' },
  setnayan_concierge:                { folder: 'planning', tile: 'coordinator', phase: 'V1.1 base', setnayan: true },
  // Chinese (Tsinoy) date/feng-shui (BaZi) advisor — the deep-link target for the
  // date-selection "Consult a date specialist" CTA. Own tile (NOT 'coordinator').
  date_fengshui_consultant:          { folder: 'planning', tile: 'date_specialist', phase: 'V1.1.1', faith: 'Chinese', ph: true, tradition: true },
  // Travel + niche logistics leave the marketplace (wizard host-task / deferred).
  honeymoon_planner:                 { folder: 'planning', tile: 'travel_honeymoon', phase: 'V1.1 base' },
  destination_wedding_travel_coordinator: { folder: 'planning', tile: 'travel_honeymoon', phase: 'V1.2' },
  visa_wedding_logistics:            { folder: 'planning', tile: 'wedding_paperwork', phase: 'V1.5+', ph: true, marketplaceHidden: true },

  // ════════════════════════════════════════════════════════════════════
  // FEAST — the catered meal. Cake · Catering · Stations.
  //   Carts/booths/bars moved to BOOTHS (standalone hired experiences).
  // ════════════════════════════════════════════════════════════════════
  wedding_cake:                      { folder: 'feast', tile: 'cake', phase: 'V1.1 base' },
  catering:                          { folder: 'feast', tile: 'catering', phase: 'V1.1 base' },
  lechonero:                         { folder: 'feast', tile: 'catering', phase: 'V1.1 base', ph: true },
  // Lauriat / Chinese banquet caterer. FOOD service → faith INTENTIONALLY NULL
  // (de-faith lock, 2026-06-11): a faith tag would HIDE a Chinese-banquet caterer
  // from non-Chinese couples. `tradition` keeps it Chinese-discoverable; it stays
  // universal via the INCLUDE-only faith filter. NEVER add faith or dietary here.
  chinese_lauriat_caterer:           { folder: 'feast', tile: 'catering', phase: 'V1.1.1', ph: true, tradition: true },
  halal_catering:                    { folder: 'feast', tile: 'catering', phase: 'V1.1.1', dietary: 'halal' },
  live_cooking_station:              { folder: 'feast', tile: 'stations', phase: 'V1.1.1' },
  // Crew Meals — nearby kitchens (carinderias / home caterers) that supply the
  // event CREW's packed meals, decoupled from the guests' main caterer. New
  // micro-category under Feast (owner-locked 2026-07-08). PH-flagged; food
  // service → faith/dietary INTENTIONALLY NULL (same de-faith rule as catering).
  crew_meal_supply:                  { folder: 'feast', tile: 'crew_meals', phase: 'V1.1 base', ph: true },

  // ════════════════════════════════════════════════════════════════════
  // DESIGN — Stylist · Florist · Lights & Sound · Dance Floor · Outdoor ·
  //   Fireworks · LED Wall.
  // ════════════════════════════════════════════════════════════════════
  stylist_decorator:                 { folder: 'design', tile: 'stylist_decorator', phase: 'V1.1 base' },
  decorator_general:                 { folder: 'design', tile: 'stylist_decorator', phase: 'V1.1 base', marketplaceHidden: true },
  capiz_native_decor:                { folder: 'design', tile: 'stylist_decorator', phase: 'V1.2', ph: true, tradition: true },
  hacienda_heritage_decor:           { folder: 'design', tile: 'stylist_decorator', phase: 'V1.2', ph: true, tradition: true },
  maranao_okir_decor:                { folder: 'design', tile: 'stylist_decorator', phase: 'V1.4', faith: 'Muslim', tradition: true },
  double_happiness_decor:            { folder: 'design', tile: 'stylist_decorator', phase: 'V1.1.1', faith: 'Chinese', tradition: true },
  tea_set_styling:                   { folder: 'design', tile: 'stylist_decorator', phase: 'V1.1.1', faith: 'Chinese', tradition: true },
  chuppah_rental:                    { folder: 'design', tile: 'stylist_decorator', phase: 'V1.1.1', faith: 'Jewish', rental: true, tradition: true, marketplaceHidden: true },
  mandap_decor:                      { folder: 'design', tile: 'stylist_decorator', phase: 'V1.1.1', faith: 'Hindu', tradition: true },
  setnayan_custom_monogram:          { folder: 'design', tile: 'digital_services', phase: 'V1.1 base', setnayan: true },
  florals:                           { folder: 'design', tile: 'florist', phase: 'V1.1 base' },
  garden_wedding_florist:            { folder: 'design', tile: 'florist', phase: 'V1.2' },
  beach_wedding_florist:             { folder: 'design', tile: 'florist', phase: 'V1.2' },
  bridal_bouquet_specialty:          { folder: 'design', tile: 'florist', phase: 'V1.2' },
  lights_sound:                      { folder: 'design', tile: 'lights_sound', phase: 'V1.1 base' },
  led_dance_floor:                   { folder: 'design', tile: 'chairs_tents', mergedFrom: 'dance_floor', phase: 'V1.1.6' },
  generator_rental:                  { folder: 'design', tile: 'chairs_tents', mergedFrom: 'outdoor', phase: 'V1.2', rental: true },
  tent_rental:                       { folder: 'design', tile: 'chairs_tents', mergedFrom: 'outdoor', phase: 'V1.2', rental: true, marketplaceHidden: true },
  mobile_restroom_rental:            { folder: 'design', tile: 'chairs_tents', mergedFrom: 'outdoor', phase: 'V1.2', rental: true },
  cooling_fans_misters:              { folder: 'design', tile: 'chairs_tents', mergedFrom: 'outdoor', phase: 'V1.2', rental: true },
  bug_repellent_station:             { folder: 'design', tile: 'chairs_tents', mergedFrom: 'outdoor', phase: 'V1.2', marketplaceHidden: true },
  wedding_day_weather_forecaster:    { folder: 'design', tile: 'chairs_tents', mergedFrom: 'outdoor', phase: 'V1.2', ph: true, marketplaceHidden: true },
  parasol_hat_rental:                { folder: 'design', tile: 'chairs_tents', mergedFrom: 'outdoor', phase: 'V1.2', rental: true, marketplaceHidden: true },
  outdoor_sound_system:              { folder: 'design', tile: 'chairs_tents', mergedFrom: 'outdoor', phase: 'V1.2', marketplaceHidden: true },
  outdoor_lighting_specialist:       { folder: 'design', tile: 'chairs_tents', mergedFrom: 'outdoor', phase: 'V1.2', marketplaceHidden: true },
  chair_table_rental:                { folder: 'design', tile: 'chairs_tents', phase: 'V1.2', rental: true },
  tent_canopy_rental:                { folder: 'design', tile: 'chairs_tents', phase: 'V1.2', rental: true },
  event_lights_rental:               { folder: 'design', tile: 'chairs_tents', phase: 'V1.2', rental: true, marketplaceHidden: true },
  fireworks_pyro:                    { folder: 'design', tile: 'chairs_tents', mergedFrom: 'fireworks', phase: 'V1.2' },
  led_video_wall:                    { folder: 'design', tile: 'led_wall', phase: 'V1.2' },
  setnayan_pailaw:                   { folder: 'design', tile: 'digital_services', phase: 'V1.1 base', setnayan: true },

  // ════════════════════════════════════════════════════════════════════
  // PROGRAM — Live Band · Choir · Orchestra · Wedding Singer · DJ ·
  //   Choreographer · Performers · Host / MC. Setnayan music folds in.
  // ════════════════════════════════════════════════════════════════════
  live_band:                         { folder: 'program', tile: 'live_band', phase: 'V1.1.3' },
  band_live_music:                   { folder: 'program', tile: 'live_band', phase: 'V1.1.3', marketplaceHidden: true },
  choir_string_quartet:              { folder: 'program', tile: 'choir', phase: 'V1.1.3' },
  orchestra:                         { folder: 'program', tile: 'orchestra', phase: 'V1.2' },
  wedding_singer:                    { folder: 'program', tile: 'live_band', mergedFrom: 'wedding_singer', phase: 'V1.1.3' },
  setnayan_pakanta:                  { folder: 'design', tile: 'digital_services', phase: 'V1.1 base', setnayan: true },  // re-grouped Program → Design › Digital Services (2026-06-03)
  dj:                                { folder: 'program', tile: 'dj', phase: 'V1.1.3' },
  entourage_choreographer:           { folder: 'program', tile: 'choreographer', phase: 'V1.2', ph: true },
  first_dance_choreographer:         { folder: 'program', tile: 'choreographer', phase: 'V1.2' },
  pre_cana_dance_trainer:            { folder: 'program', tile: 'choreographer', phase: 'V1.2', ph: true, marketplaceHidden: true },
  acoustic_performer:                { folder: 'program', tile: 'performers', phase: 'V1.1.3' },
  wedding_entertainment:             { folder: 'program', tile: 'performers', phase: 'V1.1.3' },
  kulintang_ensemble:                { folder: 'program', tile: 'performers', phase: 'V1.4', ph: true, faith: 'Muslim' },
  rondalla_ensemble:                 { folder: 'program', tile: 'performers', phase: 'V1.5+', ph: true },
  folk_performer:                    { folder: 'program', tile: 'performers', phase: 'V1.5+', ph: true },
  lion_dance_troupe:                 { folder: 'program', tile: 'performers', phase: 'V1.1.1', faith: 'Chinese', tradition: true },
  host_emcee:                        { folder: 'program', tile: 'host_mc', phase: 'V1.1 base' },
  tea_ceremony_master:               { folder: 'program', tile: 'host_mc', phase: 'V1.1.1', faith: 'Chinese', ph: true, tradition: true },

  // ════════════════════════════════════════════════════════════════════
  // DOCUMENTARY — Photo & Video · Editorial · Livestream.
  //   Photographer / videographer / drone / SDE / pre-nup = facets inside
  //   Photo & Video. Setnayan capture/livestream fold in. Editorial is the
  //   published real-wedding feature (facet/info-backed, no canonical yet).
  // ════════════════════════════════════════════════════════════════════
  photography:                       { folder: 'documentary', tile: 'photo_video', phase: 'V1.1 base' },
  videography:                       { folder: 'documentary', tile: 'photo_video', phase: 'V1.1 base' },
  pre_nup_photographer:              { folder: 'documentary', tile: 'photo_video', phase: 'V1.1 base' },
  engagement_photographer:           { folder: 'documentary', tile: 'photo_video', phase: 'V1.1.2', marketplaceHidden: true },
  drone:                             { folder: 'documentary', tile: 'photo_video', phase: 'V1.1 base', marketplaceHidden: true },
  drone_videographer:                { folder: 'documentary', tile: 'photo_video', phase: 'V1.1 base' },
  same_day_edit:                     { folder: 'documentary', tile: 'photo_video', phase: 'V1.1 base' },
  family_day2_photographer:          { folder: 'documentary', tile: 'photo_video', phase: 'V1.1.2' },
  boudoir_photographer:              { folder: 'documentary', tile: 'photo_video', phase: 'V1.1.2', marketplaceHidden: true },
  studio_portrait_photographer:      { folder: 'documentary', tile: 'photo_video', phase: 'V1.1.2' },
  highlight_reel_specialist:         { folder: 'documentary', tile: 'photo_video', phase: 'V1.1.2', marketplaceHidden: true },
  pre_nup_shoot_locations:           { folder: 'documentary', tile: 'photo_video', phase: 'V1.2', ph: true },
  setnayan_papic:                    { folder: 'documentary', tile: 'photo_video', phase: 'V1.1 base', setnayan: true },
  setnayan_ai_edited_highlight:      { folder: 'documentary', tile: 'photo_video', phase: 'V1.1 base', setnayan: true },
  setnayan_save_the_date_mp4:        { folder: 'documentary', tile: 'photo_video', phase: 'V1.1 base', setnayan: true },
  setnayan_panood:                   { folder: 'documentary', tile: 'livestream', phase: 'V1.1 base', setnayan: true },

  // ════════════════════════════════════════════════════════════════════
  // LOOK — attire (4 role tiles + Filipiniana cross-view) + HMUA + Grooming
  //   + Wellness & Fitness + Jewelleries & Accessories.
  // ════════════════════════════════════════════════════════════════════
  // Bride's Attire
  bridal_gown_custom:                { folder: 'look', tile: 'brides_attire', phase: 'V1.1 base' },
  bridal_gown_rental:                { folder: 'look', tile: 'brides_attire', phase: 'V1.1.4', rental: true },
  filipiniana_terno:                 { folder: 'look', tile: 'brides_attire', phase: 'V1.1.4', ph: true, tradition: true, secondary_tiles: ['filipiniana_barongs'] },
  filipiniana_maria_clara:           { folder: 'look', tile: 'brides_attire', phase: 'V1.1.4', ph: true, tradition: true, secondary_tiles: ['filipiniana_barongs'] },
  filipiniana_balintawak:            { folder: 'look', tile: 'brides_attire', phase: 'V1.1.4', ph: true, tradition: true, secondary_tiles: ['filipiniana_barongs'] },
  muslim_modest_bridal:              { folder: 'look', tile: 'brides_attire', phase: 'V1.4', faith: 'Muslim', tradition: true, secondary_tiles: ['filipiniana_barongs'] },
  inc_modest_bridal:                 { folder: 'look', tile: 'brides_attire', phase: 'V1.3', faith: 'INC', tradition: true, secondary_tiles: ['filipiniana_barongs'], marketplaceHidden: true },
  maranao_wedding_attire:            { folder: 'look', tile: 'brides_attire', phase: 'V1.4', faith: 'Muslim', tradition: true, secondary_tiles: ['filipiniana_barongs'] },
  tausug_wedding_attire:             { folder: 'look', tile: 'brides_attire', phase: 'V1.4', faith: 'Muslim', tradition: true, secondary_tiles: ['filipiniana_barongs'] },
  yakan_wedding_attire:              { folder: 'look', tile: 'brides_attire', phase: 'V1.4', faith: 'Muslim', tradition: true, secondary_tiles: ['filipiniana_barongs'] },
  qipao_cheongsam_attire:            { folder: 'look', tile: 'brides_attire', phase: 'V1.1.1', faith: 'Chinese', tradition: true },
  sari_lehenga_bridal:               { folder: 'look', tile: 'brides_attire', phase: 'V1.1.1', faith: 'Hindu', tradition: true },
  // Groom's Attire
  groom_suit_custom:                 { folder: 'look', tile: 'grooms_attire', phase: 'V1.1 base' },
  groom_suit_rental:                 { folder: 'look', tile: 'grooms_attire', phase: 'V1.1.4', rental: true },
  barong_tagalog_custom:             { folder: 'look', tile: 'grooms_attire', phase: 'V1.1.4', ph: true, tradition: true, secondary_tiles: ['filipiniana_barongs'] },
  barong_tagalog_rental:             { folder: 'look', tile: 'grooms_attire', phase: 'V1.1.4', ph: true, rental: true, tradition: true, secondary_tiles: ['filipiniana_barongs'] },
  sherwani_groom:                    { folder: 'look', tile: 'grooms_attire', phase: 'V1.1.1', faith: 'Hindu', tradition: true },
  muslim_groom_attire:               { folder: 'look', tile: 'grooms_attire', phase: 'V1.1.1', faith: 'Muslim', tradition: true },
  maranao_groom_attire:              { folder: 'look', tile: 'grooms_attire', phase: 'V1.1.1', faith: 'Muslim', ph: true, tradition: true },
  // Groom-side ethno-cultural Muslim attire — parity with the 4 bride leaves
  // (2026-06-11 audit G1). Seeded into canonical_service_schemas by migration
  // 20270309397413; muslim_groom_attire + maranao_groom_attire were already here.
  tausug_groom_attire:               { folder: 'look', tile: 'grooms_attire', phase: 'V1.1.1', faith: 'Muslim', ph: true, tradition: true },
  yakan_groom_attire:                { folder: 'look', tile: 'grooms_attire', phase: 'V1.1.1', faith: 'Muslim', ph: true, tradition: true },
  // Women's Attire (entourage + family)
  bridesmaid_dress:                  { folder: 'look', tile: 'womens_attire', phase: 'V1.1 base' },
  junior_bridesmaid_dress:           { folder: 'look', tile: 'womens_attire', phase: 'V1.1.4' },
  mother_of_bride_gown:              { folder: 'look', tile: 'womens_attire', phase: 'V1.1 base' },
  flower_girl_dress:                 { folder: 'look', tile: 'womens_attire', phase: 'V1.1 base' },
  ninang_attire:                     { folder: 'look', tile: 'womens_attire', phase: 'V1.1.4', ph: true },
  debutante_gown:                    { folder: 'look', tile: 'womens_attire', phase: 'V1.1.1', ph: true, rental: true },
  // Men's Attire (entourage + family)
  groomsman_set:                     { folder: 'look', tile: 'womens_attire', mergedFrom: 'mens_attire', phase: 'V1.1.4' },
  junior_groomsman:                  { folder: 'look', tile: 'womens_attire', mergedFrom: 'mens_attire', phase: 'V1.1.4', marketplaceHidden: true },
  ninong_attire:                     { folder: 'look', tile: 'womens_attire', mergedFrom: 'mens_attire', phase: 'V1.1.4', ph: true },
  ring_bearer_suit:                  { folder: 'look', tile: 'womens_attire', mergedFrom: 'mens_attire', phase: 'V1.1.4' },
  eighteen_roses_attire:             { folder: 'look', tile: 'womens_attire', mergedFrom: 'mens_attire', phase: 'V1.1.1', ph: true, rental: true },
  // HMUA
  bridal_hmua:                       { folder: 'look', tile: 'hmua', phase: 'V1.1 base' },
  family_mua:                        { folder: 'look', tile: 'hmua', phase: 'V1.1 base' },
  bridal_hair_stylist:               { folder: 'look', tile: 'hmua', phase: 'V1.1 base', marketplaceHidden: true },
  touchup_mua:                       { folder: 'look', tile: 'hmua', phase: 'V1.1.5' },
  maternity_bride_mua:               { folder: 'look', tile: 'hmua', phase: 'V1.2', marketplaceHidden: true },
  mature_bride_mua:                  { folder: 'look', tile: 'hmua', phase: 'V1.2', marketplaceHidden: true },
  // Grooming
  groom_grooming:                    { folder: 'look', tile: 'grooming', phase: 'V1.2' },
  // Wellness & Fitness
  bridal_fitness:                    { folder: 'look', tile: 'wellness_fitness', phase: 'V1.2', marketplaceHidden: true },
  bridal_nutritionist:               { folder: 'look', tile: 'wellness_fitness', phase: 'V1.2', marketplaceHidden: true },
  bridal_dental:                     { folder: 'look', tile: 'wellness_fitness', phase: 'V1.2', marketplaceHidden: true },
  bridal_spa:                        { folder: 'look', tile: 'wellness_fitness', phase: 'V1.2' },
  bridal_dermatology:                { folder: 'look', tile: 'wellness_fitness', phase: 'V1.2', marketplaceHidden: true },
  // Jewelleries & Accessories
  engagement_ring:                   { folder: 'look', tile: 'jewelleries_accessories', phase: 'V1.2' },
  wedding_ring:                      { folder: 'look', tile: 'jewelleries_accessories', phase: 'V1.2' },
  bridal_jewellery:                  { folder: 'look', tile: 'jewelleries_accessories', phase: 'V1.2' },
  bridal_jewellery_rental:           { folder: 'look', tile: 'jewelleries_accessories', phase: 'V1.2', rental: true, marketplaceHidden: true },
  // Owner 2026-12-01 ("WHICH SUPPLIER SERVICES EACH MAKER IS FOR"): the bride's bag, the Bag Maker's service. Migration 20271372671238.
  bridal_bags_clutches:              { folder: 'look', tile: 'jewelleries_accessories', phase: 'V1.2' },
  floral_jewellery:                  { folder: 'look', tile: 'jewelleries_accessories', phase: 'V1.2' },
  wedding_veil:                      { folder: 'look', tile: 'jewelleries_accessories', phase: 'V1.2' },
  wedding_garter:                    { folder: 'look', tile: 'jewelleries_accessories', phase: 'V1.2', marketplaceHidden: true },
  bridal_headpiece:                  { folder: 'look', tile: 'jewelleries_accessories', phase: 'V1.2' },
  flower_girl_tiara:                 { folder: 'look', tile: 'jewelleries_accessories', phase: 'V1.2' },
  sponsor_corsage:                   { folder: 'look', tile: 'jewelleries_accessories', phase: 'V1.2', ph: true },
  // Ceremony essentials (owner 2026-11-07). The fallback copy of migration 20271321738256; the
  // database is the source. faith left unset on purpose: it is an exclusive filter.
  ceremony_essentials_set:           { folder: 'look', tile: 'ceremony_essentials', phase: 'V1.2', ph: true, tradition: true },
  arrhae_arras:                      { folder: 'look', tile: 'ceremony_essentials', phase: 'V1.2', ph: true, tradition: true },
  unity_cord:                        { folder: 'look', tile: 'ceremony_essentials', phase: 'V1.2', ph: true, tradition: true },
  unity_veil:                        { folder: 'look', tile: 'ceremony_essentials', phase: 'V1.2', ph: true, tradition: true },
  ceremony_candles:                  { folder: 'look', tile: 'ceremony_essentials', phase: 'V1.2', ph: true, tradition: true },
  wedding_bible:                     { folder: 'look', tile: 'ceremony_essentials', phase: 'V1.2', ph: true, tradition: true },
  ring_coin_bearer_pillow:           { folder: 'look', tile: 'ceremony_essentials', phase: 'V1.2', ph: true, tradition: true },
  wedding_rosary:                    { folder: 'look', tile: 'ceremony_essentials', phase: 'V1.2', ph: true, tradition: true },

  // ════════════════════════════════════════════════════════════════════
  // BOOTHS — standalone hired experiences (food carts, photo booths,
  //   wellness, mystic, craft). Setnayan Patiktok folds into Photo Booth.
  // ════════════════════════════════════════════════════════════════════
  // Drinks
  mobile_bar:                        { folder: 'booths', tile: 'mobile_bar', phase: 'V1.1 base' },
  whiskey_cigar_bar:                 { folder: 'booths', tile: 'mobile_bar', phase: 'V1.1.6', marketplaceHidden: true },
  coffee_booth:                      { folder: 'booths', tile: 'coffee_espresso', phase: 'V1.1 base' },
  tea_bar:                           { folder: 'booths', tile: 'coffee_espresso', phase: 'V1.1.6' },
  mocktail_bar:                      { folder: 'booths', tile: 'mobile_bar', mergedFrom: 'mocktail', phase: 'V1.1.1', dietary: 'alcohol_free' },
  mocktail_only_caterer:             { folder: 'booths', tile: 'mobile_bar', mergedFrom: 'mocktail', phase: 'V1.1.1', dietary: 'alcohol_free', marketplaceHidden: true },
  mocktail_booth_mini:               { folder: 'booths', tile: 'mobile_bar', mergedFrom: 'mocktail', phase: 'V1.1.6', dietary: 'alcohol_free', marketplaceHidden: true },
  // Food carts (cart-type facet)
  food_truck:                        { folder: 'booths', tile: 'food_cart', mergedFrom: 'food_truck', phase: 'V1.1.1' },
  dessert_station:                   { folder: 'booths', tile: 'food_cart', mergedFrom: 'dessert', phase: 'V1.1.1' },
  halo_halo_station:                 { folder: 'booths', tile: 'food_cart', phase: 'V1.1.6', ph: true },
  ice_cream_cart:                    { folder: 'booths', tile: 'food_cart', phase: 'V1.1.6' },
  crepe_pancake_station:             { folder: 'booths', tile: 'food_cart', phase: 'V1.1.6' },
  cotton_candy_cart:                 { folder: 'booths', tile: 'food_cart', phase: 'V1.1.6' },
  charcuterie_board:                 { folder: 'booths', tile: 'food_cart', phase: 'V1.1.6' },
  mini_lechon_station:               { folder: 'booths', tile: 'food_cart', phase: 'V1.1.6', ph: true },
  donut_wall_display:                { folder: 'booths', tile: 'food_cart', mergedFrom: 'dessert', phase: 'V1.1.6' },
  sorbetes_cart:                     { folder: 'booths', tile: 'food_cart', phase: 'V1.1.6', ph: true },
  food_cart_generic:                 { folder: 'booths', tile: 'food_cart', phase: 'V1.1.6' },
  // Photo / tech booths (booth-type facet)
  photo_booth:                       { folder: 'booths', tile: 'photo_booth', phase: 'V1.1 base' },
  gif_booth:                         { folder: 'booths', tile: 'photo_booth', phase: 'V1.1.6' },
  polaroid_booth:                    { folder: 'booths', tile: 'photo_booth', phase: 'V1.1.6' },
  // The photoman — roving, shoots guests at their tables, prints on the spot (owner 2026-11-07).
  photoman:                          { folder: 'booths', tile: 'photo_booth', phase: 'V1.1.6' },
  booth_360:                         { folder: 'booths', tile: 'photo_booth', phase: 'V1.1.6' },
  selfie_magic_mirror:               { folder: 'booths', tile: 'photo_booth', phase: 'V1.1.6' },
  setnayan_patiktok:                 { folder: 'booths', tile: 'photo_booth', phase: 'V1.1 base', setnayan: true },
  // Pabati was retired into Papic (2026-08-21) — "pabati is not a service" (owner 2026-11-07). Hidden,
  // not deleted: a shop's services[] still holds the key. DB: migration 20271321738256.
  pabati:                            { folder: 'booths', tile: 'photo_booth', phase: 'V1.1 base', setnayan: true, marketplaceHidden: true },
  arcade_retro_games:                { folder: 'booths', tile: 'arcade_games', phase: 'V1.1.6' },
  vr_ar_station:                     { folder: 'booths', tile: 'arcade_games', phase: 'V1.1.6' },
  // Wellness / beauty booths
  perfume_bar:                       { folder: 'booths', tile: 'massage_chair', mergedFrom: 'perfume_bar', phase: 'V1.1.6' },
  henna_tattoo_booth:                { folder: 'booths', tile: 'massage_chair', mergedFrom: 'henna_tattoo', phase: 'V1.1.6' },
  muslim_henna_artist:               { folder: 'booths', tile: 'massage_chair', mergedFrom: 'henna_tattoo', phase: 'V1.4', faith: 'Muslim', marketplaceHidden: true },
  mehndi_artist:                     { folder: 'booths', tile: 'massage_chair', mergedFrom: 'henna_tattoo', phase: 'V1.1.1', faith: 'Hindu', tradition: true, marketplaceHidden: true },
  massage_chair_station:             { folder: 'booths', tile: 'massage_chair', phase: 'V1.1.6' },
  hair_touchup_station:              { folder: 'booths', tile: 'massage_chair', phase: 'V1.1.6' },
  aromatherapy_station:              { folder: 'booths', tile: 'massage_chair', phase: 'V1.1.6', marketplaceHidden: true },
  mini_nail_bar:                     { folder: 'booths', tile: 'massage_chair', mergedFrom: 'mini_nail_bar', phase: 'V1.1.6' },
  // Mystic
  tarot_astrology:                   { folder: 'booths', tile: 'tarot_astrology_palmistry', phase: 'V1.1.6', marketplaceHidden: true },
  palmistry_reader:                  { folder: 'booths', tile: 'tarot_astrology_palmistry', phase: 'V1.1.6', marketplaceHidden: true },
  // Craft (live artists, moved from Invitations & Keepsakes)
  wedding_portrait_painter:          { folder: 'booths', tile: 'caricature_calligraphy_painting', phase: 'V1.1.6' },
  caricature_artist:                 { folder: 'booths', tile: 'caricature_calligraphy_painting', phase: 'V1.1.6' },
  silhouette_artist:                 { folder: 'booths', tile: 'caricature_calligraphy_painting', phase: 'V1.1.6', marketplaceHidden: true },
  live_calligraphy:                  { folder: 'booths', tile: 'caricature_calligraphy_painting', phase: 'V1.1.6' },
  poetry_typewriter:                 { folder: 'booths', tile: 'caricature_calligraphy_painting', phase: 'V1.1.6', marketplaceHidden: true },
  keychain_engraving:                { folder: 'booths', tile: 'engraving_embroidery', phase: 'V1.1.6' },
  live_embroidery:                   { folder: 'booths', tile: 'engraving_embroidery', phase: 'V1.1.6' },

  // ════════════════════════════════════════════════════════════════════
  // PRINTS — Printing (stationery, print-item facet) · Souvenir / Giveaways.
  // ════════════════════════════════════════════════════════════════════
  invitation_print:                  { folder: 'prints', tile: 'printing', phase: 'V1.1 base' },
  invitation_digital:                { folder: 'prints', tile: 'printing', phase: 'V1.2' },
  wedding_cards_designer:            { folder: 'prints', tile: 'printing', phase: 'V1.2', marketplaceHidden: true },
  save_the_date_digital:             { folder: 'prints', tile: 'printing', phase: 'V1.2', marketplaceHidden: true },
  ceremony_program:                  { folder: 'prints', tile: 'printing', phase: 'V1.2' },
  place_card:                        { folder: 'prints', tile: 'printing', phase: 'V1.2', marketplaceHidden: true },
  menu_card:                         { folder: 'prints', tile: 'printing', phase: 'V1.2' },
  stationery_signage:                { folder: 'prints', tile: 'printing', phase: 'V1.1 base' },
  souvenirs_giveaways:               { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.1 base' },
  pasalubong_box:                    { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.2', ph: true },
  sponsor_token:                     { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.2', ph: true },
  godchild_token:                    { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.2', ph: true },
  angpao_betrothal_supplier:         { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.1.1', faith: 'Chinese', tradition: true },
  trophy_supplier:                   { folder: 'prints', tile: 'trophies_awards', phase: 'V1.1.1' },
  medals_plaques:                    { folder: 'prints', tile: 'trophies_awards', phase: 'V1.1.1' },

  // ════════════════════════════════════════════════════════════════════
  // TRANSPORT — Bridal Car (vehicle-type facet) · Guest Shuttle · Escort.
  // ════════════════════════════════════════════════════════════════════
  transportation_bridal_car:         { folder: 'transport', tile: 'bridal_car', phase: 'V1.1 base' },
  vintage_classic_vehicle:           { folder: 'transport', tile: 'bridal_car', phase: 'V1.2' },
  horse_drawn_carriage:              { folder: 'transport', tile: 'bridal_car', phase: 'V1.5+' },
  bridal_boat_yacht:                 { folder: 'transport', tile: 'bridal_car', phase: 'V1.5+' },
  transportation_guest_shuttle:      { folder: 'transport', tile: 'guest_shuttle', phase: 'V1.1 base' },
  motorcycle_escort:                 { folder: 'transport', tile: 'escort', phase: 'V1.5+' },
  // TRANSFERS & RENTALS (tile `transfers_rentals`, travel-only · 2026-08-01).
  // The three tiles above are all HOSTED-EVENT constructs — a bridal car, a
  // shuttle ferrying guests to a venue, a motorcade. None describes getting
  // around on a trip, and no other tile did either, so this family is the one
  // genuinely NEW thing the travel vertical needed.
  airport_transfer:                  { folder: 'transport', tile: 'guest_shuttle', mergedFrom: 'transfers_rentals', phase: 'V1.2' },
  private_car_charter:               { folder: 'transport', tile: 'guest_shuttle', mergedFrom: 'transfers_rentals', phase: 'V1.2', marketplaceHidden: true },
  van_rental:                        { folder: 'transport', tile: 'guest_shuttle', mergedFrom: 'transfers_rentals', phase: 'V1.2', ph: true, rental: true, marketplaceHidden: true },
  motorcycle_scooter_rental:         { folder: 'transport', tile: 'guest_shuttle', mergedFrom: 'transfers_rentals', phase: 'V1.2', ph: true, rental: true },
  boat_ferry_charter:                { folder: 'transport', tile: 'guest_shuttle', mergedFrom: 'transfers_rentals', phase: 'V1.2', ph: true },

  // ════════════════════════════════════════════════════════════════════
  // NON-WEDDING EVENT-TYPE GAP LEAVES (2026-07-20 · Whats_Next_Suite_AI_
  // Pricing §gap-leaves + Setnayan_AI_Gap_Leaves_Travel_Dinner_Date_
  // 2026-07-17 Part A). One canonical per new tile — the tile IS the leaf
  // (mirrors mobile_bar / food_truck / orchestra). `performers` +
  // `choreographer` from the 14-leaf list already exist as tiles above
  // (reconciled, not duplicated); event-type scoping for the NEW leaves is
  // seeded DB-side (applicable_event_types) by the gap-leaves migration.
  // ════════════════════════════════════════════════════════════════════
  tour_activity:                     { folder: 'experience', tile: 'tour_activity', phase: 'V1.2' },
  tour_guide:                        { folder: 'experience', tile: 'tour_guide', phase: 'V1.2' },
  restaurant_reservation:            { folder: 'dining', tile: 'restaurant_reservation', phase: 'V1.2' },
  referee_official:                  { folder: 'logistics_safety', tile: 'referee_official', phase: 'V1.2' },
  event_medic:                       { folder: 'logistics_safety', tile: 'event_medic', phase: 'V1.2' },
  event_insurance:                   { folder: 'insurance', tile: 'event_insurance', phase: 'V1.2' },
  personal_accident_insurance:       { folder: 'insurance', tile: 'personal_accident_insurance', phase: 'V1.2' },
  travel_insurance:                  { folder: 'insurance', tile: 'travel_insurance', phase: 'V1.2' },
  av_production:                     { folder: 'program', tile: 'speaker_talent', mergedFrom: 'av_production', phase: 'V1.2' },
  speaker_talent:                    { folder: 'program', tile: 'speaker_talent', phase: 'V1.2' },
  kids_entertainer:                  { folder: 'program', tile: 'kids_entertainer', phase: 'V1.2' },
  reveal_element:                    { folder: 'specialty', tile: 'reveal_element', phase: 'V1.2' },
  // ── T1 · the Philippine taxonomy (owner-approved 7 Nov 2026). Fallback copy of migration
  //    20271349668764; the database is the source. Folded keys above carry marketplaceHidden.
  other_place_of_worship:            { folder: 'venue', tile: 'ceremony_venue', phase: 'V1.2', ph: true },
  christening_package:               { folder: 'feast', tile: 'catering', phase: 'V1.2', ph: true },
  fastfood_party_package:            { folder: 'feast', tile: 'catering', phase: 'V1.2', ph: true },
  packed_meals:                      { folder: 'feast', tile: 'catering', phase: 'V1.2', ph: true },
  wake_catering:                     { folder: 'feast', tile: 'catering', phase: 'V1.2', ph: true },
  dessert_table:                     { folder: 'feast', tile: 'cake', phase: 'V1.2', ph: true },
  psa_cenomar_runner:                { folder: 'planning', tile: 'wedding_paperwork', phase: 'V1.2', ph: true },
  toga_class_photos:                 { folder: 'documentary', tile: 'photo_video', phase: 'V1.2', ph: true },
  baptismal_gown_baby_barong:        { folder: 'look', tile: 'womens_attire', phase: 'V1.2', ph: true },
  toga_cap_rental:                   { folder: 'look', tile: 'womens_attire', phase: 'V1.2', ph: true },
  costumes:                          { folder: 'look', tile: 'womens_attire', phase: 'V1.2', ph: true },
  proposal_setup:                    { folder: 'design', tile: 'stylist_decorator', phase: 'V1.2', ph: true },
  balloon_decor:                     { folder: 'design', tile: 'stylist_decorator', phase: 'V1.2', ph: true },
  cold_sparks:                       { folder: 'design', tile: 'chairs_tents', phase: 'V1.2', ph: true },
  lounge_set_rental:                 { folder: 'design', tile: 'chairs_tents', phase: 'V1.2', ph: true },
  stage_truss:                       { folder: 'design', tile: 'chairs_tents', phase: 'V1.2', ph: true },
  ribbon_cutting_set:                { folder: 'design', tile: 'chairs_tents', phase: 'V1.2', ph: true },
  kids_party_host:                   { folder: 'program', tile: 'host_mc', phase: 'V1.2', ph: true },
  videoke_rental:                    { folder: 'program', tile: 'dj', phase: 'V1.2', ph: true },
  fire_dancers:                      { folder: 'program', tile: 'performers', phase: 'V1.2', ph: true },
  cotillion_18_roses:                { folder: 'program', tile: 'choreographer', phase: 'V1.2', ph: true },
  family_dance:                      { folder: 'program', tile: 'choreographer', phase: 'V1.2', ph: true },
  clown:                             { folder: 'program', tile: 'kids_entertainer', phase: 'V1.2', ph: true },
  magician:                          { folder: 'program', tile: 'kids_entertainer', phase: 'V1.2', ph: true },
  mascot:                            { folder: 'program', tile: 'kids_entertainer', phase: 'V1.2', ph: true },
  inflatables:                       { folder: 'program', tile: 'kids_entertainer', phase: 'V1.2', ph: true },
  face_painting:                     { folder: 'program', tile: 'kids_entertainer', phase: 'V1.2', ph: true },
  balloon_twisting:                  { folder: 'program', tile: 'kids_entertainer', phase: 'V1.2', ph: true },
  bubble_show:                       { folder: 'program', tile: 'kids_entertainer', phase: 'V1.2', ph: true },
  puppet_show:                       { folder: 'program', tile: 'kids_entertainer', phase: 'V1.2', ph: true },
  booth_builder:                     { folder: 'program', tile: 'speaker_talent', phase: 'V1.2', ph: true },
  team_building_facilitator:         { folder: 'program', tile: 'speaker_talent', phase: 'V1.2', ph: true },
  juice_bar:                         { folder: 'booths', tile: 'coffee_espresso', phase: 'V1.2', ph: true },
  taho_cart:                         { folder: 'booths', tile: 'food_cart', phase: 'V1.2', ph: true },
  kakanin_station:                   { folder: 'booths', tile: 'food_cart', phase: 'V1.2', ph: true },
  sari_sari_booth:                   { folder: 'booths', tile: 'food_cart', phase: 'V1.2', ph: true },
  franchise_food_carts:              { folder: 'booths', tile: 'food_cart', phase: 'V1.2', ph: true },
  popcorn_cart:                      { folder: 'booths', tile: 'food_cart', phase: 'V1.2', ph: true },
  fishball_kwekkwek_cart:            { folder: 'booths', tile: 'food_cart', phase: 'V1.2', ph: true },
  ice_scramble_cart:                 { folder: 'booths', tile: 'food_cart', phase: 'V1.2', ph: true },
  churros_cart:                      { folder: 'booths', tile: 'food_cart', phase: 'V1.2', ph: true },
  shawarma_cart:                     { folder: 'booths', tile: 'food_cart', phase: 'V1.2', ph: true },
  leather_imprinting:                { folder: 'booths', tile: 'engraving_embroidery', phase: 'V1.2', ph: true },
  build_your_own_bracelet:           { folder: 'booths', tile: 'engraving_embroidery', phase: 'V1.2', ph: true },
  brooch_pin_making:                 { folder: 'booths', tile: 'engraving_embroidery', phase: 'V1.2', ph: true },
  lego_brick_building:               { folder: 'booths', tile: 'engraving_embroidery', phase: 'V1.2', ph: true },
  custom_toys:                       { folder: 'booths', tile: 'engraving_embroidery', phase: 'V1.2', ph: true },
  button_badges:                     { folder: 'booths', tile: 'engraving_embroidery', phase: 'V1.2', ph: true },
  tote_painting:                     { folder: 'booths', tile: 'engraving_embroidery', phase: 'V1.2', ph: true },
  terrarium_making:                  { folder: 'booths', tile: 'engraving_embroidery', phase: 'V1.2', ph: true },
  candle_making:                     { folder: 'booths', tile: 'engraving_embroidery', phase: 'V1.2', ph: true },
  tarpaulin_standee:                 { folder: 'prints', tile: 'printing', phase: 'V1.2', ph: true },
  memorial_prints:                   { folder: 'prints', tile: 'printing', phase: 'V1.2', ph: true },
  diploma_certificate_printing:      { folder: 'prints', tile: 'printing', phase: 'V1.2', ph: true },
  tickets_registration:              { folder: 'prints', tile: 'printing', phase: 'V1.2', ph: true },
  personalised_items:                { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.2', ph: true },
  food_gifts_hampers:                { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.2', ph: true },
  gift_apparel_shirts:               { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.2', ph: true },
  gift_shoes:                        { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.2', ph: true },
  gift_home_appliances:              { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.2', ph: true },
  gift_gadgets:                      { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.2', ph: true },
  gift_plants:                       { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.2', ph: true },
  custom_tissue_napkins:             { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.2', ph: true },
  raffle_prizes:                     { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.2', ph: true },
  loot_bags:                         { folder: 'gifts_giveaways', tile: 'souvenir_giveaways', phase: 'V1.2', ph: true },
  event_staff_ushers:                { folder: 'logistics_safety', tile: 'event_medic', phase: 'V1.2', ph: true },
  security_guards:                   { folder: 'logistics_safety', tile: 'event_medic', phase: 'V1.2', ph: true },
};

/**
 * The services a part keeps through the T1 category merges — `null` when none of its seeded categories took part in
 * one (then the part is its categories' expansion, as always). Otherwise every visible service FILED UNDER one of
 * those categories BEFORE the merge (`mergedFrom`), or cross-listed to it, in the fallback buckets' order. Read by
 * `fallbackInspirationParts()`; see the docblock there for why.
 */
export function servicesKeptThroughTheMerges(trades: readonly WeddingTile[]): readonly string[] | null {
  const destinations = new Set<string>(Object.values(MERGED_TILES));
  if (!trades.some((t) => t in MERGED_TILES || destinations.has(t))) return null;
  const out: string[] = [];
  for (const t of trades) {
    for (const [key, e] of Object.entries(TAXONOMY_MAP)) {
      // The fallback buckets' own rule (`deriveBuckets`): visible, filed under the tile or cross-listed to it.
      if (e.marketplaceHidden) continue;
      const filedUnder = e.mergedFrom ?? e.tile;
      if ((filedUnder === t || (e.secondary_tiles ?? []).includes(t)) && !out.includes(key)) out.push(key);
    }
  }
  return out;
}
