/**
 * supplier-find.ts — "Find a supplier": which categories an event sees, in
 * the groups a host thinks in.
 *
 * Owner-approved 2026-10-01 (`prototypes/supplier_inbox_and_find_2026-10-01_fable.html`
 * frames 4–6; DECISION_LOG "SUPPLIER INBOX + FIND-A-SUPPLIER DESIGN — APPROVED,
 * WITH BOTH RECOMMENDATIONS"): one search · "Popular for <type>" (a wake:
 * "What families usually need") · then Venue & food · Look & style · Photos &
 * video · Music & program · Paperwork, each category reading "Booked ✓" when
 * the host already booked one.
 *
 * ── WHAT THIS MODULE DOES NOT DECIDE ────────────────────────────────────────
 * 🔑 WHICH categories exist for an event is NOT decided here. The caller hands
 * in the bench's own folders — `buildShortlistFolders` with no vendor rows —
 * which already applies the three scope filters the bench has always applied:
 * `service_categories.applicable_event_types` (Admin › Event type › Scope
 * categories), `marketplace_hidden`, and the couple's faith. So Find a supplier
 * and the bench can never disagree about what a birthday may book, and there is
 * no second scope rule here to drift.
 *
 * This module only REGROUPS: the DB folders (tier 1) are the supplier's words
 * ("Booths, carts & bars", "Hosts, music & program"); the 8 display folders below are
 * the host's. The DB tier names are unchanged — this is a page-level map.
 *
 * ── THE MAP IS EXHAUSTIVE BY TYPE ───────────────────────────────────────────
 * `FIND_GROUP_OF_TILE` is a `Record<WeddingTile, FindGroupId>`, so a new tile
 * added to the taxonomy without a group here fails `tsc` — it cannot silently
 * fall into "Rides & more". (A tile the DB knows and the code does not still lands in
 * `rides_more` rather than vanishing.)
 */
import type { WeddingTile } from '@/lib/taxonomy';
import { formatCount } from '@/lib/format-number';
import type { ShortlistFolder } from '@/lib/shortlist-taxonomy';

export type FindGroupId =
  | 'farewell'
  | 'venue_church'
  | 'food_drinks'
  | 'photos_video'
  | 'your_look'
  | 'styling_flowers'
  | 'program_people'
  | 'cards_gifts'
  | 'rides_more';

/**
 * Page order — THE 8 DISPLAY FOLDERS (owner 3 Dec 2026, "Merge to 8"; drawing `suppliers_simplest_2026-12-02` S13),
 * plus a wake's own service folder first. Only the grouping changes: the categories and their data (`lib/taxonomy.ts`)
 * stay as shipped. A folder with no category in scope simply does not render.
 */
export const FIND_GROUP_ORDER: readonly FindGroupId[] = [
  'farewell',
  'venue_church',
  'food_drinks',
  'photos_video',
  'your_look',
  'styling_flowers',
  'program_people',
  'cards_gifts',
  'rides_more',
];

