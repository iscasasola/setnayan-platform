/**
 * 🧵 HOW A THREAD AND THE FEED ARE ORDERED (Articles like Reddit · Stage 2; drawing 5 Dec 2026, owner "approve all").
 *
 * Pure: no database, no clock of its own (the caller passes `now`), so the rules are tested directly
 * (`lib/article-thread.test.ts`).
 *
 * Feed sort (Sort ▾ on /articles):
 *   · Hot — "Helpful and busy right now": Helpful votes and replies, weighed down by age.
 *   · New — "Latest first".
 *   · Top — "Most helpful votes", newest first among equals.
 * Thread sort (Replies · Sort ▾):
 *   · Best — most Helpful first among answers to the same reply, oldest first among equals.
 *   · New — newest first among answers to the same reply.
 * The thread is drawn three levels deep (`MAX_DEPTH`); an answer deeper than that sits at the third level, under
 * the reply it answers. A Helpful score only ever orders: it is never a badge, a rank or a shop's number.
 */

export type FeedSort = 'hot' | 'new' | 'top';
export type ThreadSort = 'best' | 'new';

export const FEED_SORTS: { key: FeedSort; label: string }[] = [
  { key: 'hot', label: 'Hot' },
  { key: 'new', label: 'New' },
  { key: 'top', label: 'Top' },
];
export const THREAD_SORTS: { key: ThreadSort; label: string }[] = [
  { key: 'best', label: 'Best' },
  { key: 'new', label: 'New' },
];

/** The address word → a sort. Anything else (and the old `newest` / `replies`) reads as the default. */
export function feedSortOf(word: string | null | undefined): FeedSort {
  if (word === 'new' || word === 'newest') return 'new';
  if (word === 'top') return 'top';
  return 'hot';
}
export function threadSortOf(word: string | null | undefined): ThreadSort {
  return word === 'new' ? 'new' : 'best';
}

/** Hot: activity over age. +1 so a brand-new post is not 0; +2 hours so the first hours do not dominate. */
export function hotScore(p: { helpful: number; replyCount: number; publishedAt: string | null }, now: Date): number {
  const t = p.publishedAt ? Date.parse(p.publishedAt) : NaN;
  const hours = Number.isFinite(t) ? Math.max(0, (now.getTime() - t) / 3_600_000) : 24 * 365;
  return (p.helpful + p.replyCount + 1) / Math.pow(hours + 2, 1.5);
}

export function sortFeed<T extends { helpful: number; replyCount: number; publishedAt: string | null }>(
  rows: readonly T[],
  sort: FeedSort,
  now: Date,
): T[] {
  const newest = (a: T, b: T) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '');
  const out = [...rows];
  if (sort === 'new') return out.sort(newest);
  if (sort === 'top') return out.sort((a, b) => b.helpful - a.helpful || newest(a, b));
  return out.sort((a, b) => hotScore(b, now) - hotScore(a, now) || newest(a, b));
}

/** Levels drawn on screen: 0 answers the post, 1 and 2 answer replies. Deeper answers draw at 2. */
export const MAX_DEPTH = 2;

export type ThreadNode = { replyId: string; parentReplyId: string | null; helpful: number; createdAt: string };
export type Placed<T> = { reply: T; depth: number; /** how many answers sit under it, at any depth */ answers: number };

/**
 * The thread in reading order: each reply followed by its answers, siblings in the chosen sort. A reply whose
 * parent is not in the list (held from this reader, or deleted by its writer) answers the post.
 */
export function threadOrder<T extends ThreadNode>(replies: readonly T[], sort: ThreadSort): Placed<T>[] {
  const ids = new Set(replies.map((r) => r.replyId));
  const children = new Map<string | null, T[]>();
  for (const r of replies) {
    const parent = r.parentReplyId && ids.has(r.parentReplyId) && r.parentReplyId !== r.replyId ? r.parentReplyId : null;
    const list = children.get(parent) ?? [];
    list.push(r);
    children.set(parent, list);
  }
  const order = (a: T, b: T) =>
    sort === 'new'
      ? b.createdAt.localeCompare(a.createdAt)
      : b.helpful - a.helpful || a.createdAt.localeCompare(b.createdAt);
  const out: Placed<T>[] = [];
  const seen = new Set<string>();
  const walk = (parent: string | null, depth: number): number => {
    let total = 0;
    for (const r of [...(children.get(parent) ?? [])].sort(order)) {
      if (seen.has(r.replyId)) continue;
      seen.add(r.replyId);
      const at = out.length;
      out.push({ reply: r, depth: Math.min(depth, MAX_DEPTH), answers: 0 });
      const under = walk(r.replyId, depth + 1);
      out[at]!.answers = under;
      total += 1 + under;
    }
    return total;
  };
  walk(null, 0);
  return out;
}

/**
 * Which taken-down replies still draw, as the "Taken down by Setnayan" marker: only one that has a shown answer
 * somewhere under it, so the thread stays readable. One with no shown answers simply is not there.
 */
export function takenDownToKeep(
  replies: readonly { replyId: string; parentReplyId: string | null; removed: boolean }[],
): Set<string> {
  const parentOf = new Map(replies.map((r) => [r.replyId, r.parentReplyId]));
  const removed = new Set(replies.filter((r) => r.removed).map((r) => r.replyId));
  const keep = new Set<string>();
  for (const r of replies) {
    if (r.removed) continue;
    let p = r.parentReplyId;
    const guard = new Set<string>();
    while (p && !guard.has(p)) {
      guard.add(p);
      if (removed.has(p)) keep.add(p);
      p = parentOf.get(p) ?? null;
    }
  }
  return keep;
}
