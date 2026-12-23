/**
 * 📰 THE ARTICLES DESK: its views, its words and its lists (owner 8 Dec 2026, "Approve all picks"; Admin › Catalogue ›
 * Articles). Pure, so the rules are tested directly (`lib/articles-desk.test.ts`). The reads are
 * `lib/articles-desk.server.ts`; the page is `app/admin/articles/page.tsx`.
 *
 * To review is a second door to the SAME `user_reports` rows User reports shows, never a second queue.
 */
import { routes } from '@/lib/routes';

export type DeskView = 'to-review' | 'all' | 'rules';
export type DeskState = 'public' | 'to-come' | 'held' | 'down';
export type DeskShow = 'everything' | 'setnayan' | 'people' | 'to-come' | 'held' | 'down';
export type DeskSort = 'newest' | 'replies' | 'reports';

export const DESK_SHOWS: readonly { key: DeskShow; label: string }[] = [
  { key: 'everything', label: 'Everything' },
  { key: 'setnayan', label: 'By Setnayan' },
  { key: 'people', label: 'By people and shops' },
  { key: 'to-come', label: 'To come' },
  { key: 'held', label: 'Held' },
  { key: 'down', label: 'Taken down' },
];
export const DESK_SORTS: readonly { key: DeskSort; label: string }[] = [
  { key: 'newest', label: 'Newest' },
  { key: 'replies', label: 'Most replies' },
  { key: 'reports', label: 'Most reports' },
];

/** Rows drawn at first, and added by each "Show more". */
export const DESK_PAGE = 50;
/** "Over 24 h": the moderation promise (24 hours), the same as the queue's own `slaHours`. */
export const DESK_LATE_HOURS = 24;

export type DeskParams = {
  view: DeskView;
  item: string | null;
  show: DeskShow;
  sort: DeskSort;
  q: string;
  n: number;
  /** To review: only the held rows, or only the reported ones. */
  only: 'held' | 'reported' | null;
  /** Where the desk is drawn: absent on the real page, the lab's own address in the lab. */
  base?: string;
};

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? '';

export function deskParams(raw: Raw): DeskParams {
  const only = one(raw.only);
  const n = Number.parseInt(one(raw.n), 10);
  return {
    view: one(raw.view) === 'all' ? 'all' : one(raw.view) === 'rules' ? 'rules' : 'to-review',
    item: /^[A-Za-z0-9-]{6,64}$/.test(one(raw.item)) ? one(raw.item) : null,
    show: DESK_SHOWS.find((s) => s.key === one(raw.show))?.key ?? 'everything',
    sort: DESK_SORTS.find((s) => s.key === one(raw.sort))?.key ?? 'newest',
    q: one(raw.q).slice(0, 80),
    n: Number.isFinite(n) ? Math.min(1000, Math.max(DESK_PAGE, n)) : DESK_PAGE,
    only: only === 'held' || only === 'reported' ? only : null,
  };
}

/** The desk's own address with some answers changed. A default is left out, so the plain list has the plain address. */
export function deskHref(p: DeskParams, change: Partial<DeskParams> = {}): string {
  const next = { ...p, ...change };
  const q = new URLSearchParams();
  if (next.view !== 'to-review') q.set('view', next.view);
  if (next.view === 'to-review' && next.only) q.set('only', next.only);
  if (next.view === 'all') {
    if (next.show !== 'everything') q.set('show', next.show);
    if (next.sort !== 'newest') q.set('sort', next.sort);
    if (next.q) q.set('q', next.q);
    if (next.n !== DESK_PAGE) q.set('n', String(next.n));
  }
  if (next.item) q.set('item', next.item);
  const s = q.toString();
  const base = next.base ?? routes.admin.articles();
  return s ? `${base}?${s}` : base;
}

/** What readers can do with an article now. Taken down wins over held; held wins over its date. */
export function deskState(a: { removedAt: string | null; heldAt: string | null; publishedAt: string | null }, now: Date): DeskState {
  if (a.removedAt) return 'down';
  if (a.heldAt) return 'held';
  // No date at all is not public: every public read asks for a date that has arrived.
  if (!a.publishedAt || Date.parse(a.publishedAt) > now.getTime()) return 'to-come';
  return 'public';
}

export type DeskArticle = {
  publicId: string;
  slug: string | null;
  title: string;
  /** What readers see as the writer: "Setnayan", a shop, a posting name, "Anonymous". */
  by: string;
  own: boolean;
  shop: boolean;
  space: string | null;
  publishedAt: string | null;
  state: DeskState;
  replies: number;
  /** Open reports on the post itself and on the comments under it. */
  reports: number;
};

