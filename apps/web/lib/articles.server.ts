import 'server-only';

/**
 * 📰 ARTICLES — the reads (Build 2 of 3; drawing v15, owner rulings 2026-11-17).
 *
 * An article is a `creator_chapters` row that is published, has an address (`slug`) and was not taken down —
 * exactly what the RLS policy `public_can_read_published_article` admits, so these reads use the visitor's own
 * session and the database decides who reads what.
 *
 * 🔑 A REFUSED READ IS NOT AN EMPTY ONE (the house rule, `lib/guests.ts`): every read returns
 * `{ ok: false }` on an error, never `[]`, so a page can say "We couldn't load the articles" instead of
 * "No posts yet" to a feed that has ninety.
 *
 * WHO WROTE IT — one answer, `bylineFor`: a shop-linked post → the shop's name + the Supplier mark (owner: "user
 * account related to the supplier will always show their shop name"); a Journal post → "Setnayan Journal"; anyone
 * else → their chosen posting name. The account behind it is never shown. Names are read with the service role
 * BY ID (two columns, nothing else): a name is the one fact a reader is allowed to see about an author, and the
 * visitor's own session cannot read another person's `users` row.
 *
 * 🕶 ANONYMOUS ROWS (Articles Stage 1, owner 5 Dec 2026: "anonymous to readers, known to Setnayan"). An anonymous post
 * or reply carries its account, so the database never hands it to a reader's session (migration 20271379713767):
 * the public policies admit named rows only. This file reads the anonymous ones with the service role, numbers them
 * per post ("Anonymous 1", "Anonymous 2", `anonymousNumbers`) and sends out no account id — every type below is
 * account-free. A held row (an anonymous comment that names a supplier) is shown to its own writer only.
 *
 * 🧭 FOR BUILD 3 (sitemap-articles.xml · llms.txt · structured data): `listPublicArticleAddresses()` returns
 * every public, not-removed article's slug + updated_at — the removed and the draft never appear in it.
 */
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { chapterExcerpt } from '@/lib/creator-chapters';
import { JOURNAL_BYLINE } from '@/lib/journal-move';
import { anonymousNumbers, bylineFor, type Byline } from '@/lib/article-byline';

export { bylineFor, UNNAMED_MEMBER, type Byline } from '@/lib/article-byline';
import { cardTarget, findPostLinks } from '@/lib/article-links';
import { isShopLive, SHOP_LIVE_COLUMNS } from '@/lib/vendor-visibility';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { onlyPublicArticles } from '@/lib/public-articles';
import { proofMarkText, type EventLine } from '@/lib/article-event-line';
import { shortVersionDue, SHORT_VERSION_MIN_REPLIES, type ShortVersionLine, type ShortVersionTry } from '@/lib/article-short-version';
import { pollPercents, replyEditableUntil, sortFeed, takenDownToKeep, threadOrder, type FeedSort, type ThreadSort } from '@/lib/article-thread';

export type ArticleRead<T> = { ok: true; data: T } | { ok: false };

/** One of the eight spaces named by Setnayan (`article_spaces`, Stage 3). */
export type ArticleSpace = { key: string; name: string; line: string };

export type ArticleCard = {
  /** The post's row id: what a Helpful vote names. */
  chapterId: string;
  /** The space it sits in (Stage 3); null for older posts and Setnayan's own, which show under All. */
  spaceKey: string | null;
  slug: string;
  publicId: string;
  title: string;
  excerpt: string | null;
  tags: string[];
  byline: Byline;
  replyCount: number;
  /** Helpful votes. It only orders the feed and a thread — never a badge, a rank or a shop's number. */
  helpful: number;
  /** The signed-in viewer found it helpful (their own vote, read through their own session). */
  votedByMe: boolean;
  publishedAt: string | null;
  updatedAt: string;
  /** When the team last edited one of Setnayan's own articles after it went public (owner 8 Dec 2026, pick 5). */
  editedAt: string | null;
  /** The writer's event, as they chose to show it (Stage 5b): ranges and the month only. Null = none. */
  eventLine: EventLine | null;
};

export type ArticleReply = {
  replyId: string;
  /** The reply this one answers (null: it answers the post). */
  parentReplyId: string | null;
  /** 0–2: the level it is drawn at (`threadOrder`). */
  depth: number;
  /** How many answers sit under it, at any depth — what a folded thread says it hides. */
  answers: number;
  body: string;
  byline: Byline;
  createdAt: string;
  mine: boolean;
  /** Held for a quick look (anonymous + names a supplier). Only ever true on the viewer's own reply. */
  held: boolean;
  anonymous: boolean;
  helpful: number;
  votedByMe: boolean;
  /** Written by the post's own writer: the drawing's "Writer" tag. */
  writer: boolean;
  /** Taken down by Setnayan, kept only as a marker because answers sit under it. No words, no byline. */
  takenDown: boolean;
  /** The post's writer marked it "This answered it" (Stage 5). */
  answer: boolean;
  /** A shop's one reply under the comment that named it (Stage 5): pinned, marked "Reply from …". */
  rightOfReply: boolean;
  /** This comment names the viewer's own shop and still waits for its one reply ("Reply as …"). */
  namesYourShop: boolean;
  /** The writer's proof mark in words (Stage 5b), when they switched it on and their events earn one. */
  proof: string | null;
  /** The viewer's own comment or reply may be edited until then (5 minutes after posting); null = not theirs, or past. */
  editableUntil: string | null;
};

/**
 * A poll on a post (Stage 5). Results are percent only, and only once the viewer voted, the poll closed, or the viewer
 * wrote it — never a count, never who voted.
 */
export type ArticlePoll = {
  /** The writer's question, or null when they asked none (the card then reads "Poll"). */
  question: string | null;
  choices: string[];
  closed: boolean;
  /** The viewer's own vote (0–3), or null. */
  myVote: number | null;
  /** Percent per choice (whole numbers summing to 100), or null while the viewer may not see results yet. */
  percents: number[] | null;
};

export type LinkCard = {
  path: string;
  kind: 'shop' | 'article';
  title: string;
  /** One quiet line under the title, from our own row ("Tagaytay · Venue · Verified"). */
  line: string | null;
  /** A picture from the page's OWN data (the shop's logo), or null. Never an outside image. */
  imageUrl: string | null;
};