export const FIND_GROUP_OF_TILE: Readonly<Record<WeddingTile, FindGroupId>> = {
  // ── A wake's own service — only a wake is scoped to these.
  funeral_home: 'farewell',
  cremation: 'farewell',
  memorial_park: 'farewell',
  officiants: 'farewell',
  // ── Venue & church — where it happens, and what the church asks for
  reception: 'venue_church',
  ceremony_venue: 'venue_church',
  accommodation: 'venue_church',
  restaurant_reservation: 'venue_church',
  chairs_tents: 'venue_church',
  ceremony_essentials: 'venue_church',
  wedding_paperwork: 'venue_church',
  counseling_seminars: 'venue_church',
  // ── Food & drinks
  catering: 'food_drinks',
  cake: 'food_drinks',
  stations: 'food_drinks',
  crew_meals: 'food_drinks',
  dessert: 'food_drinks',
  food_cart: 'food_drinks',
  food_truck: 'food_drinks',
  mobile_bar: 'food_drinks',
  coffee_espresso: 'food_drinks',
  mocktail: 'food_drinks',
  // ── Photo & video
  photo_video: 'photos_video',
  editorial: 'photos_video',
  livestream: 'photos_video',
  photo_booth: 'photos_video',
  digital_services: 'photos_video',
  // ── Your look
  brides_attire: 'your_look',
  grooms_attire: 'your_look',
  womens_attire: 'your_look',
  mens_attire: 'your_look',
  filipiniana_barongs: 'your_look',
  hmua: 'your_look',
  grooming: 'your_look',
  wellness_fitness: 'your_look',
  jewelleries_accessories: 'your_look',
  // ── Styling & flowers
  stylist_decorator: 'styling_flowers',
  florist: 'styling_flowers',
  led_wall: 'styling_flowers',
  dance_floor: 'styling_flowers',
  outdoor: 'styling_flowers',
  fireworks: 'styling_flowers',
  // ── Program & people
  coordinator: 'program_people',
  live_band: 'program_people',
  choir: 'program_people',
  orchestra: 'program_people',
  wedding_singer: 'program_people',
  dj: 'program_people',
  choreographer: 'program_people',
  performers: 'program_people',
  host_mc: 'program_people',
  av_production: 'program_people',
  speaker_talent: 'program_people',
  kids_entertainer: 'program_people',
  lights_sound: 'program_people',
  reveal_element: 'program_people',
  // ── Cards & gifts
  printing: 'cards_gifts',
  souvenir_giveaways: 'cards_gifts',
  trophies_awards: 'cards_gifts',
  engraving_embroidery: 'cards_gifts',
  // ── Rides & more
  bridal_car: 'rides_more',
  guest_shuttle: 'rides_more',
  escort: 'rides_more',
  transfers_rentals: 'rides_more',
  tour_activity: 'rides_more',
  tour_guide: 'rides_more',
  travel_honeymoon: 'rides_more',
  date_specialist: 'rides_more',
  referee_official: 'rides_more',
  event_medic: 'rides_more',
  everything_else: 'rides_more',
  event_insurance: 'rides_more',
  personal_accident_insurance: 'rides_more',
  travel_insurance: 'rides_more',
  massage_chair: 'rides_more',
  perfume_bar: 'rides_more',
  arcade_games: 'rides_more',
  henna_tattoo: 'rides_more',
  mini_nail_bar: 'rides_more',
  tarot_astrology_palmistry: 'rides_more',
  caricature_calligraphy_painting: 'rides_more',
};

/**
 * The folder's name, in everyday words (drawing S13). A wake reads its own words where the folder's would jar
 * ("The service", "Flowers & setting", "Music & prayers").
 */
export function findGroupLabel(id: FindGroupId, ctx: { solemn: boolean; church?: boolean }): string {
  switch (id) {
    case 'farewell':
      return 'The service';
    case 'venue_church':
      /* ⛪ "& church" only when the group holds a church (Ceremony Venues) — a birthday's venues are just venues (owner
         2026-12-27, "fix the wedding-looking photos on non-wedding tiles"). Absent = as before. */
      return ctx.church === false ? 'Venues' : 'Venue & church';
    case 'food_drinks':
      return 'Food & drinks';
    case 'photos_video':
      return 'Photo & video';
    case 'your_look':
      return 'Your look';
    case 'styling_flowers':
      return ctx.solemn ? 'Flowers & setting' : 'Styling & flowers';
    case 'program_people':
      return ctx.solemn ? 'Music & prayers' : 'Program & people';
    case 'cards_gifts':
      return 'Cards & gifts';
    case 'rides_more':
      return 'Rides & more';
  }
}

/**
 * "Popular for <type>" — the four a host of that type books first (frames 4–6).
 * ORDER ONLY: a tile listed here that is not in the event's scope is dropped
 * by `buildFindList`, so this list can never ADD a category to an event.
 */
const POPULAR_BY_TYPE: Readonly<Record<string, readonly string[]>> = {
  wedding: ['photo_video', 'catering', 'reception', 'hmua'],
  birthday: ['cake', 'photo_booth', 'kids_entertainer', 'catering'],
  wake: ['funeral_home', 'memorial_park', 'cremation', 'florist'],
  debut: ['reception', 'hmua', 'photo_video', 'catering'],
  christening: ['ceremony_venue', 'catering', 'cake', 'photo_video'],
};
const POPULAR_DEFAULT: readonly string[] = ['reception', 'catering', 'photo_video', 'host_mc'];

