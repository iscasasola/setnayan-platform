import 'server-only';
/**
 * 📰 THE ARTICLES DESK: its reads (owner 8 Dec 2026). Service role, because an admin reviews what no reader may see
 * (held, taken down, not yet due); every caller has passed `requireAdmin()` first.
 *
 * 🔑 A refused read is never "none": each read answers `{ ok: false }`, and a part that failed inside a row says so
 * (`unread`), so a held comment is never drawn as gone and a shop never as unnamed.
 */
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { UNNAMED_MEMBER } from '@/lib/article-byline';
import { JOURNAL_BYLINE } from '@/lib/journal-move';
import { parseTakedownReason, takedownReasonLabel } from '@/lib/article-moderation';
import { REVIEW_LOG } from '@/lib/article-take-down.server';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { bookedFact, deskState, type BookedFact, type DeskArticle, type ReviewItem } from '@/lib/articles-desk';

export type DeskRead<T> = { ok: true; data: T } | { ok: false };
type Admin = ReturnType<typeof createAdminClient>;

/** PostgREST's own ceiling for one answer. The list says so when it is reached (`more`). */
const READ_MAX = 1000;

const unique = (ids: (string | null | undefined)[]) => [...new Set(ids.filter((v): v is string => Boolean(v)))];

/** Every look-up by id goes in slices, so a long list never makes an address the server refuses. */
async function byIds<T>(ids: string[], read: (slice: string[]) => PromiseLike<{ data: unknown; error: unknown }>, what: string): Promise<DeskRead<T[]>> {
  const slices: string[][] = [];
  for (let i = 0; i < ids.length; i += 150) slices.push(ids.slice(i, i + 150));
  const answers = await Promise.all(slices.map((s) => read(s)));
  const failed = answers.find((a) => a.error);
  if (failed) {
    logQueryError(`articles desk (${what})`, failed.error as never);
    return { ok: false };
  }
  return { ok: true, data: answers.flatMap((a) => (a.data ?? []) as T[]) };
}

type Person = { user_id: string; display_name: string | null; posting_name: string | null; email: string | null };
const accountName = (p: Person | undefined) => p?.display_name?.trim() || p?.posting_name?.trim() || p?.email?.trim() || 'No name on the account';

const readPeople = (admin: Admin, ids: string[]) =>
  byIds<Person>(ids, (s) => admin.from('users').select('user_id, display_name, posting_name, email').in('user_id', s), 'people');
const readShops = (admin: Admin, ids: string[]) =>
  byIds<{ vendor_profile_id: string; business_name: string | null }>(ids, (s) => admin.from('vendor_profiles').select('vendor_profile_id, business_name').in('vendor_profile_id', s), 'shops');

async function readSpaces(admin: Admin): Promise<DeskRead<Map<string, string>>> {
  const { data, error } = await admin.from('article_spaces').select('space_key, name');
  if (error) {
    logQueryError('articles desk (spaces)', error);
    return { ok: false };
  }
  return { ok: true, data: new Map((data ?? []).map((s) => [s.space_key as string, s.name as string])) };
}

type Writer = { user_id: string; is_journal: boolean; posted_anonymously: boolean; posted_as_vendor_id: string | null };
/** The name readers see. Nothing here ever carries an anonymous writer's account. */
function readersSee(w: Writer, people: Map<string, Person>, shops: Map<string, string>): string {
  if (w.is_journal) return JOURNAL_BYLINE;
  if (w.posted_as_vendor_id) return shops.get(w.posted_as_vendor_id) ?? 'A shop';
  if (w.posted_anonymously) return 'Anonymous';
  return people.get(w.user_id)?.posting_name?.trim() || UNNAMED_MEMBER;
}

// ─── To review ─────────────────────────────────────────────────────────────