export type Article = ArticleCard & {
  body: string;
  isJournal: boolean;
  replies: ArticleRead<ArticleReply[]>;
  linkCards: LinkCard[];
  viewerIsAuthor: boolean;
  /** Held for a quick look. Only ever true for the post's own writer (nobody else is served a held post). */
  held: boolean;
  anonymous: boolean;
  replySort: ThreadSort;
  /** The post's space with its name (Stage 3), or null. */
  space: ArticleSpace | null;
  /** The reply the writer marked "This answered it" (Stage 5), or null. */
  answerReplyId: string | null;
  /** The post's poll (Stage 5), or null. A refused read is `{ ok: false }`, never "no poll". */
  poll: ArticleRead<ArticlePoll | null>;
  /** The post writer's proof mark in words (Stage 5b), or null. */
  proof: string | null;
  /** "The short version" by Setnayan AI (Stage 5b): on threads of five shown replies or more, once it has been made. */
  shortVersion: { lines: ShortVersionLine[] } | null;
  /** The thread has outgrown its short version (or has none yet): the page asks for a new one after it answers. */
  shortVersionDue: boolean;
  /**
   * May the signed-in viewer comment on the post now? False while their latest comment waits for someone else's answer
   * (owner 6 Dec 2026; the database's own rule, `article_may_comment`). Null when signed out or the read was refused:
   * the box then shows as usual and the database still decides.
   */
  viewerMayComment: boolean | null;
};

export type ArticleSort = FeedSort;

const ARTICLE_COLS =
  'chapter_id, public_id, slug, title, body, tags, is_journal, posted_as_vendor_id, user_id, published_at, updated_at, edited_at, ' +
  'posted_anonymously, held_at, space_key, event_line_type, event_line_pax, event_line_region, event_line_month';

type ArticleRow = {
  chapter_id: string;
  public_id: string;
  slug: string;
  title: string;
  body: string | null;
  tags: string[] | null;
  is_journal: boolean;
  posted_as_vendor_id: string | null;
  user_id: string;
  published_at: string | null;
  updated_at: string;
  edited_at: string | null;
  posted_anonymously: boolean;
  held_at: string | null;
  space_key: string | null;
  event_line_type: string | null;
  event_line_pax: number | null;
  event_line_region: string | null;
  event_line_month: number | null;
};

/**
 * The public ANONYMOUS posts (service role — see the 🕶 note above). The same "public, now" rule as every read
 * (`onlyPublicArticles`), plus anonymous and not held. `slug`/`tag` narrow it like the feed's own read.
 */
async function readAnonymousArticles(opts: {
  tag?: string | null;
  slug?: string;
  spaces?: string[] | null;
  eventType?: string | null;
  limit: number;
}): Promise<ArticleRead<ArticleRow[]>> {
  let q = onlyPublicArticles(createAdminClient().from('creator_chapters').select(ARTICLE_COLS))
    .eq('posted_anonymously', true)
    .is('held_at', null)
    .order('published_at', { ascending: false })
    .limit(opts.limit);
  if (opts.tag) q = q.contains('tags', [opts.tag]);
  if (opts.slug) q = q.eq('slug', opts.slug);
  if (opts.spaces) q = q.in('space_key', opts.spaces);
  if (opts.eventType) q = q.eq('event_line_type', opts.eventType);
  const { data, error } = await q;
  if (error) {
    logQueryError('articles.readAnonymousArticles', error);
    return { ok: false };
  }
  return { ok: true, data: (data ?? []) as unknown as ArticleRow[] };
}

/** Shop names (and addresses) + posting names for a set of authors — id-scoped columns, nothing else. */
async function readNames(
  rows: { posted_as_vendor_id: string | null; user_id: string }[],
): Promise<ArticleRead<{ shops: Map<string, string>; people: Map<string, string | null>; shopSlugs: Map<string, string> }>> {
  const shopIds = [...new Set(rows.map((r) => r.posted_as_vendor_id).filter((v): v is string => !!v))];
  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const admin = createAdminClient();
  const [shopsRes, peopleRes] = await Promise.all([
    shopIds.length
      ? admin.from('vendor_profiles').select('vendor_profile_id, business_name, business_slug').in('vendor_profile_id', shopIds)
      : Promise.resolve({ data: [] as { vendor_profile_id: string; business_name: string | null; business_slug: string | null }[], error: null }),
    userIds.length
      ? admin.from('users').select('user_id, posting_name').in('user_id', userIds)
      : Promise.resolve({ data: [] as { user_id: string; posting_name: string | null }[], error: null }),
  ]);
  if (shopsRes.error || peopleRes.error) {
    logQueryError('articles.readNames', shopsRes.error ?? peopleRes.error);
    return { ok: false };
  }
  const shops = new Map<string, string>();
  const shopSlugs = new Map<string, string>();
  for (const s of shopsRes.data ?? []) {
    if (s.business_name) shops.set(s.vendor_profile_id, s.business_name);
    if (s.business_slug) shopSlugs.set(s.vendor_profile_id, s.business_slug);
  }
  const people = new Map<string, string | null>();
  for (const p of peopleRes.data ?? []) people.set(p.user_id, p.posting_name ?? null);
  return { ok: true, data: { shops, people, shopSlugs } };
}

/**
 * Shown replies per article — named and anonymous alike, never a held or removed one. Service role, because a
 * reader's session cannot see anonymous replies; the ids passed in are articles this reader may already see.
 */
async function replyCounts(chapterIds: string[]): Promise<ArticleRead<Map<string, number>>> {
  const counts = new Map<string, number>();
  if (chapterIds.length === 0) return { ok: true, data: counts };
  const { data, error } = await createAdminClient()
    .from('creator_chapter_replies')
    .select('chapter_id')
    .in('chapter_id', chapterIds)
    .is('removed_at', null)
    .is('held_at', null);
  if (error) {
    logQueryError('articles.replyCounts', error);
    return { ok: false };
  }
  for (const r of data ?? []) counts.set(r.chapter_id as string, (counts.get(r.chapter_id as string) ?? 0) + 1);
  return { ok: true, data: counts };
}

/**
 * Helpful votes per post or per reply. Service role: a reader may read only their own votes, so the server counts
 * them — and sends out numbers only, never who voted.
 */
async function helpfulCounts(column: 'chapter_id' | 'reply_id', ids: string[]): Promise<ArticleRead<Map<string, number>>> {
  const counts = new Map<string, number>();
  if (ids.length === 0) return { ok: true, data: counts };
  const { data, error } = await createAdminClient().from('article_helpful_votes').select(column).in(column, ids);
  if (error) {
    logQueryError(`articles.helpfulCounts (${column})`, error);
    return { ok: false };
  }
  for (const r of (data ?? []) as Record<string, string>[]) counts.set(r[column]!, (counts.get(r[column]!) ?? 0) + 1);
  return { ok: true, data: counts };
}

