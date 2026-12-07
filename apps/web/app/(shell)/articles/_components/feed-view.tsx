import Link from 'next/link';
import { ChevronLeft, ChevronRight, MessageCircle, Newspaper, Plus, UserRound } from 'lucide-react';
import type { ArticleCard, ArticleFeed, ArticleRead, ArticleSpace } from '@/lib/articles.server';
import { FEED_SORTS, type FeedSort } from '@/lib/article-thread';
import { actionButtonClass } from '@/components/action-button-class';
import { LinkPickMenu } from '@/app/_components/link-pick-menu';
import { PillSelector } from '@/app/_components/pill-selector';
import { EmptyState } from '@/app/_components/states/empty-state';
import { TemplateFail } from '@/app/_components/template-rows';
import { PUBLIC_POSTS_ARE_FINDABLE } from '@/lib/creator-chapters';
import { articleHref, MY_ARTICLES_HREF } from '@/lib/journal-move';
import { formatCount } from '@/lib/format-number';
import { articleWhen, BylineName, EventLineView, TagChips } from './article-bits';
import { eventTypeWord } from '@/lib/event-vocabulary';

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
import { FollowButton } from './follow-button';
import { HelpfulButton } from './helpful-button';

/**
 * The feed, drawn from a read (drawing v15 "Articles"; Articles like Reddit, 5 Dec 2026):
 *   · Stage 2 — Sort · Hot · New · Top, a Helpful vote and the reply count on each row, "Write a post" at the thumb.
 *   · Stage 3 — Space ▾ (All or one of Setnayan's eight spaces), a space's own head with its line, house rule and
 *     Follow, All · Following when signed in, and the Spaces list beside the feed on a computer.
 * Every choice is the address (`feedHref`), so a view can be shared and survives a refresh. A refused read renders
 * as a refusal with Try again, never as "No posts yet".
 */
export type FeedQuery = { space?: string | null; view?: 'all' | 'following' | 'like'; tag?: string | null; sort?: FeedSort };

export function feedHref(q: FeedQuery): string {
  const p = new URLSearchParams();
  if (q.space) p.set('space', q.space);
  else if (q.view === 'following' || q.view === 'like') p.set('view', q.view);
  if (q.tag) p.set('tag', q.tag);
  if (q.sort && q.sort !== 'hot') p.set('sort', q.sort);
  const s = p.toString();
  return s ? `/articles?${s}` : '/articles';
}

