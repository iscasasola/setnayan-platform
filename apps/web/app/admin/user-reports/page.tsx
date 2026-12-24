import Link from 'next/link';
import { isUuid } from '@/lib/is-uuid';
import { articleHref } from '@/lib/journal-move';
import { InfoTip } from '@/app/_components/info-tip';
import { PillLink, PillTrack } from '@/app/_components/pill-track';
import { Eye, EyeOff, UserX, ArrowUpRight, Check, X } from 'lucide-react';
import { actionButtonClass } from '@/components/action-button-class';
import { PageMasthead } from '@/app/_components/page-masthead';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { relativeTime } from '@/lib/activity';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { resolveStillRef } from '@/lib/papic-display-ref';
import { resolveReport } from './actions';
import { PickField } from '@/app/admin/team/_components/team-fields';
import { TAKEDOWN_REASONS, takedownReasonFor } from '@/lib/article-moderation';
import { FormFlash } from '@/app/_components/forms/form-flash';
import { SubmitButton } from '@/app/_components/submit-button';

import { requireAdmin } from '@/lib/admin/require-admin';
import { formatCount } from '@/lib/format-number';
import { EmptyState } from '@/app/_components/states/empty-state';
import { TOPIC_ICON } from '@/lib/topic-icons';
export const metadata = { title: 'User reports · Admin' };
export const dynamic = 'force-dynamic';

/**
 * /admin/user-reports — Setnayan moderator queue for the UGC report path
 * (Apple guideline 1.2 / Google Play UGC). Reports filed against Papic guest
 * gallery photos route here (and to the couple's own surface). Previously
 * reports had no admin destination — this closes that gap.
 *
 * Auth is enforced at the layout level (app/admin/layout.tsx → notFound() for
 * non-admins), same as every other /admin surface.
 */

type ReportRow = {
  report_id: string;
  public_id: string;
  reporter_user_id: string | null;
  reporter_guest_id: string | null;
  // NULL for a public-profile or chapter report (target_type='user_profile' /
  // 'chapter') — those reports are not tied to any event, so only admins see
  // them (couple RLS keys on event).
  event_id: string | null;
  target_type:
    | 'photo'
    | 'comment'
    | 'user'
    | 'ai_output'
    | 'event'
    | 'user_profile'
    | 'chapter'
    | 'vendor'
    | 'chapter_reply'
    | 'group_chat';
  target_id: string;
  reason: string;
  details: string | null;
  status: 'open' | 'actioned' | 'dismissed';
  action_taken: string | null;
  reviewed_at: string | null;
  created_at: string;
};

/** On an article report "Dismiss" says what it does: "Leave it up" (owner 8 Dec 2026, the Articles desk). */
const isArticleReport = (r: ReportRow) => r.target_type === 'chapter' || r.target_type === 'chapter_reply';

type StatusFilter = 'all' | 'open' | 'actioned' | 'dismissed';

const STATUS_LABEL: Record<ReportRow['status'], string> = {
  open: 'Open',
  actioned: 'Actioned',
  dismissed: 'Dismissed',
};
const STATUS_TONE: Record<ReportRow['status'], string> = {
  open: 'bg-warn-100 text-warn-900',
  actioned: 'bg-success-100 text-success-800',
  dismissed: 'bg-ink/10 text-ink/60',
};

const REASON_LABEL: Record<string, string> = {
  // 📰 Articles Stage 1: filed by Setnayan itself when an Anonymous post or reply names a supplier — it is held.
  names_a_supplier: 'Names a supplier · held',
  nudity_sexual: 'Nudity / sexual',
  violence: 'Violence',
  hate_harassment: 'Hate / harassment',
  spam: 'Spam',
  not_my_event: 'Not from this event',
  /*
    ⚖ NOT AN ABUSE REPORT, AND IT MUST NOT READ AS ONE. This is the data
    subject's own objection to a photograph of themselves — RA 10173's right to
    object — filed from their own gallery on the event page, by somebody who
    usually has no account at all. It carries a statutory clock the other five
    do not. Before 20271179297156 there was no word for it and it would have
    arrived as `Other`, indistinguishable from spam.
  */
  remove_my_likeness: 'Asked us to take their photo down (RA 10173)',
  other: 'Other',
};