type ReportRow = {
  report_id: string;
  target_type: 'chapter' | 'chapter_reply';
  target_id: string;
  reason: string;
  action_taken: string | null;
  created_at: string;
  reporter_user_id: string | null;
};
type PostRow = {
  public_id: string;
  title: string | null;
  slug: string | null;
  body: string | null;
  space_key: string | null;
  removed_at: string | null;
  user_id: string;
  is_journal: boolean;
  posted_anonymously: boolean;
  posted_as_vendor_id: string | null;
};
type CommentRow = {
  reply_id: string;
  body: string;
  removed_at: string | null;
  user_id: string;
  posted_anonymously: boolean;
  posted_as_vendor_id: string | null;
  creator_chapters: { title: string | null; slug: string | null; space_key: string | null } | { title: string | null; slug: string | null; space_key: string | null }[] | null;
};

/** The shop a held comment names: the database's own rule (`article_names_a_supplier`), the one that held it. */
async function shopNamed(admin: Admin, words: string): Promise<DeskRead<string | null>> {
  const { data, error } = await admin.rpc('article_names_a_supplier', { p_text: words });
  if (error) {
    logQueryError('articles desk (shop named)', error);
    return { ok: false };
  }
  return { ok: true, data: (data as string | null) ?? null };
}

/** The open reports on articles and comments, oldest first: the same rows as Admin › Work › User reports. */
export async function readToReview(): Promise<DeskRead<{ items: ReviewItem[]; total: number }>> {
  const admin = createAdminClient();
  const { data, error, count } = await admin
    .from('user_reports')
    .select('report_id, target_type, target_id, reason, action_taken, created_at, reporter_user_id', { count: 'exact' })
    .in('target_type', ['chapter', 'chapter_reply'])
    .eq('status', 'open')
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) {
    logQueryError('articles desk (to review)', error);
    return { ok: false };
  }
  const reports = (data ?? []) as ReportRow[];
  const [posts, comments, spaces] = await Promise.all([
    byIds<PostRow>(
      unique(reports.filter((r) => r.target_type === 'chapter').map((r) => r.target_id)),
      (s) => admin.from('creator_chapters').select('public_id, title, slug, body, space_key, removed_at, user_id, is_journal, posted_anonymously, posted_as_vendor_id').in('public_id', s),
      'reported posts',
    ),
    byIds<CommentRow>(
      unique(reports.filter((r) => r.target_type === 'chapter_reply').map((r) => r.target_id)),
      (s) =>
        admin
          .from('creator_chapter_replies')
          .select('reply_id, body, removed_at, user_id, posted_anonymously, posted_as_vendor_id, creator_chapters!creator_chapter_replies_chapter_id_fkey ( title, slug, space_key )')
          .in('reply_id', s),
      'reported comments',
    ),
    readSpaces(admin),
  ]);
  const post = new Map((posts.ok ? posts.data : []).map((p) => [p.public_id, p]));
  const comment = new Map((comments.ok ? comments.data : []).map((c) => [c.reply_id, c]));
  const writers: Writer[] = [...post.values(), ...[...comment.values()].map((c) => ({ ...c, is_journal: false }))];

  // The words the database's rule reads: a post's title and body, a comment's body.
  const heldWords = new Map<string, string>();
  for (const r of reports) {
    if (r.reason !== 'names_a_supplier') continue;
    const p = post.get(r.target_id);
    const words = r.target_type === 'chapter' ? (p ? `${p.title ?? ''} ${p.body ?? ''}` : null) : comment.get(r.target_id)?.body;
    if (words) heldWords.set(r.report_id, words);
  }
  const named = new Map(await Promise.all([...heldWords].map(async ([id, words]) => [id, await shopNamed(admin, words)] as const)));
  const [people, shopRows] = await Promise.all([
    readPeople(admin, unique([...writers.map((w) => w.user_id), ...reports.map((r) => r.reporter_user_id)])),
    readShops(admin, unique([...writers.map((w) => w.posted_as_vendor_id), ...[...named.values()].map((n) => (n.ok ? n.data : null))])),
  ]);
  const person = new Map((people.ok ? people.data : []).map((p) => [p.user_id, p]));
  const shops = new Map((shopRows.ok ? shopRows.data : []).map((s) => [s.vendor_profile_id, s.business_name?.trim() || 'A shop']));

  const items = reports.map((r): ReviewItem => {
    const isPost = r.target_type === 'chapter';
    const p = isPost ? post.get(r.target_id) : undefined;
    const c = isPost ? undefined : comment.get(r.target_id);
    const parent = Array.isArray(c?.creator_chapters) ? c?.creator_chapters[0] : c?.creator_chapters;
    const writer: Writer | undefined = p ?? (c ? { ...c, is_journal: false } : undefined);
    const at = named.get(r.report_id);
    const shopId = at?.ok ? at.data : null;
    const spaceKey = p?.space_key ?? parent?.space_key ?? null;
    return {
      reportId: r.report_id,
      kind: isPost ? 'article' : 'comment',
      targetId: r.target_id,
      held: r.reason === 'names_a_supplier',
      reason: r.reason,
      words: p ? [p.title, p.body].filter(Boolean).join('\n\n') : (c?.body ?? null),
      unread: isPost ? !posts.ok : !comments.ok,
      removed: Boolean(p?.removed_at ?? c?.removed_at),
      underTitle: parent?.title ?? null,
      underSlug: p?.slug ?? parent?.slug ?? null,
      space: spaceKey && spaces.ok ? (spaces.data.get(spaceKey) ?? null) : null,
      at: r.created_at,
      escalated: Boolean(r.action_taken?.startsWith('Escalated')),
      shop: shopId && shopRows.ok ? { id: shopId, name: shops.get(shopId) ?? 'A shop' } : null,
      shopUnread: Boolean((at && !at.ok) || (shopId && !shopRows.ok)),
      readersSee: writer ? (people.ok && shopRows.ok ? readersSee(writer, person, shops) : null) : null,
      account: writer && people.ok && !writer.is_journal ? accountName(person.get(writer.user_id)) : null,
      accountId: writer && !writer.is_journal ? writer.user_id : null,
      reporter: r.reporter_user_id && people.ok ? accountName(person.get(r.reporter_user_id)) : null,
    };
  });
  return { ok: true, data: { items, total: count ?? items.length } };
}

