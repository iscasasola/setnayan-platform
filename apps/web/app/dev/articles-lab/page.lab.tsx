/**
 * /dev/articles-lab — the articles screens' OWN view components over the approved drawing's sample rows
 * (drawing v15 "Articles" · "An article" · "Write a post"): no sign-in, no database, nothing written. DEV-ONLY:
 * production builds do not compile `page.lab.tsx`, and the first statement 404s in production anyway.
 *
 *   ?screen=feed      the feed (Tag ▾ · Sort ▾ · Write a post) — default
 *   ?screen=article   an article: two paragraphs, a setnayan.com card, an outside link as text, four replies
 *   ?screen=write     Write a post, a first post (asks "Post as")
 *   ?screen=write-shop Write a post as a shop (no name asked — always the shop)
 *   ?screen=write-wait Write a post at the daily limit: how many went out, and when the next can
 *   ?screen=me-shop   your own page when you post as a shop: the shop's posts are on it
 *   ?screen=own-post  the writer's own post: Edit and Delete under it
 *   ?screen=refused   the feed's read was refused — said, never "No posts yet"
 *   ?screen=signed-out the article, signed out ("Sign in to reply")
 *   ?screen=thread    Stage 1: an Anonymous thread; the reader's own held reply ("Waiting for review")
 *   ?screen=held-post Stage 1: the writer's own post, held because it names a supplier
 *   ?screen=write-shop also shows the shop lock ("Posting as … · Supplier")
 *   ?screen=answered  Stage 5: the writer's thread — "This answered it" on top, a shop's pinned "Reply from …"
 *   ?screen=named-shop Stage 5: a shop named in a comment sees "Reply as …"
 *   ?screen=my-comment The owner's comment rule: Edit for 5 minutes; "You commented here already" in place of the box
 *   ?screen=short     Stage 5b: the short version, proof marks, the event line, Save to my event
 *   ?screen=like-mine Stage 5b: the feed's "Like my event" view
 *   ?screen=write-host Stage 5b: Write a post for a host (Add my event, the proof switch under Posting as)
 *   ?screen=poll · poll-open · poll-signed-out · poll-writer · poll-refused   Stage 5: a post's poll
 *   ?screen=feed-signed-out  Stage 2: the feed signed out (a Helpful press asks to sign in)
 *   ?screen=space            Stage 3: one space — its head, house rule and Follow
 *   ?screen=space-empty      Stage 3: a space with no posts yet
 *   ?screen=following-none   Stage 3: Following, with no space followed yet
 *   ?screen=person           Stage 4: a posting name's page (Posts · Replies)
 *   ?screen=person-replies   Stage 4: the same page, its Replies
 *   ?screen=me               Stage 4: your own page — the Anonymous list only you see, and "Email me too"
 *   ?screen=shop-page        Stage 4: a shop's page (Supplier mark · See the shop)
 *   ?screen=person-refused   Stage 4: the page's read was refused
 *   (thread) Stage 2 also draws three levels, the Writer tag, a "Taken down by Setnayan" marker and the votes
 */
import { notFound } from 'next/navigation';
import { ArticlesFeedView } from '@/app/(shell)/articles/_components/feed-view';
import { ArticleView } from '@/app/(shell)/articles/[slug]/article-view';
import { postingWaitWords } from '@/lib/article-posting-limit';
import { WriteSheet } from '@/app/(shell)/articles/_components/write-sheet';
import { ArticlesPersonView } from '@/app/(shell)/articles/_components/person-view';
import {
  LAB_ARTICLE,
  LAB_FEED,
  LAB_HELD_POST,
  LAB_ME,
  LAB_PERSON,
  LAB_SHOP_PAGE,
  LAB_SIGNED_OUT,
  LAB_SPACES,
  LAB_TAGS,
  LAB_THREAD,
  LAB_WRITER_FIRST,
  LAB_WRITER_NAMED,
  LAB_WRITER_SHOP,
  LAB_ANSWERED,
  LAB_NAMED_SHOP_VIEW,
  LAB_MY_COMMENT,
  LAB_WRITER_CATERER,
  LAB_POLL_VOTED,
  LAB_POLL_OPEN,
  LAB_POLL_WRITER,
  LAB_POLL_REFUSED,
  LAB_WRITER_HOST,
  LAB_SHORT,
  LAB_LIKE_MINE,
} from './fixture';

