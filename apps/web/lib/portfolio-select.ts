/**
 * lib/portfolio-select.ts — ✋ LONG-PRESS SELECT ON THE SUPPLIER PORTFOLIO: Move to group · Delete (owner 3 Dec 2026,
 * "Approve all" on `prototypes/long_press_select_2026-12-03/` answer 2, then DECISION_LOG "OWNER — PORTFOLIO DELETE /
 * MOVE RULE": *"Yes, go with that Portfolio rule"*). Pure, so `portfolio-select.test.ts` executes every rule, and the
 * server (`lib/portfolio-select.server.ts`) plans its writes with the SAME functions the bar counts with.
 *
 *   · A supplier may Delete or Move to group ANY of their own Portfolio photos — the photos the shop itself holds: the
 *     page gallery (`vendor_profiles.portfolio_r2_keys`) and its service cards' photos (`vendor_services`
 *     `primary_photo_r2_key` + `showcase_photo_r2_keys`). Those are the photos a client's Files can point at.
 *   · EXCEPT a photo filed into a client's event files — `event_supplier_files` with grp 'linked' and `portfolio_ref`
 *     = the photo's stored ref, verbatim (`app/_actions/event-files-actions.ts`, op 'map'). It stays, is counted as
 *     skipped, and ONE plain line names the event: "1 is in the Santos – Dela Cruz wedding’s files".
 *   · The groups a photo moves between are the shipped ones: On my page and each service card.
 *
 * The bar's counts are a courtesy; the server checks every photo again (ownership by `vendor_profile_id`, and the
 * filed rule) and plans from what it read, never from what the phone sent.
 */
import { formatCount } from './format-number';
import { CARD_MAX_PHOTOS, cardPhotoLimit } from './card-photos';
import { isFromAlbumPageRef } from './put-photo-on-my-page';
import { reasonList, tallyReasons, whyLine, type BulkAction, type SkipReason } from './photo-select';

/** The bar's buttons, Delete last (the drawing). */
export const PORTFOLIO_BULK_ORDER = ['move', 'delete'] as const;
export type PortfolioBulkKey = (typeof PORTFOLIO_BULK_ORDER)[number];
const LABEL: Record<PortfolioBulkKey, string> = { move: 'Move to group', delete: 'Delete' };

/** On my page — the page gallery. */
export const PAGE_GROUP = 'page';
/** A service card's photos. */
export const cardGroup = (serviceId: string) => `card:${serviceId}`;
/** The service id of a card group, or null for any other group. */
export function cardIdOf(group: string): string | null {
  return group.startsWith('card:') && group.length > 5 ? group.slice(5) : null;
}
/** A group the shop holds its own photos in — the only groups a photo is moved between. */
export function isOwnGroup(group: string): boolean {
  return group === PAGE_GROUP || cardIdOf(group) !== null;
}
/**
 * The shop's private event albums (`vendor_papic_portfolio_photos`). 🗑 Owner 3 Dec 2026 ("Delete for good"): an album
 * photo CAN be deleted — hidden, never hard-deleted, its import credit stays spent — but never moved (unchanged).
 */
export const ALBUM_GROUP = 'events';
/** A group a photo may be deleted from: the page, a card, or an event album. */
export function isDeletableGroup(group: string): boolean {
  return isOwnGroup(group) || group === ALBUM_GROUP;
}

/** One drawn tile: where it is drawn (its group) and the stored ref behind it (null = not the shop's own photo). */
export type PortfolioTile = { id: string; group: string; ref: string | null };

/** The photos filed into a client's event files: stored ref → the event (its real name, from data). */
export type FiledIn = ReadonlyMap<string, { eventId: string; name: string }>;

/**
 * Does this button take this photo? Never one filed into a client's files. Move takes the shop's own page and card
 * photos; Delete takes those AND its event-album photos (owner 3 Dec 2026).
 */
export function portfolioTakes(t: PortfolioTile, filed: FiledIn, op: PortfolioBulkKey = 'move'): boolean {
  const group = op === 'delete' ? isDeletableGroup(t.group) : isOwnGroup(t.group);
  return group && Boolean(t.ref) && !filed.has(t.ref!);
}

const isAre = (n: number) => (n === 1 ? 'is' : 'are');

/** Why a picked photo is left alone, in plain words. */
export function portfolioSkipReason(t: PortfolioTile, filed: FiledIn): SkipReason {
  const f = t.ref ? filed.get(t.ref) : undefined;
  if (f) return { key: `filed:${f.eventId}`, words: (n) => `${formatCount(n)} ${isAre(n)} in the ${f.name}’s files` };
  if (t.group === 'events') return { key: 'events', words: (n) => `${formatCount(n)} from your event albums` };
  if (t.group === 'inspiration') return { key: 'inspiration', words: (n) => `${formatCount(n)} from the inspiration library` };
  if (t.group === 'instagram') return { key: 'instagram', words: (n) => `${formatCount(n)} from Instagram` };
  return { key: 'other', words: (n) => `${formatCount(n)} can’t be changed here` };
}