/**
 * Did this account book this shop on Setnayan (owner pick 6)? Its OWN events (`couple` members, the rule the proof mark
 * uses), never one it only helps on. Asked for one held row, the one that is open. It feeds nothing: no review, no badge.
 */
export async function readBooked(accountId: string, shopId: string): Promise<BookedFact> {
  const admin = createAdminClient();
  const { data: mine, error } = await admin.from('event_members').select('event_id').eq('user_id', accountId).eq('member_type', 'couple');
  if (error) {
    logQueryError('articles desk (booked: events)', error);
    return 'unread';
  }
  const events = unique((mine ?? []).map((m) => m.event_id as string));
  const rows = await byIds<{ status: string }>(
    events,
    (s) =>
      admin
        .from('event_vendors')
        .select('status')
        .in('event_id', s)
        .eq('marketplace_vendor_id', shopId)
        .in('status', [...BOOKED_EVENT_VENDOR_STATUSES]),
    'booked: suppliers',
  );
  return rows.ok ? bookedFact(rows.data.map((r) => r.status)) : 'unread';
}

// ─── All articles ──────────────────────────────────────────────────────────

type ArticleRow = Omit<PostRow, 'body'> & { chapter_id: string; published_at: string | null; held_at: string | null };

/** Comments still up, per article. Read a page at a time, so a busy site is counted whole. */
async function readReplyCounts(admin: Admin): Promise<DeskRead<Map<string, number>>> {
  const counts = new Map<string, number>();
  for (let from = 0; ; from += READ_MAX) {
    const { data, error } = await admin
      .from('creator_chapter_replies')
      .select('chapter_id')
      .is('removed_at', null)
      .order('reply_id')
      .range(from, from + READ_MAX - 1);
    if (error) {
      logQueryError('articles desk (comment counts)', error);
      return { ok: false };
    }
    for (const r of data ?? []) counts.set(r.chapter_id as string, (counts.get(r.chapter_id as string) ?? 0) + 1);
    if ((data ?? []).length < READ_MAX) return { ok: true, data: counts };
  }
}

