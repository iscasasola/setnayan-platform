import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import { BackButton } from '@/app/_components/back-button';
import { segmentParagraph } from '@/lib/article-links';
import type { Article, ArticleRead, WriterState } from '@/lib/articles.server';
import { splitChapterParagraphs, PUBLIC_POSTS_ARE_FINDABLE } from '@/lib/creator-chapters';
import { articleHref } from '@/lib/journal-move';
import { ReportPageButton } from '@/app/_components/report-page-button';
import { articleWhen, ArticleParagraph, BylineName, EventLineView, LinkCardView, ProofMark, TagChips } from '../_components/article-bits';
import { SaveToEvent } from '../_components/save-to-event';
import { ShortVersion } from '../_components/short-version';
import { ReplyBox } from '../_components/reply-box';
import { HeldNote } from '../_components/held-note';
import { HelpfulButton } from '../_components/helpful-button';
import { ShareButton } from '../_components/share-button';
import { PollCard } from '../_components/poll-card';
import { OwnPost } from '../_components/own-post';
import { LinkPickMenu } from '@/app/_components/link-pick-menu';
import { THREAD_SORTS, type ThreadSort } from '@/lib/article-thread';
import { formatCount } from '@/lib/format-number';
import { COMMENT_WAITS } from '@/lib/article-refusals';
import { ReplyThread } from './reply-thread';
import { feedHref } from '../_components/feed-view';

/** The thread's address for a sort: Best is the plain address. */
function threadHref(slug: string, sort: ThreadSort): string {
  return `${articleHref(slug)}${sort === 'best' ? '' : `?sort=${sort}`}#replies`;
}

