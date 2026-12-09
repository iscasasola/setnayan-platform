/**
 * /articles/{slug} — one article (drawing v15 "An article"; owner 2026-11-17: a readable address).
 *
 * Text and links only: the body's paragraphs, a setnayan.com link as a card read from our own row (a shop: its
 * logo, city, Verified), any other link as plain text. ⋯ Report is the shipped Report sheet (admin/user-reports),
 * and so is each reply's. Replies nest under replies, three levels on screen (Stage 2 of Articles like Reddit), under
 * the name each person chose — a shop always as the shop, with the Supplier mark. "Public posts can appear on Google and in AI answers."
 *
 * A failed read says so; an article that is not public (draft, taken down, no such address) is a 404.
 */
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { after } from 'next/server';
import { makeShortVersion } from '@/lib/article-short-version.server';
import { articleBySlug, writerState, type ArticleReply } from '@/lib/articles.server';
import { articleHref, JOURNAL_SLUG_RENAMES_AFTER_IMPORT } from '@/lib/journal-move';
import { articleMetaDescription, articleStructuredData, jsonLdText } from '@/lib/articles-index';
import { BRAND_OG_IMAGES, BRAND_TWITTER_IMAGES } from '@/lib/brand-og';
import { threadSortOf } from '@/lib/article-thread';
import { ArticleView } from './article-view';

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(/\/$/, '');

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ sort?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const res = await articleBySlug(slug);
  if (!res.ok || !res.data) return { title: 'Articles' };
  const a = res.data;
  // 🔎 Its OWN share card (live 2026-12-05: every article shared the homepage's og:title, og:url and og:type, so a
  // link posted to Facebook or Messenger previewed as "Setnayan · The home of every Filipino celebration" and
  // pointed at the homepage). Next.js merges openGraph shallowly, so the brand picture is named again here.
  // The description is cut at a word near 155 characters, where Google stops showing it.
  const description = articleMetaDescription(a.body || a.excerpt || '') || undefined;
  const url = `${SITE_URL}${articleHref(a.slug)}`;
  return {
    title: a.title,
    description,
    alternates: { canonical: articleHref(res.data.slug) },
    openGraph: {
      type: 'article',
      url,
      title: a.title,
      description,
      siteName: 'Setnayan',
      locale: 'en_PH',
      images: BRAND_OG_IMAGES,
      ...(a.publishedAt ? { publishedTime: a.publishedAt } : {}),
      ...(a.updatedAt ? { modifiedTime: a.updatedAt } : {}),
      authors: [a.byline.name],
      ...(a.tags.length > 0 ? { tags: a.tags } : {}),
    },
    twitter: { card: 'summary_large_image', title: a.title, description, images: BRAND_TWITTER_IMAGES },
  };
}

/** One reply as a structured-data Comment, or null for what readers never see as words. */
function asComment(r: ArticleReply) {
  return r.takenDown || r.held ? null : { byline: r.byline, text: r.body, postedAt: r.createdAt };
}

export default async function ArticlePage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  // A Journal post renamed after the import (owner 6 Dec 2026: no "zero commission" in an address): the old
  // address, saved or indexed, lands on the new one.
  const moved = JOURNAL_SLUG_RENAMES_AFTER_IMPORT[slug];
  if (moved) permanentRedirect(articleHref(moved.to));
  // Sort · Best (default) · New, the thread's own address word (drawing screen 04).
  const [res, writer] = await Promise.all([articleBySlug(slug, { replySort: threadSortOf(sp.sort) }), writerState()]);
  if (res.ok && !res.data) notFound();
  const a = res.ok ? res.data! : null;
  // ✨ The short version is made after the page has answered (never while a reader waits), only when it is due.
  if (a?.shortVersionDue) {
    const chapterId = a.chapterId;
    after(() => makeShortVersion(chapterId));
  }
  return (
    <>
      {/* A held post is served to its own writer only, so no crawler ever reads it; it carries no structured data. */}
      {a && !a.held ? (
        /* 🔎 Found on Google and by AI answers (owner 17 Nov, Build 3): a member's or a shop's post is a
           DiscussionForumPosting with its replies as Comments; a Journal post is an Article (lib/articles-index.ts). */
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLdText(
              articleStructuredData(
                { slug: a.slug, title: a.title, byline: a.byline, publishedAt: a.publishedAt, updatedAt: a.updatedAt, summary: a.excerpt },
                SITE_URL,
                // A held reply is served to its own writer only (lib/articles.server.ts), so no crawler ever reads one here.
                // A "Taken down" marker has no words and no writer, and a held reply is its writer's alone: neither is
                // ever a Comment (`asComment`).
                a.replies.ok ? a.replies.data.map(asComment).filter((c) => c !== null) : [],
              ),
            ),
          }}
        />
      ) : null}
      <ArticleView res={res.ok ? { ok: true, data: res.data! } : { ok: false }} writer={writer} />
    </>
  );
}