/** Every article with an address, whatever its state, newest first. No words: the open one is read on its own. */
export async function readAllArticles(now: Date): Promise<DeskRead<{ articles: DeskArticle[]; more: boolean }>> {
  const admin = createAdminClient();
  const [list, reports, spaces, comments] = await Promise.all([
    admin
      .from('creator_chapters')
      .select(
        'chapter_id, public_id, title, slug, space_key, removed_at, held_at, published_at, user_id, is_journal, posted_anonymously, posted_as_vendor_id',
        { count: 'exact' },
      )
      .eq('status', 'published')
      .not('slug', 'is', null)
      .order('published_at', { ascending: false })
      .limit(READ_MAX),
    admin.from('user_reports').select('target_type, target_id').in('target_type', ['chapter', 'chapter_reply']).eq('status', 'open').limit(READ_MAX),
    readSpaces(admin),
    readReplyCounts(admin),
  ]);
  if (list.error || reports.error || !spaces.ok || !comments.ok) {
    if (list.error ?? reports.error) logQueryError('articles desk (all articles)', (list.error ?? reports.error)!);
    return { ok: false };
  }
  const rows = (list.data ?? []) as unknown as ArticleRow[];
  const open = (reports.data ?? []) as { target_type: string; target_id: string }[];
  const [people, shopRows, reported] = await Promise.all([
    readPeople(admin, unique(rows.filter((r) => !r.is_journal && !r.posted_anonymously).map((r) => r.user_id))),
    readShops(admin, unique(rows.map((r) => r.posted_as_vendor_id))),
    byIds<{ reply_id: string; chapter_id: string }>(
      unique(open.filter((o) => o.target_type === 'chapter_reply').map((o) => o.target_id)),
      (s) => admin.from('creator_chapter_replies').select('reply_id, chapter_id').in('reply_id', s),
      'reports under articles',
    ),
  ]);
  if (!people.ok || !shopRows.ok || !reported.ok) return { ok: false };
  const person = new Map(people.data.map((p) => [p.user_id, p]));
  const shops = new Map(shopRows.data.map((s) => [s.vendor_profile_id, s.business_name?.trim() || 'A shop']));
  const under = new Map(reported.data.map((r) => [r.reply_id, r.chapter_id]));
  const reportsOn = new Map<string, number>();
  for (const o of open) {
    const key = o.target_type === 'chapter' ? o.target_id : under.get(o.target_id);
    if (key) reportsOn.set(key, (reportsOn.get(key) ?? 0) + 1);
  }
  return {
    ok: true,
    data: {
      more: (list.count ?? rows.length) > rows.length,
      articles: rows.map((r) => ({
        publicId: r.public_id,
        slug: r.slug,
        title: r.title?.trim() || 'Untitled',
        by: readersSee(r, person, shops),
        own: r.is_journal,
        shop: Boolean(r.posted_as_vendor_id),
        space: r.space_key ? (spaces.data.get(r.space_key) ?? null) : null,
        publishedAt: r.published_at,
        state: deskState({ removedAt: r.removed_at, heldAt: r.held_at, publishedAt: r.published_at }, now),
        replies: comments.data.get(r.chapter_id) ?? 0,
        reports: (reportsOn.get(r.public_id) ?? 0) + (reportsOn.get(r.chapter_id) ?? 0),
      })),
    },
  };
}

/** Who took it down, when and why, from the Admin log. A take-down older than the log reads `null`: not recorded. */
export type DownFact = { reason: string; by: string; at: string } | null;
export type DeskComment = { replyId: string; by: string; words: string; at: string; down: boolean; held: boolean };
export type OpenArticle = {
  words: string;
  tags: string[];
  spaceKey: string | null;
  /** The version that was opened: an edit is kept only on this one. */
  updatedAt: string;
  /** When the team last edited it after it went public. */
  editedAt: string | null;
  /** Null = the count could not be read. */
  helpful: number | null;
  /** Held or reported posts only, for moderation. `undefined` = not shown for this post; null = couldn't read. */
  account: string | null | undefined;
  down: DeskRead<DownFact>;
  comments: DeskRead<{ rows: DeskComment[]; total: number }>;
};

const COMMENTS_MAX = 100;