export default async function ArticlesLabPage({ searchParams }: { searchParams: Promise<{ screen?: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { screen = 'feed' } = await searchParams;

  if (screen === 'article') return <ArticleView res={{ ok: true, data: LAB_ARTICLE }} writer={LAB_WRITER_FIRST} />;
  if (screen === 'thread') return <ArticleView res={{ ok: true, data: LAB_THREAD }} writer={LAB_WRITER_NAMED} />;
  if (screen === 'thread-shop') return <ArticleView res={{ ok: true, data: LAB_THREAD }} writer={LAB_WRITER_SHOP} />;
  if (screen === 'answered') return <ArticleView res={{ ok: true, data: LAB_ANSWERED }} writer={LAB_WRITER_FIRST} />;
  if (screen === 'my-comment') return <ArticleView res={{ ok: true, data: LAB_MY_COMMENT }} writer={LAB_WRITER_NAMED} />;
  if (screen === 'named-shop') return <ArticleView res={{ ok: true, data: LAB_NAMED_SHOP_VIEW }} writer={LAB_WRITER_CATERER} />;
  if (screen === 'poll') return <ArticleView res={{ ok: true, data: LAB_POLL_VOTED }} writer={LAB_WRITER_NAMED} />;
  if (screen === 'poll-open') return <ArticleView res={{ ok: true, data: LAB_POLL_OPEN }} writer={LAB_WRITER_NAMED} />;
  if (screen === 'poll-signed-out') return <ArticleView res={{ ok: true, data: LAB_POLL_OPEN }} writer={LAB_SIGNED_OUT} />;
  if (screen === 'poll-writer') return <ArticleView res={{ ok: true, data: LAB_POLL_WRITER }} writer={LAB_WRITER_NAMED} />;
  if (screen === 'poll-refused') return <ArticleView res={{ ok: true, data: LAB_POLL_REFUSED }} writer={LAB_WRITER_NAMED} />;
  if (screen === 'short') return <ArticleView res={{ ok: true, data: LAB_SHORT }} writer={LAB_WRITER_HOST} />;
  if (screen === 'write-host')
    return (
      <main className="mx-auto w-full max-w-2xl px-4 pb-24 pt-4 sm:px-6">
        <WriteSheet
          shopName={null}
          postingName="maria.plans"
          spaces={LAB_SPACES}
          space="weddings"
          eventLine={LAB_WRITER_HOST.signedIn ? LAB_WRITER_HOST.eventLine : null}
          proofMarks
          error={null}
        />
      </main>
    );
  if (screen === 'held-post') return <ArticleView res={{ ok: true, data: LAB_HELD_POST }} writer={LAB_WRITER_NAMED} />;
  if (screen === 'signed-out') return <ArticleView res={{ ok: true, data: LAB_ARTICLE }} writer={LAB_SIGNED_OUT} />;
  const names = new Map(LAB_SPACES.map((sp) => [sp.key, sp.name]));
  if (screen === 'person' || screen === 'person-replies')
    return (
      <ArticlesPersonView
        res={{ ok: true, data: LAB_PERSON }}
        here="/articles/by/ninang.bea"
        list={screen === 'person' ? 'posts' : 'replies'}
        spaceNames={names}
      />
    );
  if (screen === 'me')
    return <ArticlesPersonView res={{ ok: true, data: LAB_ME }} here="/articles/by/me" list="anonymous" spaceNames={names} />;
  if (screen === 'me-shop')
    return (
      <ArticlesPersonView
        res={{ ok: true, data: { ...LAB_SHOP_PAGE, head: { kind: 'person', name: null, isMe: true, shopName: 'Tala Studio' }, emailMeToo: false } }}
        here="/articles/by/me"
        list="posts"
        spaceNames={names}
      />
    );
  if (screen === 'shop-page')
    return <ArticlesPersonView res={{ ok: true, data: LAB_SHOP_PAGE }} here="/articles/shop/tala-studio" list="posts" spaceNames={names} />;
  if (screen === 'person-refused')
    return <ArticlesPersonView res={{ ok: false }} here="/articles/by/ninang.bea" list="posts" spaceNames={names} />;
  const all = { space: null, view: 'all', tag: null, sort: 'hot' } as const;
  const feed = (articles = LAB_FEED, following: string[] | null = ['weddings', 'budget']) =>
    ({ ok: true, data: { articles, tags: LAB_TAGS, spaces: LAB_SPACES, following } }) as const;
  if (screen === 'own-post')
    return <ArticleView res={{ ok: true, data: { ...LAB_ARTICLE, isJournal: false, viewerIsAuthor: true, byline: { kind: 'shop', name: 'Tala Studio', slug: 'tala-studio' } } }} writer={LAB_WRITER_SHOP} />;
  if (screen === 'write-wait') {
    const now = new Date();
    return (
      <main className="mx-auto w-full max-w-2xl px-4 pb-24 pt-4 sm:px-6">
        <WriteSheet
          shopName="Tala Studio"
          postingName={null}
          spaces={LAB_SPACES}
          wait={postingWaitWords({ posts: 3, windowMinutes: 1440, opensAt: new Date(now.getTime() + 20 * 3_600_000) }, now)}
          error={null}
        />
      </main>
    );
  }
  if (screen === 'refused') return <ArticlesFeedView res={{ ok: false }} query={all} signedIn />;
  if (screen === 'like-mine')
    return <ArticlesFeedView res={feed(LAB_LIKE_MINE)} query={{ ...all, view: 'like' }} signedIn eventType="wedding" />;
  if (screen === 'feed-signed-out') return <ArticlesFeedView res={feed(LAB_FEED, null)} query={all} signedIn={false} />;
  if (screen === 'space')
    return (
      <ArticlesFeedView
        res={feed(LAB_FEED.filter((a) => a.spaceKey === 'weddings'))}
        query={{ ...all, space: 'weddings' }}
        signedIn
      />
    );
  if (screen === 'space-empty') return <ArticlesFeedView res={feed([])} query={{ ...all, space: 'debuts' }} signedIn />;
  if (screen === 'following-none') return <ArticlesFeedView res={feed([], [])} query={{ ...all, view: 'following' }} signedIn />;
  if (screen === 'write' || screen === 'write-shop') {
    const w = screen === 'write' ? LAB_WRITER_FIRST : LAB_WRITER_SHOP;
    return (
      <main className="mx-auto w-full max-w-2xl px-4 pb-24 pt-4 sm:px-6">
        <div>
          <WriteSheet
            shopName={w.signedIn ? w.shopName : null}
            postingName={w.signedIn ? w.postingName : null}
            spaces={LAB_SPACES}
            error={null}
          />
        </div>
      </main>
    );
  }
  return <ArticlesFeedView res={feed()} query={all} signedIn />;
}
