'use server';

import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { requireAdminAction } from '@/lib/admin/require-admin';
import { parseTakedownReason } from '@/lib/article-moderation';
import { putBack, takeDown, type ReviewTarget } from '@/lib/article-take-down.server';
import { DID_NOT_SAVE, REPORT_ACTION, REPORT_DONE, isDeskIntent, type DeskAnswer } from '@/lib/articles-desk-acts';
import { resolveReport } from '@/app/admin/user-reports/actions';

/**
 * 📰 EVERY PRESS ON THE ARTICLES DESK (owner 8 Dec 2026). One action with an intent, not one per button (the
 * server-action ceiling, `scripts/lint-server-action-budget.mjs`). Whoever may open User reports may press here (pick
 * 7): the same gate, asked first, before anything is read.
 *
 *   show · leave_up · escalate   run User reports' own `resolveReport` on the same row;
 *   take_down · put_back         any article or comment, reported or not (`lib/article-take-down.server.ts`).
 *
 * It answers in words and never throws a refusal at the page, so the card stays open with what happened.
 */
export async function deskAct(formData: FormData): Promise<DeskAnswer> {
  const { userId } = await requireAdminAction();
  const intent = formData.get('intent');
  if (!isDeskIntent(intent)) return { ok: false, message: DID_NOT_SAVE };
  const admin = createAdminClient();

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
