/**
 * /articles — Discover's articles, the feed (drawing v15 "Articles"; owner 2026-11-17: "our Reddit, cleaner").
 *
 * Text and links only. The Journal's posts are the first rows, bylined Setnayan (`JOURNAL_BYLINE`). Tag ▾ and Sort ▾ are the
 * house PickMenu (LinkPickMenu — the choice is the address, so a filtered feed can be shared). New posts show at
 * once (Q6 ruled); Report takes one down. Build 3 puts this feed into Discover's Articles part and links its
 * "See all ›" here.
 *
 * 🔑 A refused read renders as a refusal ("We couldn't load the articles"), never as "No posts yet".
 */
import type { Metadata } from 'next';
import { listArticles, type ArticleSort } from '@/lib/articles.server';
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

type Props = { searchParams: Promise<{ tag?: string; sort?: string }> };

export default async function ArticlesPage({ searchParams }: Props) {
  const sp = await searchParams;
  const tag = typeof sp.tag === 'string' && sp.tag.trim() ? sp.tag.trim().toLowerCase() : null;
  const sort: ArticleSort = sp.sort === 'replies' ? 'replies' : 'newest';
  const res = await listArticles({ tag, sort });
  return <ArticlesFeedView res={res} tag={tag} sort={sort} />;
}
