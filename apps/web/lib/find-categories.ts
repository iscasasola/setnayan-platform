/**
 * lib/find-categories.ts — CATEGORIES MADE SMALL on Find (owner 3 Dec 2026: *"when they pick categories there are so
 * many categories in our list"* → *"Yes, add it"*, then *"Merge to 8"*; DECISION_LOG 2026-12-03; drawing
 * `prototypes/suppliers_simplest_2026-12-02/` S1 · S13 · S14 · S15).
 *
 *   Still need  [📷 Photo & Video 23] [✨ HMUA 21] [🎨 Florist 11]       S1 — up to 6, not booked yet, most usual first
 *   [All categories ▾] → the 8 folders → one folder (✓ Booked · counts)   S13 · S14 — a sheet
 *   "bulaklak" → Category [🎨 Florist 11]                                  S15 — an everyday word finds the category
 *
 * Pure and client-safe. Every category comes from the ONE Find list (`buildFindList`, lib/supplier-find.ts): the
 * event's scope (type, faith, hidden) regrouped into the 8 display folders. The words a category answers to are its
 * label, the services under it, and the admin's reviewed search words (`canonical_service_aliases`, Admin ›
 * Categories › search words). Nothing here types a synonym of its own.
 */
import { countNoun, formatCount } from './format-number';
import { CEREMONY_LABEL } from './personalized-menu';
import { rankTaxonomyOptions } from './taxonomy-search-rank';
import type { FindCategory, FindGroupId, FindList } from './supplier-find';

export const FIND_CATEGORY_WORDS = {
  stillNeed: 'Still need',
  category: 'Category',
  allCategories: 'All categories',
  sheetTitle: 'Categories',
  sheetAside: 'Pick one to narrow Find',
  sheetSearch: 'Search: flowers, food, kanta',
  showing: 'Showing',
  booked: 'Booked',
  noMatch: 'No category matches that word.',
  bookedUnread: 'Couldn’t check what is booked.',
} as const;

/** At most this many Still need chips (drawing S1). */
export const STILL_NEED_MAX = 6;
/** At most this many category chips over a word search (drawing S15 shows one; a word may honestly fit two). */
export const WORD_CHIPS_MAX = 3;

/** A category as Find's chips and sheet draw it — `FindCategory` plus the words it answers to. */
export type FindCategoryChip = FindCategory & {
  /** The services under it and the admin's reviewed search words (never its own label, which is matched anyway). */
  words: readonly string[];
};

export type FindFolder = {
  id: FindGroupId;
  label: string;
  /** How many categories sit inside (drawing S13's small number). */
  count: number;
  categories: FindCategoryChip[];
};

export type FindCategoryModel = {
  /** Up to 6 categories this event has not booked yet. Empty when what is booked could not be read. */
  stillNeed: FindCategoryChip[];
  folders: FindFolder[];
  /** "Showing what fits a Catholic wedding" — the scope's one honest line (event type and faith already filter it). */
  fits: string;
  /** False when the booked read failed: no row may say ✓ Booked, and the sheet says so once. */
  bookedMeasured: boolean;
};

/**
 * PURE. The categories Find offers, as chips and folders.
 *
 * Still need = in scope, NOT booked (a refused booked read → none at all, never "everything still needed"), with
 * suppliers to show (a known 0 opens an empty grid, so it is left off), most usual first: the type's usual list
 * (`usual`, the same ring Popular and the starter plan read), then by how many suppliers list it, then the list's own
 * order.
 */
