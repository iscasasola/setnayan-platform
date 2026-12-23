import 'server-only';
import { revalidatePath } from 'next/cache';
import type { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { clearHomeShelf } from '@/lib/home-shelf-clear';
import { tellTheWriter } from '@/lib/tell-the-writer.server';
import type { TakedownReason } from '@/lib/article-moderation';

/**
 * 📰 TAKE AN ARTICLE OR A COMMENT DOWN, AND PUT IT BACK (owner 8 Dec 2026, the Articles desk, "Approve all picks": 1 any
 * article or comment, always with a reason; 2 it can be put back; 3 the writer is told on the bell).
 *
 * THE ONE PLACE this is written. Two doors call it: User reports (`resolveReport`, action "hide") and the Articles desk.
 * The caller has already checked who is asking.
 *
 *   · Only a row that is up comes down (`removed_at is null`), so its writer is told once however many reports name it,
 *     and a second press changes nothing.
 *   · Every open report on the same post or comment is settled with it: it is down, so nothing is left to decide.
 *   · The reason and who did it are kept in the Admin log (`admin_audit_log`), where the desk reads them back.
 *   · Putting back clears a hold too: a person has just read it, and a held row with no open report would wait forever.
 *
 * Every write is checked: a refused one is `{ ok: false }` and nothing after it runs.
 */
type Admin = ReturnType<typeof createAdminClient>;
export type ReviewTarget = { kind: 'article'; publicId: string } | { kind: 'comment'; replyId: string };
export type ReviewDone =
  /** `changed` false: it was already down (or already up). `kept` false: done, but a report or the log did not save. */
  { ok: true; changed: boolean; kept: boolean } | { ok: false; message: string };

export const REVIEW_LOG = {
  article: { down: 'article_taken_down', back: 'article_put_back', table: 'creator_chapters' },
  comment: { down: 'comment_taken_down', back: 'comment_put_back', table: 'creator_chapter_replies' },
} as const;

const idOf = (t: ReviewTarget) => (t.kind === 'article' ? t.publicId : t.replyId);

type ChangedRow = {
  user_id: string | null;
  title?: string | null;
  slug?: string | null;
  is_journal?: boolean | null;
  creator_chapters?: { title: string | null; slug: string | null } | { title: string | null; slug: string | null }[] | null;
};

/** Who wrote it, and the article to name: its own, or the one the comment sits under. */
function writerOf(target: ReviewTarget, row: ChangedRow) {
  if (target.kind === 'article') return { userId: row.user_id, title: row.title ?? null, slug: row.slug ?? null, isJournal: Boolean(row.is_journal) };
  const on = Array.isArray(row.creator_chapters) ? row.creator_chapters[0] : row.creator_chapters;
  return { userId: row.user_id, title: on?.title ?? null, slug: on?.slug ?? null };
}

/** The feed, the sitemap and the AI-answers file are refreshed now, not at their hourly revalidate. */
export function refreshArticles(slug: string | null): void {
  clearHomeShelf('stories');
  revalidatePath('/articles');
  if (slug) revalidatePath(`/articles/${slug}`);
  revalidatePath('/sitemap-articles.xml');
  revalidatePath('/llms.txt');
}

async function keepInTheLog(admin: Admin, target: ReviewTarget, did: 'down' | 'back', actorId: string, reason: TakedownReason | null): Promise<boolean> {
  const log = REVIEW_LOG[target.kind];
  const { error } = await admin.from('admin_audit_log').insert({
    action: log[did],
    target_table: log.table,
    target_id: idOf(target),
    actor_user_id: actorId,
    reason,
  });
  if (error) logQueryError(`article review (${log[did]} log)`, error);
  return !error;
}

export async function takeDown(admin: Admin, target: ReviewTarget, reason: TakedownReason, actorId: string): Promise<ReviewDone> {
  const now = new Date().toISOString();
  // An article also leaves the home page's Storytellers shelf (its two showcase columns).
  const { data, error } =
    target.kind === 'article'
      ? await admin
          .from('creator_chapters')
          .update({ showcase_featured_at: null, showcase_feature_rank: null, removed_at: now, updated_at: now })
          .eq('public_id', target.publicId)
          .is('removed_at', null)
          .select('user_id, title, slug, is_journal')
      : await admin
          .from('creator_chapter_replies')
          .update({ removed_at: now })
          .eq('reply_id', target.replyId)
          .is('removed_at', null)
          .select('user_id, creator_chapters ( title, slug )');
  if (error) return { ok: false, message: error.message };
  const rows = (data ?? []) as unknown as ChangedRow[];

  const { error: reportError } = await admin
    .from('user_reports')
    .update({
      status: 'actioned',
      action_taken: target.kind === 'article' ? 'Taken down by a Setnayan moderator.' : 'Comment taken down by a Setnayan moderator.',
      reviewed_by: actorId,
      reviewed_at: now,
    })
    .eq('target_type', target.kind === 'article' ? 'chapter' : 'chapter_reply')
    .eq('target_id', idOf(target))
    .eq('status', 'open');
  if (reportError) logQueryError('article review (settle reports)', reportError);

  let logged = true;
  for (const row of rows) {
    const writer = writerOf(target, row);
    logged = await keepInTheLog(admin, target, 'down', actorId, reason);
    await tellTheWriter({ did: 'taken_down', kind: target.kind, reason }, writer);
    refreshArticles(writer.slug);
  }
  return { ok: true, changed: rows.length > 0, kept: logged && !reportError };
}

export async function putBack(admin: Admin, target: ReviewTarget, actorId: string): Promise<ReviewDone> {
  const { data, error } =
    target.kind === 'article'
      ? await admin
          .from('creator_chapters')
          .update({ removed_at: null, held_at: null, updated_at: new Date().toISOString() })
          .eq('public_id', target.publicId)
          .not('removed_at', 'is', null)
          .select('user_id, title, slug, is_journal')
      : await admin
          .from('creator_chapter_replies')
          .update({ removed_at: null, held_at: null })
          .eq('reply_id', target.replyId)
          .not('removed_at', 'is', null)
          .select('user_id, creator_chapters ( title, slug )');
  if (error) return { ok: false, message: error.message };
  const rows = (data ?? []) as unknown as ChangedRow[];
  let logged = true;
  for (const row of rows) {
    const writer = writerOf(target, row);
    logged = await keepInTheLog(admin, target, 'back', actorId, null);
    await tellTheWriter({ did: 'put_back', kind: target.kind }, writer);
    refreshArticles(writer.slug);
  }
  return { ok: true, changed: rows.length > 0, kept: logged };
}
