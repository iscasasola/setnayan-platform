import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendNoticeEmail } from '@/lib/notification-emit';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * 💬 ARTICLES · "REPLIES TO YOU" (Stage 4; drawing 5 Dec 2026, screen 14: "Email me too · One email per post a day at
 * most. No SMS.").
 *
 * The bell row is written by the database when a reply shows (`article_reply_tells`, migration 20271382571649) — the
 * reply itself is written through the replier's own session, which cannot write someone else's notification. For a
 * person whose "Email me too" is on, that trigger asks `/api/notify` once per post in 24 hours; this sends it, through
 * the one email path every notice uses (`sendNoticeEmail`: the branded template, the reason line, the delivery log).
 */

/** Sends the email for one `article_reply` bell row — only while its person still has "Email me too" on. */
export async function emailArticleReply(notificationId: string): Promise<'sent' | 'skipped'> {
  const admin = createAdminClient();
  const { data: row, error } = await admin
    .from('notifications')
    .select('user_id, type, title, body, related_url')
    .eq('notification_id', notificationId)
    .eq('type', 'article_reply')
    .maybeSingle();
  if (error || !row) {
    if (error) logQueryError('emailArticleReply.notice', error);
    return 'skipped';
  }
  const { data: optin, error: optinError } = await admin
    .from('article_reply_email_optins')
    .select('user_id')
    .eq('user_id', row.user_id)
    .maybeSingle();
  if (optinError) {
    logQueryError('emailArticleReply.optin', optinError);
    return 'skipped';
  }
  // Switched off between the reply and this call: the bell row stays, the email does not go.
  if (!optin) return 'skipped';
  await sendNoticeEmail({
    userId: row.user_id,
    type: 'article_reply',
    title: row.title,
    body: row.body,
    relatedUrl: row.related_url,
    eventId: null,
    email: { ctaLabel: 'Read the reply' },
  });
  return 'sent';
}