export function countStates(rows: readonly Pick<DeskArticle, 'state'>[]): Record<DeskState, number> {
  const out: Record<DeskState, number> = { public: 0, 'to-come': 0, held: 0, down: 0 };
  for (const r of rows) out[r.state] += 1;
  return out;
}

export function pickArticles<T extends DeskArticle>(rows: readonly T[], p: Pick<DeskParams, 'show' | 'sort' | 'q'>): T[] {
  const word = p.q.toLowerCase();
  const newest = (a: T, b: T) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '');
  return rows
    .filter((r) => {
      if (p.show === 'setnayan' && !r.own) return false;
      if (p.show === 'people' && r.own) return false;
      if ((p.show === 'to-come' || p.show === 'held' || p.show === 'down') && r.state !== p.show) return false;
      return !word || `${r.title} ${r.by}`.toLowerCase().includes(word);
    })
    .sort((a, b) => (p.sort === 'replies' ? b.replies - a.replies : p.sort === 'reports' ? b.reports - a.reports : 0) || newest(a, b));
}

/** Did the account behind a held comment book the shop it names? Only ever asked of a held row (owner pick 6). */
export type BookedFact = 'completed' | 'booked' | 'no' | 'unread';
export const BOOKED_WORDS: Record<BookedFact, string> = {
  completed: 'Yes · completed',
  booked: 'Yes · booked',
  no: 'No',
  unread: 'Couldn’t read',
};
/** From the booked rows' statuses (already only this shop, on the account's own events). */
export function bookedFact(statuses: readonly string[]): BookedFact {
  if (statuses.includes('complete')) return 'completed';
  return statuses.length > 0 ? 'booked' : 'no';
}

export const REPORT_WORDS: Readonly<Record<string, string>> = {
  names_a_supplier: 'Anonymous, and it names a shop',
  nudity_sexual: 'Nudity / sexual',
  violence: 'Violence',
  hate_harassment: 'Hate / harassment',
  spam: 'Spam',
  not_my_event: 'Not from this event',
  remove_my_likeness: 'Asked us to take their photo down',
  other: 'Other',
};

export type ReviewItem = {
  reportId: string;
  kind: 'article' | 'comment';
  /** The post's public id, or the comment's id. */
  targetId: string;
  /** Held by Setnayan itself (Anonymous, and it names a shop); false = a reader reported it. */
  held: boolean;
  reason: string;
  /** The words; null when the writer has since deleted them, and `unread` when they could not be read. */
  words: string | null;
  unread: boolean;
  removed: boolean;
  underTitle: string | null;
  underSlug: string | null;
  space: string | null;
  at: string;
  escalated: boolean;
  /** The shop a held row names. Null: not held, or no live shop found; `shopUnread` when the look-up failed. */
  shop: { id: string; name: string } | null;
  shopUnread: boolean;
  readersSee: string | null;
  /** The account behind it, by name: held and reported rows only, for moderation. */
  account: string | null;
  accountId: string | null;
  reporter: string | null;
};

/** "Held · names Tala Studio" · "Held post · names …" · "Reported · Spam". */
export function reviewLine(i: ReviewItem): string {
  if (i.held) {
    const what = i.kind === 'article' ? 'Held post' : 'Held';
    return i.shop ? `${what} · names ${i.shop.name}` : i.shopUnread ? `${what} · couldn’t read the shop` : `${what} · names a shop`;
  }
  return `Reported${i.kind === 'article' ? ' post' : ''} · ${REPORT_WORDS[i.reason] ?? 'Other'}${i.escalated ? ' · escalated' : ''}`;
}

/** The card's title: "Held comment", "Reported post". */
export const reviewTitle = (i: Pick<ReviewItem, 'held' | 'kind'>): string => `${i.held ? 'Held' : 'Reported'} ${i.kind === 'article' ? 'post' : 'comment'}`;

export const isLate = (at: string, now: Date): boolean => now.getTime() - Date.parse(at) > DESK_LATE_HOURS * 3_600_000;

/** The words with the named shop marked, as plain pieces (never HTML). */
export function markShop(words: string, shop: string | null): { text: string; mark: boolean }[] {
  const at = shop ? words.toLowerCase().indexOf(shop.toLowerCase()) : -1;
  if (!shop || at < 0) return [{ text: words, mark: false }];
  return [
    { text: words.slice(0, at), mark: false },
    { text: words.slice(at, at + shop.length), mark: true },
    { text: words.slice(at + shop.length), mark: false },
  ].filter((p) => p.text);
}
