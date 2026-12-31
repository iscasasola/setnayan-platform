import { papicCardHref } from '@/lib/papic-home-href';
import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import Link from 'next/link';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { logQueryError } from '@/lib/supabase/error-detect';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { ShieldCheck, ShieldAlert, EyeOff, Eye, Flag, UserX, CheckCircle2, Camera, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { reScreenStuckCaptures } from '@/lib/nsfw-screen';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { eventPapicGuestAccess } from '@/lib/papic-guest';
import { eventPapicActive } from '@/lib/papic-seats';
import { eventKwentoEnabled } from '@/lib/kwento-access';
import { fetchPlatformSettings } from '@/lib/platform-settings';
import { KwentoQueue } from './_components/kwento-queue';
import {
  reportCapture,
  setCaptureHidden,
  blockUploader,
  unblockUploader,
  approveScreenedCapture,
  setSeatPhotoHidden,
  deletePhotoForever,} from './actions';
import { SubmitButton } from '@/app/_components/submit-button';
import { PageMasthead } from '@/app/_components/page-masthead';
import { StayConfirmForm, StayForm } from '@/app/_components/stay-form';

import { InfoTip } from '@/app/_components/info-tip';
import { PostedPick } from '@/app/dashboard/[eventId]/_components/posted-pick';
export const metadata = { title: 'Photo moderation · Papic' };
export const dynamic = 'force-dynamic';

const REASON_OPTIONS: { value: string; label: string }[] = [
  { value: 'nudity_sexual', label: 'Nudity / sexual content' },
  { value: 'violence', label: 'Violence' },
  { value: 'hate_harassment', label: 'Hate / harassment' },
  { value: 'spam', label: 'Spam' },
  { value: 'not_my_event', label: 'Not from this event' },
  { value: 'other', label: 'Something else' },
];

/**
 * /dashboard/[eventId]/studio/papic/moderation — couple-side UGC moderation
 * for the Papic guest gallery (Apple guideline 1.2 / Google Play UGC). Lists
 * every guest capture with three host actions:
 *   · Hide      — drops the photo out of the gallery (papic_guest_captures.hidden_at)
 *   · Report    — files a user_reports row routed to Setnayan admins too
 *   · Block     — event-scoped block of the uploading guest's camera
 * Plus a blocked-guests panel to lift a block. Reports are no longer a dead end
 * — they reach the /admin/user-reports queue.
 */
export default async function PapicModerationPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { eventId } = await params;
  const search = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const supabase = await createClient();
  const { data: membership, error: membershipError } = await supabase
    .from('event_members')
    .select('member_type')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();
  // ⚠ the viewer's membership. Absence DENIES rather than renders.
  if (membershipError) {
    logQueryError('PapicModerationPage.membership', membershipError, { eventId }, 'graceful_degrade');
  }
  if (!membership || membership.member_type !== 'couple') {
    redirect(`/dashboard/${eventId}`);
  }

  // Cron-free self-heal: re-screen any capture stuck in 'unscreened' (a
  // capture-time screen that dropped fail-open) so it stops being permanently
  // invisible on the guest allowlist surfaces. Bounded + never throws.
  after(() => reScreenStuckCaptures(eventId));

  const admin = createAdminClient();

  // 🔴 THREE STATES. A failed check used to read as "Papic is not on", and the
  // couple was told their guests' photos would appear "once Papic is on" for a
  // celebration where it already was.
  const guestAccess = await eventPapicGuestAccess(await eventEntitlementClient(eventId), eventId);

  // Kwento is FREE for every event (owner 2026-08-21: "kwento is free").
  // `eventKwentoEnabled` still runs — it routes through `eventSkuActive`, which
  // short-circuits on FREE_FOR_ALL_SKUS, so it now answers true for everyone and
  // the grandfathering branch inside it is moot rather than wrong.
  // Kwento remains a Papic ADD-ON (owner 2026-06-26): it writes words onto Papic
  // photos, so Papic must be set up first. That prerequisite is unchanged and is
  // the only reason the queue is ever withheld now.
  // 🪤 `formatV2Sku('KWENTO')` and `fetchPlatformSettings` are GONE from this
  // batch, not left unused: the row is deactivated, so the lookup returns null
  // and its `?? 500` fallback would have quoted a price for a free feature.
  const [ownsKwento, papicActive] = await Promise.all([
    eventKwentoEnabled(await eventEntitlementClient(eventId), eventId),
    eventPapicActive(await eventEntitlementClient(eventId), eventId),
  ]);
  // Captures (newest first), the blocked-guest list, any open reports, and the
  // NSFW-screened (auto-filtered) captures from BOTH capture tables — one
  // parallel batch.
  const [
    { data: captures, error: capturesError },
    { data: blocks, error: blocksError },
    { data: reports, error: reportsError },
    { data: screenedGuest, error: screenedGuestError },
    { data: screenedSeat, error: screenedSeatError },
    { data: seatPhotos, error: seatPhotosError },
  ] = await Promise.all([
    admin
      .from('papic_guest_captures')
      .select('capture_id, guest_id, r2_object_key, captured_at, hidden_at')
      .eq('event_id', eventId)
      // One its own guest deleted is gone for the hosts too (owner 25 Dec 2026): there is nothing left to un-hide.
      .is('guest_deleted_at', null)
      .order('captured_at', { ascending: false })
      .limit(200),
    admin
      .from('event_blocked_users')
      .select('blocked_guest_id, reason, created_at')
      .eq('event_id', eventId),
    admin
      .from('user_reports')
      .select('target_id, status')
      .eq('event_id', eventId)
      .eq('target_type', 'photo'),
    admin
      .from('papic_guest_captures')
      .select('capture_id, guest_id, r2_object_key, captured_at')
      .eq('event_id', eventId)
      .eq('moderation_state', 'nsfw_blocked')
      .order('captured_at', { ascending: false })
      .limit(100),
    admin
      .from('papic_photos')
      .select('photo_id, r2_object_key, captured_at, photo_type, poster_r2_key')
      .eq('event_id', eventId)
      .eq('moderation_state', 'nsfw_blocked')
      .order('captured_at', { ascending: false })
      .limit(100),
    // ⚠ EVERY seat photo, not just the auto-screened ones. Owner-locked
    // 2026-08-07: "host can delete any photo and that's it." The host could
    // already hide any GUEST upload, but seat photos — the main Papic captures,
    // and how a vendor or coordinator shoots — were only visible here when the
    // NSFW filter had already flagged them, and could not be hidden at all.
    admin
      .from('papic_photos')
      .select('photo_id, r2_object_key, captured_at, photo_type, hidden_at')
      .eq('event_id', eventId)
      .is('guest_deleted_at', null)
      .order('captured_at', { ascending: false })
      .limit(200),
  ]);
  if (capturesError) {
    logQueryError('PapicModerationPage.captures', capturesError, { event_id: eventId }, 'graceful_degrade');
  }
  if (blocksError) {
    logQueryError('PapicModerationPage.blocks', blocksError, { event_id: eventId }, 'graceful_degrade');
  }
  if (reportsError) {
    logQueryError('PapicModerationPage.reports', reportsError, { event_id: eventId }, 'graceful_degrade');
  }
  if (screenedGuestError) {
    logQueryError('PapicModerationPage.screenedGuest', screenedGuestError, { event_id: eventId }, 'graceful_degrade');
  }
  if (screenedSeatError) {
    logQueryError('PapicModerationPage.screenedSeat', screenedSeatError, { event_id: eventId }, 'graceful_degrade');
  }
  if (seatPhotosError) {
    logQueryError('PapicModerationPage.seatPhotos', seatPhotosError, { event_id: eventId }, 'graceful_degrade');
  }

  // ⚠ SIX READS BUILD THIS QUEUE AND A REFUSAL SHORTENS IT SILENTLY. A photo
  // ⚠ that is not listed cannot be hidden, and the screen gives the host no way
  // ⚠ to tell a quiet night from a refused read — which is the difference
  // ⚠ between "nothing needs your attention" and "we could not look".
  const moderationPartlyRefused =
    Boolean(capturesError) ||
    Boolean(blocksError) ||
    Boolean(reportsError) ||
    Boolean(screenedGuestError) ||
    Boolean(screenedSeatError) ||
    Boolean(seatPhotosError);

  const captureRows = captures ?? [];
  const blockRows = blocks ?? [];
  const reportRows = reports ?? [];
  // Auto-filtered captures (NSFW screen) from both tables, normalized into one
  // list. Null data (pre-migration env without moderation_state) just hides
  // the section.
  const screenedRows = [
    ...(screenedGuest ?? []).map((r) => ({
      table: 'papic_guest_captures' as const,
      id: r.capture_id as string,
      guestId: (r.guest_id as string | null) ?? null,
      r2Ref: (r.r2_object_key as string | null) ?? null,
      capturedAt: (r.captured_at as string | null) ?? null,
      isClip: false,
    })),
    ...(screenedSeat ?? []).map((r) => ({
      table: 'papic_photos' as const,
      id: r.photo_id as string,
      guestId: null as string | null,
      // A flagged CLIP was screened via its poster frame — thumbnail that
      // (an <img> can't render the video file).
      r2Ref:
        ((r.photo_type as string | null) === 'clip'
          ? (r.poster_r2_key as string | null)
          : (r.r2_object_key as string | null)) ?? null,
      capturedAt: (r.captured_at as string | null) ?? null,
      isClip: (r.photo_type as string | null) === 'clip',
    })),
  ].sort((a, b) => (b.capturedAt ?? '').localeCompare(a.capturedAt ?? ''));

  // Resolve guest names + presigned thumbnails for the visible page.
  const guestIds = Array.from(
    new Set([
      ...captureRows.map((c) => c.guest_id as string),
      ...blockRows.map((b) => b.blocked_guest_id as string),
      ...screenedRows.flatMap((s) => (s.guestId ? [s.guestId] : [])),
    ]),
  );
  const { data: guestData, error: guestDataError } = guestIds.length
    ? await admin
        .from('guests')
        .select('guest_id, first_name, display_name')
        .in('guest_id', guestIds)
    : { data: [], error: null };
  // 🔴 THE MOST SERIOUS ABSENCE IN THIS PR, AND IT IS CONSENT-ADJACENT.
  // This map turns guest ids into NAMES on the photo-moderation screen. A refused
  // read leaves it empty, and every name falls back to 'Guest' — including at :508,
  // which is the BLOCKED-GUEST LIST: the couple deciding whose face stays down.
  // 🔑 'Guest' is ALSO the legitimate fallback for a genuinely unnamed guest, so the
  // two are indistinguishable — and a couple could unblock the wrong person.
  // Naming the read is the minimum; the surface must not be trusted to tell a
  // missing name from an unread one, so it now says which it is.
  if (guestDataError) {
    logQueryError('PapicModerationPage.guestData', guestDataError, { eventId }, 'graceful_degrade');
  }
  const guestNamesMeasured = !guestDataError;
  const guestName = new Map<string, string>();
  for (const g of guestData ?? []) {
    const name =
      ((g.first_name as string | null) ?? '').trim() ||
      ((g.display_name as string | null) ?? '').trim() ||
      'Guest';
    guestName.set(g.guest_id as string, name);
  }

  const blockedSet = new Set(blockRows.map((b) => b.blocked_guest_id as string));
  const reportedSet = new Set(reportRows.map((r) => r.target_id as string));

  const thumbs = await Promise.all(
    captureRows.map(async (c) => {
      const ref = c.r2_object_key as string | null;
      const url = ref ? await displayUrlForStoredAsset(ref) : null;
      return [c.capture_id as string, url] as const;
    }),
  );
  const thumbUrl = new Map<string, string | null>();
  for (const [id, url] of thumbs) thumbUrl.set(id, url);

  const seatRows = seatPhotos ?? [];
  const seatThumbs = await Promise.all(
    seatRows.map(async (r) => {
      const ref = r.r2_object_key as string | null;
      const url = ref ? await displayUrlForStoredAsset(ref) : null;
      return [r.photo_id as string, url] as const;
    }),
  );
  const seatThumbUrl = new Map<string, string | null>();
  for (const [id, url] of seatThumbs) seatThumbUrl.set(id, url);

  const screenedThumbs = await Promise.all(
    screenedRows.map(async (s) => {
      const url = s.r2Ref ? await displayUrlForStoredAsset(s.r2Ref) : null;
      return [s.id, url] as const;
    }),
  );
  const screenedThumbUrl = new Map<string, string | null>();
  for (const [id, url] of screenedThumbs) screenedThumbUrl.set(id, url);

  const notice =
    (search.reported && 'Report sent to the Setnayan team.') ||
    (search.hidden && 'Photo hidden from your Memories.') ||
    (search.unhidden && 'Photo restored to your Memories.') ||
    (search.blocked && 'That guest can no longer add photos to this event.') ||
    (search.unblocked && 'Block lifted — that guest can add photos again.') ||
    (search.approved && 'Photo approved — it will show in your Memories again.') ||
    (search.deleted && 'Photo deleted. Every copy of it is gone.') ||
    null;
  /*
    ⚠ A PARTIAL DELETE MUST NOT SAY "TRY AGAIN AND IT WILL BE FINE". The photo
    is still here BECAUSE a file could not be removed — the row is kept on
    purpose so the deletion stays retryable. Saying the generic sentence would
    tell a host their photograph is gone when it is not, which is the whole
    defect this page was fixed for.
  */
  const errorMsg =
    search.error === 'delete_partial'
      ? 'We could not remove every copy of that photo, so nothing was deleted — it is still here. Please try again, and tell us if it keeps happening.'
      : search.error
        ? 'Something went wrong — please try again.'
        : null;

  return (
    <section className="space-y-6">
      <PageMasthead
        titleNode={
          <span>
            <ShieldCheck aria-hidden strokeWidth={1.75} />
            Photo moderation
          </span>
        }
      />

      {moderationPartlyRefused ? (
        <ReadRefusedNotice partial what="some of the photos taken at your event" />
      ) : null}

      {notice && (
        <p className="inline-flex items-center gap-2 rounded-md border border-success-200 bg-success-50 px-3 py-2 text-sm text-success-800">
          <CheckCircle2 aria-hidden className="h-4 w-4" strokeWidth={2} />
          {notice}
        </p>
      )}
      {errorMsg && (
        <p role="alert" className="rounded-md border border-terracotta/30 bg-terracotta/10 px-3 py-2 text-sm text-terracotta-700">
          {errorMsg}
        </p>
      )}

      {/* The capture list below is its own read, so it still renders when only
          the camera check failed; this line says which part we could not see. */}
      {guestAccess === 'unknown' ? (
        <p role="status" className="sn-row px-4 py-3 text-sm text-ink/70">
          We couldn&rsquo;t check whether guest cameras are on just now. Reload the page to try
          again.
        </p>
      ) : null}
      {/* Papic switched off AFTER photos were taken: they are still the hosts' to hide (walk, 31 Dec 2026). */}
      {guestAccess === 'off' && captureRows.length === 0 ? (
        <p className="sn-row px-4 py-3 text-sm text-ink/70">
          {/* ⚠ THE NAMING LOCK CITED HERE WAS SUPERSEDED. This used to quote the
              2026-07-30 rule that "the two Papic products are Papic Pool and
              Papic One". Owner, 2026-08-11 and again 2026-08-26: *"we do not
              have papic one or papic pool. no 2 ways of papic service. just 1."*
              There is ONE product, Papic. Setting shots aside for a particular
              camera is a feature of it, not a second thing to name. */}
          Photos from your guests will appear here once Papic is on for this
          event.
        </p>
      ) : captureRows.length === 0 ? (
        <p className="sn-row px-4 py-3 text-sm text-ink/70">
          No guest photos yet. As guests start shooting, every photo shows up
          here for you to review.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {captureRows.map((c) => {
            const captureId = c.capture_id as string;
            const guestId = c.guest_id as string;
            const hidden = Boolean(c.hidden_at);
            const isBlocked = blockedSet.has(guestId);
            const isReported = reportedSet.has(captureId);
            const url = thumbUrl.get(captureId) ?? null;
            const name = guestName.get(guestId) ?? 'Guest';
            return (
              <li
                key={captureId}
                className="border-t border-ink/10 flex flex-col gap-3 bg-surface py-3"
              >
                <div className="relative aspect-square overflow-hidden rounded-xl bg-ink/[0.04]">
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={url}
                      alt={`Photo from ${name}`}
                      className={`h-full w-full object-cover ${hidden ? 'opacity-40 grayscale' : ''}`}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-ink/70">
                      Preview unavailable
                    </div>
                  )}
                  {hidden && (
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-ink/70 px-2 py-0.5 text-[12px] font-medium text-cream">
                      <EyeOff aria-hidden className="h-3 w-3" strokeWidth={2} /> Hidden
                    </span>
                  )}
                  {isReported && (
                    <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-warn-500/90 px-2 py-0.5 text-[12px] font-medium text-white">
                      <Flag aria-hidden className="h-3 w-3" strokeWidth={2} /> Reported
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-ink/70">
                  <span className="font-medium text-ink/80">{name}</span>
                  {isBlocked && (
                    <span className="inline-flex items-center gap-1 text-terracotta">
                      <UserX aria-hidden className="h-3 w-3" strokeWidth={2} /> Blocked
                    </span>
                  )}
                </div>

                {/* Hide / unhide */}
                <StayForm door="memories.setCaptureHidden" action={setCaptureHidden.bind(null, eventId)}>
                  <input type="hidden" name="event_id" value={eventId} />
                  <input type="hidden" name="capture_id" value={captureId} />
                  <input type="hidden" name="hide" value={hidden ? '0' : '1'} />
                  <SubmitButton
                    pendingLabel="Updating…"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-ink/15 bg-cream px-3 py-1.5 text-xs font-medium text-ink/80 hover:bg-ink/[0.04]"
                  >
                    {hidden ? (
                      <>
                        <Eye aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Unhide
                      </>
                    ) : (
                      <>
                        <EyeOff aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Hide from Memories
                      </>
                    )}
                  </SubmitButton>
                </StayForm>
                {/*
                  Delete forever — the owner's 2026-08-10 ruling. Deliberately
                  BELOW Hide and in the destructive tint: hiding is the
                  reversible thing a host usually wants, and this one cannot be
                  undone. The dialog says so in words, not by colour alone.
                */}
                <StayConfirmForm
                  door="memories.deletePhotoForever"
                  action={deletePhotoForever.bind(null, eventId)}
                  title="Delete this photo forever?"
                  confirmLabel="Delete forever"
                  message="This removes the photo and every copy of it — your Memories, the story, the prints and the share card. It cannot be undone. To take it out of your Memories but keep it, use Hide instead."
                >
                  <input type="hidden" name="event_id" value={eventId} />
                  <input type="hidden" name="table" value="papic_guest_captures" />
                  <input type="hidden" name="id" value={captureId} />
                  <SubmitButton
                    pendingLabel="Deleting…"
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-terracotta/30 bg-cream px-3 py-1.5 text-xs font-medium text-terracotta-700 hover:bg-terracotta/[0.06]"
                  >
                    <Trash2 aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Delete forever
                  </SubmitButton>
                </StayConfirmForm>


                {/* Report */}
                <StayForm door="memories.reportCapture" action={reportCapture.bind(null, eventId)} className="space-y-1.5">
                  <input type="hidden" name="event_id" value={eventId} />
                  <input type="hidden" name="capture_id" value={captureId} />
                  <div className="flex items-center gap-1.5">
                    <PostedPick
                      name="reason"
                      label="Reason"
                      initial="nudity_sexual"
                      options={REASON_OPTIONS.map((o) => ({ key: o.value, label: o.label }))}
                      className="min-w-0 flex-1"
                    />
                    <SubmitButton
                      pendingLabel="Reporting…"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-warn-300 bg-warn-50 px-3 py-1.5 text-xs font-medium text-warn-900 hover:bg-warn-100"
                    >
                      <Flag aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Report
                    </SubmitButton>
                  </div>
                </StayForm>

                {/* Block / unblock uploader (event-scoped) */}
                {isBlocked ? (
                  <StayForm door="memories.unblockUploader" action={unblockUploader.bind(null, eventId)}>
                    <input type="hidden" name="event_id" value={eventId} />
                    <input type="hidden" name="guest_id" value={guestId} />
                    <SubmitButton
                      pendingLabel="Unblocking…"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-ink/15 bg-cream px-3 py-1.5 text-xs font-medium text-ink/70 hover:bg-ink/[0.04]"
                    >
                      Unblock {name}&rsquo;s camera
                    </SubmitButton>
                  </StayForm>
                ) : (
                  <StayForm door="memories.blockUploader" action={blockUploader.bind(null, eventId)}>
                    <input type="hidden" name="event_id" value={eventId} />
                    <input type="hidden" name="guest_id" value={guestId} />
                    <SubmitButton
                      pendingLabel="Blocking…"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-terracotta/30 bg-terracotta/5 px-3 py-1.5 text-xs font-medium text-terracotta-700 hover:bg-terracotta/10"
                    >
                      <UserX aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Block {name}&rsquo;s camera
                    </SubmitButton>
                  </StayForm>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* SEAT PHOTOS — everything shot on a camera seat (your paparazzi, and how
          a vendor or coordinator shoots). Owner-locked 2026-08-07: the host can
          remove ANY photo. These were previously invisible here unless the NSFW
          filter had flagged them. */}
      {seatRows.length > 0 && (
        <section className="border-t border-ink/10 space-y-3 py-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-ink/80">
            <Camera className="h-4 w-4 text-ink/70" strokeWidth={1.75} />
            Photos from your cameras
          </h2>
          <InfoTip labelAs="p" label="Everything shot on a camera seat" labelClassName="text-xs text-ink/70" align="start">
            your paparazzi, and any supplier or
            coordinator shooting for you. Hiding takes a photo out of your Memories
            and every shared link. You can put it back.
          </InfoTip>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {seatRows.map((r) => {
              const photoId = r.photo_id as string;
              const hidden = Boolean(r.hidden_at);
              // 🔴 THIS LINE WAS MISSING. `reportedSet` is built from every
              // `user_reports` row for this event and was then consulted in
              // exactly ONE place — against a capture id, a few hundred lines
              // up. A report filed against a photo from a CAMERA SEAT was read
              // out of the database on every page load and matched against a
              // list it could never appear in.
              //
              // Measured on production 2026-09-18: the one real report targets
              // a `papic_photos` row, and its event holds 10 photos and ZERO
              // guest captures — so on that celebration the badge had nothing
              // it could ever mark. A guest asked for their likeness to come
              // down and the couple who own the photograph were shown nothing.
              //
              // 🔑 The repo's signature disease: the measurement was taken, and
              // it never reached the render.
              const isReported = reportedSet.has(photoId);
              const url = seatThumbUrl.get(photoId) ?? null;
              const isClip = (r.photo_type as string | null) === 'clip';
              return (
                <li
                  key={photoId}
                  className="border-t border-ink/10 flex flex-col gap-3 bg-surface py-3"
                >
                  <div className="relative aspect-square overflow-hidden rounded-xl bg-ink/[0.04]">
                    {url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={url}
                        alt={isClip ? 'Snippet from your cameras' : 'Photo from your cameras'}
                        className={`h-full w-full object-cover ${hidden ? 'opacity-40 grayscale' : ''}`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-ink/70">
                        Preview unavailable
                      </div>
                    )}
                    {hidden && (
                      <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-ink/70 px-2 py-0.5 text-[12px] font-medium text-cream">
                        <EyeOff aria-hidden className="h-3 w-3" strokeWidth={2} /> Hidden
                      </span>
                    )}
                    {/* Same badge the guest-capture grid already draws — the
                        marker was never the missing half, the lookup was. */}
                    {isReported && (
                      <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-warn-500/90 px-2 py-0.5 text-[12px] font-medium text-white">
                        <Flag aria-hidden className="h-3 w-3" strokeWidth={2} /> Reported
                      </span>
                    )}
                  </div>

                  <StayForm door="memories.setSeatPhotoHidden" action={setSeatPhotoHidden.bind(null, eventId)}>
                    <input type="hidden" name="event_id" value={eventId} />
                    <input type="hidden" name="photo_id" value={photoId} />
                    <input type="hidden" name="hide" value={hidden ? '0' : '1'} />
                    <SubmitButton
                      pendingLabel="Updating…"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-ink/15 bg-cream px-3 py-1.5 text-xs font-medium text-ink/80 hover:bg-ink/[0.04]"
                    >
                      {hidden ? (
                        <>
                          <Eye aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Unhide
                        </>
                      ) : (
                        <>
                          <EyeOff aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Hide from Memories
                        </>
                      )}
                    </SubmitButton>
                  </StayForm>
                  {/* Delete forever — same ruling, same posture, seat side. */}
                  <StayConfirmForm
                    door="memories.deletePhotoForever"
                    action={deletePhotoForever.bind(null, eventId)}
                    title="Delete this photo forever?"
                    confirmLabel="Delete forever"
                    message="This removes the photo and every copy of it — your Memories, the story, the prints and the share card. It cannot be undone. To take it out of your Memories but keep it, use Hide instead."
                  >
                    <input type="hidden" name="event_id" value={eventId} />
                    <input type="hidden" name="table" value="papic_photos" />
                    <input type="hidden" name="id" value={photoId} />
                    <SubmitButton
                      pendingLabel="Deleting…"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-terracotta/30 bg-cream px-3 py-1.5 text-xs font-medium text-terracotta-700 hover:bg-terracotta/[0.06]"
                    >
                      <Trash2 aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Delete forever
                    </SubmitButton>
                  </StayConfirmForm>

                </li>
              );
            })}
          </ul>
        </section>
      )}

      {blockRows.length > 0 && (
        <section className="border-t border-ink/10 space-y-3 py-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-ink/80">
            <UserX className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
            Blocked guests for this event
          </h2>
          {/* Names could not be read ⇒ every row below would say 'Guest', which is also
              the legitimate value for a guest who never gave one. Unblocking is a decision
              about a specific person's face; it must not be made from an ambiguous label. */}
          {!guestNamesMeasured ? (
            <div role="alert">
              <InfoTip labelAs="p" label="We couldn&rsquo;t load these names. Every row below reads &ldquo;Guest&rdquo; because the lookup failed, not because they are unnamed." labelNode={<><strong className="text-ink">We couldn&rsquo;t load these names.</strong> Every row below reads &ldquo;Guest&rdquo; because the lookup failed, not because they are unnamed.</>} labelClassName="rounded-xl border-t-[3px] border-mulberry/70 bg-mulberry/5 p-3 text-sm text-ink/70" align="start">
                Reload before unblocking anyone &mdash; you cannot tell who is who from
                this list right now.
              </InfoTip>
            </div>
          ) : null}
          <ul className="space-y-2">
            {blockRows.map((b) => {
              const gid = b.blocked_guest_id as string;
              return (
                <li
                  key={gid}
                  className="flex items-center justify-between rounded-md border border-ink/10 bg-surface px-3 py-2 text-sm"
                >
                  <span className="text-ink/80">{guestName.get(gid) ?? 'Guest'}</span>
                  <StayForm door="memories.unblockUploader" action={unblockUploader.bind(null, eventId)}>
                    <input type="hidden" name="event_id" value={eventId} />
                    <input type="hidden" name="guest_id" value={gid} />
                    <SubmitButton
                      pendingLabel="Unblocking…"
                      className="rounded-md border border-ink/15 px-2.5 py-1 text-xs font-medium text-ink/70 hover:bg-ink/[0.04]"
                    >
                      Unblock
                    </SubmitButton>
                  </StayForm>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {screenedRows.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-warn-200 bg-warn-50/50 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-ink/80">
            <ShieldAlert className="h-4 w-4 text-warn-600" strokeWidth={1.75} />
            Filtered by the content screen
          </h2>
          <InfoTip labelAs="p" label="Setnayan automatically screens every photo and clip for explicit content" labelClassName="text-xs text-ink/70" className="max-w-2xl" align="start">
            the screen is always on and can&rsquo;t be turned off.
            Anything it filters is hidden from guests and your public pages,
            but you can review it here. Approving restores a single item.
          </InfoTip>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {screenedRows.map((s) => {
              const url = screenedThumbUrl.get(s.id) ?? null;
              const name = s.guestId
                ? guestName.get(s.guestId) ?? 'Guest'
                : 'Papic crew';
              return (
                <li
                  key={`${s.table}:${s.id}`}
                  className="border-t border-ink/10 flex flex-col gap-2 bg-surface p-2"
                >
                  <div className="relative aspect-square overflow-hidden rounded-lg bg-ink/[0.04]">
                    {url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={url}
                        alt={`Filtered photo from ${name}`}
                        className="h-full w-full object-cover blur-md"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-ink/70">
                        Preview unavailable
                      </div>
                    )}
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-warn-500/90 px-2 py-0.5 text-[12px] font-medium text-white">
                      <ShieldAlert aria-hidden className="h-3 w-3" strokeWidth={2} />{' '}
                      {s.isClip ? 'Filtered snippet' : 'Filtered'}
                    </span>
                  </div>
                  <span className="truncate text-xs font-medium text-ink/70">{name}</span>
                  <StayForm door="memories.approveScreenedCapture" action={approveScreenedCapture.bind(null, eventId)}>
                    <input type="hidden" name="event_id" value={eventId} />
                    <input type="hidden" name="table" value={s.table} />
                    <input type="hidden" name="id" value={s.id} />
                    <SubmitButton
                      pendingLabel="Approving…"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-success-300 bg-success-50 px-2.5 py-1.5 text-xs font-medium text-success-800 hover:bg-success-100"
                    >
                      <Eye aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> Approve — show this photo
                    </SubmitButton>
                  </StayForm>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {ownsKwento && papicActive ? (
        <KwentoQueue eventId={eventId} />
      ) : (
        /*
          ⚠ THIS IS NO LONGER A PAYWALL — owner 2026-08-21: **"kwento is free."**

          `ownsKwento` is true for every event now (KWENTO joined
          FREE_FOR_ALL_SKUS, and its catalog row is deactivated by migration
          20271156242842 so nothing quotes a price). The ONLY way to land here
          is the remaining prerequisite: Kwento writes words onto Papic photos,
          so Papic has to be set up first.

          🪤 THE BUY DRAWER THAT USED TO LIVE HERE IS DELETED, NOT HIDDEN. It
          priced itself `kwentoSku?.price_php ?? 500` — and deactivating the row
          makes that lookup return null, so a drawer left standing would have
          quoted a **₱500 fallback for something that is free**. That is the
          hardcoded-fallback trap this repo has been bitten by before; the cure
          is removing the branch, not trusting it never renders.
        */
        <section className="border-t border-ink/10 space-y-3 py-5 sm:p-6">
          <div className="space-y-1">
            <p className="sn-eye">Photo Notes · words on a photo</p>
            <h2 className="text-xl font-semibold tracking-tight">
              Let guests leave a message
            </h2>
          </div>
          <InfoTip labelAs="p" label="Your guests can anchor a short message, story, or chismis to any photo or clip" labelClassName="text-sm text-ink/70" className="max-w-prose" align="start">
            you approve each one before it shows in your Memories and on
            your editorial page. It comes with Papic, free.
          </InfoTip>
          <p className="text-sm text-ink/70">
            Photo Notes add words to your Papic photos, so set up your Papic crew
            first.{' '}
            <Link
              href={papicCardHref(eventId)}
              className="font-medium text-mulberry underline-offset-2 hover:underline"
            >
              Set up Papic
            </Link>
          </p>
        </section>
      )}

      {/* 🗣 No build note on a couple's screen (couple walk, 22 Dec 2026): a footer read "Source · iteration 0012 Papic ·
          UGC moderation (Apple 1.2 / Google Play UGC)" — a line for us, not for them. The store rules it names live in
          the code comments above. 🔒 lib/the-couple-walk-says-plain-words.test.ts */}
    </section>
  );
}