// How the target reads in the queue. 'ai_output' = a Setnayan AI generation
// (bespoke monogram studio — Google Play GenAI policy reporting path); its
// target_id is a bespoke_monogram_generations.generation_id, no photo
// thumbnail to resolve.
const TARGET_PHRASE: Record<ReportRow['target_type'], string> = {
  photo: 'a photo',
  comment: 'a comment',
  user: 'a user',
  ai_output: 'an AI-generated result',
  // Public-page targets (social-share follow-through #8 / profile #7c /
  // Storytellers S0 safety floor).
  event: 'this event page',
  user_profile: 'a public profile',
  chapter: 'an article',
  vendor: 'a supplier’s shop',
  chapter_reply: 'a reply under an article',
  group_chat: 'a group chat',
};
const TARGET_SHORT: Record<ReportRow['target_type'], string> = {
  photo: 'photo',
  comment: 'comment',
  user: 'user',
  ai_output: 'AI output',
  event: 'event page',
  user_profile: 'profile',
  chapter: 'article',
  vendor: 'shop',
  chapter_reply: 'reply',
  group_chat: 'group chat',
};

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'actioned', label: 'Actioned' },
  { value: 'dismissed', label: 'Dismissed' },
  { value: 'all', label: 'All' },
];

function normalizeStatus(raw: string): StatusFilter {
  return (['all', 'open', 'actioned', 'dismissed'] as const).includes(raw as StatusFilter)
    ? (raw as StatusFilter)
    : 'open';
}

