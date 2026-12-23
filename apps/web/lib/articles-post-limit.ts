/**
 * ⏳ THE POST LIMIT AS THE ARTICLES DESK SETS IT (owner 8 Dec 2026; the number, 3 a day, is the owner's of 23 Dec 2026).
 * Two columns of `platform_settings`; either one empty pauses every post (the database refuses, fail closed). Pure.
 */
import { formatCount } from './format-number';
import { windowWords } from './article-posting-limit';

export const POST_WINDOWS: readonly { minutes: number; label: string }[] = [
  { minutes: 60, label: '1 hour' },
  { minutes: 1440, label: '1 day' },
  { minutes: 10080, label: '1 week' },
];
/** The column's own ceiling (its CHECK, migration 20271379713767). */
const MAX_MINUTES = 10080;
const MAX_POSTS = 10000;

export const windowName = (minutes: number): string => POST_WINDOWS.find((w) => w.minutes === minutes)?.label ?? windowWords(minutes);

/** "3 posts a day" · "1 post every 90 minutes"; null = not set. */
export function postLimitWords(posts: number | null, minutes: number | null): string | null {
  if (!posts || !minutes) return null;
  const n = `${formatCount(posts)} ${posts === 1 ? 'post' : 'posts'}`;
  const one = { 60: 'an hour', 1440: 'a day', 10080: 'a week' }[minutes];
  return one ? `${n} ${one}` : `${n} every ${windowWords(minutes)}`;
}

/** What is wrong with the typed number, or null. Empty is an answer: it pauses posting. */
export function postLimitProblem(typed: string): string | null {
  const t = typed.trim();
  if (t === '') return null;
  return /^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= MAX_POSTS ? null : 'A whole number, 1 to 10,000';
}

/** The posted form as the two columns, or null when it cannot be read. An empty number empties both. */
export function parsePostLimit(posts: unknown, minutes: unknown): { posts: number | null; minutes: number | null } | null {
  if (typeof posts !== 'string' || postLimitProblem(posts)) return null;
  if (posts.trim() === '') return { posts: null, minutes: null };
  const m = Number(minutes);
  return typeof minutes === 'string' && Number.isInteger(m) && m >= 1 && m <= MAX_MINUTES ? { posts: Number(posts), minutes: m } : null;
}