function toCard(row: ArticleRow, names: Parameters<typeof bylineFor>[1], replies: number, helpful = 0): ArticleCard {
  return {
    chapterId: row.chapter_id,
    spaceKey: row.space_key,
    slug: row.slug,
    publicId: row.public_id,
    title: row.title,
    excerpt: chapterExcerpt(row.body),
    tags: row.tags ?? [],
    // On a card the post stands alone: its writer, if anonymous, is the thread's "Anonymous 1".
    byline: bylineFor(row, names),
    replyCount: replies,
    helpful,
    votedByMe: false,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    editedAt: row.is_journal ? row.edited_at : null,
    // 🕶 Never on an Anonymous post: the event line can tell a supplier who wrote it. The database stamps none on one
    // (creator_chapters_event_line_stamp); this is the second lock, so no row read here can carry one out.
    eventLine:
      row.event_line_type && !row.posted_anonymously
        ? { type: row.event_line_type, pax: row.event_line_pax, region: row.event_line_region, month: row.event_line_month }
        : null,
  };
}

/** The eight spaces, in Setnayan's order (public read of the active ones). */
export async function listSpaces(): Promise<ArticleRead<ArticleSpace[]>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('article_spaces').select('space_key, name, line').order('sort_order');
  if (error) {
    logQueryError('articles.listSpaces', error);
    return { ok: false };
  }
  return { ok: true, data: (data ?? []).map((r) => ({ key: r.space_key as string, name: r.name as string, line: r.line as string })) };
}

/**
 * The spaces the signed-in viewer follows, through their own session (own rows only). Signed out: null — the feed
 * then offers no Following view. A refused read is a refusal, never "you follow nothing".
 */
export async function mySpaceFollows(): Promise<ArticleRead<string[] | null>> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth?.user) return { ok: true, data: null };
  const { data, error } = await supabase.from('article_space_follows').select('space_key');
  if (error) {
    logQueryError('articles.mySpaceFollows', error);
    return { ok: false };
  }
  return { ok: true, data: (data ?? []).map((r) => r.space_key as string) };
}

export type ArticleFeed = {
  articles: ArticleCard[];
  tags: string[];
  spaces: ArticleSpace[];
  /** The spaces the viewer follows; null when signed out. */
  following: string[] | null;
};

/**
 * The feed: Hot (default), New or Top (`lib/article-thread.ts`); All, one space (Stage 3), the spaces the viewer
 * follows (`view: 'following'`), or one tag. ≤ 60 rows.
 */
export async function listArticles(
  opts: { tag?: string | null; sort?: ArticleSort; space?: string | null; following?: boolean; eventType?: string | null } = {},
): Promise<ArticleRead<ArticleFeed>> {
  const supabase = await createClient();
  const [spaces, follows] = await Promise.all([listSpaces(), mySpaceFollows()]);
  if (!spaces.ok || !follows.ok) return { ok: false };
  // Which spaces this view reads: one space, the followed ones, or every post (null).
  const only = opts.space ? [opts.space] : opts.following && follows.data ? follows.data : null;
  if (only && only.length === 0) {
    return { ok: true, data: { articles: [], tags: [], spaces: spaces.data, following: follows.data } };
  }
  let q = onlyPublicArticles(supabase.from('creator_chapters').select(ARTICLE_COLS))
    .order('published_at', { ascending: false })
    .limit(60);
  if (opts.tag) q = q.contains('tags', [opts.tag]);
  if (only) q = q.in('space_key', only);
  // "Like my event" (Stage 5b): posts whose writer showed an event of the viewer's own type.
  if (opts.eventType) q = q.eq('event_line_type', opts.eventType);
  const [{ data, error }, anonymous] = await Promise.all([
    q,
    readAnonymousArticles({ tag: opts.tag, spaces: only, eventType: opts.eventType, limit: 60 }),
  ]);
  if (error) {
    logQueryError('articles.listArticles', error);
    return { ok: false };
  }
  if (!anonymous.ok) return { ok: false };
  const rows = [...((data ?? []) as unknown as ArticleRow[]), ...anonymous.data]
    .sort((a, b) => (b.published_at ?? '').localeCompare(a.published_at ?? ''))
    .slice(0, 60);
  const ids = rows.map((r) => r.chapter_id);
  const [names, counts, helpful, mine] = await Promise.all([
    readNames(rows),
    replyCounts(ids),
    helpfulCounts('chapter_id', ids),
    myPostVotes(supabase, ids),
  ]);
  if (!names.ok || !counts.ok || !helpful.ok) return { ok: false };
  const articles = sortFeed(
    rows.map((r) => ({
      ...toCard(r, names.data, counts.data.get(r.chapter_id) ?? 0, helpful.data.get(r.chapter_id) ?? 0),
      votedByMe: mine.has(r.chapter_id),
    })),
    opts.sort ?? 'hot',
    new Date(),
  );
  const tags = [...new Set(rows.flatMap((r) => r.tags ?? []))].sort();
  return { ok: true, data: { articles, tags, spaces: spaces.data, following: follows.data } };
}

/**
 * The posts on a feed page the signed-in viewer found helpful, through their own session (RLS: own votes only).
 * Signed out, or a refused read, is no vote drawn: the score itself still comes from the server's own count.
 */
async function myPostVotes(supabase: Awaited<ReturnType<typeof createClient>>, ids: string[]): Promise<Set<string>> {
  const mine = new Set<string>();
  if (ids.length === 0) return mine;
  const { data: auth } = await supabase.auth.getUser();
  if (!auth?.user) return mine;
  const { data, error } = await supabase.from('article_helpful_votes').select('chapter_id').in('chapter_id', ids);
  if (error) logQueryError('articles.myPostVotes', error);
  for (const v of data ?? []) mine.add(v.chapter_id as string);
  return mine;
}

/** Articles carrying a tag — what onboarding's "Not sure yet" links to (Build 1). */
export async function articlesForTag(tag: string, limit = 3): Promise<ArticleRead<ArticleCard[]>> {
  const res = await listArticles({ tag });
  return res.ok ? { ok: true, data: res.data.articles.slice(0, limit) } : { ok: false };
}

