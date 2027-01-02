/**
 * find-grid.ts — THE PURE RULES OF SUPPLIERS › FIND's CARD GRID (owner 3 Dec 2026; drawing
 * `prototypes/suppliers_simplest_2026-12-02/` S1 · S2 · S3). The read is `find-grid.server.ts`; everything it decides
 * without a database lives here and is run by `find-grid.test.ts`.
 */
import type { BenchServiceCard } from './bench-service-card';
import type { FindAvailability, FindCardRow } from './find-service-cards';
import { freeOnWords } from './find-service-cards';
import type { BenchMarketResult } from './market-shop-names.server';
import { formatCount } from './format-number';

/** How many shops one page of Find reads. More than this and the grid says to narrow it (a category or a name). */
export const FIND_GRID_SHOPS = 24;

/** Said when a card has been added: the shell's switch badge hears it and counts one more (no page render). */
export const LIST_ADDED_EVENT = 'setnayan:list-added';

/** One category the event lists, as Find needs it. */
export type FindScopeTile = { tile: string; label: string };

/** One service card in the grid. A shop with two services shows two cards, so Add always knows the category. */
export type FindGridItem = {
  /** The card's own id, else the shop and service — unique in the grid. */
  key: string;
  serviceId: string | null;
  profileId: string;
  tile: string;
  tileLabel: string;
  card: BenchServiceCard;
  shop: Pick<BenchMarketResult, 'name' | 'nameAnonymized' | 'city' | 'rating' | 'reviewCount' | 'verified'>;
  /** The shop is already on My list → the card says "In your list". */
  inList: boolean;
  /** The shop said no to this event, and is not on the list: the chat where it said so. Then the card offers that, not Add. */
  saidNoThreadId: string | null;
};

export type FindGridRead = {
  items: FindGridItem[];
  availability: FindAvailability;
  days: string[];
  /** More shops matched than one page holds. */
  more: boolean;
  /** MEASURED: no shop at all is listed here, for any date. A shop that is listed but not free is `false`, and so is a search by name. */
  noneListed?: boolean;
};

/** Opens the add walk on Find from elsewhere: the event inside the page, `?add=own` from another page. */
export const ADD_OWN_EVENT = 'setnayan:add-own';
export const ADD_OWN_PARAM = 'add';
export const ADD_OWN_VALUE = 'own';

/** The words of a search, as the bench's whole-market search splits them (2+ letters, at most 4). */
export function findQueryTokens(raw: string): string[] {
  return (raw ?? '')
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9]/g, ''))
    .filter((t) => t.length >= 2)
    .slice(0, 4);
}

/**
 * The grid, in the shops' order (trust, then reviews — decided by the read), each shop's cards together. A card whose
 * shop is withheld loses its title and its address with the name (`withholdCardNames`' rule: an address names a shop).
 */
export function findGridItems(args: {
  shops: readonly BenchMarketResult[];
  cards: readonly FindCardRow[];
  tileOfService: ReadonlyMap<string, FindScopeTile>;
  inList: ReadonlySet<string>;
  /** Shop → the chat in which it declined this event. */
  saidNo?: ReadonlyMap<string, string>;
}): FindGridItem[] {
  const out: FindGridItem[] = [];
  for (const shop of args.shops) {
    for (const c of args.cards) {
      if (c.profileId !== shop.vendorProfileId || !c.card) continue;
      const t = args.tileOfService.get(c.service);
      if (!t) continue;
      const card = shop.nameAnonymized ? { ...c.card, name: '', detailsHref: null, photos: [] } : c.card;
      out.push({
        key: c.serviceId ?? `${c.profileId}:${c.service}`,
        serviceId: c.serviceId,
        profileId: c.profileId,
        tile: t.tile,
        tileLabel: t.label,
        card,
        shop: {
          name: shop.name,
          nameAnonymized: shop.nameAnonymized,
          city: shop.city,
          rating: shop.rating,
          reviewCount: shop.reviewCount,
          verified: shop.verified,
        },
        inList: args.inList.has(c.profileId),
        saidNoThreadId: args.inList.has(c.profileId) ? null : (args.saidNo?.get(c.profileId) ?? null),
      });
    }
  }
  return out;
}

/** "142 service cards · free on Jun 12" — the count line beside All categories ▾ (S1). */
export function findCountWords(read: Pick<FindGridRead, 'items' | 'availability' | 'days' | 'more'>): string {
  const n = read.items.length;
  const count = `${formatCount(n)}${read.more ? '+' : ''} service card${n === 1 ? '' : 's'}`;
  return `${count} · ${freeOnWords(read.availability, read.days)}`;
}

/** The last row of every search (S3): `Add "Rosas" yourself`. */
export function addYourselfWords(query: string): string {
  const q = query.trim();
  return q ? `Add “${q}” yourself` : 'Add a supplier yourself';
}

/** The same row when the typed word IS a category: nobody is called "cake". */
export function addToCategoryWords(label: string): string {
  return `Add your own ${label} supplier`;
}

/** The room a search placeholder has on a 320 px phone (`the-search-words-fit-a-phone`: 235 px ÷ 7.39 px). */
export const FIND_SEARCH_ROOM = 31;

/** Find's search words: the category's own when they fit a 320 px phone, else the short line — never cut. */
export function findSearchPlaceholder(tileLabel: string | null): string {
  const all = 'Search suppliers or a name';
  if (!tileLabel) return all;
  const own = `Search ${tileLabel.toLowerCase()} or a name`;
  if (own.length <= FIND_SEARCH_ROOM) return own;
  const short = `Search ${tileLabel.toLowerCase()}`;
  return short.length <= FIND_SEARCH_ROOM ? short : all;
}
