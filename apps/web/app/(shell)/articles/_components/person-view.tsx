import Link from 'next/link';
import { BadgeCheck, ChevronLeft, Lock, Newspaper, Store } from 'lucide-react';
import type { ArticleRead, ArticlesBy } from '@/lib/articles.server';
import { actionButtonClass } from '@/components/action-button-class';
import { PillSelector } from '@/app/_components/pill-selector';
import { EmptyState } from '@/app/_components/states/empty-state';
import { TemplateFail } from '@/app/_components/template-rows';
import { articleHref } from '@/lib/journal-move';
import { formatCount } from '@/lib/format-number';
import { routes } from '@/lib/routes';
import { articleWhen, initialsOf } from './article-bits';
import { EmailMeToo } from './email-me-too';
import { feedHref, PostRow } from './feed-view';

/**
 * A POSTING NAME'S PAGE, A SHOP'S PAGE, AND YOUR OWN (Articles like Reddit · Stage 4; drawing 5 Dec 2026, screens 07 ·
 * 08 · 24). Only what was posted under the name: Posts and Replies. Anonymous posts and replies never show here; the
 * writer alone gets the third list, Anonymous, marked "Only you see this list". No real name, no photo, no events, no
 * totals. A shop's page shows the Supplier mark and See the shop. The writer's own page also holds "Email me too"
 * (screen 14). Every list is the address (`?list=`), and a refused read renders as a refusal with Try again.
 */
export type PersonList = 'posts' | 'replies' | 'anonymous';