export type PortfolioBulkPlan = { actions: BulkAction<PortfolioBulkKey, PortfolioTile>[]; why: string | null };

/** The bar for these picked photos: Move to group · Delete, each with the photos it takes, and the one line. */
export function portfolioBulkPlan(picked: readonly PortfolioTile[], filed: FiledIn): PortfolioBulkPlan {
  const actions = PORTFOLIO_BULK_ORDER.map((key) => ({ key, label: LABEL[key], can: picked.filter((t) => portfolioTakes(t, filed, key)), total: picked.length }));
  return { actions, why: whyLine(picked, actions, (t) => t.id, (t) => portfolioSkipReason(t, filed)) };
}

/** The move sheet's one line for the ones that stay — null when every picked photo moves. */
export function portfolioStaysLine(picked: readonly PortfolioTile[], filed: FiledIn): string | null {
  const left = picked.filter((t) => !portfolioTakes(t, filed));
  if (left.length === 0) return null;
  return `${reasonList(tallyReasons(left, (t) => portfolioSkipReason(t, filed)))} — ${left.length === 1 ? 'it stays' : 'they stay'}.`;
}

/**
 * 🗑 THE CONFIRMATION'S LINES UNDER THE BODY (owner 3 Dec 2026, "Delete for good" drawing): each kind of photo that
 * stays, then — when the pick has event-album photos — that their import credits are not returned. Empty = no lines.
 *   "1 is in the Santos – Dela Cruz wedding’s files. It stays."
 *   "2 are from your event albums. The credits used to import them aren’t returned."
 */
export function portfolioDeleteNotes(picked: readonly PortfolioTile[], filed: FiledIn): string[] {
  const left = picked.filter((t) => !portfolioTakes(t, filed, 'delete'));
  const stays = [...tallyReasons(left, (t) => portfolioSkipReason(t, filed)).values()]
    .sort((x, y) => y.n - x.n)
    .map(({ reason, n }) => `${reason.words(n)}. ${n === 1 ? 'It stays' : 'They stay'}.`);
  const albums = picked.filter((t) => t.group === ALBUM_GROUP && portfolioTakes(t, filed, 'delete')).length;
  if (albums > 0) {
    stays.push(
      albums === 1
        ? '1 is from your event albums. The credit used to import it isn’t returned.'
        : `${formatCount(albums)} are from your event albums. The credits used to import them aren’t returned.`,
    );
  }
  return stays;
}

const photosWord = (n: number) => `${formatCount(n)} ${n === 1 ? 'photo' : 'photos'}`;
/** The drawing's question, asked once with the count of what will really go. */
export const portfolioDeleteTitle = (n: number) => `Delete ${photosWord(n)} for good?`;
export const portfolioDeleteLine = (n: number) =>
  `This is permanent. ${n === 1 ? 'It leaves' : 'They leave'} your page, every album and your storage, and can’t be brought back.`;
/** The confirmation's red button — the only press that deletes. */
export const PORTFOLIO_DELETE_CONFIRM = 'Delete for good';

/**
 * What a finished press says, counted — never pretended. Delete: the drawing's toast, "5 photos deleted. Your storage
 * has the room back." — `kept` = photos it meant to delete and did not. Move: `kept` = every picked photo it left.
 */
export function portfolioDoneWords(op: PortfolioBulkKey, done: number, kept: number, to: string | null = null): string {
  if (op === 'delete') {
    const head = `${photosWord(done)} deleted. Your storage has the room back.`;
    return kept ? `${head} ${formatCount(kept)} couldn’t be deleted.` : head;
  }
  const head = `${formatCount(done)} moved${to ? ` to ${to}` : ''}`;
  return kept ? `${head} · ${formatCount(kept)} kept` : head;
}

// ── THE SERVER'S PLAN (run by `lib/portfolio-select.server.ts` on what IT read) ──────────────────────────────────────

/** One picked photo as the phone sent it — a wish: `id` is only echoed back, `group` and `ref` are re-checked. */
export type Pick = { id: string; group: string; ref: string };