/**
 * 🧭 Build 3's list: every public article's address and when it last changed. Drafts, removed posts and
 * future-dated ones never appear (the same filter as the feed, minus the cap).
 */
export async function listPublicArticleAddresses(): Promise<ArticleRead<{ slug: string; updatedAt: string; publishedAt: string | null; isJournal: boolean }[]>> {
  const supabase = await createClient();
  const [{ data, error }, anon] = await Promise.all([
    onlyPublicArticles(supabase.from('creator_chapters').select('slug, updated_at, published_at, is_journal'))
      .order('updated_at', { ascending: false })
      .limit(5000),
    // An anonymous post is public too (no account in this list: four columns, nothing else).
    onlyPublicArticles(createAdminClient().from('creator_chapters').select('slug, updated_at, published_at, is_journal'))
      .eq('posted_anonymously', true)
      .is('held_at', null)
      .order('updated_at', { ascending: false })
      .limit(5000),
  ]);
  if (error || anon.error) {
    logQueryError('articles.listPublicArticleAddresses', error ?? anon.error);
    return { ok: false };
  }
  return {
    ok: true,
    data: [...(data ?? []), ...(anon.data ?? [])].map((r) => ({
      slug: r.slug as string,
      updatedAt: r.updated_at as string,
      publishedAt: (r.published_at as string | null) ?? null,
      isJournal: Boolean(r.is_journal),
    })),
  };
}