/** One article, drawn from a read (drawing v15 "An article"). `null` is handled by the page (a real 404). */
export function ArticleView({ res, writer }: { res: ArticleRead<Article>; writer: WriterState }) {
  if (!res.ok) {
    return (
      <main className="mx-auto w-full max-w-2xl px-4 pb-24 pt-4 sm:px-6">
        <p role="alert" className="text-sm font-medium text-danger-700">
          We couldn’t load this article just now. Please try again in a moment.
        </p>
      </main>
    );
  }
  const a = res.data;

  const paragraphs = splitChapterParagraphs(a.body);
  const byPath = new Map(a.linkCards.map((c) => [c.path, c]));
  const cardsIn = (p: string) =>
    segmentParagraph(p).flatMap((seg) => {
      const card = seg.kind === 'setnayan' ? byPath.get(seg.path) : undefined;
      return card && seg.kind === 'setnayan' ? [{ text: seg.text, card }] : [];
    });
  const loginHref = `/login?next=${encodeURIComponent(articleHref(a.slug))}`;
  const myName = writer.signedIn ? writer.postingName : null;
  // What readers see: not the viewer's own held reply, not a "Taken down" marker. The same count as the feed's.
  const shownCount = a.replyCount;
  // Save to my event (Stage 5b): for a signed-in host. No event to save to → no button; a refused read → the sheet says so.
  const saveEvents = writer.signedIn && !writer.shopName && writer.events !== undefined && writer.events?.length !== 0 ? writer.events : undefined;

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-24 pt-4 sm:px-6">
      <BackButton route="/articles/[slug]" params={{ slug: a.slug }} />

      {a.held ? (
        <div className="mt-2">
          <HeldNote table="creator_chapters" id={a.chapterId} postingName={myName} />
        </div>
      ) : null}
      <article className="sn-frame mt-2 p-4">
        <p className="flex flex-wrap items-center gap-1 text-sn-md text-ink/70">
          {a.space ? (
            <>
              <Link href={feedHref({ space: a.space.key })} className="font-semibold text-ink hover:underline">
                {a.space.name}
              </Link>
              <span aria-hidden>·</span>
            </>
          ) : null}
          <BylineName byline={a.byline} you={a.viewerIsAuthor && a.anonymous} />
          {a.proof ? <ProofMark text={a.proof} /> : null}
          <span aria-hidden>·</span>
          <span>{articleWhen(a.publishedAt, undefined, a.byline.kind === 'journal')}</span>
          {a.editedAt ? (
            <>
              <span aria-hidden>·</span>
              <span data-article-updated="">Updated {articleWhen(a.editedAt, undefined, true)}</span>
            </>
          ) : null}
        </p>
        <h1 className="mt-1 text-xl font-semibold leading-snug text-ink">{a.title}</h1>
        {a.eventLine ? (
          <div className="mt-1">
            <EventLineView line={a.eventLine} />
          </div>
        ) : null}
        <div className="mt-2">
          <TagChips tags={a.tags} />
        </div>

        <div className="mt-4 space-y-4">
          {paragraphs.map((p, i) => {
            // A setnayan.com link we can place becomes its card RIGHT WHERE IT SITS (drawing: the card replaces the
            // link in the flow); the paragraph keeps its other words. A link we cannot place stays a link.
            const here = cardsIn(p);
            const words = here.reduce((t, c) => t.replace(c.text, ''), p).trim();
            return (
              <div key={i} className="space-y-2">
                {words ? <ArticleParagraph text={words} /> : null}
                {here.map((c) => (
                  <LinkCardView key={c.card.path} card={c.card} />
                ))}
              </div>
            );
          })}
        </div>

        {/* The post's poll (Stage 5, screen 34). A refused read says so; it never draws as "no poll". */}
        {!a.poll.ok ? (
          <p role="alert" className="mt-4 text-sn-base text-danger">
            Couldn’t load the poll just now.
          </p>
        ) : a.poll.data ? (
          <PollCard chapterId={a.chapterId} poll={a.poll.data} signedIn={writer.signedIn} loginHref={loginHref} isWriter={a.viewerIsAuthor} />
        ) : null}

        {/* Helpful · replies · Share · Report (drawing screen 04). A held post is its writer's alone: nothing to vote,
            share or report yet. */}
        {a.held ? null : (
          <div className="-ml-3 mt-3 flex flex-wrap items-center gap-1 text-sn-md text-ink/75">
            <HelpfulButton
              target={{ chapterId: a.chapterId }}
              count={a.helpful}
              voted={a.votedByMe}
              signedIn={writer.signedIn}
              loginHref={loginHref}
              worded
            />
            <a
              href="#write-a-reply"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-medium hover:bg-ink/[0.06] hover:text-ink"
            >
              <MessageCircle aria-hidden className="h-5 w-5" strokeWidth={1.75} />
              {formatCount(shownCount)}
              <span className="sr-only"> replies</span>
            </a>
            <ShareButton path={articleHref(a.slug)} title={a.title} />
            {saveEvents !== undefined ? (
              <SaveToEvent events={saveEvents} href={articleHref(a.slug)} text={a.title} postTitle={a.title} worded />
            ) : null}
            {a.viewerIsAuthor ? null : (
              <ReportPageButton
                targetType="chapter"
                targetId={a.publicId}
                label="Report"
                triggerClassName="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sn-md font-medium text-ink/75 hover:bg-ink/[0.06] hover:text-ink"
              />
            )}
          </div>
        )}
        {a.viewerIsAuthor && !a.isJournal ? <OwnPost chapterId={a.chapterId} title={a.title} body={a.body} hasReplies={shownCount > 0} /> : null}
        <p className="mt-3 text-sn-sm text-ink/70">{PUBLIC_POSTS_ARE_FINDABLE}</p>
      </article>

      {/* A held post takes no replies until it shows (the database refuses them: `article_is_open`), so it has no
          Replies section: only its writer sees it, and only its held note asks anything of them. */}
      {a.held ? null : (
        <section id="replies" className="mt-6 scroll-mt-24" aria-labelledby="replies-heading">
          <div className="flex items-center gap-3">
            <h2 id="replies-heading" className="flex-1 text-base font-semibold text-ink">
              Replies {a.replies.ok ? <span className="font-medium text-ink/70">{formatCount(shownCount)}</span> : null}
            </h2>
            {a.replies.ok && a.replies.data.length > 1 ? (
              <LinkPickMenu
                label="Sort replies"
                value={a.replySort}
                options={THREAD_SORTS.map((o) => ({ key: o.key, label: o.label, href: threadHref(a.slug, o.key) }))}
                buttonText={`Sort · ${THREAD_SORTS.find((o) => o.key === a.replySort)?.label ?? 'Best'}`}
              />
            ) : null}
          </div>
          {!a.replies.ok ? (
            <p role="alert" className="mt-2 text-sm text-danger-700">
              We couldn’t load the replies just now.
            </p>
          ) : a.replies.data.length === 0 ? (
            <p className="mt-2 text-sn-base text-ink/70">No replies yet. Be the first to answer.</p>
          ) : (
            <>
              {a.shortVersion ? <ShortVersion lines={a.shortVersion.lines} publicId={a.publicId} /> : null}
              <p className="mt-1 text-sn-sm text-ink/70">Reply under any reply · tap the line beside a reply to fold its thread</p>
              <ReplyThread
                chapterId={a.chapterId}
                replies={a.replies.data}
                writer={{
                  signedIn: writer.signedIn,
                  shopName: writer.signedIn ? writer.shopName : null,
                  postingName: myName,
                }}
                loginHref={loginHref}
                answerable={a.viewerIsAuthor && !a.isJournal}
                save={saveEvents !== undefined ? { events: saveEvents, slug: a.slug, postTitle: a.title } : undefined}
              />
            </>
          )}

          {/* At the thumb (drawing screens 04–05): the reply box stays under the thumb while the thread scrolls. */}
          <div
            id="write-a-reply"
            className="sticky bottom-0 -mx-4 mt-4 scroll-mt-24 border-t border-ink/10 bg-page/90 px-4 pb-3 pt-2 backdrop-blur sm:-mx-6 sm:px-6"
          >
            {/* The owner's rule (6 Dec 2026): one comment, then wait until someone answers it. The database refuses a
                second one (`articles_wait_for_a_reply`); the page asks the same rule first, so nobody types for nothing. */}
            {a.viewerMayComment === false ? (
              <p className="py-2 text-sn-base text-ink/75" data-comment-waits>
                <span className="font-semibold text-ink">{COMMENT_WAITS.lead}</span> {COMMENT_WAITS.rest}
              </p>
            ) : (
              <ReplyBox
                chapterId={a.chapterId}
                signedIn={writer.signedIn}
                shopName={writer.signedIn ? writer.shopName : null}
                postingName={myName}
                loginHref={loginHref}
              />
            )}
          </div>
        </section>
      )}
    </main>
  );
}
