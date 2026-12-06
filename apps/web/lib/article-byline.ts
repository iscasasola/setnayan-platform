/**
 * WHO WROTE IT — the one byline rule for articles and replies (owner 2026-11-17): a shop-linked account always
 * shows its shop, with the Supplier mark ("user account related to the supplier will always show their shop
 * name"); a Journal post reads "Setnayan Journal"; anyone else their chosen posting name. Never the account.
 * Pure, so the feed, the article page and the tests agree by construction.
 */
import { JOURNAL_BYLINE } from '@/lib/journal-move';

export type Byline =
  | { kind: 'journal'; name: string }
  | { kind: 'shop'; name: string }
  | { kind: 'person'; name: string }
  | { kind: 'anonymous'; name: string };

/** What a reader sees for an anonymous writer outside a thread (the feed): no number, nothing to follow. */
export const ANONYMOUS = 'Anonymous';

/** The words a reader sees for an author who has not chosen a posting name yet. */
export const UNNAMED_MEMBER = 'Setnayan member';

/** One byline from the three facts that decide it. Pure, so the feed, the page and the tests agree. */
export function bylineFor(
  row: { is_journal: boolean; posted_as_vendor_id: string | null; user_id: string; is_anonymous?: boolean },
  names: { shops: Map<string, string>; people: Map<string, string | null> },
  anonymousNumbers?: Map<string, number>,
): Byline {
  // 🕶 Anonymous to readers (owner 2026-12-05). The database never lets a shop or the Journal be anonymous; a shop
  // check first all the same, so a shop's name can never be masked by a stray flag.
  if (row.is_anonymous && !row.posted_as_vendor_id && !row.is_journal) {
    const n = anonymousNumbers?.get(row.user_id);
    return { kind: 'anonymous', name: n ? `${ANONYMOUS} ${n}` : ANONYMOUS };
  }
  if (row.posted_as_vendor_id) {
    const shop = names.shops.get(row.posted_as_vendor_id);
    if (shop) return { kind: 'shop', name: shop };
  }
  if (row.is_journal) return { kind: 'journal', name: JOURNAL_BYLINE };
  return { kind: 'person', name: names.people.get(row.user_id) || UNNAMED_MEMBER };
}


/**
 * 🕶 "Anonymous 1", "Anonymous 2": ONE number per person inside one post, so a thread reads clearly, and a fresh count
 * in every post, so nobody can be followed around (owner 2026-12-05). Numbered by first anonymous appearance: the
 * post first, then its replies in the order they were written. Held rows take their number too, so a number never
 * changes when a held reply is shown. Pure; the account ids never leave the server.
 */
export function anonymousNumbersFor(
  rows: { user_id: string; is_anonymous?: boolean; posted_as_vendor_id: string | null; is_journal?: boolean }[],
): Map<string, number> {
  const numbers = new Map<string, number>();
  for (const r of rows) {
    if (!r.is_anonymous || r.posted_as_vendor_id || r.is_journal) continue;
    if (!numbers.has(r.user_id)) numbers.set(r.user_id, numbers.size + 1);
  }
  return numbers;
}