export function findCategoryModelOf(args: {
  list: Pick<FindList, 'groups'>;
  /** The type's usual categories, in order (`starterTilesFor`). */
  usual: readonly string[];
  /** tile → the services under it and the reviewed search words. */
  wordsByTile: ReadonlyMap<string, readonly string[]>;
  bookedMeasured: boolean;
  fits: string;
}): FindCategoryModel {
  const chip = (c: FindCategory): FindCategoryChip => ({ ...c, words: args.wordsByTile.get(c.tile) ?? [] });
  const folders: FindFolder[] = args.list.groups.map((g) => ({
    id: g.id,
    label: g.label,
    count: g.categories.length,
    categories: g.categories.map(chip),
  }));
  const all = folders.flatMap((f) => f.categories);
  const rank = new Map(args.usual.map((t, i) => [t, i]));
  const order = new Map(all.map((c, i) => [c.tile, i]));
  const stillNeed = args.bookedMeasured
    ? all
        .filter((c) => c.booked === false && c.supplierCount !== 0)
        .sort(
          (a, b) =>
            (rank.get(a.tile) ?? Infinity) - (rank.get(b.tile) ?? Infinity) ||
            (b.supplierCount ?? -1) - (a.supplierCount ?? -1) ||
            (order.get(a.tile) ?? 0) - (order.get(b.tile) ?? 0),
        )
        .slice(0, STILL_NEED_MAX)
    : [];
  return { stillNeed, folders, fits: args.fits, bookedMeasured: args.bookedMeasured };
}

/**
 * PURE. The categories a typed word finds — by the category's name, a service under it, or one of the admin's
 * reviewed search words ("bulaklak" → Florist once an admin adds it). The shipped ranker decides the order
 * (`rankTaxonomyOptions`: a whole word or a prefix always beats a letter run).
 */
export function categoriesForWord(
  categories: readonly FindCategoryChip[],
  query: string,
  max: number = WORD_CHIPS_MAX,
): FindCategoryChip[] {
  const options = categories.map((c) => ({ key: c.tile, label: c.label, aliases: c.words, c }));
  return rankTaxonomyOptions(options, query, max).map((o) => o.c);
}

/**
 * PURE. The category a typed word IS ("cake", "cakes", "bulaklak" once an admin adds it) — a whole word of its name or
 * of a word it answers to, never a letter run: a supplier's name must stay a name. Null = the word is no category.
 */
export function categoryTheWordIs(categories: readonly FindCategoryChip[], query: string): FindCategoryChip | null {
  const plain = (w: string) => w.replace(/s$/, '');
  const wordsOf = (t: string) => t.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(plain);
  const typed = wordsOf(query).join(' ');
  if (typed.length < 3) return null;
  const is = (t: string) => ` ${wordsOf(t).join(' ')} `.includes(` ${typed} `);
  return categoriesForWord(categories, query, categories.length).find((c) => is(c.label) || c.words.some(is))
    ?? categories.find((c) => is(c.label) || c.words.some(is))
    ?? null;
}

/** The small number on a folder, in words: it counts kinds of supplier, never suppliers. */
export function folderCountWords(f: Pick<FindFolder, 'count'>): string {
  return countNoun(f.count, 'kind', 'kinds');
}

/** Every category in the model, flat, in folder order. */
export function allCategoriesOf(model: Pick<FindCategoryModel, 'folders'>): FindCategoryChip[] {
  return model.folders.flatMap((f) => f.categories);
}

/** The small line on a category: "✓ Booked" is drawn by the caller; else the supplier count, or nothing when unknown. */
export function categoryCountWords(c: Pick<FindCategory, 'supplierCount'>): string | null {
  return c.supplierCount == null ? null : formatCount(c.supplierCount);
}

/**
 * "Showing what fits a Catholic wedding" (drawing S13). A wedding names its ceremony when one is set; a mixed or
 * unset ceremony, and every other type, names the event plainly. The words come from the shipped ceremony labels.
 */
export function fitsLineOf(args: { eventType: string | null; ceremonyType: string | null; typeLabel: string | null }): string {
  const type = (args.eventType ?? 'wedding').trim() || 'wedding';
  if (type === 'wedding') {
    const ct = args.ceremonyType?.trim() ?? '';
    const word = ct && ct !== 'mixed' ? CEREMONY_LABEL[ct]?.replace(/ ceremony$/, '') : undefined;
    if (word) return `Showing what fits ${/^[AEIOU]/.test(word) ? 'an' : 'a'} ${word} wedding`;
    return 'Showing what fits your wedding';
  }
  const label = args.typeLabel?.trim().toLowerCase();
  return label ? `Showing what fits your ${label}` : 'Showing what fits your event';
}