export default async function AdminUserReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdmin();
  const search = await searchParams;
  const status = normalizeStatus(search.status ?? 'open');

  const admin = createAdminClient();

  let listQuery = admin
    .from('user_reports')
    .select(
      'report_id, public_id, reporter_user_id, reporter_guest_id, event_id, target_type, target_id, reason, details, status, action_taken, reviewed_at, created_at',
    )
    .order('created_at', { ascending: false })
    .limit(200);
  if (status !== 'all') listQuery = listQuery.eq('status', status);
  const { data: listData, error: listError } = await listQuery;
  if (listError) logQueryError('AdminUserReportsPage (user_reports)', listError);
  const rows = (listData ?? []) as ReportRow[];

  // Resolve context: event names, reporter names, and a thumbnail for each
  // photo target. One parallel batch keyed on the visible page.
  const eventIds = Array.from(
    // The reported event too: its row named it by its id, never by its name.
    new Set(rows.flatMap((r) => [r.event_id, r.target_type === 'event' ? r.target_id : null]).filter(isUuid)),
  );
  const reporterIds = Array.from(
    // And the person whose profile was reported.
    new Set(rows.flatMap((r) => [r.reporter_user_id, r.target_type === 'user_profile' ? r.target_id : null]).filter(isUuid)),
  );
  const photoTargetIds = Array.from(
    new Set(rows.filter((r) => r.target_type === 'photo').map((r) => r.target_id)),
  );
  // Chapter reports (Storytellers S0) carry the chapter's public_id (S89C-…);
  // resolve title + owner so the queue can label the row and deep-link to the
  // live page /u/[slug]/c/[public_id].
  const chapterTargetIds = Array.from(
    new Set(rows.filter((r) => r.target_type === 'chapter').map((r) => r.target_id)),
  );

  const [
    { data: eventData, error: eventLookupError },
    { data: reporterData, error: reporterLookupError },
    { data: captureData, error: captureLookupError },
    { data: chapterData, error: chapterLookupError },
    { data: seatPhotoData, error: seatPhotoLookupError },
  ] = await Promise.all([
      eventIds.length
        ? admin.from('events').select('event_id, display_name').in('event_id', eventIds)
        : Promise.resolve({ data: [] as { event_id: string; display_name: string | null }[], error: null }),
      reporterIds.length
        ? admin.from('users').select('user_id, display_name, email').in('user_id', reporterIds)
        : Promise.resolve({ data: [] as { user_id: string; display_name: string | null; email: string | null }[], error: null }),
      photoTargetIds.length
        ? admin
            .from('papic_guest_captures')
            // Derivative + type + full_res_dropped_at columns so the reported
            // thumbnail resolves to a still (poster for a clip, thumb/display for
            // a photo) and survives the 90-day full-res drop.
            .select(
              'capture_id, r2_object_key, display_r2_key, thumb_r2_key, poster_r2_key, media_type, full_res_dropped_at, hidden_at',
            )
            .in('capture_id', photoTargetIds)
        : Promise.resolve({
            data: [] as {
              capture_id: string;
              r2_object_key: string | null;
              display_r2_key: string | null;
              thumb_r2_key: string | null;
              poster_r2_key: string | null;
              media_type: string | null;
              full_res_dropped_at: string | null;
              hidden_at: string | null;
            }[],
            error: null,
          }),
      chapterTargetIds.length
        ? admin
            .from('creator_chapters')
            .select('public_id, title, body, status, user_id, slug, removed_at, posted_anonymously, held_at')
            .in('public_id', chapterTargetIds)
        : Promise.resolve({ data: [] as { public_id: string; title: string | null; body: string | null; status: string | null; user_id: string | null; slug: string | null; removed_at: string | null; posted_anonymously: boolean; held_at: string | null }[], error: null }),
      /*
        A 'photo' report can name a SEAT photograph (papic_photos) — every
        picture the Story is built from, and what a guest's "take this down"
        from the story usually points at. Looked up only in the guest camera's
        table, those rows had no picture and no "hidden" state here.
      */
      photoTargetIds.length
        ? admin
            .from('papic_photos')
            .select(
              'photo_id, r2_object_key, display_r2_key, thumb_r2_key, poster_r2_key, photo_type, full_res_dropped_at, hidden_at',
            )
            .in('photo_id', photoTargetIds)
        : Promise.resolve({
            data: [] as {
              photo_id: string;
              r2_object_key: string | null;
              display_r2_key: string | null;
              thumb_r2_key: string | null;
              poster_r2_key: string | null;
              photo_type: string | null;
              full_res_dropped_at: string | null;
              hidden_at: string | null;
            }[],
            error: null,
          }),
    ]);

  const eventName = new Map<string, string>();
  for (const e of eventData ?? [])
    eventName.set(e.event_id, ((e.display_name as string | null) ?? '').trim() || 'Untitled event');

  const reporterName = new Map<string, string>();
  for (const u of reporterData ?? [])
    reporterName.set(
      u.user_id,
      ((u.display_name as string | null) ?? '').trim() ||
        ((u.email as string | null) ?? '').trim() ||
        'Unknown',
    );

  const captureMeta = new Map<string, { ref: string | null; hidden: boolean }>();
  for (const c of captureData ?? [])
    captureMeta.set(c.capture_id, {
      ref: resolveStillRef({
        media_type: c.media_type,
        r2_object_key: c.r2_object_key,
        display_r2_key: c.display_r2_key,
        thumb_r2_key: c.thumb_r2_key,
        poster_r2_key: c.poster_r2_key,
        full_res_dropped_at: c.full_res_dropped_at,
      }),
      hidden: Boolean(c.hidden_at),
    });
  for (const p of seatPhotoData ?? [])
    captureMeta.set(p.photo_id, {
      ref: resolveStillRef({
        photo_type: p.photo_type,
        r2_object_key: p.r2_object_key,
        display_r2_key: p.display_r2_key,
        thumb_r2_key: p.thumb_r2_key,
        poster_r2_key: p.poster_r2_key,
        full_res_dropped_at: p.full_res_dropped_at,
      }),
      hidden: Boolean(p.hidden_at),
    });

  // 🔑 A refused lookup is not a fact about the thing looked up: a failed chapter
  // read used to say "Chapter no longer exists" about a chapter that does.
  for (const [what, err] of [
    ['events', eventLookupError],
    ['reporters', reporterLookupError],
    ['captures', captureLookupError],
    ['chapters', chapterLookupError],
    ['seat photos', seatPhotoLookupError],
  ] as const) {
    if (err) logQueryError(`AdminUserReportsPage (${what} lookup)`, err);
  }
  const chapterLookupFailed = Boolean(chapterLookupError);

  // Chapter meta: title + a deep link to the live page (needs the owner's
  // profile slug). One extra batched users read keyed on the chapters found.
  const chapterRows = (chapterData ?? []) as {
    public_id: string;
    title: string | null;
    status: string | null;
    user_id: string | null;
    slug: string | null;
    removed_at: string | null;
    body: string | null;
    posted_anonymously: boolean;
    held_at: string | null;
  }[];
  const chapterOwnerIds = Array.from(
    new Set(chapterRows.map((c) => c.user_id).filter((v): v is string => Boolean(v))),
  );
  const { data: chapterOwnerData } = chapterOwnerIds.length
    ? await admin.from('users').select('user_id, slug').in('user_id', chapterOwnerIds)
    : { data: [] as { user_id: string; slug: string | null }[] };
  const chapterOwnerSlug = new Map<string, string | null>();
  for (const u of chapterOwnerData ?? [])
    chapterOwnerSlug.set(u.user_id, (u.slug as string | null) ?? null);

  const chapterMeta = new Map<
    string,
    { title: string; href: string | null; published: boolean; body: string | null; anonymous: boolean; held: boolean; userId: string | null }
  >();
  for (const c of chapterRows) {
    const slug = c.user_id ? chapterOwnerSlug.get(c.user_id) ?? null : null;
    chapterMeta.set(c.public_id, {
      title: (c.title ?? '').trim() || 'Untitled chapter',
      // 📰 An article opens at its own address (Build 2); the profile path is the fallback for older rows.
      href: c.slug ? articleHref(c.slug) : slug ? `/u/${slug}/c/${c.public_id}` : null,
      published: c.status === 'published' && !c.removed_at && !c.held_at,
      body: c.body,
      anonymous: Boolean(c.posted_anonymously),
      held: Boolean(c.held_at),
      userId: c.user_id,
    });
  }

  /*
    📰 REPLY REPORTS (Build 2): the moderator reads the reply's own words and the article it sits under, so
    "Remove reply" is decided on what was actually written. A failed read says so — never "no longer exists".
  */
  const replyTargetIds = Array.from(
    new Set(rows.filter((r) => r.target_type === 'chapter_reply').map((r) => r.target_id)),
  );
  const { data: replyData, error: replyLookupError } = replyTargetIds.length
    ? await admin
        .from('creator_chapter_replies')
        .select('reply_id, body, removed_at, user_id, posted_anonymously, held_at, creator_chapters ( slug, title )')
        .in('reply_id', replyTargetIds)
    : { data: [] as unknown[], error: null };
  if (replyLookupError) logQueryError('AdminUserReportsPage (replies lookup)', replyLookupError);
  const replyMeta = new Map<
    string,
    { body: string; removed: boolean; href: string | null; title: string | null; anonymous: boolean; held: boolean; userId: string }
  >();
  for (const r of (replyData ?? []) as {
    reply_id: string;
    body: string;
    removed_at: string | null;
    user_id: string;
    posted_anonymously: boolean;
    held_at: string | null;
    creator_chapters: { slug: string | null; title: string | null } | { slug: string | null; title: string | null }[] | null;
  }[]) {
    const parent = Array.isArray(r.creator_chapters) ? r.creator_chapters[0] : r.creator_chapters;
    replyMeta.set(r.reply_id, {
      body: r.body,
      removed: Boolean(r.removed_at),
      href: parent?.slug ? articleHref(parent.slug) : null,
      title: parent?.title ?? null,
      anonymous: Boolean(r.posted_anonymously),
      held: Boolean(r.held_at),
      userId: r.user_id,
    });
  }

  /*
    🕶 THE ACCOUNT BEHIND AN ANONYMOUS POST OR REPLY (Articles Stage 1, drawing 5 Dec "What the team sees"). Readers
    never see it; a Setnayan admin sees it here, on a held or reported row only, for moderation only. A failed read
    says "Couldn’t read", never a blank that looks like "nobody".
  */
  const anonymousAccountIds = Array.from(
    new Set(
      [...chapterMeta.values(), ...replyMeta.values()]
        .filter((m) => m.anonymous && m.userId)
        .map((m) => m.userId as string),
    ),
  );
  const { data: accountData, error: accountError } = anonymousAccountIds.length
    ? await admin.from('users').select('user_id, display_name, posting_name, email').in('user_id', anonymousAccountIds)
    : { data: [] as { user_id: string; display_name: string | null; posting_name: string | null; email: string | null }[], error: null };
  if (accountError) logQueryError('AdminUserReportsPage (anonymous accounts)', accountError);
  const accountName = new Map<string, string>();
  for (const u of (accountData ?? []) as { user_id: string; display_name: string | null; posting_name: string | null; email: string | null }[]) {
    accountName.set(u.user_id, [u.display_name ?? u.email ?? 'No name', u.posting_name].filter(Boolean).join(' · '));
  }
  const anonymousTarget = (r: ReportRow) => {
    const m = r.target_type === 'chapter' ? chapterMeta.get(r.target_id) : r.target_type === 'chapter_reply' ? replyMeta.get(r.target_id) : undefined;
    if (!m || !m.anonymous) return null;
    return {
      held: m.held,
      account: m.userId ? accountName.get(m.userId) ?? (accountError ? 'Couldn’t read' : 'Account not found') : 'Account not found',
    };
  };

  /*
    👥 GROUP CHAT REPORTS: the group's name and its event, never its messages (`lint:chat-guard` — staff do not read
    chats). The report itself names no event, because an event's hosts could then read who reported them.
  */
  const groupTargetIds = Array.from(
    new Set(rows.filter((r) => r.target_type === 'group_chat').map((r) => r.target_id)),
  );
  const { data: groupData, error: groupLookupError } = groupTargetIds.length
    ? await admin
        .from('chat_threads')
        .select('thread_id, group_name, events ( display_name )')
        .eq('kind', 'group')
        .in('thread_id', groupTargetIds)
    : { data: [] as unknown[], error: null };
  if (groupLookupError) logQueryError('AdminUserReportsPage (group chats lookup)', groupLookupError);
  const groupMeta = new Map<string, { name: string; event: string }>();
  for (const g of (groupData ?? []) as {
    thread_id: string;
    group_name: string | null;
    events: { display_name: string | null } | { display_name: string | null }[] | null;
  }[]) {
    const event = Array.isArray(g.events) ? g.events[0] : g.events;
    groupMeta.set(g.thread_id, {
      name: g.group_name ?? 'Group chat',
      event: (event?.display_name ?? '').trim() || 'Untitled event',
    });
  }

  const thumbEntries = await Promise.all(
    [...captureMeta.keys()].map(async (id) => {
      const ref = captureMeta.get(id)?.ref ?? null;
      return [id, ref ? await displayUrlForStoredAsset(ref) : null] as const;
    }),
  );
  const thumbUrl = new Map<string, string | null>();
  for (const [id, url] of thumbEntries) thumbUrl.set(id, url);

  const openCount = rows.filter((r) => r.status === 'open').length;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* The page starts at its content.
          ⚖ The sentence survives: it names the four things a press here can do
          to somebody — hide their photo, block them for that event, escalate
          to legal, or dismiss — and it discloses the 200-row cap. */}
      <PageMasthead title="User reports" />
      <div className="mb-6">
        <div>
          <InfoTip label="What this page does" align="start" labelClassName="text-[13px] font-semibold text-ink/70">
            Reports filed against guest Memories content (Papic), Setnayan AI
          output (Play GenAI policy), group chats, and public pages (an invitation page,
          a profile, or a creator chapter). Hide the photo, block the uploader
          for that event, escalate for owner/legal review, or dismiss. The
          latest 200 matching the filter, newest first.
          </InfoTip>
        </div>
      </div>

      <PillTrack className="mb-4">
        {STATUS_FILTERS.map((f) => (
          <PillLink key={f.value} on={status === f.value} href={`/admin/user-reports?status=${f.value}`} aria-current={status === f.value ? 'page' : undefined} className="px-3">
            {f.label}
            {f.value === 'open' && openCount > 0 ? ` · ${formatCount(openCount)}` : ''}
          </PillLink>
        ))}
      </PillTrack>

      {listError && (
        <FormFlash tone="error">
          Reports couldn&apos;t load right now. We&apos;ve logged the issue —
          refresh in a moment.
        </FormFlash>
      )}

      {listError ? null : rows.length === 0 ? (
        <EmptyState Icon={TOPIC_ICON.report} title="No reports in this view" blurb="A report filed by anyone, or a hold Setnayan files, lands here." readPermitted />
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const meta = r.target_type === 'photo' ? captureMeta.get(r.target_id) : undefined;
            const url = r.target_type === 'photo' ? thumbUrl.get(r.target_id) ?? null : null;
            const reporter = r.reporter_user_id
              ? reporterName.get(r.reporter_user_id) ?? 'User'
              : r.reporter_guest_id
                ? 'A guest'
                : 'Anonymous';
            // A hold is filed by Setnayan itself (names_a_supplier), not by a person.
            const filedBy = r.reason === 'names_a_supplier' ? 'Setnayan held' : `${reporter} reported`;
            return (
              <li
                key={r.report_id}
                className="flex flex-col gap-4 bg-surface py-4 sm:flex-row border-t border-ink/10"
              >
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-ink/[0.04]">
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={url}
                      alt="Reported content"
                      className={`h-full w-full object-cover ${meta?.hidden ? 'opacity-40 grayscale' : ''}`}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-center text-[12px] text-ink/40">
                      {TARGET_SHORT[r.target_type] ?? r.target_type}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[12px] font-medium ${STATUS_TONE[r.status]}`}
                    >
                      {STATUS_LABEL[r.status]}
                    </span>
                    <span className="rounded-full bg-terracotta/10 px-2 py-0.5 text-[12px] font-medium text-terracotta-700">
                      {REASON_LABEL[r.reason] ?? r.reason}
                    </span>
                    {meta?.hidden && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-ink/10 px-2 py-0.5 text-[12px] text-ink/60">
                        <EyeOff aria-hidden className="h-3 w-3" strokeWidth={2} /> Hidden
                      </span>
                    )}
                    <span className="text-[12px] text-ink/45 tabular-nums">{r.public_id}</span>
                  </div>
                  <p className="text-sm text-ink/80">
                    {filedBy}{' '}
                    {TARGET_PHRASE[r.target_type] ?? `a ${r.target_type}`}
                    {r.event_id ? (
                      <>
                        {' in '}
                        <span className="font-medium">
                          {eventName.get(r.event_id) ?? 'an event'}
                        </span>
                      </>
                    ) : null}
                    {' · '}
                    <span className="text-ink/50">{relativeTime(r.created_at)}</span>
                  </p>
                  {(r.target_type === 'event' || r.target_type === 'user_profile') && (
                    <p className="text-xs text-ink/65">
                      {r.target_type === 'event' ? 'Event' : 'Profile'}:{' '}
                      {(() => {
                        const name = r.target_type === 'event' ? eventName.get(r.target_id) : reporterName.get(r.target_id);
                        const failed = r.target_type === 'event' ? eventLookupError : reporterLookupError;
                        if (!name) return <span className="text-ink/50">{failed ? 'couldn’t look it up' : 'no longer exists'}</span>;
                        return (
                          <Link
                            href={`/admin/${r.target_type === 'event' ? 'events' : 'users'}/${r.target_id}`}
                            className="sn-hit relative font-medium underline underline-offset-2 hover:text-terracotta-700"
                          >
                            {name}
                          </Link>
                        );
                      })()}
                    </p>
                  )}
                  {r.target_type === 'chapter' && (() => {
                    const chap = chapterMeta.get(r.target_id);
                    return (
                      <p className="text-xs text-ink/65">
                        {chap ? (
                          <>
                            <span className="font-medium">“{chap.title}”</span>
                            {chap.anonymous && chap.body ? (
                              <span className="block text-ink/75">{chap.body.slice(0, 280)}</span>
                            ) : null}
                            {chap.href && chap.published ? (
                              <>
                                {' · '}
                                <a
                                  href={chap.href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline underline-offset-2 hover:text-terracotta-700"
                                >
                                  Open chapter page
                                </a>
                              </>
                            ) : (
                              <span className="text-ink/50">{chap.held ? ' · held, not shown yet' : ' · no longer published'}</span>
                            )}
                          </>
                        ) : (
                          <span className="text-ink/50">
                            {chapterLookupFailed ? 'Couldn’t look up this chapter' : 'Chapter no longer exists'}
                          </span>
                        )}
                        {' '}
                        <span className="text-[12px] text-ink/45 tabular-nums">{r.target_id}</span>
                      </p>
                    );
                  })()}
                  {r.target_type === 'chapter_reply' && (() => {
                    const rep = replyMeta.get(r.target_id);
                    return (
                      <p className="text-xs text-ink/65">
                        {rep ? (
                          <>
                            <span className="font-medium">“{rep.body.slice(0, 280)}”</span>
                            {rep.removed ? <span className="text-ink/50"> · already taken down</span> : null}
                            {rep.href ? (
                              <>
                                {' · under '}
                                <a href={rep.href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-terracotta-700">
                                  {rep.title ?? 'the article'}
                                </a>
                              </>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-ink/50">
                            {replyLookupError ? 'Couldn’t look up this reply' : 'Reply no longer exists'}
                          </span>
                        )}
                      </p>
                    );
                  })()}
                  {r.target_type === 'group_chat' && (() => {
                    const g = groupMeta.get(r.target_id);
                    return (
                      <p className="text-xs text-ink/65">
                        {g ? (
                          <>
                            <span className="font-medium">“{g.name}”</span> · {g.event}
                          </>
                        ) : (
                          <span className="text-ink/50">
                            {groupLookupError ? 'Couldn’t look up this group' : 'Group no longer exists'}
                          </span>
                        )}
                      </p>
                    );
                  })()}
                  {r.target_type === 'ai_output' && (
                    <p className="text-[12px] text-ink/45 tabular-nums">
                      generation {r.target_id}
                    </p>
                  )}
                  {(() => {
                    const anon = anonymousTarget(r);
                    if (!anon) return null;
                    return (
                      <dl className="text-xs text-ink/70 [&>div+div]:border-t [&>div+div]:border-ink/10" data-anonymous-account>
                        <div className="flex justify-between gap-3 py-1.5">
                          <dt>{r.status === 'open' ? 'Readers see' : 'Readers saw'}</dt>
                          <dd className="font-medium text-ink">Anonymous</dd>
                        </div>
                        <div className="flex justify-between gap-3 py-1.5">
                          <dt>Account, for moderation only</dt>
                          <dd className="font-medium text-ink">{anon.account}</dd>
                        </div>
                        {r.reason === 'names_a_supplier' ? (
                          <div className="flex justify-between gap-3 py-1.5">
                            <dt>Counts toward the supplier’s reviews or badges</dt>
                            <dd className="font-medium text-ink">Never</dd>
                          </div>
                        ) : null}
                      </dl>
                    );
                  })()}
                  {r.details && (
                    <p className="text-sm text-ink/70 [overflow-wrap:anywhere]">
                      “{r.details}”
                    </p>
                  )}
                  {/* A8·F-15: an escalated report stays open, so its note shows on an open row too. */}
                  {r.action_taken && (
                    <p className="text-xs text-ink/55">
                      {r.action_taken}
                      {r.reviewed_at ? ` · ${relativeTime(r.reviewed_at)}` : ''}
                    </p>
                  )}

                  {r.status === 'open' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {/* 📰 A held comment: Show it lifts the hold (it stays Anonymous); the take-down below hides it. */}
                      {r.reason === 'names_a_supplier' && anonymousTarget(r)?.held ? (
                        <form action={resolveReport}>
                          <input type="hidden" name="report_id" value={r.report_id} />
                          <input type="hidden" name="action" value="show" />
                          <SubmitButton className={actionButtonClass('brand', { main: true })} pendingLabel="Showing…">
                            <Eye aria-hidden strokeWidth={2} /> <span className="lbl">Show it</span>
                          </SubmitButton>
                        </form>
                      ) : null}
                      {r.target_type === 'photo' && (
                        <form action={resolveReport}>
                          <input type="hidden" name="report_id" value={r.report_id} />
                          <input type="hidden" name="action" value="hide" />
                          <SubmitButton
                            className={actionButtonClass('neutral')}
                            pendingLabel="Hiding…"
                          >
                            <EyeOff aria-hidden strokeWidth={2} /> <span className="lbl">Hide content</span>
                          </SubmitButton>
                        </form>
                      )}
                      {/* 📰 Taken down with a reason, and the writer is told it on their bell (owner 8 Dec 2026, picks 1 and 3). */}
                      {(r.target_type === 'chapter' || r.target_type === 'chapter_reply') && (
                        <form action={resolveReport} className="flex w-full flex-wrap items-end gap-2" data-take-down="">
                          <input type="hidden" name="report_id" value={r.report_id} />
                          <input type="hidden" name="action" value="hide" />
                          <div className="w-full sm:w-auto">
                            <PickField fieldName="writer_reason" label="Reason, told to the writer" options={TAKEDOWN_REASONS} initial={takedownReasonFor(r.reason)} data="writer-reason" />
                          </div>
                          <SubmitButton className={actionButtonClass('neutral')} pendingLabel="Taking down…">
                            <EyeOff aria-hidden strokeWidth={2} /> <span className="lbl">{r.target_type === 'chapter' ? 'Take the article down' : 'Take the reply down'}</span>
                          </SubmitButton>
                        </form>
                      )}
                      {/* Block resolves a GUEST uploader — only meaningful for
                          photo/user targets. An ai_output target is a Setnayan
                          AI generation; there is no uploader to block. */}
                      {(r.target_type === 'photo' || r.target_type === 'user') && (
                        <form action={resolveReport}>
                          <input type="hidden" name="report_id" value={r.report_id} />
                          <input type="hidden" name="action" value="block" />
                          <SubmitButton
                            className={actionButtonClass('danger')}
                            pendingLabel="Blocking…"
                          >
                            <UserX aria-hidden strokeWidth={2} /> <span className="lbl">Block uploader</span>
                          </SubmitButton>
                        </form>
                      )}
                      <form action={resolveReport}>
                        <input type="hidden" name="report_id" value={r.report_id} />
                        <input type="hidden" name="action" value="escalate" />
                        <SubmitButton
                          className={actionButtonClass('neutral', { quiet: true })}
                          pendingLabel="Escalating…"
                        >
                          <ArrowUpRight aria-hidden strokeWidth={2} /> <span className="lbl">Escalate</span>
                        </SubmitButton>
                      </form>
                      {r.reason === 'names_a_supplier' ? null : (
                      <form action={resolveReport}>
                        <input type="hidden" name="report_id" value={r.report_id} />
                        <input type="hidden" name="action" value="dismiss" />
                        <SubmitButton
                          className={actionButtonClass('neutral', { quiet: true })}
                          pendingLabel={isArticleReport(r) ? 'Leaving it up…' : 'Dismissing…'}
                        >
                          <X aria-hidden strokeWidth={2} /> <span className="lbl">{isArticleReport(r) ? 'Leave it up' : 'Dismiss'}</span>
                        </SubmitButton>
                      </form>
                      )}
                    </div>
                  )}
                  {r.status !== 'open' && (
                    <p className="inline-flex items-center gap-1.5 pt-1 text-xs font-medium text-success-700">
                      <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Resolved
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-6">
        <InfoTip label="Why this exists" align="start" labelClassName="text-[13px] font-semibold text-ink/70">
          Both app stores require a way for anyone to report content and for us to act
        on it. This queue is that promise &mdash; leaving it unattended is a store
        compliance problem, not only a moderation one.
        </InfoTip>
      </div>
    </div>
  );
}