/** The cards for the setnayan.com links in a body — read from our own rows only. A link we cannot place stays a link. */
async function resolveLinkCards(body: string): Promise<LinkCard[]> {
  const targets = findPostLinks(body)
    .filter((l): l is Extract<typeof l, { kind: 'setnayan' }> => l.kind === 'setnayan')
    .map((l) => ({ path: l.path, target: cardTarget(l.path) }))
    .filter((t): t is { path: string; target: NonNullable<ReturnType<typeof cardTarget>> } => t.target !== null)
    .slice(0, 6);
  if (targets.length === 0) return [];
  const supabase = await createClient();
  const words = targets.filter((t) => t.target.kind === 'page').map((t) => (t.target as { word: string }).word);
  const slugs = targets.filter((t) => t.target.kind === 'article').map((t) => (t.target as { slug: string }).slug);
  const [shopsRes, articlesRes] = await Promise.all([
    words.length
      ? supabase
          .from('vendor_profiles')
          .select(`business_slug, business_name, location_city, logo_url, ${SHOP_LIVE_COLUMNS}`)
          .in('business_slug', words)
      : Promise.resolve({ data: [], error: null }),
    slugs.length
      ? onlyPublicArticles(supabase.from('creator_chapters').select('slug, title, body, is_journal')).in('slug', slugs)
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const [what, err] of [['shops', shopsRes.error], ['articles', articlesRes.error]] as const) {
    if (err) logQueryError(`articles.resolveLinkCards (${what})`, err);
  }
  const cards: LinkCard[] = [];
  for (const t of targets) {
    if (t.target.kind === 'article') {
      const a = ((articlesRes.data ?? []) as { slug: string; title: string; body: string | null; is_journal: boolean }[])
        .find((r) => r.slug === (t.target as { slug: string }).slug);
      if (a) cards.push({ path: t.path, kind: 'article', title: a.title, line: a.is_journal ? JOURNAL_BYLINE : 'Article', imageUrl: null });
      continue;
    }
    const word = (t.target as { word: string }).word;
    const shop = ((shopsRes.data ?? []) as Record<string, unknown>[]).find((r) => r.business_slug === word);
    if (shop && isShopLive(shop)) {
      const logo = typeof shop.logo_url === 'string' ? await displayUrlForStoredAsset(shop.logo_url).catch(() => null) : null;
      cards.push({
        path: t.path,
        kind: 'shop',
        title: String(shop.business_name ?? word),
        line: [shop.location_city, 'Verified'].filter(Boolean).join(' · ') || null,
        imageUrl: logo,
      });
    }
    // ⏭ An Event Hub card is NOT built here: `events` serves a per-column grant allowlist to the visitor's
    // session, and a public-only read of its title needs its own read (named in the PR as a gap). Until then
    // an Event Hub link renders as a plain setnayan.com link — still a link, never a broken card.
  }
  return cards;
}

/**
 * One article by its address, with its replies and its link cards. `null` data = no such public article.
 *
 * A named post is read through the visitor's own session (the database decides). An anonymous post is read with the
 * service role under the same "public, now" rule — or, held or not, when the visitor is its own writer. Replies are
 * read with the service role too, so anonymous ones can be numbered; a held reply is kept for its own writer only.
 */
export async function articleBySlug(slug: string, opts: { replySort?: ThreadSort } = {}): Promise<ArticleRead<Article | null>> {
  const replySort = opts.replySort ?? 'best';
  const supabase = await createClient();
  const admin = createAdminClient();
  const [{ data, error }, { data: auth }] = await Promise.all([
    onlyPublicArticles(supabase.from('creator_chapters').select(ARTICLE_COLS))
      .eq('slug', slug)
      .maybeSingle(),
    supabase.auth.getUser(),
  ]);
  if (error) {
    logQueryError('articles.articleBySlug', error);
    return { ok: false };
  }
  const viewer = auth?.user?.id ?? null;

  let row = (data as unknown as ArticleRow | null) ?? null;
  if (!row) {
    // Not a named public post: an anonymous one, shown — or the visitor's own, even while it is held.
    const { data: anon, error: anonError } = await onlyPublicArticles(admin.from('creator_chapters').select(ARTICLE_COLS))
      .eq('slug', slug)
      .eq('posted_anonymously', true)
      .maybeSingle();
    if (anonError) {
      logQueryError('articles.articleBySlug (anonymous)', anonError);
      return { ok: false };
    }
    const found = (anon as unknown as ArticleRow | null) ?? null;
    if (found && (found.held_at === null || found.user_id === viewer)) row = found;
  }
  if (!row) return { ok: true, data: null };
  const article = row;

  // Every reply of the post, taken-down ones included: one with shown answers under it stays as a marker.
  const { data: replyRows, error: replyError } = await admin
    .from('creator_chapter_replies')
    .select('reply_id, parent_reply_id, body, user_id, posted_as_vendor_id, posted_anonymously, held_at, removed_at, created_at, right_of_reply')
    .eq('chapter_id', article.chapter_id)
    .order('created_at', { ascending: true })
    .limit(1000);
  if (replyError) logQueryError('articles.articleBySlug (replies)', replyError);

  type ReplyRow = {
    reply_id: string;
    parent_reply_id: string | null;
    body: string;
    user_id: string;
    posted_as_vendor_id: string | null;
    posted_anonymously: boolean;
    held_at: string | null;
    removed_at: string | null;
    created_at: string;
    right_of_reply: boolean;
  };
  // A held reply is its writer's alone: nobody else is served it, not even as a count.
  const readable = ((replyRows ?? []) as ReplyRow[]).filter((r) => r.held_at === null || r.user_id === viewer);
  const markers = takenDownToKeep(
    readable.map((r) => ({ replyId: r.reply_id, parentReplyId: r.parent_reply_id, removed: r.removed_at !== null })),
  );
  const replyList = readable.filter((r) => r.removed_at === null || markers.has(r.reply_id));
  const live = replyList.filter((r) => r.removed_at === null);
  const numbers = anonymousNumbers([
    { userId: article.user_id, anonymous: article.posted_anonymously, at: article.published_at ?? article.updated_at },
    ...live.map((r) => ({ userId: r.user_id, anonymous: r.posted_anonymously, at: r.created_at })),
  ]);
  const [names, linkCards, postHelpful, replyHelpful, mine, spaces, answerRes, poll, namingRes, marksRes, shortRes, mayRes] = await Promise.all([
    readNames([article, ...live]),
    resolveLinkCards(article.body ?? ''),
    helpfulCounts('chapter_id', [article.chapter_id]),
    helpfulCounts('reply_id', live.map((r) => r.reply_id)),
    viewer ? myVotes(article.chapter_id, live.map((r) => r.reply_id)) : Promise.resolve({ ok: true as const, data: new Set<string>() }),
    article.space_key ? listSpaces() : Promise.resolve({ ok: true as const, data: [] as ArticleSpace[] }),
    admin.from('article_answers').select('reply_id').eq('chapter_id', article.chapter_id).maybeSingle(),
    readPoll(article.chapter_id, viewer, viewer === article.user_id),
    // The database's own rule (the one the right-of-reply stamp uses), for the viewer's own shop only.
    viewer
      ? supabase.rpc('article_replies_naming_my_shop', { p_chapter_id: article.chapter_id })
      : Promise.resolve({ data: [] as string[], error: null }),
    admin.rpc('article_proof_marks', { p_chapter_id: article.chapter_id }),
    admin.from('article_short_versions').select('lines, tried_at, tried_reply_count').eq('chapter_id', article.chapter_id).maybeSingle(),
    // The owner's comment rule, asked of the database for the viewer's own account (the same rule the insert obeys).
    viewer
      ? supabase.rpc('article_may_comment', { p_chapter_id: article.chapter_id })
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (mayRes.error) logQueryError('articles.articleBySlug (may comment)', mayRes.error);
  const viewerMayComment = viewer && !mayRes.error && typeof mayRes.data === 'boolean' ? mayRes.data : null;
  const now = new Date();
  // A refused marks read draws no marks (they are an extra, never a fact a reader relies on); logged, not hidden.
  if (marksRes.error) logQueryError('articles.articleBySlug (proof marks)', marksRes.error);
  const marks = new Map<string, string>();
  for (const m of (marksRes.data ?? []) as { reply_id: string | null; mark: 'hosted' | 'booked'; event_type: string }[]) {
    marks.set(m.reply_id ?? 'post', proofMarkText({ kind: m.mark, eventType: m.event_type }));
  }
  if (shortRes.error) logQueryError('articles.articleBySlug (short version)', shortRes.error);
  if (namingRes.error) logQueryError('articles.articleBySlug (names your shop)', namingRes.error);
  // A refused read only hides the "Reply as …" door: the shop's ordinary Reply still posts its one reply.
  const namesYourShop = new Set(((namingRes.data ?? []) as unknown[]).map((x) => String(x)));
  if (answerRes.error) logQueryError('articles.articleBySlug (answer)', answerRes.error);
  // The answer, when it is still a shown reply this reader sees.
  const answerReplyId =
    ((answerRes.data?.reply_id as string | undefined) && live.some((r) => r.reply_id === answerRes.data!.reply_id && r.held_at === null)
      ? (answerRes.data!.reply_id as string)
      : null);
  if (!names.ok || !postHelpful.ok) return { ok: false };

  const replies: ArticleRead<ArticleReply[]> =
    replyError || !replyHelpful.ok
      ? { ok: false }
      : {
          ok: true,
          data: threadOrder(
            replyList.map((r) => ({
              replyId: r.reply_id,
              parentReplyId: r.parent_reply_id,
              helpful: r.removed_at ? 0 : replyHelpful.data.get(r.reply_id) ?? 0,
              createdAt: r.created_at,
              rightOfReply: r.right_of_reply && r.removed_at === null,
              row: r,
            })),
            replySort,
            answerReplyId,
          ).map(({ reply: { row: r, helpful }, depth, answers }) => {
            const takenDown = r.removed_at !== null;
            return {
              replyId: r.reply_id,
              parentReplyId: r.parent_reply_id,
              depth,
              answers,
              // A marker carries no words and no writer: only that something stood here.
              body: takenDown ? '' : r.body,
              byline: takenDown
                ? { kind: 'anonymous' as const, name: 'Taken down by Setnayan' }
                : bylineFor(
                    { is_journal: false, posted_as_vendor_id: r.posted_as_vendor_id, user_id: r.user_id, posted_anonymously: r.posted_anonymously },
                    names.data,
                    numbers,
                  ),
              createdAt: r.created_at,
              mine: !takenDown && viewer === r.user_id,
              held: r.held_at !== null,
              anonymous: r.posted_anonymously,
              helpful,
              votedByMe: mine.ok && mine.data.has(r.reply_id),
              // "Writer" only when the reply speaks the way the post does: a named reply on an anonymous post (or the reverse)
              // would otherwise tell every reader who wrote the anonymous one.
              writer:
                !takenDown &&
                !article.is_journal &&
                r.user_id === article.user_id &&
                r.posted_anonymously === article.posted_anonymously,
              takenDown,
              answer: r.reply_id === answerReplyId,
              rightOfReply: !takenDown && r.right_of_reply,
              namesYourShop: !takenDown && namesYourShop.has(r.reply_id),
              // 🕶 Never on an Anonymous reply ("Booked this supplier · completed" can unmask it); the database leaves them out
              // too (article_proof_marks).
              proof: takenDown || r.posted_anonymously ? null : marks.get(r.reply_id) ?? null,
              editableUntil: !takenDown && viewer === r.user_id ? replyEditableUntil(r.created_at, now) : null,
            };
          }),
        };
  const shownReplies = replies.ok ? replies.data.filter((r) => !r.held && !r.takenDown).length : 0;
  // The short version shows only while the thread still holds five shown replies, and only lines whose replies are
  // still shown here (a line from a reply taken down since is not repeated).
  // `lines` is null until a try passed its check; `tried_*` is the last try, made or failed (it decides when another is due).
  const storedShort = (shortRes.data as ({ lines: ShortVersionLine[] | null } & ShortVersionTry) | null) ?? null;
  const shownIds = new Set(replies.ok ? replies.data.filter((r) => !r.held && !r.takenDown).map((r) => r.replyId) : []);
  const shortLines = (storedShort?.lines ?? []).filter((l) => l.replies.length > 0 && l.replies.every((id) => shownIds.has(id)));
  const short = shownReplies >= SHORT_VERSION_MIN_REPLIES && shortLines.length > 0 ? { lines: shortLines } : null;

  return {
    ok: true,
    data: {
      ...toCard(article, names.data, shownReplies, postHelpful.data.get(article.chapter_id) ?? 0),
      byline: bylineFor(article, names.data, numbers),
      chapterId: article.chapter_id,
      body: article.body ?? '',
      isJournal: article.is_journal,
      replies,
      linkCards,
      viewerIsAuthor: viewer === article.user_id,
      held: article.held_at !== null,
      anonymous: article.posted_anonymously,
      votedByMe: mine.ok && mine.data.has(article.chapter_id),
      replySort,
      // A refused spaces read only loses the space's name on this page; the post itself is read.
      space: (spaces.ok && spaces.data.find((sp) => sp.key === article.space_key)) || null,
      answerReplyId: answerRes.error ? null : answerReplyId,
      poll,
      proof: article.posted_anonymously ? null : marks.get('post') ?? null,
      shortVersion: short,
      shortVersionDue: !article.is_journal && !shortRes.error && shortVersionDue(storedShort, shownReplies, now),
      viewerMayComment,
    },
  };
}

/**
 * A post's poll (Stage 5), counted by the server: percent only, and only once the viewer voted, the poll closed, or
 * the viewer wrote it. Whole percents that sum to 100 (largest remainder), so the bars never read 99 or 101.
 */
async function readPoll(chapterId: string, viewer: string | null, isWriter: boolean): Promise<ArticleRead<ArticlePoll | null>> {
  const admin = createAdminClient();
  const [pollRes, votesRes] = await Promise.all([
    admin.from('article_polls').select('question, choices, closed_at').eq('chapter_id', chapterId).maybeSingle(),
    admin.from('article_poll_votes').select('user_id, choice').eq('chapter_id', chapterId),
  ]);
  if (pollRes.error || votesRes.error) {
    logQueryError('articles.readPoll', pollRes.error ?? votesRes.error);
    return { ok: false };
  }
  if (!pollRes.data) return { ok: true, data: null };
  const choices = (pollRes.data.choices as string[]) ?? [];
  const votes = (votesRes.data ?? []) as { user_id: string; choice: number }[];
  const myVote = viewer ? votes.find((v) => v.user_id === viewer)?.choice ?? null : null;
  const closed = pollRes.data.closed_at !== null;
  const show = myVote !== null || closed || isWriter;
  return {
    ok: true,
    data: { question: (pollRes.data.question as string | null) ?? null, choices, closed, myVote, percents: show ? pollPercents(choices.length, votes) : null },
  };
}


/**
 * The signed-in viewer's own Helpful votes on one post and its replies — through their own session (RLS: a person
 * reads only their own votes). A set of the post's and replies' ids they found helpful.
 */
async function myVotes(chapterId: string, replyIds: string[]): Promise<ArticleRead<Set<string>>> {
  const supabase = await createClient();
  const [onPost, onReplies] = await Promise.all([
    supabase.from('article_helpful_votes').select('chapter_id').eq('chapter_id', chapterId),
    replyIds.length
      ? supabase.from('article_helpful_votes').select('reply_id').in('reply_id', replyIds)
      : Promise.resolve({ data: [] as { reply_id: string }[], error: null }),
  ]);
  if (onPost.error || onReplies.error) {
    logQueryError('articles.myVotes', onPost.error ?? onReplies.error);
    return { ok: false };
  }
  const ids = new Set<string>();
  for (const v of onPost.data ?? []) ids.add(v.chapter_id as string);
  for (const v of onReplies.data ?? []) ids.add(v.reply_id as string);
  return { ok: true, data: ids };
}

/**
 * The article address of a chapter, by its public id — for the old `/u/{slug}/c/{id}` page, which forwards
 * to `/articles/{slug}` (owner 2026-11-17: "the chapter address forwards to it"). `null` = stay where you are
 * (not public as an article, taken down, or the read failed — a failed read never redirects anywhere).
 */
export async function articleSlugForChapter(publicId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await onlyPublicArticles(supabase.from('creator_chapters').select('slug'))
    .eq('public_id', publicId)
    .maybeSingle();
  if (error) {
    logQueryError('articles.articleSlugForChapter', error);
    return null;
  }
  return (data?.slug as string | undefined) ?? null;
}

/** The signed-in viewer, as the Write sheet needs them: are they signed in, do they post as a shop, their name. */
export type WriterState =
  | { signedIn: false }
  | {
      signedIn: true;
      userId: string;
      shopName: string | null;
      postingName: string | null;
      readFailed: boolean;
      /** Stage 5b: the line "Add my event" offers — the database's own read of their event (null: none to offer). */
      eventLine?: EventLine | null;
      /** Stage 5b: "Show my proof mark" — their own switch. */
      proofMarks?: boolean;
      /** Stage 5b: the events they host, for "Save to my event" (null: the read was refused). */
      events?: { id: string; name: string; type: string }[] | null;
    };

export async function writerState(): Promise<WriterState> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const uid = data?.user?.id;
  if (!uid) return { signedIn: false };
  // Which shop this account posts as is the DATABASE's answer (`article_shop_of`, the same function the insert
  // trigger stamps with) — one rule, never re-derived here, so the sheet can never promise a name the post won't carry.
  const [me, shop, line, hosted] = await Promise.all([
    createAdminClient().from('users').select('posting_name, article_proof_marks').eq('user_id', uid).maybeSingle(),
    supabase.rpc('article_shop_of', { p_user_id: uid }),
    supabase.rpc('article_my_event_line'),
    myHostedEvents(uid),
  ]);
  if (line.error) logQueryError('articles.writerState (event line)', line.error);
  const lineRow = ((line.data ?? []) as { event_type: string; pax_about: number | null; region: string | null; month: number | null }[])[0];
  const shopId = (shop.data as string | null) ?? null;
  const shopRow = shopId
    ? await createAdminClient().from('vendor_profiles').select('business_name').eq('vendor_profile_id', shopId).maybeSingle()
    : { data: null, error: null };
  const failed = Boolean(me.error || shop.error || shopRow.error);
  if (failed) logQueryError('articles.writerState', me.error ?? shop.error ?? shopRow.error);
  return {
    signedIn: true,
    userId: uid,
    shopName: (shopRow.data?.business_name as string | undefined) ?? (shopId ? 'Your shop' : null),
    postingName: (me.data?.posting_name as string | null | undefined) ?? null,
    readFailed: failed,
    eventLine: lineRow ? { type: lineRow.event_type, pax: lineRow.pax_about, region: lineRow.region, month: lineRow.month } : null,
    proofMarks: Boolean(me.data?.article_proof_marks),
    events: hosted,
  };
}

/** The events this person hosts (a couple seat), newest date first — where "Save to my event" can save. */
async function myHostedEvents(uid: string): Promise<{ id: string; name: string; type: string }[] | null> {
  const admin = createAdminClient();
  const m = await admin.from('event_members').select('event_id').eq('user_id', uid).eq('member_type', 'couple');
  if (m.error) {
    logQueryError('articles.myHostedEvents (members)', m.error);
    return null;
  }
  const ids = [...new Set(((m.data ?? []) as { event_id: string }[]).map((r) => r.event_id))];
  if (ids.length === 0) return [];
  const ev = await admin
    .from('events')
    .select('event_id, display_name, event_type, event_date, archived')
    .in('event_id', ids)
    .order('event_date', { ascending: false, nullsFirst: true });
  if (ev.error) {
    logQueryError('articles.myHostedEvents (events)', ev.error);
    return null;
  }
  return ((ev.data ?? []) as { event_id: string; display_name: string | null; event_type: string; archived: boolean | null }[])
    .filter((e) => !e.archived)
    .map((e) => ({ id: e.event_id, name: e.display_name?.trim() || 'Your event', type: e.event_type }));
}

/** The viewer's own event type for "Like my event" (Stage 5b) — the database's read; null signed out or with none. */
export async function myEventType(): Promise<string | null> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth?.user) return null;
  const { data, error } = await supabase.rpc('article_my_event_line');
  if (error) logQueryError('articles.myEventType', error);
  return (((data ?? []) as { event_type: string }[])[0]?.event_type as string | undefined) ?? null;
}

