'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { requireAdminAction } from '@/lib/admin/require-admin';
import { parseTakedownReason } from '@/lib/article-moderation';
import { putBack, takeDown, type ReviewTarget } from '@/lib/article-take-down.server';
import { DID_NOT_SAVE, REPORT_ACTION, REPORT_DONE, isDeskIntent, type DeskAnswer } from '@/lib/articles-desk-acts';
import { saveOwnArticle } from '@/lib/articles-own.server';
import { parsePostLimit } from '@/lib/articles-post-limit';
import { GLOBAL_SETTINGS_TAGS } from '@/lib/global-settings-tags';
import { resolveReport } from '@/app/admin/user-reports/actions';

/**
 * 📰 EVERY PRESS ON THE ARTICLES DESK (owner 8 Dec 2026). One action with an intent, not one per button (the
 * server-action ceiling, `scripts/lint-server-action-budget.mjs`). Whoever may open User reports may press here (pick
 * 7): the same gate, asked first, before anything is read.
 *
 *   show · leave_up · escalate   run User reports' own `resolveReport` on the same row;
 *   save_article                 write or edit one of Setnayan's own, never a person's post (`lib/articles-own.server.ts`);
 *   save_limit                   the post limit (Rules), both columns together;
 *   take_down · put_back         any article or comment, reported or not (`lib/article-take-down.server.ts`).
 *
 * It answers in words and never throws a refusal at the page, so the card stays open with what happened.
 */
export async function deskAct(formData: FormData): Promise<DeskAnswer> {
  const { userId } = await requireAdminAction();
  const intent = formData.get('intent');
  if (!isDeskIntent(intent)) return { ok: false, message: DID_NOT_SAVE };
  const admin = createAdminClient();

  if (intent === 'save_article') {
    const said = (k: string) => String(formData.get(k) ?? '');
    const publicId = said('id');
    const answer = await saveOwnArticle(
      admin,
      publicId ? { publicId, seen: said('seen') } : { newId: said('new_id') },
      { title: said('title'), words: said('words'), space: said('space'), tags: said('tags'), day: said('day'), time: said('time') },
      userId,
    );
    if (answer.ok) revalidatePath('/admin/articles');
    return answer;
  }

  if (intent === 'save_limit') {
    const limit = parsePostLimit(formData.get('posts'), formData.get('minutes'));
    if (!limit) return { ok: false, message: 'The post limit is a whole number, 1 to 10,000. Nothing changed.' };
    const next = { articles_posts_per_window: limit.posts, articles_limit_window_minutes: limit.minutes };
    const { data: before } = await admin.from('platform_settings').select('articles_posts_per_window, articles_limit_window_minutes').eq('id', 1).maybeSingle();
    const { data: saved, error } = await admin.from('platform_settings').update({ ...next, updated_at: new Date().toISOString() }).eq('id', 1).select('id');
    if (error || !saved?.length) {
      if (error) logQueryError('articles desk (post limit)', error);
      return { ok: false, message: 'That did not save. The post limit is as it was.' };
    }
    revalidateTag(GLOBAL_SETTINGS_TAGS.platformSettings);
    revalidatePath('/admin/articles');
    const { error: logError } = await admin
      .from('admin_audit_log')
      .insert({ action: 'articles_post_limit_set', target_table: 'platform_settings', target_id: '1', actor_user_id: userId, before_json: before ?? null, after_json: next });
    if (logError) logQueryError('articles desk (post limit log)', logError);
    const word = limit.posts === null ? 'Posting is paused' : 'Post limit saved';
    return { ok: true, message: logError ? `${word}. The Admin log did not save.` : word };
  }

  if (intent === 'take_down' || intent === 'put_back') {
    const kind = formData.get('kind');
    const id = String(formData.get('id') ?? '');
    if ((kind !== 'article' && kind !== 'comment') || !id) return { ok: false, message: DID_NOT_SAVE };
    const target: ReviewTarget = kind === 'article' ? { kind, publicId: id } : { kind, replyId: id };
    const reason = parseTakedownReason(formData.get('reason'));
    if (intent === 'take_down' && !reason) return { ok: false, message: 'Pick a reason. The writer is told it.' };
    const done = intent === 'take_down' ? await takeDown(admin, target, reason!, userId) : await putBack(admin, target, userId);
    if (!done.ok) {
      console.error('[articles desk] did not save:', done.message);
      return { ok: false, message: `That did not save. The ${kind === 'article' ? 'article' : 'comment'} is as it was.` };
    }
    revalidatePath('/admin/articles');
    revalidatePath('/admin/user-reports');
    const word = intent === 'take_down' ? (done.changed ? 'Taken down' : 'It was already down') : done.changed ? 'Showing again' : 'It was already up';
    return { ok: true, message: done.kept ? word : `${word}. The Admin log or its report did not save.` };
  }

  const reportId = String(formData.get('report_id') ?? '');
  const { data: report, error } = await admin.from('user_reports').select('status, target_type').eq('report_id', reportId).maybeSingle();
  if (error) logQueryError('articles desk (report)', error);
  if (error || !report || (report.target_type !== 'chapter' && report.target_type !== 'chapter_reply')) return { ok: false, message: DID_NOT_SAVE };
  if (report.status !== 'open') {
    revalidatePath('/admin/articles');
    return { ok: true, message: 'Someone already settled this one' };
  }
  const fd = new FormData();
  fd.set('report_id', reportId);
  fd.set('action', REPORT_ACTION[intent]);
  try {
    await resolveReport(fd);
  } catch (e) {
    console.error('[articles desk] report did not save:', e);
    return { ok: false, message: DID_NOT_SAVE };
  }
  return { ok: true, message: REPORT_DONE[intent] };
}
