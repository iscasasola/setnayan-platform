/**
 * ✍ WHAT THE TEAM MAY SAVE ON SETNAYAN'S OWN ARTICLES (Articles desk, owner 8 Dec 2026, picks 4 and 5). Pure; the write
 * itself is `lib/articles-own.server.ts`.
 *
 *   · The words are plain writing, as everywhere on Articles: a blank line starts a new paragraph, a line starting with
 *     "• " stays its own line, and a setnayan.com link becomes a card where we can place it. Nothing else is markup.
 *   · "Shows on" is Manila time. Empty = as soon as it is saved. A time already past is refused, never quietly shown now.
 *   · Once an article is public its date is fixed: a save then only says "Updated".
 */
import { normalizeTags } from './article-links';
import { CHAPTER_BODY_MAX, normalizeChapterBody } from './creator-chapters';
import { datetimeLocalToIso } from './schedule';
import { MANILA_TZ } from './manila-clock';

export const OWN_TITLE_MAX = 160;
/** The time a picked day starts with: a morning, so an article is out before people look. */
export const OWN_TIME = '08:00';
export type OwnArticleForm = { title: string; words: string; space: string; tags: string; day: string; time: string };
export type OwnArticleValue = { title: string; body: string; spaceKey: string; tags: string[]; showAt: string | null };

/** `dated`: this save may still set the date (a new article, or one still to come). */
export function readOwnArticle(
  form: OwnArticleForm,
  spaces: readonly string[],
  dated: boolean,
  now: Date,
): { ok: true; value: OwnArticleValue } | { ok: false; message: string } {
  const no = (message: string) => ({ ok: false as const, message });
  const title = form.title.replace(/\s+/g, ' ').trim();
  if (!title) return no('Give it a title.');
  if (title.length > OWN_TITLE_MAX) return no(`The title is too long. ${OWN_TITLE_MAX} letters at most.`);
  const raw = form.words.trim();
  if (raw.length > CHAPTER_BODY_MAX) return no('The words are too long to save.');
  const body = normalizeChapterBody(raw);
  if (!body) return no('Write the words.');
  if (!spaces.includes(form.space)) return no('Choose a space.');
  let showAt: string | null = null;
  if (dated && form.day) {
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(form.day) ? datetimeLocalToIso(`${form.day}T${form.time || OWN_TIME}`, MANILA_TZ) : null;
    if (!iso) return no('That date can’t be read. Pick it again.');
    if (Date.parse(iso) <= now.getTime()) return no('That time has passed. Pick a later one, or clear the date to show it now.');
    showAt = iso;
  }
  return { ok: true, value: { title, body, spaceKey: form.space, tags: normalizeTags(form.tags), showAt } };
}