// ─── Stage 4 · a posting name's page, a shop's page, and your own ───────────────────────────────────────────────────

/** A reply as a person's page lists it: its words, when, and the post it sits in. */
export type ArticleReplyListed = { replyId: string; body: string; createdAt: string; post: { slug: string; title: string } };

/** One row of the writer's own Anonymous list (only they are served it). */
export type ArticleAnonymousListed =
  | { kind: 'post'; id: string; slug: string; title: string; createdAt: string; held: boolean }
  | { kind: 'reply'; id: string; slug: string; title: string; body: string; createdAt: string; held: boolean };

export type ArticlesBy = {
  head:
    /** `shopName`: on your own page only, the shop you post as (a supplier account always posts as its shop). */
    | { kind: 'person'; name: string | null; isMe: boolean; shopName?: string | null }
    | { kind: 'shop'; name: string; slug: string; city: string | null };
  posts: ArticleCard[];
  replies: ArticleReplyListed[];
  /** The writer's own anonymous posts and replies — null for anyone else. */
  anonymous: ArticleAnonymousListed[] | null;
  /** "Email me too" (Stage 4) — the writer's own switch; null for anyone else. */
  emailMeToo: boolean | null;
  /** The viewer is signed in (a Helpful vote is a button, not a sign-in link). */
  signedIn: boolean;
};