export function ArticlesFeedView({
  res,
  query,
  signedIn,
  eventType = null,
}: {
  res: ArticleRead<ArticleFeed>;
  query: Required<FeedQuery>;
  signedIn: boolean;
  /** Stage 5b: the viewer's own event type, for "Like my event" (null: none, or signed out). */
  eventType?: string | null;
}) {
  const { space, view, tag, sort } = query;
  const here = feedHref(query);
  const loginHref = `/login?next=${encodeURIComponent(here)}`;
  const feed = res.ok ? res.data : null;
  const spaces = feed?.spaces ?? [];
  const spaceName = new Map(spaces.map((sp) => [sp.key, sp.name]));
  const current = space ? spaces.find((sp) => sp.key === space) ?? null : null;
  const following = feed?.following ?? null;
  const spaceOptions = [
    { key: 'all', label: 'All', href: feedHref({ view, tag, sort }) },
    ...spaces.map((sp) => ({ key: sp.key, label: sp.name, href: feedHref({ space: sp.key, tag, sort }) })),
  ];
  const sortOptions = FEED_SORTS.map((o) => ({ key: o.key, label: o.label, href: feedHref({ ...query, sort: o.key }) }));
  const sortName = FEED_SORTS.find((o) => o.key === sort)?.label ?? 'Hot';
  // Write a post, from inside a space: the space is already picked (drawing screen 09). Written as an address here, not
  // through a helper, so the Ugat map sees the door into /articles/write.
  const writeHref = space ? `/articles/write?space=${encodeURIComponent(space)}` : '/articles/write';

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-24 pt-4 sm:px-6 lg:grid lg:max-w-5xl lg:grid-cols-3 lg:gap-8">
      <div className="min-w-0 lg:col-span-2">
        {current ? (
          <>
            <Link href={feedHref({ sort })} className="-ml-1 inline-flex min-h-11 items-center gap-0.5 text-sn-base text-ink/75 hover:text-ink">
              <ChevronLeft aria-hidden className="h-4 w-4" strokeWidth={2} />
              Articles
            </Link>
            <section className="sn-band mt-1 rounded-2xl p-4" aria-labelledby="space-heading">
              <h1 id="space-heading" className="sn-screen-title">
                {current.name}
              </h1>
              <p className="mt-2 text-sn-lg">{current.line}</p>
              <p className="mt-2 text-sn-md opacity-75">Text and links only. Kept tidy by Setnayan: Report takes a post down.</p>
              <div className="mt-3">
                <FollowButton
                  spaceKey={current.key}
                  spaceName={current.name}
                  following={following === null ? null : following.includes(current.key)}
                  loginHref={loginHref}
                />
              </div>
            </section>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <h1 className="flex-1 text-xl font-semibold text-ink">Articles</h1>
              {/* Your own page (Stage 4): your posts, replies and the Anonymous list only you see. */}
              {signedIn ? (
                <Link href={MY_ARTICLES_HREF} className={actionButtonClass('neutral', { quiet: true })}>
                  <UserRound aria-hidden className="h-4 w-4" strokeWidth={2} />
                  Your posts
                </Link>
              ) : null}
              {/* Desktop: in the head. A phone: at the thumb, below. */}
              <div className="hidden sm:block">
                <Link href={writeHref} className={actionButtonClass('brand', { main: true })}>
                  <Plus aria-hidden className="h-4 w-4" strokeWidth={2} />
                  Write a post
                </Link>
              </div>
            </div>
            {following !== null ? (
              <div className="mt-3 max-w-sm">
                <PillSelector
                  label="Which posts"
                  value={view}
                  options={[
                    { key: 'all', label: 'All', href: feedHref({ tag, sort }) },
                    { key: 'following', label: 'Following', href: feedHref({ view: 'following', tag, sort }) },
                    ...(eventType ? [{ key: 'like' as const, label: 'Like my event', href: feedHref({ view: 'like', tag, sort }) }] : []),
                  ]}
                />
                {view === 'like' && eventType ? (
                  <p className="mt-1 text-sn-base text-ink/70">
                    Posts from events like yours: {cap(eventTypeWord(eventType))}s. Read from your own event, shown to nobody.
                  </p>
                ) : null}
              </div>
            ) : null}
          </>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {current ? null : (
            <LinkPickMenu label="Space" value={space ?? 'all'} options={spaceOptions} buttonText="Space · All" />
          )}
          <LinkPickMenu label="Sort" value={sort} options={sortOptions} buttonText={`Sort · ${sortName}`} />
          {current ? (
            <div className="ml-auto hidden sm:block">
              <Link href={writeHref} className={actionButtonClass('brand', { main: true })}>
                <Plus aria-hidden className="h-4 w-4" strokeWidth={2} />
                Write a post
              </Link>
            </div>
          ) : null}
        </div>
        {tag ? (
          <p className="mt-2 text-sn-base text-ink/75">
            Posts tagged “{tag}” ·{' '}
            <Link href={feedHref({ ...query, tag: null })} className="font-semibold text-link underline underline-offset-2">
              Show all
            </Link>
          </p>
        ) : null}

        {!res.ok ? (
          <div className="sn-frame mt-4 px-4">
            <TemplateFail retryHref={here} data="articles-feed">
              Couldn’t load the posts. Nothing is lost: your votes and follows are as you left them.
            </TemplateFail>
          </div>
        ) : res.data.articles.length > 0 ? (
          <ul className="sn-frame mt-4 divide-y divide-ink/10 px-4" data-feed-rows>
          {res.data.articles.map((a) => (
            <PostRow key={a.slug} a={a} spaceName={spaceName.get(a.spaceKey ?? '') ?? null} signedIn={signedIn} loginHref={loginHref} />
          ))}
          </ul>
        ) : view === 'following' && !current && (following ?? []).length === 0 ? (
          <div className="sn-frame mt-4">
            <EmptyState
              Icon={Newspaper}
              title="You follow no spaces yet"
              blurb="Follow a space and its posts gather here."
              readPermitted
            />
            <SpacesList spaces={spaces} following={following} />
          </div>
        ) : (
          <div className="sn-frame mt-4">
            <EmptyState
              Icon={Newspaper}
              title={current ? `No posts in ${current.name} yet` : tag ? `No posts tagged “${tag}”` : 'No posts yet'}
              blurb={current ? 'Start the first one. It shows here at once.' : 'Be the first. A post shows here at once.'}
              action={
                <Link href={writeHref} className={actionButtonClass('brand', { main: true })}>
                  <Plus aria-hidden className="h-4 w-4" strokeWidth={2} />
                  Write a post
                </Link>
              }
              readPermitted
            />
          </div>
        )}

        <p className="mt-6 text-sn-sm text-ink/70">{PUBLIC_POSTS_ARE_FINDABLE}</p>
        {/* At the thumb on a phone (drawing screen 02). */}
        <div className="sticky bottom-0 -mx-4 mt-4 bg-page/90 px-4 pb-3 pt-2 backdrop-blur sm:hidden">
          <Link href={writeHref} className={actionButtonClass('brand', { main: true, extra: 'w-full justify-center' })}>
            <Plus aria-hidden className="h-4 w-4" strokeWidth={2} />
            Write a post
          </Link>
        </div>
      </div>

      {/* The Spaces list beside the feed on a computer (drawing 1280 · screen 02). */}
      {feed ? (
        <aside className="hidden lg:block" aria-label="Spaces">
          <div className="sn-frame sticky top-4 px-4 py-2">
            <h2 className="py-2 text-base font-semibold text-ink">Spaces</h2>
            <SpacesList spaces={spaces} following={following} current={space} />
          </div>
        </aside>
      ) : null}
    </main>
  );
}

/**
 * ONE POST ROW — the feed's, and a posting name's or a shop's page (Stage 4) wear the same row: the space, the
 * writer, when; the title; the excerpt and tags; Helpful and the reply count.
 */
export function PostRow({
  a,
  spaceName,
  signedIn,
  loginHref,
}: {
  a: ArticleCard;
  spaceName: string | null;
  signedIn: boolean;
  loginHref: string;
}) {
  return (
    <li className="flex gap-3 py-4">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-1 text-sn-md text-ink/70">
          {a.spaceKey && spaceName ? (
            <>
              <Link href={feedHref({ space: a.spaceKey })} className="font-semibold text-ink hover:underline">
                {spaceName}
              </Link>
              <span aria-hidden>·</span>
            </>
          ) : null}
          <BylineName byline={a.byline} />
          <span aria-hidden>·</span>
          <span>{articleWhen(a.publishedAt, undefined, a.byline.kind === 'journal')}</span>
        </p>
        <Link href={articleHref(a.slug)} className="mt-1 block text-base font-semibold text-ink hover:underline">
          {a.title}
        </Link>
        {a.excerpt && a.byline.kind !== 'journal' ? (
          <p className="mt-1 line-clamp-2 text-sm text-ink/75">{a.excerpt}</p>
        ) : null}
        {a.eventLine ? (
          <div className="mt-1">
            <EventLineView line={a.eventLine} />
          </div>
        ) : null}
        <div className="mt-2">
          <TagChips tags={a.tags} />
        </div>
        <div className="-ml-3 mt-1 flex items-center gap-1 text-sn-md text-ink/75">
          <HelpfulButton
            target={{ chapterId: a.chapterId }}
            count={a.helpful}
            voted={a.votedByMe}
            signedIn={signedIn}
            loginHref={loginHref}
          />
          <Link
            href={`${articleHref(a.slug)}#replies`}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-medium hover:bg-ink/[0.06] hover:text-ink"
          >
            <MessageCircle aria-hidden className="h-5 w-5" strokeWidth={1.75} />
            {formatCount(a.replyCount)}
            <span className="sr-only"> replies</span>
          </Link>
        </div>
      </div>
    </li>
  );
}

/** The eight spaces, each a door to its own feed; "Following" stands in for the line where the viewer follows it. */
function SpacesList({ spaces, following, current = null }: { spaces: ArticleSpace[]; following: string[] | null; current?: string | null }) {
  return (
    <ul className="divide-y divide-ink/10">
      {spaces.map((sp) => (
        <li key={sp.key}>
          <Link
            href={feedHref({ space: sp.key })}
            aria-current={current === sp.key ? 'page' : undefined}
            className="flex min-h-11 items-center gap-2 px-1 py-2 hover:bg-ink/[0.03] aria-[current=page]:font-semibold"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sn-lg font-medium text-ink">{sp.name}</span>
              <span className="block text-sn-md text-ink/70">{following?.includes(sp.key) ? 'Following' : sp.line}</span>
            </span>
            <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-ink/50" strokeWidth={1.75} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
