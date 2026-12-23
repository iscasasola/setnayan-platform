import 'server-only';

/**
 * ✍ WRITING AND EDITING SETNAYAN'S OWN ARTICLES (Articles desk, owner 8 Dec 2026, picks 4 and 5). Called only by the
 * desk's one action, after its gate.
 *
 *   · 🔒 PEOPLE'S POSTS ARE NEVER EDITED. `is_journal = true` is asked in the write itself, not only in the read before
 *     it, so an id of somebody's post changes nothing.
 *   · A new one belongs to Setnayan's internal account, the same owner the Journal import gave every article.
 *   · Its id is made by the open form, so a second press of the same form can never post it twice.
 *   · An edit is kept only on the version that was opened: two people can't quietly overwrite each other.
 *   · What it said before is kept in the Admin log.
 */
import type { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readOwnArticle, type OwnArticleForm } from './articles-own';
import { refreshArticles } from './article-take-down.server';
import type { DeskAnswer } from './articles-desk-acts';
import { manilaStamp } from './manila-clock';

type Admin = ReturnType<typeof createAdminClient>;
const NOT_SAVED = 'That did not save. Your words are still here.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEPT = 'title, body, tags, space_key, published_at';

export async function saveOwnArticle(
  admin: Admin,
  /** `publicId` and `seen` (its `updated_at` when it was opened) for an edit; `newId` for a new one. */
  target: { publicId: string; seen: string } | { newId: string },
  form: OwnArticleForm,
  actorId: string,
): Promise<DeskAnswer> {
  const now = new Date();
  const fail = (what: string, error: Parameters<typeof logQueryError>[1] | null): DeskAnswer => {
    if (error) logQueryError(`articles desk (${what})`, error);
    return { ok: false, message: NOT_SAVED };
  };
  const { data: spaces, error: spacesError } = await admin.from('article_spaces').select('space_key');
  if (spacesError) return fail('spaces', spacesError);
  const keys = (spaces ?? []).map((s) => s.space_key as string);

  const log = async (action: 'article_written' | 'article_edited', publicId: string, before: unknown, after: unknown): Promise<string> => {
    const { error } = await admin
      .from('admin_audit_log')
      .insert({ action, target_table: 'creator_chapters', target_id: publicId, actor_user_id: actorId, before_json: before, after_json: after });
    if (error) logQueryError(`articles desk (${action} log)`, error);
    return error ? '. The Admin log did not save.' : '';
  };

  if ('newId' in target) {
    if (!UUID.test(target.newId)) return fail('new id', null);
    const read = readOwnArticle(form, keys, true, now);
    if (!read.ok) return read;
    const v = read.value;
    const { data: owner, error: ownerError } = await admin.from('users').select('user_id').eq('is_internal', true).order('created_at', { ascending: true }).limit(1).maybeSingle();
    if (ownerError || !owner) return fail('owner', ownerError);
    const row = { title: v.title, body: v.body, tags: v.tags, space_key: v.spaceKey, published_at: v.showAt ?? now.toISOString() };
    const { data, error } = await admin
      .from('creator_chapters')
      .insert({
        chapter_id: target.newId,
        user_id: owner.user_id,
        kind: 'wedding',
        is_journal: true,
        status: 'published',
        title: row.title,
        body: row.body,
        tags: row.tags,
        space_key: row.space_key,
        published_at: row.published_at,
      })
      .select('public_id, slug')
      .single();
    // The same form pressed twice: the first press already posted it.
    if (error?.code === '23505' && /chapter_id/.test(`${error.message} ${error.details ?? ''}`)) return { ok: true, message: 'It was already saved' };
    if (error || !data) return fail('write', error);
    refreshArticles(data.slug as string);
    const unlogged = await log('article_written', data.public_id as string, null, row);
    return { ok: true, message: `${v.showAt ? `Saved. It shows ${manilaStamp(v.showAt)}` : 'Shown on Articles'}${unlogged}` };
  }

  const { data: before, error: beforeError } = await admin
    .from('creator_chapters')
    .select(`${KEPT}, slug, updated_at, removed_at`)
    .eq('public_id', target.publicId)
    .eq('is_journal', true)
    .maybeSingle();
  if (beforeError || !before) return fail('edit (read)', beforeError);
  if (before.removed_at) return { ok: false, message: 'It is taken down. Put it back first, then edit it.' };
  const out = before.published_at !== null && Date.parse(before.published_at as string) <= now.getTime();
  const read = readOwnArticle(form, keys, !out, now);
  if (!read.ok) return read;
  const v = read.value;
  const after = { title: v.title, body: v.body, tags: v.tags, space_key: v.spaceKey, published_at: out ? before.published_at : (v.showAt ?? now.toISOString()) };
  const { data: saved, error } = await admin
    .from('creator_chapters')
    .update({
      title: after.title,
      body: after.body,
      tags: after.tags,
      space_key: after.space_key,
      published_at: after.published_at,
      updated_at: now.toISOString(),
      edited_at: out ? now.toISOString() : null, // an article already public says "Updated"
    })
    .eq('public_id', target.publicId)
    .eq('is_journal', true)
    .eq('updated_at', target.seen)
    .is('removed_at', null)
    .select('public_id');
  if (error) return fail('edit', error);
  if (!saved?.length) return { ok: false, message: 'Someone else changed this article while you had it open. Nothing was saved. Copy your words, then open it again.' };
  refreshArticles(before.slug as string | null);
  const { title, body, tags, space_key, published_at } = before;
  const unlogged = await log('article_edited', target.publicId, { title, body, tags, space_key, published_at }, after);
  return { ok: true, message: `Saved${unlogged}` };
}