/**
 * The same four, as a set — the STARTER RING of the Suppliers page for an event
 * with no plan of its own (owner 2026-10-08; `resolveInPlanTiles`'
 * `starterTiles`). One list, two readers: "Popular for <type>" here and the
 * rows a new event opens on there cannot name different categories.
 */
export function popularTilesFor(eventType: string | null | undefined): ReadonlySet<string> {
  return new Set(POPULAR_BY_TYPE[eventType ?? 'wedding'] ?? POPULAR_DEFAULT);
}

/**
 * 🛒 THE CATEGORIES A NEW EVENT STARTS WITH (owner 2026-11-17, Q4): the type's own core list
 * (`event_type_profiles.core_categories`, Admin-editable) when one is set — else the shipped starter ring above.
 * One door, so the page, the Build tally and the bench can never start from different lists.
 */
export function starterTilesFor(
  eventType: string | null | undefined,
  coreCategories: readonly string[] | null | undefined,
): ReadonlySet<string> {
  return coreCategories && coreCategories.length > 0 ? new Set(coreCategories) : popularTilesFor(eventType);
}

const TYPE_PLURAL: Readonly<Record<string, string>> = {
  wedding: 'weddings',
  birthday: 'birthdays',
  debut: 'debuts',
  christening: 'christenings',
  anniversary: 'anniversaries',
  graduation: 'graduations',
  reunion: 'reunions',
  corporate: 'company events',
  gender_reveal: 'gender reveals',
  gala_night: 'gala nights',
  concert: 'concerts',
  open_house: 'open houses',
  grand_opening: 'grand openings',
  tournament: 'tournaments',
  celebration: 'celebrations',
};

/** The Popular strip's heading. A wake is never "popular" (frame 6). */
export function popularHeading(eventType: string | null, solemn: boolean): string {
  if (solemn) return 'What families usually need';
  const plural = TYPE_PLURAL[eventType ?? 'wedding'];
  return plural ? `Popular for ${plural}` : 'Popular picks';
}

export type FindCategory = {
  tile: string;
  label: string;
  /** The host already booked a supplier here. Null = we could not check. */
  booked: boolean | null;
  /** Verified suppliers listing this category, or null when unknown. */
  supplierCount: number | null;
};

export type FindGroup = {
  id: FindGroupId;
  label: string;
  categories: FindCategory[];
  /** How many of this group's categories are booked; null = unknown. */
  bookedCount: number | null;
  /** 🖼 The group header's photo (resolved URL), from the ONE taxonomy source — `pickFindHeaderPhotos`. null/absent = the
   *  plain text row. Set by the read (`readFindList`), never by `buildFindList`. */
  photoUrl?: string | null;
};

export type FindList = {
  popular: FindCategory[];
  groups: FindGroup[];
  /** Every category in scope, flat — what the search runs over. */
  total: number;
  /** 🖼 The "Popular for <type>" header's photo — as `FindGroup.photoUrl`. */
  popularPhotoUrl?: string | null;
};

/**
 * 🖼 PURE. Which taxonomy photo each Find header wears (owner 2026-11-09, the photo group headers).
 *
 * Find's groups are the HOST's words ("Venue & food"), a page-level map over the taxonomy — they have no row of their
 * own in Admin › Categories, so they hold no photo of their own. A header therefore wears the photo of ITS OWN
 * categories: the first, in the order the rows are drawn, whose `service_categories.sample_photo_r2_key` is set
 * (`TaxonomySnapshot.categoryPhotos`, keyed by tile id). No second photo map — change a category's photo in Admin ›
 * Categories and its group's header follows.
 *
 * A photo an earlier header already wears is passed over while the group has another, so "Popular for weddings" and
 * "Venue & food" do not open on the same picture; a group whose only photos are taken still shows one (a photo
 * beats a text row). A group none of whose categories has a photo gets null — the plain text row, never an empty box.
 *
 * Returns REFS (`r2://…`, `/taxonomy/tiles/…`, a URL), not URLs — the read resolves them.
 */