export function ArticlesPersonView({
  res,
  here,
  list,
  spaceNames,
}: {
  res: ArticleRead<ArticlesBy>;
  /** Each space's name, for the rows' first word ("Culture & traditions · ninang.bea · 2d"). */
  spaceNames: ReadonlyMap<string, string>;
  /** This page's address without `?list=`. */
  here: string;
  list: PersonList;
}) {
  const listHref = (l: PersonList) => (l === 'posts' ? here : `${here}?list=${l}`);
  const loginHref = `/login?next=${encodeURIComponent(listHref(list))}`;
  const by = res.ok ? res.data : null;
  const head = by?.head ?? null;
  const isMe = head?.kind === 'person' && head.isMe;
  const shown: PersonList = list === 'anonymous' && !by?.anonymous ? 'posts' : list;
  // Your own page when you post as a shop: the shop's name, not a posting name you never use.
  const myShop = head?.kind === 'person' && head.isMe ? head.shopName ?? null : null;
  const name = head ? (head.kind === 'shop' ? head.name : myShop ?? head.name ?? 'You') : '';

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-24 pt-4 sm:px-6">
      <Link href={feedHref({})} className="-ml-1 inline-flex min-h-11 items-center gap-0.5 text-sn-base text-ink/75 hover:text-ink">
        <ChevronLeft aria-hidden className="h-4 w-4" strokeWidth={2} />
        Articles
      </Link>

      {!by || !head ? (
        <div className="sn-frame mt-2 px-4">
          <TemplateFail retryHref={listHref(list)} data="articles-person">
            Couldn’t load this page. Nothing is lost: the posts are as they were.
          </TemplateFail>
        </div>
      ) : (
        <>
          <section className="sn-band mt-1 flex items-center gap-4 rounded-2xl p-4" aria-labelledby="person-heading">
            <span
              aria-hidden
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ink text-sn-2xl font-semibold text-page"
            >
              {initialsOf(name)}
            </span>
            <div className="min-w-0 flex-1">
              <h1 id="person-heading" className="sn-screen-title break-words">
                {name}
              </h1>
              {head.kind === 'shop' ? (
                <>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sn-lg">
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-ink/[0.06] px-1.5 py-0.5 text-sn-xs font-semibold text-ink/80">
                      <BadgeCheck aria-hidden className="h-3 w-3" strokeWidth={2} />
                      Supplier
                    </span>
                    {head.city ? <span>{head.city}</span> : null}
                  </p>
                  <div className="mt-3">
                    <Link href={routes.v.detail(head.slug)} className={actionButtonClass('neutral')}>
                      <Store aria-hidden className="h-4 w-4" strokeWidth={2} />
                      See the shop
                    </Link>
                  </div>
                </>
              ) : (
                <p className="mt-1 text-sn-lg">
                  {!isMe
                    ? 'A posting name on Articles'
                    : myShop
                      ? 'You post and reply as your shop.'
                    : head.name
                      ? 'Your posting name. It shows only when you choose it.'
                      : 'You have no posting name yet. You pick one when you post under a name.'}
                </p>
              )}
            </div>
          </section>
          <p className="mt-3 text-sn-base text-ink/70">
            {head.kind === 'shop'
              ? 'A shop always posts as the shop.'
              : myShop
                ? 'What you posted and replied as the shop. Open a post to edit or delete it.'
              : 'Only what was posted under this name shows here. Anonymous posts and replies never do. No real name, no photo, no events, no totals.'}
          </p>

          <div className={`mt-4 ${by.anonymous ? '' : 'max-w-sm'}`}>
            <PillSelector
              label="Which list"
              value={shown}
              options={[
                { key: 'posts', label: `Posts ${formatCount(by.posts.length)}`, href: listHref('posts') },
                { key: 'replies', label: `Replies ${formatCount(by.replies.length)}`, href: listHref('replies') },
                ...(by.anonymous
                  ? [{ key: 'anonymous' as const, label: `Anonymous ${formatCount(by.anonymous.length)}`, href: listHref('anonymous') }]
                  : []),
              ]}
            />
          </div>

          {shown === 'anonymous' && by.anonymous ? (
            <>
              <p className="sn-tile mt-3 flex items-start gap-2 p-3 text-sn-base text-ink/80">
                <Lock aria-hidden className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                Only you see this list. Readers see “Anonymous”.
              </p>
              {by.anonymous.length > 0 ? (
                <ul className="sn-frame mt-3 divide-y divide-ink/10 px-4" data-anonymous-rows>
                  {by.anonymous.map((r) => (
                    <li key={`${r.kind}-${r.id}`} className="py-3">
                      <Link
                        href={r.kind === 'post' ? articleHref(r.slug) : `${articleHref(r.slug)}#reply-${r.id}`}
                        className="block hover:underline"
                      >
                        <span className="block text-sn-md text-ink/70">
                          {r.kind === 'post' ? 'Post' : 'Reply in'}: “{r.title}” · {articleWhen(r.createdAt)}
                          {r.held ? ' · Waiting for review' : ''}
                        </span>
                        {r.kind === 'reply' ? <span className="mt-1 line-clamp-2 block text-sn-lg text-ink">{r.body}</span> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="sn-frame mt-3">
                  <EmptyState Icon={Newspaper} title="Nothing anonymous yet" blurb="Posts and replies you write as Anonymous gather here." readPermitted />
                </div>
              )}
            </>
          ) : shown === 'replies' ? (
            by.replies.length > 0 ? (
              <ul className="sn-frame mt-4 divide-y divide-ink/10 px-4" data-person-replies>
                {by.replies.map((r) => (
                  <li key={r.replyId} className="py-3">
                    <Link href={`${articleHref(r.post.slug)}#reply-${r.replyId}`} className="block hover:underline">
                      <span className="block text-sn-md text-ink/70">
                        Reply in “{r.post.title}” · {articleWhen(r.createdAt)}
                      </span>
                      <span className="mt-1 line-clamp-3 block text-sn-lg text-ink">{r.body}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="sn-frame mt-4">
                <EmptyState Icon={Newspaper} title="No replies under this name yet" blurb="Replies posted under this name show here." readPermitted />
              </div>
            )
          ) : by.posts.length > 0 ? (
            <ul className="sn-frame mt-4 divide-y divide-ink/10 px-4" data-person-posts>
              {by.posts.map((a) => (
                <PostRow key={a.slug} a={a} spaceName={spaceNames.get(a.spaceKey ?? '') ?? null} signedIn={by.signedIn} loginHref={loginHref} />
              ))}
            </ul>
          ) : (
            <div className="sn-frame mt-4">
              <EmptyState Icon={Newspaper} title={myShop ? 'No posts yet' : 'No posts under this name yet'} blurb={myShop ? 'Posts you write as your shop show here.' : 'Posts written under this name show here.'} readPermitted />
            </div>
          )}

          {isMe && by.emailMeToo !== null ? (
            <section className="mt-6" aria-labelledby="replies-to-you">
              <h2 id="replies-to-you" className="text-sn-xl font-semibold text-ink">
                Replies to you
              </h2>
              <p className="mt-1 text-sn-base text-ink/70">Every reply to your posts and replies reaches your bell.</p>
              <div className="mt-2">
                <EmailMeToo on={by.emailMeToo} />
              </div>
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}
