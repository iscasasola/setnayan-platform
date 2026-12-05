import { articleHref } from '@/lib/journal-move';
import { InfoTip } from '@/app/_components/info-tip';
import { PillLink, PillTrack } from '@/app/_components/pill-track';
import { EyeOff, Eye, UserX, ArrowUpRight, Check, X } from 'lucide-react';
import { PageMasthead } from '@/app/_components/page-masthead';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { relativeTime } from '@/lib/activity';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { resolveStillRef } from '@/lib/papic-display-ref';
import { resolveReport } from './actions';
import { FormFlash } from '@/app/_components/forms/form-flash';
import { SubmitButton } from '@/app/_components/submit-button';
import { actionButtonClass } from '@/components/action-button-class';
import { BehindAnonymous } from './behind-anonymous';

import { requireAdmin } from '@/lib/admin/require-admin';
import { formatCount } from '@/lib/format-number';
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
    | 'chapter_reply';
  target_id: string;
  reason: string;
  details: string | null;
  status: 'open' | 'actioned' | 'dismissed';
  action_taken: string | null;
  reviewed_at: string | null;
  created_at: string;
};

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
  // 🕶 Filed by the database, not a person (20271378851984): an Anonymous post or reply named a supplier.
  names_a_supplier: 'Anonymous, names a supplier · waiting for a quick look',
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
    new Set(rows.map((r) => r.event_id).filter((v): v is string => Boolean(v))),
  );
  const reporterIds = Array.from(
    new Set(rows.map((r) => r.reporter_user_id).filter((v): v is string => Boolean(v))),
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
            .select('public_id, title, status, user_id, slug, removed_at, is_anonymous, held_at, held_vendor_id')
            .in('public_id', chapterTargetIds)
        : Promise.resolve({ data: [] as { public_id: string; title: string | null; status: string | null; user_id: string | null; slug: string | null; removed_at: string | null; is_anonymous: boolean; held_at: string | null; held_vendor_id: string | null }[], error: null }),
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
    is_anonymous: boolean;
    held_at: string | null;
    held_vendor_id: string | null;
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

  const chapterMeta = new Map<string, { title: string; href: string | null; published: boolean } & Behind>();
  for (const c of chapterRows) {
    const slug = c.user_id ? chapterOwnerSlug.get(c.user_id) ?? null : null;
    chapterMeta.set(c.public_id, {
      title: (c.title ?? '').trim() || 'Untitled chapter',
      // 📰 An article opens at its own address (Build 2); the profile path is the fallback for older rows.
      href: c.slug ? articleHref(c.slug) : slug ? `/u/${slug}/c/${c.public_id}` : null,
      published: c.status === 'published' && !c.removed_at,
      anonymous: Boolean(c.is_anonymous),
      held: Boolean(c.held_at),
      userId: c.user_id,
      heldShopId: c.held_vendor_id,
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
        .select('reply_id, body, removed_at, user_id, is_anonymous, held_at, held_vendor_id, creator_chapters ( slug, title )')
        .in('reply_id', replyTargetIds)
    : { data: [] as unknown[], error: null };
  if (replyLookupError) logQueryError('AdminUserReportsPage (replies lookup)', replyLookupError);
  const replyMeta = new Map<string, { body: string; removed: boolean; href: string | null; title: string | null } & Behind>();
  for (const r of (replyData ?? []) as {
    reply_id: string;
    body: string;
    removed_at: string | null;
    user_id: string | null;
    is_anonymous: boolean;
    held_at: string | null;
    held_vendor_id: string | null;
    creator_chapters: { slug: string | null; title: string | null } | { slug: string | null; title: string | null }[] | null;
  }[]) {
    const parent = Array.isArray(r.creator_chapters) ? r.creator_chapters[0] : r.creator_chapters;
    replyMeta.set(r.reply_id, {
      body: r.body,
      removed: Boolean(r.removed_at),
      href: parent?.slug ? articleHref(parent.slug) : null,
      title: parent?.title ?? null,
      anonymous: Boolean(r.is_anonymous),
      held: Boolean(r.held_at),
      userId: r.user_id,
      heldShopId: r.held_vendor_id,
    });
  }

  /*
    🕶 THE ACCOUNT BEHIND AN ANONYMOUS ROW — admins only, on a held or reported row only (owner 2026-12-05, honesty
    rule 5: "the team sees the account behind a reported or held Anonymous comment, for moderation only"). This page
    is behind the admin layout and requireAdmin; nothing here is sent anywhere else. Read in one batch with the shops
    the held words named. A failed read says so on the row, never a blank.
  */
  const behind = [...chapterMeta.values(), ...replyMeta.values()].filter((m) => m.anonymous);
  const behindUserIds = Array.from(new Set(behind.map((m) => m.userId).filter((v): v is string => Boolean(v))));
  const heldShopIds = Array.from(new Set(behind.map((m) => m.heldShopId).filter((v): v is string => Boolean(v))));
  const [accountsRes, heldShopsRes] = await Promise.all([
    behindUserIds.length
      ? admin.from('users').select('user_id, display_name, email, posting_name').in('user_id', behindUserIds)
      : Promise.resolve({ data: [] as { user_id: string; display_name: string | null; email: string | null; posting_name: string | null }[], error: null }),
    heldShopIds.length
      ? admin.from('vendor_profiles').select('vendor_profile_id, business_name').in('vendor_profile_id', heldShopIds)
      : Promise.resolve({ data: [] as { vendor_profile_id: string; business_name: string | null }[], error: null }),
  ]);
  if (accountsRes.error) logQueryError('AdminUserReportsPage (accounts behind anonymous rows)', accountsRes.error);
  if (heldShopsRes.error) logQueryError('AdminUserReportsPage (shops named by held rows)', heldShopsRes.error);
  const accountLine = new Map<string, string>();
  for (const u of (accountsRes.data ?? []) as { user_id: string; display_name: string | null; email: string | null; posting_name: string | null }[]) {
    accountLine.set(u.user_id, [u.display_name, u.posting_name, u.email].filter(Boolean).join(' · ') || u.user_id);
  }
  const heldShopName = new Map<string, string>();
  for (const v of (heldShopsRes.data ?? []) as { vendor_profile_id: string; business_name: string | null }[]) {
    if (v.business_name) heldShopName.set(v.vendor_profile_id, v.business_name);
  }
  const behindBlock = (m: Behind | undefined) =>
    m && m.anonymous ? (
      <BehindAnonymous
        held={m.held}
        account={m.userId ? accountLine.get(m.userId) ?? (accountsRes.error ? 'Couldn’t read the account' : 'Account not found') : 'Account not found'}
        shop={m.heldShopId ? heldShopName.get(m.heldShopId) ?? (heldShopsRes.error ? 'Couldn’t read the shop' : null) : null}
      />
    ) : null;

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
          output (Play GenAI policy), and public pages (an invitation page,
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
        <p className="rounded-md border border-ink/10 bg-white/70 px-4 py-3 text-sm text-ink/65">
          No reports in this view.
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const meta = r.target_type === 'photo' ? captureMeta.get(r.target_id) : undefined;
            const url = r.target_type === 'photo' ? thumbUrl.get(r.target_id) ?? null : null;
            const heldReport = r.reason === 'names_a_supplier';
            const reporter = heldReport
              ? 'Setnayan held'
              : r.reporter_user_id
                ? reporterName.get(r.reporter_user_id) ?? 'User'
                : r.reporter_guest_id
                  ? 'A guest'
                  : 'Anonymous';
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
                    {reporter} reported {TARGET_PHRASE[r.target_type] ?? `a ${r.target_type}`}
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
                    <p className="text-[12px] text-ink/45 tabular-nums">
                      {r.target_type === 'event' ? 'event' : 'user'} {r.target_id}
                    </p>
                  )}
                  {r.target_type === 'chapter' && (() => {
                    const chap = chapterMeta.get(r.target_id);
                    return (
                      <p className="text-xs text-ink/65">
                        {chap ? (
                          <>
                            <span className="font-medium">“{chap.title}”</span>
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
                              <span className="text-ink/50"> · no longer published</span>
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
                  {r.target_type === 'chapter' && behindBlock(chapterMeta.get(r.target_id))}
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
                  {r.target_type === 'chapter_reply' && behindBlock(replyMeta.get(r.target_id))}
                  {r.target_type === 'ai_output' && (
                    <p className="text-[12px] text-ink/45 tabular-nums">
                      generation {r.target_id}
                    </p>
                  )}
                  {r.details && (
                    <p className="rounded-md border border-ink/10 bg-white/70 px-3 py-2 text-sm text-ink/70">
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
                      {heldReport && (r.target_type === 'chapter' || r.target_type === 'chapter_reply') && (
                        <form action={resolveReport}>
                          <input type="hidden" name="report_id" value={r.report_id} />
                          <input type="hidden" name="action" value="show" />
                          <SubmitButton className={actionButtonClass('brand', { main: true })} pendingLabel="Showing…">
                            <Eye aria-hidden className="h-4 w-4" strokeWidth={2} /> Show it
                          </SubmitButton>
                        </form>
                      )}
                      {r.target_type === 'photo' && (
                        <form action={resolveReport}>
                          <input type="hidden" name="report_id" value={r.report_id} />
                          <input type="hidden" name="action" value="hide" />
                          <SubmitButton
                            className="inline-flex items-center gap-1.5 rounded-md border border-ink/15 bg-white/70 px-3 py-1.5 text-xs font-medium text-ink/80 hover:bg-ink/[0.04]"
                            pendingLabel="Hiding…"
                          >
                            <EyeOff aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Hide content
                          </SubmitButton>
                        </form>
                      )}
                      {/* Chapter "hide" = unfeature (Storytellers PR-D · the
                          S0 seam wired): the resolution atomically clears
                          showcase_featured_at so the chapter drops off the
                          /realstories shelf instantly; it stays published on
                          the creator's own page. */}
                      {r.target_type === 'chapter' && (
                        <form action={resolveReport}>
                          <input type="hidden" name="report_id" value={r.report_id} />
                          <input type="hidden" name="action" value="hide" />
                          <SubmitButton
                            className="inline-flex items-center gap-1.5 rounded-md border border-ink/15 bg-white/70 px-3 py-1.5 text-xs font-medium text-ink/80 hover:bg-ink/[0.04]"
                            pendingLabel="Removing…"
                          >
                            <EyeOff aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Take the article down
                          </SubmitButton>
                        </form>
                      )}
                      {r.target_type === 'chapter_reply' && (
                        <form action={resolveReport}>
                          <input type="hidden" name="report_id" value={r.report_id} />
                          <input type="hidden" name="action" value="hide" />
                          <SubmitButton
                            className="inline-flex items-center gap-1.5 rounded-md border border-ink/15 bg-white/70 px-3 py-1.5 text-xs font-medium text-ink/80 hover:bg-ink/[0.04]"
                            pendingLabel="Removing…"
                          >
                            <EyeOff aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Take the reply down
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
                            className="inline-flex items-center gap-1.5 rounded-md border border-terracotta/30 bg-terracotta/5 px-3 py-1.5 text-xs font-medium text-terracotta-700 hover:bg-terracotta/10"
                            pendingLabel="Blocking…"
                          >
                            <UserX aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Block uploader
                          </SubmitButton>
                        </form>
                      )}
                      <form action={resolveReport}>
                        <input type="hidden" name="report_id" value={r.report_id} />
                        <input type="hidden" name="action" value="escalate" />
                        <SubmitButton
                          className="inline-flex items-center gap-1.5 rounded-md border border-warn-300 bg-warn-50 px-3 py-1.5 text-xs font-medium text-warn-900 hover:bg-warn-100"
                          pendingLabel="Escalating…"
                        >
                          <ArrowUpRight aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Escalate
                        </SubmitButton>
                      </form>
                      {heldReport ? null : (
                      <form action={resolveReport}>
                        <input type="hidden" name="report_id" value={r.report_id} />
                        <input type="hidden" name="action" value="dismiss" />
                        <SubmitButton
                          className="inline-flex items-center gap-1.5 rounded-md border border-ink/15 px-3 py-1.5 text-xs font-medium text-ink/60 hover:bg-ink/[0.04]"
                          pendingLabel="Dismissing…"
                        >
                          <X aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Dismiss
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


/** What the desk keeps about an anonymous target, besides its words. */
type Behind = { anonymous: boolean; held: boolean; userId: string | null; heldShopId: string | null };
