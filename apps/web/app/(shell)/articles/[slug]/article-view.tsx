import Link from 'next/link';
import { MoreHorizontal } from 'lucide-react';
import { BackButton } from '@/app/_components/back-button';
import { segmentParagraph } from '@/lib/article-links';
import type { Article, ArticleRead, WriterState } from '@/lib/articles.server';
import { splitChapterParagraphs, PUBLIC_POSTS_ARE_FINDABLE } from '@/lib/creator-chapters';
import { articleHref } from '@/lib/journal-move';
import { ReportPageButton } from '@/app/_components/report-page-button';
import { articleWhen, ArticleParagraph, BylineName, initialsOf, LinkCardView, TagChips } from '../_components/article-bits';
import { ReplyBox } from '../_components/reply-box';
import { HeldNote } from '../_components/held-note';
import { formatCount } from '@/lib/format-number';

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
  // A held reply is only ever the viewer's own; it is not counted as a reply readers see.
  const shownCount = a.replies.ok ? a.replies.data.filter((r) => !r.held).length : 0;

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
          <BylineName byline={a.byline} you={a.viewerIsAuthor && a.anonymous} />
          <span aria-hidden>·</span>
          <span>{articleWhen(a.publishedAt, undefined, a.byline.kind === 'journal')}</span>
        </p>
        <h1 className="mt-1 text-xl font-semibold leading-snug text-ink">{a.title}</h1>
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

        <p className="mt-4 text-sn-sm text-ink/70">{PUBLIC_POSTS_ARE_FINDABLE}</p>
      </article>
      <div className="mt-2 flex items-center gap-1 px-1 text-sn-md text-ink/75">
        <MoreHorizontal aria-hidden className="h-4 w-4" strokeWidth={2} />
        <ReportPageButton targetType="chapter" targetId={a.publicId} label="Report" />
      </div>

      {/* A held post takes no replies until it shows (the database refuses them: `article_is_open`), so it has no
          Replies section: only its writer sees it, and only its held note asks anything of them. */}
      {a.held ? null : (
        <section className="mt-6" aria-labelledby="replies-heading">
          <h2 id="replies-heading" className="text-base font-semibold text-ink">
            Replies {a.replies.ok ? <span className="text-ink/70">{formatCount(shownCount)}</span> : null}
          </h2>
          {!a.replies.ok ? (
            <p role="alert" className="mt-2 text-sm text-danger-700">
              We couldn’t load the replies just now.
            </p>
          ) : a.replies.data.length === 0 ? null : (
            <ul className="sn-frame mt-2 divide-y divide-ink/10 px-4">
              {a.replies.data.map((r) => (
                <li key={r.replyId} className="py-3">
                  <div className="flex gap-3">
                    <span
                      aria-hidden
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-sn-sm font-semibold text-cream"
                    >
                      {initialsOf(r.byline.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-1 text-sn-md text-ink/70">
                        <BylineName byline={r.byline} you={r.mine && r.anonymous} />
                        <span aria-hidden>·</span>
                        <span>{articleWhen(r.createdAt)}</span>
                      </p>
                      {r.held ? null : (
                        <>
                          <div className="mt-0.5">
                            <ArticleParagraph text={r.body} />
                          </div>
                          <div className="mt-1 flex items-center gap-3 text-sn-sm text-ink/70">
                            {/* One level deep: "Reply" answers the article, so it opens the one reply box. */}
                            <a href="#write-a-reply" className="font-medium hover:text-ink">
                              Reply
                            </a>
                            {r.mine ? null : (
                              <ReportPageButton targetType="chapter_reply" targetId={r.replyId} label="Report" />
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  {/* A held reply (only ever the viewer's own): the note spans the row so its one button keeps its
                      whole word at 375 px; the words stay under the byline. */}
                  {r.held ? (
                    <div className="mt-2 space-y-1">
                      <HeldNote table="creator_chapter_replies" id={r.replyId} postingName={myName} />
                      <div className="pl-12">
                        <ArticleParagraph text={r.body} />
                      </div>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          <div id="write-a-reply" className="mt-4 scroll-mt-24">
            <ReplyBox
              chapterId={a.chapterId}
              signedIn={writer.signedIn}
              shopName={writer.signedIn ? writer.shopName : null}
              postingName={myName}
              loginHref={loginHref}
            />
          </div>
        </section>
      )}
    </main>
  );
}