/**
 * 💍 THE SEED CATEGORY PHOTOS THAT SHOW A WEDDING — a bride, a couple, wedding rings, a tiered wedding cake (owner
 * 2026-12-27: "fix the wedding-looking photos on non-wedding tiles"). Looked at one by one on 27 Dec, across the 52
 * seed photos (`sample_photo_r2_key`, as the migrations write it) of categories a non-wedding reaches. Keyed by the
 * PHOTO, not the category: a photo the owner uploads in Admin › Categories has a new path, so it is never skipped.
 */
export const WEDDING_SCENE_CATEGORY_PHOTOS: ReadonlySet<string> = new Set([
  '/onboarding/refinements/ceremony/_main.webp', // ceremony_venue
  '/onboarding/refinements/cake/_main.webp', // cake
  '/onboarding/refinements/dessert/_main.webp', // dessert
  '/taxonomy/tiles/fireworks.webp', // fireworks
  '/taxonomy/tiles/led_wall.webp', // led_wall
  '/onboarding/refinements/photo_video/_main.webp', // photo_video
  '/taxonomy/tiles/editorial.webp', // editorial
  '/onboarding/refinements/livestream/_main.webp', // livestream
  '/onboarding/refinements/women_attire/_main.webp', // womens_attire
  '/onboarding/refinements/arcade/_main.webp', // arcade_games
  '/onboarding/refinements/tarot/_main.webp', // tarot_astrology_palmistry
  '/onboarding/refinements/henna/_main.webp', // henna_tattoo
]);

/**
 * The category photos a Find header may wear for this event type: a wedding (or no type) every one; any other type
 * none that shows a wedding — that header takes the next category's photo, or stays its plain text row.
 */
export function findHeaderPhotosFor(
  eventType: string | null | undefined,
  categoryPhotos: Readonly<Record<string, string | null | undefined>>,
): Readonly<Record<string, string | null | undefined>> {
  if ((eventType ?? 'wedding') === 'wedding') return categoryPhotos;
  return Object.fromEntries(Object.entries(categoryPhotos).filter(([, ref]) => !WEDDING_SCENE_CATEGORY_PHOTOS.has((ref ?? '').trim())));
}

export function pickFindHeaderPhotos(
  list: Pick<FindList, 'popular' | 'groups'>,
  categoryPhotos: Readonly<Record<string, string | null | undefined>>,
): { popular: string | null; groups: Partial<Record<FindGroupId, string>> } {
  const used = new Set<string>();
  const pick = (cats: readonly FindCategory[]): string | null => {
    const refs = cats.map((c) => (categoryPhotos[c.tile] ?? '').trim()).filter((r) => r !== '');
    const ref = refs.find((r) => !used.has(r)) ?? refs[0] ?? null;
    if (ref) used.add(ref);
    return ref;
  };
  const popular = list.popular.length > 0 ? pick(list.popular) : null;
  const groups: Partial<Record<FindGroupId, string>> = {};
  for (const g of list.groups) {
    const ref = pick(g.categories);
    if (ref) groups[g.id] = ref;
  }
  return { popular, groups };
}

/** "6 categories · 2 booked" — the count a Find header carries (on its photo, or under its name without one). */
export function findHeaderCount(n: number, booked: number | null): string {
  const cats = n === 1 ? '1 category' : `${formatCount(n)} categories`;
  return booked ? `${cats} · ${formatCount(booked)} booked` : cats;
}

/**
 * PURE. Regroup the bench's scoped folders into the host's groups.
 *
 * @param folders   `buildShortlistFolders({ vendorRows: [] , … })` — already
 *                  scoped to the event type, hidden tiles and faith.
 * @param booked    tiles the host has a locked supplier in, or NULL when that
 *                  read failed — then no row may say "Booked ✓" (a refused read
 *                  must not look like "nothing booked" either, so the caller
 *                  says so once).
 * @param counts    tile → verified supplier count, or null when unknown.
 * @param query     the one search box; matches the category's own label or any
 *                  service under it (`servicesByTile`).
 */
