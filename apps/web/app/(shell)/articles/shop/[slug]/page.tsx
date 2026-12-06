/**
 * /articles/shop/{shop address} — what a shop posted on Articles (Articles like Reddit · Stage 4; drawing 5 Dec 2026,
 * screen 08). A shop always posts as the shop, with the Supplier mark; See the shop opens its page.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { articlesBy, listSpaces } from '@/lib/articles.server';
import { shopArticlesHref } from '@/lib/journal-move';
import { ArticlesPersonView, type PersonList } from '../../_components/person-view';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ list?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: 'A shop on Articles', alternates: { canonical: shopArticlesHref(decodeURIComponent(slug)) } };
}

export default async function ShopArticlesPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const shop = decodeURIComponent(slug).toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,80}$/.test(shop)) notFound();
  const list: PersonList = sp.list === 'replies' ? 'replies' : 'posts';
  const [res, spaces] = await Promise.all([articlesBy({ kind: 'shop', slug: shop }), listSpaces()]);
  if (res.ok && !res.data) notFound();
  return (
    <ArticlesPersonView
      res={res.ok ? { ok: true, data: res.data! } : { ok: false }}
      here={shopArticlesHref(shop)}
      list={list}
      spaceNames={new Map(spaces.ok ? spaces.data.map((s) => [s.key, s.name]) : [])}
    />
  );
}