export async function readOpenArticle(a: DeskArticle): Promise<DeskRead<OpenArticle>> {
  const admin = createAdminClient();
  const { data, error } = await admin.from('creator_chapters').select('chapter_id, body, tags, user_id, is_journal, space_key, updated_at, edited_at').eq('public_id', a.publicId).maybeSingle();
  if (error || !data) {
    if (error) logQueryError('articles desk (one article)', error);
    return { ok: false };
  }
  const chapterId = data.chapter_id as string;
  const [votes, replies, log] = await Promise.all([
    admin.from('article_helpful_votes').select('chapter_id', { count: 'exact', head: true }).eq('chapter_id', chapterId),
    admin
      .from('creator_chapter_replies')
      .select('reply_id, body, created_at, removed_at, held_at, user_id, posted_anonymously, posted_as_vendor_id', { count: 'exact' })
      .eq('chapter_id', chapterId)
      .order('created_at', { ascending: false })
      .limit(COMMENTS_MAX),
    a.state === 'down'
      ? admin
          .from('admin_audit_log')
          .select('reason, actor_user_id, created_at')
          .eq('action', REVIEW_LOG.article.down)
          .eq('target_id', a.publicId)
          .order('created_at', { ascending: false })
          .limit(1)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (votes.error) logQueryError('articles desk (helpful)', votes.error);
  if (replies.error) logQueryError('articles desk (comments)', replies.error);
  if (log.error) logQueryError('articles desk (take-down log)', log.error);
  const rows = (replies.data ?? []) as (Omit<CommentRow, 'creator_chapters'> & { created_at: string; held_at: string | null })[];
  const entry = (log.data ?? [])[0] as { reason: string | null; actor_user_id: string | null; created_at: string } | undefined;
  const showAccount = !data.is_journal && (a.state === 'held' || a.state === 'down' || a.reports > 0);
  const [people, shopRows] = await Promise.all([
    readPeople(admin, unique([...rows.map((r) => r.user_id), entry?.actor_user_id, showAccount ? (data.user_id as string) : null])),
    readShops(admin, unique(rows.map((r) => r.posted_as_vendor_id))),
  ]);
  const person = new Map((people.ok ? people.data : []).map((p) => [p.user_id, p]));
  const shops = new Map((shopRows.ok ? shopRows.data : []).map((s) => [s.vendor_profile_id, s.business_name?.trim() || 'A shop']));
  const reason = parseTakedownReason(entry?.reason);
  return {
    ok: true,
    data: {
      words: (data.body as string | null) ?? '',
      tags: (data.tags as string[] | null) ?? [],
      spaceKey: (data.space_key as string | null) ?? null,
      updatedAt: data.updated_at as string,
      editedAt: (data.edited_at as string | null) ?? null,
      helpful: votes.error ? null : (votes.count ?? 0),
      account: showAccount ? (people.ok ? accountName(person.get(data.user_id as string)) : null) : undefined,
      down: log.error
        ? { ok: false }
        : {
            ok: true,
            data: entry
              ? {
                  reason: reason ? takedownReasonLabel(reason) : 'Not recorded',
                  by: entry.actor_user_id && people.ok ? accountName(person.get(entry.actor_user_id)) : 'Couldn’t read',
                  at: entry.created_at,
                }
              : null,
          },
      comments:
        replies.error || !people.ok || !shopRows.ok
          ? { ok: false }
          : {
              ok: true,
              data: {
                total: replies.count ?? rows.length,
                rows: rows.map((r) => ({
                  replyId: r.reply_id,
                  by: readersSee({ ...r, is_journal: false }, person, shops),
                  words: r.body,
                  at: r.created_at,
                  down: Boolean(r.removed_at),
                  held: Boolean(r.held_at),
                })),
              },
            },
    },
  };
}

/** The eight spaces, in Setnayan's order, for the write form. */
export async function readSpaceChoices(): Promise<DeskRead<{ key: string; name: string }[]>> {
  const { data, error } = await createAdminClient().from('article_spaces').select('space_key, name').order('sort_order');
  if (error) {
    logQueryError('articles desk (space choices)', error);
    return { ok: false };
  }
  return { ok: true, data: (data ?? []).map((s) => ({ key: s.space_key as string, name: s.name as string })) };
}
