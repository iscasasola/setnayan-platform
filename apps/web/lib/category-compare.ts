/**
 * COMPARE IN A CATEGORY — S8 of the owner-approved drawing
 * (`prototypes/suppliers_simplest_2026-12-02/`, 3 Dec 2026): the suppliers on
 * My list in one category, side by side.
 *
 *   Photo & Video · 2 of 4 · swipe for more          [Help me choose]
 *                 Habi Photo Co.     Liwanag Studio
 *   Their quote   ₱…                 ₱…               the quote is on top — that is what they choose on;
 *   Good until    Dec 10             Dec 14           no quote yet → "from ₱…", their card's price
 *   Included      2 shooters · …     2 shooters · …
 *   Jun 12        Free               Free             the date fit (calendar truth)
 *   Rating        ★4.9 · 38          ★4.7 · 12
 *   Replies       Within a day       Within hours     the ONE reply-time rule (`replyTimeBadgeLabel`)
 *                 ★  See quote       ★  See quote     no quote → Ask for a quote
 *
 * Pure: facts in, cells out. Every figure is read by the page; nothing here
 * re-decides a rule — the quote is `quoteOf` (the standing), money is
 * `lib/php.ts`, the reply line is `lib/vendor-reply-time.ts`. A read that
 * failed says "Couldn't read", never a blank that looks like "none".
 */
import { formatPhp } from './php';
import { formatCount } from './format-number';
import { replyTimeBadgeLabel } from './vendor-reply-time';
import type { DateFit } from './calendar-truth';
import type { ListRow } from './my-list';

export const COMPARE_WORDS = {
  quote: 'Their quote',
  goodUntil: 'Good until',
  included: 'Included',
  rating: 'Rating',
  replies: 'Replies',
  free: 'Free',
  taken: 'Taken',
  notSet: 'Calendar not set',
  noPrice: 'No price yet',
  noReviews: 'No reviews yet',
  none: '—',
  unread: 'Couldn’t read',
  seeQuote: 'See quote',
  openChat: 'Open chat',
  ask: 'Ask for a quote',
  help: 'Help me choose',
  setDate: 'Set the date',
} as const;

/** What the page read about one supplier on the list. Absent fields were not read for them. */
export type CompareFacts = {
  /** The latest live quote's "valid until" (YYYY-MM-DD); null = no quote, 'unread' = the read failed. */
  validUntil?: string | null | 'unread';
  /** What the quote / service covers, in the supplier's words (quote title, else the linked services). */
  included?: string[] | 'unread';
  /** Their card's starting price — the "from" when no quote is in. */
  fromPhp?: number | null;
  rating?: number | null;
  reviewCount?: number | null;
  /** Reply-time inputs (`vendor_activity_stats`), or 'unread'. */
  replies?: { avgResponseMinutes: number | null; repliedThreadCount: number | null; lastActiveAt: string | null } | 'unread' | null;
  dateFit?: DateFit | null;
};

export type CompareColumn = {
  vendorId: string;
  name: string;
  photoUrl: string | null;
  quote: { words: string; from: boolean };
  goodUntil: string;
  included: string;
  date: { words: string; tone: 'ok' | 'bad' | 'quiet' };
  rating: string;
  replies: string;
  starred: boolean;
  starLocked: boolean;
  planGroupId: string | null;
  /**
   * 'quote' → See quote (the chat, at the quotation card); 'chat' → Open chat (asked, no quote yet — never "See quote"
   * for a quote that does not exist); 'ask' → Ask for a quote; null → nothing to press.
   */
  action: { kind: 'quote' | 'chat' | 'ask'; href: string } | null;
};

const MONTH_DAY: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', timeZone: 'UTC' };

/** "Dec 10" from a DATE column — read by its parts, never drifting a day across time zones. */
export function shortDayOf(isoDate: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).toLocaleDateString('en-PH', MONTH_DAY);
}

export function compareColumnOf(row: ListRow, quotePhp: number | null, facts: CompareFacts | undefined, nowMs: number): CompareColumn {
  const f = facts ?? {};
  const quote =
    quotePhp != null
      ? { words: formatPhp(quotePhp), from: false }
      : f.fromPhp != null
        ? { words: `from ${formatPhp(f.fromPhp)}`, from: true }
        : { words: COMPARE_WORDS.noPrice, from: true };
  const goodUntil =
    f.validUntil === 'unread' ? COMPARE_WORDS.unread : f.validUntil ? (shortDayOf(f.validUntil) ?? COMPARE_WORDS.none) : COMPARE_WORDS.none;
  const included =
    f.included === 'unread' ? COMPARE_WORDS.unread : f.included && f.included.length > 0 ? f.included.join(' · ') : COMPARE_WORDS.none;
  const date =
    f.dateFit === 'free'
      ? { words: COMPARE_WORDS.free, tone: 'ok' as const }
      : f.dateFit === 'booked'
        ? { words: COMPARE_WORDS.taken, tone: 'bad' as const }
        : f.dateFit === 'not_set'
          ? { words: COMPARE_WORDS.notSet, tone: 'quiet' as const }
          : { words: COMPARE_WORDS.none, tone: 'quiet' as const };
  const rating =
    f.rating != null && (f.reviewCount ?? 0) > 0 ? `★${f.rating.toFixed(1)} · ${formatCount(f.reviewCount ?? 0)}` : f.reviewCount === 0 ? COMPARE_WORDS.noReviews : COMPARE_WORDS.none;
  const replies =
    f.replies === 'unread'
      ? COMPARE_WORDS.unread
      : f.replies
        ? (replyTimeBadgeLabel({ ...f.replies, now: nowMs }) ?? COMPARE_WORDS.none)
        : COMPARE_WORDS.none;
  const action: CompareColumn['action'] =
    quotePhp != null && row.threadId
      ? { kind: 'quote', href: row.chatHref ?? row.href }
      : row.marketplaceVendorId && row.state === 'not_asked'
        ? { kind: 'ask', href: row.href }
        : row.threadId
          ? { kind: 'chat', href: row.chatHref ?? row.href }
          : null;
  return {
    vendorId: row.vendorId,
    name: row.name,
    photoUrl: row.photoUrl,
    quote,
    goodUntil,
    included,
    date,
    rating,
    replies,
    starred: row.starred,
    starLocked: row.starLocked,
    planGroupId: row.planGroupId,
    action,
  };
}

/** "2 of 4 · swipe for more" — how many sit side by side of how many there are. */
export function compareCountLine(shown: number, total: number): string {
  return total > shown ? `${formatCount(shown)} of ${formatCount(total)} · swipe for more` : `${formatCount(total)} side by side`;
}

/** Compare needs two to compare. */
export function categoryCanCompare(rows: ReadonlyArray<unknown>): boolean {
  return rows.length >= 2;
}
