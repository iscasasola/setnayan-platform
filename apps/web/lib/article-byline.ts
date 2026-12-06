/**
 * WHO WROTE IT — the one byline rule for articles and replies (owner 2026-11-17): a shop-linked account always
 * shows its shop, with the Supplier mark ("user account related to the supplier will always show their shop
 * name"); a Journal post reads "Setnayan Journal"; anyone else their chosen posting name. Never the account.
 * Pure, so the feed, the article page and the tests agree by construction.
 */
import { JOURNAL_BYLINE } from '@/lib/journal-move';

export type Byline =
  | { kind: 'journal'; name: string }
  /** `slug` opens the shop's own Articles page (Stage 4); absent where the shop's address was not read. */
  | { kind: 'shop'; name: string; slug?: string }
  | { kind: 'person'; name: string }
  /** Articles Stage 1 (owner 5 Dec 2026): "Anonymous 1", "Anonymous 2" — one number per person inside one post. */
  | { kind: 'anonymous'; name: string };

/** The words a reader sees for an author who has not chosen a posting name yet. */
export const UNNAMED_MEMBER = 'Setnayan member';

/** The words a reader sees for an anonymous writer: "Anonymous 1". */
export function anonymousName(n: number): string {
  return `Anonymous ${n}`;
}

/**
 * ANONYMOUS NUMBERS, ONE THREAD AT A TIME (drawing 5 Dec, "Anonymous, by default"). Every person who wrote
 * anonymously in this post gets a number in the order they first did: the post's writer first, then each replier
 * by their first anonymous reply. Inside one post the same person keeps one number, so a thread reads clearly; the
 * next post starts again from 1, so nobody can be followed from post to post. Pure, and computed only on the
 * server — the account ids it reads never leave it.
 */
export function anonymousNumbers(
  contributions: readonly { userId: string; anonymous: boolean; at: string }[],
): Map<string, number> {
  const numbers = new Map<string, number>();
  const inOrder = contributions
    .map((c, i) => ({ ...c, i }))
    .filter((c) => c.anonymous)
    .sort((a, b) => (a.at === b.at ? a.i - b.i : a.at < b.at ? -1 : 1));
  for (const c of inOrder) if (!numbers.has(c.userId)) numbers.set(c.userId, numbers.size + 1);
  return numbers;
}

/** One byline from the facts that decide it. Pure, so the feed, the page and the tests agree. */
export function bylineFor(
  row: { is_journal: boolean; posted_as_vendor_id: string | null; user_id: string; posted_anonymously?: boolean },
  names: { shops: Map<string, string>; people: Map<string, string | null>; shopSlugs?: Map<string, string> },
  anonymous?: Map<string, number>,
): Byline {
  // A shop never posts anonymously (the database refuses it), so a shop's row is always its shop.
  if (row.posted_anonymously && !row.posted_as_vendor_id) {
    return { kind: 'anonymous', name: anonymousName(anonymous?.get(row.user_id) ?? 1) };
  }
  if (row.posted_as_vendor_id) {
    const shop = names.shops.get(row.posted_as_vendor_id);
    const slug = names.shopSlugs?.get(row.posted_as_vendor_id);
    if (shop) return slug ? { kind: 'shop', name: shop, slug } : { kind: 'shop', name: shop };
  }
  if (row.is_journal) return { kind: 'journal', name: JOURNAL_BYLINE };
  return { kind: 'person', name: names.people.get(row.user_id) || UNNAMED_MEMBER };
}

