import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { aiConfigured } from '@/lib/admin-map/ask-the-admin';
import { onlyPublicArticles } from '@/lib/public-articles';
import {
  checkShortVersion,
  shortVersionClaimBounds,
  shortVersionDue,
  shortVersionPrompt,
  SHORT_VERSION_MIN_REPLIES,
  type ShortVersionTry,
} from '@/lib/article-short-version';

/** The model that writes "The short version": short reading, small and quick. */
export const SHORT_VERSION_MODEL = 'claude-haiku-5-5';

/**
 * ✨ MAKE "THE SHORT VERSION" of one thread (Articles Stage 5b). Called after the article page has answered
 * (`after()`), only when `articleBySlug` says it is due. It reads the thread's SHOWN replies only (never a held or
 * taken-down one, never a name), asks the model, checks every line (`checkShortVersion`: real replies, no price, no
 * link) and stores it. Without a key, or on any failure, no lines are stored and the thread simply has no short
 * version — never a made-up one.
 *
 * 💸 Every try is CLAIMED before the model is asked (`claimTry`): one conditional write records the try, and only the
 * reader whose write lands calls the model. So a failed answer is not asked again on the next page view (the thread
 * must grow and rest first, `shortVersionDue`), and readers arriving together start one call, not one each.
 */
export async function makeShortVersion(chapterId: string): Promise<'made' | 'skipped'> {
  if (!aiConfigured()) return 'skipped';
  const admin = createAdminClient();
  const [post, replies, stored] = await Promise.all([
    onlyPublicArticles(admin.from('creator_chapters').select('title, is_journal, held_at')).eq('chapter_id', chapterId).maybeSingle(),
    admin
      .from('creator_chapter_replies')
      .select('reply_id, body')
      .eq('chapter_id', chapterId)
      .is('removed_at', null)
      .is('held_at', null)
      .order('created_at', { ascending: true })
      .limit(60),
    admin.from('article_short_versions').select('tried_at, tried_reply_count').eq('chapter_id', chapterId).maybeSingle(),
  ]);
  if (post.error || replies.error || stored.error) {
    logQueryError('makeShortVersion.read', post.error ?? replies.error ?? stored.error);
    return 'skipped';
  }
  if (!post.data || post.data.is_journal || post.data.held_at) return 'skipped';
  const rows = (replies.data ?? []) as { reply_id: string; body: string }[];
  if (rows.length < SHORT_VERSION_MIN_REPLIES) return 'skipped';
  const now = new Date();
  const lastTry = (stored.data as ShortVersionTry | null) ?? null;
  if (!shortVersionDue(lastTry, rows.length, now)) return 'skipped';
  // Two readers arriving together: only the one whose claim lands asks the model.
  if (!(await claimTry(chapterId, lastTry === null, rows.length, now))) return 'skipped';

  const prompt = shortVersionPrompt(String(post.data.title), rows.map((r) => r.body));
  let text = '';
  try {
    const message = await new Anthropic().messages.create(
      { model: SHORT_VERSION_MODEL, max_tokens: 500, system: prompt.system, messages: [{ role: 'user', content: prompt.user }] },
      { timeout: 20_000, maxRetries: 1 },
    );
    text = message.content.map((b) => (b.type === 'text' ? b.text : '')).join('\n');
  } catch {
    return 'skipped';
  }
  let raw: unknown = null;
  try {
    raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch {
    return 'skipped';
  }
  const lines = checkShortVersion(raw, rows.map((r) => r.reply_id));
  if (!lines) return 'skipped';
  const { error } = await admin
    .from('article_short_versions')
    .update({ lines, reply_count: rows.length, made_at: new Date().toISOString() })
    .eq('chapter_id', chapterId);
  if (error) {
    logQueryError('makeShortVersion.store', error);
    return 'skipped';
  }
  return 'made';
}

/**
 * Record a try before the model is asked, with ONE conditional write, and say whether this caller won it. The first try
 * on a thread inserts the row (a second reader's insert does nothing); a later one moves `tried_*` only while the last
 * try is still due to be replaced (`shortVersionClaimBounds`, the same rule as `shortVersionDue`). A refused write
 * claims nothing, so no model call follows.
 */
async function claimTry(chapterId: string, first: boolean, shown: number, now: Date): Promise<boolean> {
  const admin = createAdminClient();
  const tried = { tried_at: now.toISOString(), tried_reply_count: shown };
  if (first) {
    const { data, error } = await admin
      .from('article_short_versions')
      .upsert({ chapter_id: chapterId, lines: null, reply_count: null, made_at: null, ...tried }, { onConflict: 'chapter_id', ignoreDuplicates: true })
      .select('chapter_id');
    if (error) logQueryError('makeShortVersion.claim', error);
    return !error && (data ?? []).length === 1;
  }
  const { triedBefore, triedCountAtMost } = shortVersionClaimBounds(shown, now);
  const { data, error } = await admin
    .from('article_short_versions')
    .update(tried)
    .eq('chapter_id', chapterId)
    .lte('tried_at', triedBefore)
    .lte('tried_reply_count', triedCountAtMost)
    .select('chapter_id');
  if (error) logQueryError('makeShortVersion.claim', error);
  return !error && (data ?? []).length === 1;
}