/** The phone's list, read defensively: well-formed entries only, no limit (owner answer 6: no pick limit). */
export function parsePicks(raw: unknown): Pick[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  const out: Pick[] = [];
  for (const x of list) {
    if (!x || typeof x !== 'object') continue;
    const { id, group, ref } = x as Record<string, unknown>;
    if (typeof id !== 'string' || typeof group !== 'string' || typeof ref !== 'string') continue;
    if (!id || id.length > 2000 || !ref.startsWith('r2://') || ref.length > 500 || !isDeletableGroup(group)) continue;
    out.push({ id, group, ref });
  }
  return out;
}

/** What the shop holds, as the SERVER read it: the page list and each of its cards' photos (primary first). */
export type ShopPhotos = { page: readonly string[]; cards: ReadonlyArray<{ id: string; order: readonly string[] }> };

export type PortfolioPlan = {
  /** The new page list, when it changes. */
  page: string[] | null;
  /** Card id → its new photo order (primary first), only the cards that change. */
  cards: Map<string, string[]>;
  /** Picks the press will change (or already where they were asked to go). */
  done: string[];
  /** Filed into a client's event files — they stay. */
  kept: string[];
  /** Not this shop's photo, or not in the group the phone named. */
  missing: string[];
  /** Move only: the card has no room, or the photo may not go on a card (an event-album photo). */
  full: string[];
};

/** Is this pick really the shop's, in the group it was drawn in? */
function owns(shop: ShopPhotos, p: Pick): boolean {
  if (p.group === PAGE_GROUP) return shop.page.includes(p.ref);
  const id = cardIdOf(p.group);
  return id !== null && Boolean(shop.cards.find((c) => c.id === id)?.order.includes(p.ref));
}

