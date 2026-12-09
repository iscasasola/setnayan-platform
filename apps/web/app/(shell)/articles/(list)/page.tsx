/**
 * /articles — Discover's articles, the feed (drawing v15 "Articles"; owner 2026-11-17: "our Reddit, cleaner").
 *
 * Text and links only. Setnayan's own posts are bylined Setnayan (`JOURNAL_BYLINE`). Space ▾ (Stage 3) and Sort ▾ (Hot · New · Top) are the
 * house PickMenu (LinkPickMenu — the choice is the address, so a filtered feed can be shared). New posts show at
 * once (Q6 ruled); Report takes one down. Build 3 puts this feed into Discover's Articles part and links its
 * "See all ›" here.
 *
 * 🔑 A refused read renders as a refusal ("We couldn't load the articles"), never as "No posts yet".
 */
import type { Metadata } from 'next';
import { listArticles, myEventType, writerState } from '@/lib/articles.server';
import { feedSortOf } from '@/lib/article-thread';
import { BRAND_OG_IMAGES, BRAND_TWITTER_IMAGES } from '@/lib/brand-og';
import { ArticlesFeedView } from '../_components/feed-view';

const ARTICLES_DESCRIPTION =
  'Questions, answers and guides from couples, hosts and suppliers in the Philippines — and from Setnayan itself.';

export const metadata: Metadata = {
  title: 'Articles',
  description: ARTICLES_DESCRIPTION,
  alternates: { canonical: '/articles' },
  // Its own share card — without one it inherited the homepage's og:title and og:url (live 2026-12-05).
  openGraph: {
    type: 'website',
    url: '/articles',
    title: 'Articles · Setnayan',
    description: ARTICLES_DESCRIPTION,
    siteName: 'Setnayan',
    locale: 'en_PH',
    images: BRAND_OG_IMAGES,
  },
  twitter: { card: 'summary_large_image', title: 'Articles · Setnayan', description: ARTICLES_DESCRIPTION, images: BRAND_TWITTER_IMAGES },
};

type Props = { searchParams: Promise<{ tag?: string; sort?: string; space?: string; view?: string }> };

export default async function ArticlesPage({ searchParams }: Props) {
  const sp = await searchParams;
  const tag = typeof sp.tag === 'string' && sp.tag.trim() ? sp.tag.trim().toLowerCase() : null;
  // Sort · Hot (default) · New · Top (Stage 2). An old shared `?sort=newest` link still opens as New.
  const sort = feedSortOf(sp.sort);
  // Stage 3: one space (`?space=weddings`), or the spaces the viewer follows (`?view=following`), or All.
  const space = typeof sp.space === 'string' && /^[a-z][a-z-]{1,30}$/.test(sp.space) ? sp.space : null;
  const asked = !space && (sp.view === 'following' || sp.view === 'like') ? sp.view : 'all';
  // Stage 5b "Like my event": posts whose writer showed an event of the viewer's own type (the database's read of it).
  const typeRead = myEventType();
  const [res, writer, eventType] = await Promise.all([
    asked === 'like'
      ? typeRead.then((t) => listArticles({ tag, sort, eventType: t ?? undefined }))
      : listArticles({ tag, sort, space, following: asked === 'following' }),
    writerState(),
    typeRead,
  ]);
  // With no event of their own, "Like my event" is simply All.
  const view = asked === 'like' && !eventType ? 'all' : asked;
  // A space Setnayan does not have (or has retired) shows All: this feed streams under its loading boundary, so it
  // answers neither a 404 nor a redirect (a-route-decides-before-it-streams.test.ts).
  const known = res.ok && space && res.data.spaces.some((s) => s.key === space) ? space : null;
  if (res.ok && space && !known) {
    const all = await listArticles({ tag, sort, following: false });
    return <ArticlesFeedView res={all} query={{ space: null, view: 'all', tag, sort }} signedIn={writer.signedIn} eventType={eventType} />;
  }
  return <ArticlesFeedView res={res} query={{ space, view, tag, sort }} signedIn={writer.signedIn} eventType={eventType} />;
}
