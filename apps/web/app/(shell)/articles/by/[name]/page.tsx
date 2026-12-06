/**
 * /articles/by/{posting name} — what was posted under one posting name (Articles like Reddit · Stage 4; drawing 5 Dec
 * 2026, screens 07 and 24). `/articles/by/me` is the signed-in person's own page: their Anonymous list, which only they
 * see, and "Email me too". ("me" can never be a posting name: a name is 3 to 30 characters.)
 */
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { articlesBy, listSpaces } from '@/lib/articles.server';
import { MY_ARTICLES_HREF, postingNameHref } from '@/lib/journal-move';
import { ArticlesPersonView, type PersonList } from '../../_components/person-view';

type Props = { params: Promise<{ name: string }>; searchParams: Promise<{ list?: string }> };

const NAME = /^[a-z0-9][a-z0-9._]{2,29}$/;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name } = await params;
  const who = decodeURIComponent(name).toLowerCase();
  if (who === 'me') return { title: 'Your posts · Articles', robots: { index: false } };
  return { title: `${who} · Articles`, alternates: { canonical: postingNameHref(who) } };
}

export default async function PostingNamePage({ params, searchParams }: Props) {
  const [{ name }, sp] = await Promise.all([params, searchParams]);
  const who = decodeURIComponent(name).toLowerCase();
  const me = who === 'me';
  if (!me && !NAME.test(who)) notFound();
  const list: PersonList = sp.list === 'replies' || sp.list === 'anonymous' ? sp.list : 'posts';
  const [res, spaces] = await Promise.all([articlesBy(me ? { kind: 'me' } : { kind: 'person', name: who }), listSpaces()]);
  if (res.ok && !res.data) {
    // Your own page asks you to sign in; a posting name nobody holds is not a page.
    if (me) redirect(`/login?next=${encodeURIComponent(MY_ARTICLES_HREF)}`);
    notFound();
  }
  const here = me ? MY_ARTICLES_HREF : postingNameHref(who);
  return (
    <ArticlesPersonView
      res={res.ok ? { ok: true, data: res.data! } : { ok: false }}
      here={here}
      list={list}
      spaceNames={new Map(spaces.ok ? spaces.data.map((s) => [s.key, s.name]) : [])}
    />
  );
}