function sort(shop: ShopPhotos, picks: readonly Pick[], filed: ReadonlySet<string>) {
  const ok: Pick[] = [];
  const kept: string[] = [];
  const missing: string[] = [];
  for (const p of picks) {
    if (!owns(shop, p)) missing.push(p.id);
    else if (filed.has(p.ref)) kept.push(p.id);
    else ok.push(p);
  }
  return { ok, kept, missing };
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * DELETE — each photo leaves the page AND every card of this shop it sits on (the drawing: "They leave your page and
 * every album they are in"). A filed photo stays.
 */
export function planPortfolioDelete(shop: ShopPhotos, picks: readonly Pick[], filed: ReadonlySet<string>): PortfolioPlan {
  const { ok, kept, missing } = sort(shop, picks, filed);
  const gone = new Set(ok.map((p) => p.ref));
  const page = shop.page.filter((r) => !gone.has(r));
  const cards = new Map<string, string[]>();
  for (const c of shop.cards) {
    const next = c.order.filter((r) => !gone.has(r));
    if (!same(next, c.order)) cards.set(c.id, next);
  }
  return { page: same(page, shop.page) ? null : page, cards, done: ok.map((p) => p.id), kept, missing, full: [] };
}

/** One of the shop's own event-album rows, as the SERVER read it (`vendor_papic_portfolio_photos`, not hidden). */
export type AlbumRow = { photoId: string; ref: string };

export type AlbumPlan = { photoIds: string[]; done: string[]; kept: string[]; missing: string[] };

/**
 * 🗑 DELETE AN EVENT-ALBUM PHOTO (owner 3 Dec 2026): a pick from the albums is the shop's only when the server found its
 * row (under the shop's id, not hidden) by the stored ref the phone named; a filed one stays. The row is then hidden by
 * `shop_album_photos_remove`, which checks both rules again.
 */
export function planAlbumDelete(rows: readonly AlbumRow[], picks: readonly Pick[], filed: ReadonlySet<string>): AlbumPlan {
  const byRef = new Map(rows.map((r) => [r.ref, r.photoId] as const));
  const out: AlbumPlan = { photoIds: [], done: [], kept: [], missing: [] };
  for (const p of picks) {
    const id = p.group === ALBUM_GROUP ? byRef.get(p.ref) : undefined;
    if (!id) out.missing.push(p.id);
    else if (filed.has(p.ref)) out.kept.push(p.id);
    else {
      if (!out.photoIds.includes(id)) out.photoIds.push(id);
      out.done.push(p.id);
    }
  }
  return out;
}

/** Every row that may still name a stored file, read AFTER the delete's writes, under the shop's own id. */
export type StillNamed = {
  page: readonly string[];
  cards: readonly string[];
  /** `event_supplier_files` grp 'linked' `portfolio_ref`. */
  filed: readonly string[];
  /** `supplier_page_photo_notices` — a notice of an album photo removed in this same press does not count. */
  notices: ReadonlyArray<{ photoId: string; ref: string }>;
  /** `vendor_papic_portfolio_photos` keys (still and video) — a row removed in this same press does not count. */
  albums: ReadonlyArray<{ photoId: string; refs: readonly string[] }>;
};

/**
 * 🔒 A STORED FILE IS DELETED ONLY WHEN NO ROW STILL NAMES IT: not the page list, not any card, not a client's filed
 * event file, not a page notice, not another album row. `removed` = the album photos this press hid (their own rows
 * and notices name their files, and do not keep them). Pure, so the rule is executed by its test.
 */
export function portfolioFilesToDelete<T extends { ref: string }>(candidates: readonly T[], named: StillNamed, removed: ReadonlySet<string>): T[] {
  const kept = new Set<string>([...named.page, ...named.cards, ...named.filed]);
  for (const n of named.notices) if (!removed.has(n.photoId)) kept.add(n.ref);
  for (const a of named.albums) if (!removed.has(a.photoId)) for (const r of a.refs) kept.add(r);
  const seen = new Set<string>();
  return candidates.filter((c) => {
    if (!c.ref || kept.has(c.ref) || seen.has(c.ref)) return false;
    seen.add(c.ref);
    return true;
  });
}

/**
 * MOVE TO GROUP — each photo leaves the group it was drawn in and joins `to` (On my page, or one of the shop's cards).
 * A card takes new photos only up to its limit (`cardPhotoLimit`, the card maker's own rule); an event-album photo on
 * the page never goes on a card (`withoutAlbumRefs`' rule). A photo already in `to` is left where it is and counted done.
 */
export function planPortfolioMove(shop: ShopPhotos, picks: readonly Pick[], to: string, filed: ReadonlySet<string>): PortfolioPlan {
  const { ok, kept, missing } = sort(shop, picks, filed);
  const targetCard = cardIdOf(to);
  const target = targetCard === null ? null : shop.cards.find((c) => c.id === targetCard) ?? null;
  if (to !== PAGE_GROUP && !target) return { page: null, cards: new Map(), done: [], kept, missing: [...missing, ...ok.map((p) => p.id)], full: [] };

  let page = [...shop.page];
  const orders = new Map<string, string[]>(shop.cards.map((c) => [c.id, [...c.order]]));
  const limit = target ? Math.min(CARD_MAX_PHOTOS, cardPhotoLimit(target.order.length)) : Infinity;
  const done: string[] = [];
  const full: string[] = [];
  for (const p of ok) {
    if (p.group === to) {
      done.push(p.id);
      continue;
    }
    if (target) {
      const into = orders.get(target.id)!;
      if (isFromAlbumPageRef(p.ref) || (!into.includes(p.ref) && into.length >= limit)) {
        full.push(p.id);
        continue;
      }
      if (!into.includes(p.ref)) into.push(p.ref);
    } else if (!page.includes(p.ref)) {
      page.push(p.ref);
    }
    // …and it leaves the group it was drawn in.
    if (p.group === PAGE_GROUP) page = page.filter((r) => r !== p.ref);
    else {
      const from = cardIdOf(p.group)!;
      orders.set(from, orders.get(from)!.filter((r) => r !== p.ref));
    }
    done.push(p.id);
  }
  const cards = new Map<string, string[]>();
  for (const c of shop.cards) {
    const next = orders.get(c.id)!;
    if (!same(next, c.order)) cards.set(c.id, next);
  }
  return { page: same(page, shop.page) ? null : page, cards, done, kept, missing, full };
}

// ── WHAT THE PAGE HANDS THE GRIDS (`collections-data.ts` → `PortfolioView`) ─────────────────────────────────────────

/** A group a photo can move to: On my page, then each of the shop's cards, by its own title. */
export type MoveTarget = { key: string; label: string };

/**
 * What the Portfolio's grids need to select: each drawn picture's stored ref (by its display URL — the page gallery's
 * and the cards'), the photos filed into a client's files (null = that read was refused: the bar then counts every own
 * photo and the server's answer says what stayed), and the groups to move to. `lab` = the /dev lab (no database): a
 * press answers from these facts instead of the server.
 */
export type PortfolioSelectFacts = {
  refByUrl: Readonly<Record<string, string>>;
  filed: Readonly<Record<string, { eventId: string; name: string }>> | null;
  targets: readonly MoveTarget[];
  /** The shop the page was drawn for; the save compares it. */
  shopId?: string;
  /** False for somebody who adds and moves photos and deletes none. Absent = the owner's view. */
  mayDelete?: boolean;
  lab?: boolean;
};

/** The groups to move to, in the shipped order: On my page, then the cards as the shop lists them. */
export function moveTargets(pageTitle: string, cards: ReadonlyArray<{ id: string; title: string | null }>): MoveTarget[] {
  return [{ key: PAGE_GROUP, label: pageTitle }, ...cards.map((c) => ({ key: cardGroup(c.id), label: (c.title ?? '').trim() || 'Your service card' }))];
}
