/**
 * ⏳ WHEN CAN I POST AGAIN? (Articles; supplier walk 4, 23 Dec 2026.)
 *
 * Owner, 23 Dec 2026: 3 posts per shop per day ("yes to all", DECISION_LOG "ARTICLES POSTING LIMIT"). The refusal still
 * said "You're posting quickly. Wait a moment, then send again", written when the window was minutes: under a day's
 * window that is wrong, and it sent a shop back to press Post all afternoon. These say the real limit and the real time.
 *
 * The DATABASE decides (`article_rate_limit_check`, migration 20271384112618): the account's public posts by
 * `published_at`, inside a rolling window. This repeats its count only to say when a place opens; it never lets a post in.
 * Both numbers come from Admin › Catalogue › Articles › Rules, never from here. Pure; said on Manila's clock.
 */
import { manilaDay, manilaDayKey, manilaTime } from './manila-clock';

export type PostingWait = { posts: number; windowMinutes: number; opensAt: Date };

/** The wait an account is in, or null while it may post. `postedAt` — when its public posts went out, any order. */
export function postingWait(postedAt: readonly (string | null)[], posts: number | null, windowMinutes: number | null, now: Date = new Date()): PostingWait | null {
  if (!posts || !windowMinutes) return null;
  const windowMs = windowMinutes * 60_000;
  const inside = postedAt
    .map((p) => (p ? Date.parse(p) : NaN))
    .filter((t) => Number.isFinite(t) && t > now.getTime() - windowMs)
    .sort((a, b) => b - a);
  if (inside.length < posts) return null;
  // A place opens when the Nth newest post leaves the window; said at the next whole minute, so it is never too early.
  return { posts, windowMinutes, opensAt: new Date(Math.floor((inside[posts - 1]! + windowMs) / 60_000 + 1) * 60_000) };
}

/** "24 hours" · "hour" · "2 days" · "45 minutes" — the window as people say it, after "in the last". */
export function windowWords(minutes: number): string {
  const said = (n: number, one: string) => (n === 1 ? one : `${n} ${one}s`);
  if (minutes % 1440 === 0 && minutes > 1440) return said(minutes / 1440, 'day');
  if (minutes % 60 === 0) return said(minutes / 60, 'hour');
  return said(minutes, 'minute');
}

/** "today at 3:40 PM" · "tomorrow at 9:05 AM" · "on Dec 26, 2026 at 9:05 AM", on Manila's clock. */
export function opensWords(opensAt: Date, now: Date = new Date()): string {
  const day = manilaDayKey(opensAt);
  if (day === manilaDayKey(now)) return `today at ${manilaTime(opensAt)}`;
  if (day === manilaDayKey(new Date(now.getTime() + 86_400_000))) return `tomorrow at ${manilaTime(opensAt)}`;
  return `on ${manilaDay(opensAt)} at ${manilaTime(opensAt)}`;
}

/** What the Write sheet says: how many went out, and when the next one can. */
export function postingWaitWords(w: PostingWait, now: Date = new Date()): { lead: string; rest: string } {
  const times = w.posts === 1 ? 'once' : `${w.posts} times`;
  return {
    lead: `You’ve posted ${times} in the last ${windowWords(w.windowMinutes)}.`,
    rest: `You can post again ${opensWords(w.opensAt, now)}. Replies stay open.`,
  };
}
