import 'server-only';
import { emitNotification } from '@/lib/notification-emit';
import { MY_ARTICLES_HREF, articleHref } from '@/lib/journal-move';
import { writerNotice, type WriterNoticeWhat } from '@/lib/article-moderation';

/**
 * 📰 TELL THE WRITER, ONCE. `user_id` is the account that wrote it, whether it went out under a person's name, as
 * Anonymous, or as their shop, so a shop's writer and a couple are told the same way.
 *
 * ONCE is the caller's: it calls this only for the row its own write just changed (`removed_at` from empty, `held_at` from
 * set). A second report on the same post, or a second press, changes no row and tells nobody again.
 *
 * Setnayan's own articles (`is_journal`) have no outside writer. Fail-soft: the post is already down or already showing,
 * and a notice that did not send must never read as a failed review.
 */
export async function tellTheWriter(
  what: WriterNoticeWhat,
  to: { userId: string | null; title: string | null; slug: string | null; isJournal?: boolean },
): Promise<void> {
  if (!to.userId || to.isJournal) return;
  try {
    const words = writerNotice(what, to.title);
    // A post that came down has no page of its own; everything else opens the article.
    const gone = what.did === 'taken_down' && what.kind === 'article';
    await emitNotification({
      userId: to.userId,
      type: 'article_moderated',
      title: words.title,
      body: words.body,
      relatedUrl: !gone && to.slug ? articleHref(to.slug) : MY_ARTICLES_HREF,
    });
  } catch (e) {
    console.error('[article review] writer notice threw:', e);
  }
}