export function buildFindList(args: {
  folders: ReadonlyArray<Pick<ShortlistFolder, 'tiles'>>;
  eventType: string | null;
  solemn: boolean;
  booked: ReadonlySet<string> | null;
  counts?: ReadonlyMap<string, number> | null;
  query?: string;
  servicesByTile?: ReadonlyMap<string, readonly string[]>;
}): FindList {
  const { folders, eventType, solemn, booked, counts, servicesByTile } = args;
  const q = (args.query ?? '').trim().toLowerCase();

  const all: FindCategory[] = [];
  const seen = new Set<string>();
  for (const f of folders) {
    for (const t of f.tiles) {
      if (seen.has(t.tile)) continue;
      seen.add(t.tile);
      if (q) {
        const hay = [t.label, ...(servicesByTile?.get(t.tile) ?? [])].join(' ').toLowerCase();
        if (!hay.includes(q)) continue;
      }
      all.push({
        tile: t.tile,
        label: t.label,
        booked: booked ? booked.has(t.tile) : null,
        supplierCount: counts ? (counts.get(t.tile) ?? 0) : null,
      });
    }
  }

  const byTile = new Map(all.map((c) => [c.tile, c]));

  // Popular is skipped while searching — the results ARE the answer then.
  const popularKeys = POPULAR_BY_TYPE[eventType ?? 'wedding'] ?? POPULAR_DEFAULT;
  const popular = q
    ? []
    : popularKeys.map((k) => byTile.get(k)).filter((c): c is FindCategory => c != null);


  const buckets = new Map<FindGroupId, FindCategory[]>();
  for (const c of all) {
    const g = (FIND_GROUP_OF_TILE as Record<string, FindGroupId | undefined>)[c.tile] ?? 'rides_more';
    const arr = buckets.get(g);
    if (arr) arr.push(c);
    else buckets.set(g, [c]);
  }

  const groups: FindGroup[] = [];
  for (const id of FIND_GROUP_ORDER) {
    const categories = buckets.get(id);
    if (!categories || categories.length === 0) continue;
    groups.push({
      id,
      label: findGroupLabel(id, { solemn: args.solemn, church: categories.some((c) => c.tile === 'ceremony_venue') }),
      categories,
      bookedCount: booked ? categories.filter((c) => c.booked).length : null,
    });
  }

  return { popular, groups, total: all.length };
}

/** "31 suppliers" · "1 supplier" · nothing while the count is unknown. */
export function supplierCountLabel(n: number | null): string | null {
  if (n == null) return null;
  if (n <= 0) return 'Joining soon';
  return n === 1 ? '1 supplier' : `${formatCount(n)} suppliers`;
}

// ── A category → its suppliers: the ONE Filter ▾ ────────────────────────────

/** The Filter ▾ dropdown's choices (frame 7: Area · Price · Rating). */
export const FIND_FILTERS = [
  { key: 'area', label: 'Serves your area' },
  { key: 'price', label: 'Lowest starting price first' },
  { key: 'rating', label: '4★ and up' },
] as const;
export type FindFilterKey = (typeof FIND_FILTERS)[number]['key'];

/** `?f=area,rating` → the picked keys (unknown words dropped). */
export function parseFindFilter(raw: string | null | undefined): FindFilterKey[] {
  const known = new Set<string>(FIND_FILTERS.map((f) => f.key));
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is FindFilterKey => known.has(s));
}

type FilterableSupplier = {
  withinRadius: boolean;
  rating: number | null;
  startsAtPhp: number | null;
};

/**
 * PURE. Apply the picked filters to the search's own ranked list. With nothing
 * picked the list is returned in the search's order, untouched (the owner-locked
 * ladder). "Lowest price first" sorts on the STARTING price and keeps unpriced
 * suppliers last, in ladder order — never dropped.
 */
export function applyFindFilter<T extends FilterableSupplier>(
  rows: readonly T[],
  picked: readonly FindFilterKey[],
): T[] {
  let out = rows.slice();
  if (picked.includes('area')) out = out.filter((r) => r.withinRadius);
  if (picked.includes('rating')) out = out.filter((r) => r.rating != null && r.rating >= 4);
  if (picked.includes('price')) {
    const priced = out.filter((r) => r.startsAtPhp != null);
    const unpriced = out.filter((r) => r.startsAtPhp == null);
    priced.sort((a, b) => (a.startsAtPhp as number) - (b.startsAtPhp as number));
    out = [...priced, ...unpriced];
  }
  return out;
}