const LISTED = 50;

/**
 * WHAT WAS POSTED UNDER ONE NAME (drawing 5 Dec 2026, screens 07 · 08 · 24): a posting name's Posts and Replies, or a
 * shop's, and nothing else — no real name, no photo, no events, no totals. Anonymous posts and replies never show
 * here: they are read for their own writer alone, as the third list. `who: 'me'` is the signed-in viewer's own page
 * (with or without a posting name). `null` data = no such name or shop.
 *
 * Service-role reads, each scoped by the one id this page is about, filtered to what a reader may see (public now,
 * not held, not removed, not anonymous); no account id leaves this function.
 */
export async function articlesBy(
  who: { kind: 'person'; name: string } | { kind: 'shop'; slug: string } | { kind: 'me' },
): Promise<ArticleRead<ArticlesBy | null>> {
  const admin = createAdminClient();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const viewer = auth?.user?.id ?? null;

  // 1 · whose page
  let head: ArticlesBy['head'];
  let uid: string | null = null;
  let shopId: string | null = null;
  if (who.kind === 'shop') {
    const { data, error } = await admin
      .from('vendor_profiles')
      .select(`vendor_profile_id, business_name, business_slug, location_city, ${SHOP_LIVE_COLUMNS}`)
      .eq('business_slug', who.slug)
      .maybeSingle();
    if (error) {
      logQueryError('articles.articlesBy (shop)', error);
      return { ok: false };
    }
    const row = data as Record<string, unknown> | null;
    if (!row || !isShopLive(row) || !row.business_name) return { ok: true, data: null };
    shopId = String(row.vendor_profile_id);
    head = { kind: 'shop', name: String(row.business_name), slug: who.slug, city: (row.location_city as string | null) ?? null };
  } else {
    const q = admin.from('users').select('user_id, posting_name');
    const { data, error } =
      who.kind === 'me'
        ? viewer
          ? await q.eq('user_id', viewer).maybeSingle()
          : { data: null, error: null }
        : await q.eq('posting_name', who.name.toLowerCase()).maybeSingle();
    if (error) {
      logQueryError('articles.articlesBy (person)', error);
      return { ok: false };
    }
    if (!data) return { ok: true, data: null };
    uid = data.user_id as string;
    head = { kind: 'person', name: (data.posting_name as string | null) ?? null, isMe: uid === viewer };
    if (who.kind === 'me') {
      // A supplier account always posts as its shop, so its own page is about the shop's words, not a posting name.
      const shop = await supabase.rpc('article_shop_of', { p_user_id: uid });
      const shopRow = shop.data ? await admin.from('vendor_profiles').select('business_name').eq('vendor_profile_id', shop.data as string).maybeSingle() : null;
      if (shop.error || shopRow?.error) {
        logQueryError('articles.articlesBy (your shop)', shop.error ?? shopRow?.error);
        return { ok: false };
      }
      if (shop.data) head.shopName = (shopRow?.data?.business_name as string | undefined) ?? 'Your shop';
    }
  }
  const isMe = head.kind === 'person' && head.isMe;

  // 2 · the posts and replies under this name, and (yours only) the anonymous ones and your switch
  let posts = onlyPublicArticles(admin.from('creator_chapters').select(ARTICLE_COLS))
    .eq('posted_anonymously', false)
    .is('held_at', null)
    .eq('is_journal', false)
    .order('published_at', { ascending: false })
    .limit(LISTED);
  let replies = admin
    .from('creator_chapter_replies')
    .select('reply_id, chapter_id, body, created_at')
    .eq('posted_anonymously', false)
    .is('removed_at', null)
    .is('held_at', null)
    .order('created_at', { ascending: false })
    .limit(LISTED);
  if (shopId) {
    posts = posts.eq('posted_as_vendor_id', shopId);
    replies = replies.eq('posted_as_vendor_id', shopId);
  } else if (who.kind === 'me') {
    // YOUR posts, the ones that went out as your shop included: without them a shop that had just posted read "No posts
    // under this name yet" here (supplier walk 4, 23 Dec 2026). Only you are served this page.
    posts = posts.eq('user_id', uid!);
    replies = replies.eq('user_id', uid!);
  } else {
    posts = posts.eq('user_id', uid!).is('posted_as_vendor_id', null);
    replies = replies.eq('user_id', uid!).is('posted_as_vendor_id', null);
  }
  const none = Promise.resolve({ data: null, error: null });
  const [postsRes, repliesRes, anonPosts, anonReplies, optin] = await Promise.all([
    posts,
    replies,
    isMe
      ? onlyPublicArticles(admin.from('creator_chapters').select('chapter_id, slug, title, published_at, held_at'))
          .eq('user_id', uid!)
          .eq('posted_anonymously', true)
          .order('published_at', { ascending: false })
          .limit(LISTED)
      : none,
    isMe
      ? admin
          .from('creator_chapter_replies')
          .select('reply_id, chapter_id, body, created_at, held_at')
          .eq('user_id', uid!)
          .eq('posted_anonymously', true)
          .is('removed_at', null)
          .order('created_at', { ascending: false })
          .limit(LISTED)
      : none,
    // The switch through the viewer's own session (own row only).
    isMe ? supabase.from('article_reply_email_optins').select('user_id').maybeSingle() : none,
  ]);
  const failed = postsRes.error ?? repliesRes.error ?? anonPosts.error ?? anonReplies.error ?? optin.error;
  if (failed) {
    logQueryError('articles.articlesBy (lists)', failed);
    return { ok: false };
  }

  // 3 · the posts the replies sit in — public ones only (a reply on a post taken down is not listed)
  type ReplyRow = { reply_id: string; chapter_id: string; body: string; created_at: string; held_at?: string | null };
  const replyRows = (repliesRes.data ?? []) as ReplyRow[];
  const anonReplyRows = (anonReplies.data ?? []) as ReplyRow[];
  const postRows = (postsRes.data ?? []) as unknown as ArticleRow[];
  const parentIds = [...new Set([...replyRows, ...anonReplyRows].map((r) => r.chapter_id))];
  const ids = postRows.map((r) => r.chapter_id);
  const [parents, names, counts, helpful, mine] = await Promise.all([
    parentIds.length
      ? onlyPublicArticles(admin.from('creator_chapters').select('chapter_id, slug, title')).is('held_at', null).in('chapter_id', parentIds)
      : Promise.resolve({ data: [], error: null }),
    readNames(postRows),
    replyCounts(ids),
    helpfulCounts('chapter_id', ids),
    myPostVotes(supabase, ids),
  ]);
  if (parents.error || !names.ok || !counts.ok || !helpful.ok) {
    if (parents.error) logQueryError('articles.articlesBy (posts replied to)', parents.error);
    return { ok: false };
  }
  const postOf = new Map(((parents.data ?? []) as { chapter_id: string; slug: string; title: string }[]).map((p) => [p.chapter_id, p]));

  const listedReplies: ArticleReplyListed[] = replyRows.flatMap((r) => {
    const p = postOf.get(r.chapter_id);
    return p ? [{ replyId: r.reply_id, body: r.body, createdAt: r.created_at, post: { slug: p.slug, title: p.title } }] : [];
  });
  const anonymous: ArticleAnonymousListed[] | null = isMe
    ? [
        ...((anonPosts.data ?? []) as { chapter_id: string; slug: string; title: string; published_at: string; held_at: string | null }[]).map(
          (p): ArticleAnonymousListed => ({ kind: 'post', id: p.chapter_id, slug: p.slug, title: p.title, createdAt: p.published_at, held: p.held_at !== null }),
        ),
        ...anonReplyRows.flatMap((r): ArticleAnonymousListed[] => {
          const p = postOf.get(r.chapter_id);
          return p
            ? [{ kind: 'reply', id: r.reply_id, slug: p.slug, title: p.title, body: r.body, createdAt: r.created_at, held: Boolean(r.held_at) }]
            : [];
        }),
      ].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : null;

  return {
    ok: true,
    data: {
      head,
      posts: postRows.map((r) => ({
        ...toCard(r, names.data, counts.data.get(r.chapter_id) ?? 0, helpful.data.get(r.chapter_id) ?? 0),
        votedByMe: mine.has(r.chapter_id),
      })),
      replies: listedReplies,
      // A shop cannot post as Anonymous, so it has no such list (unless it wrote some before it was a shop).
      anonymous: head.kind === 'person' && head.shopName && !anonymous?.length ? null : anonymous,
      emailMeToo: isMe ? Boolean(optin.data) : null,
      signedIn: viewer !== null,
    },
  };
}
