import { hostsSaidFor, storyExampleFor } from '@/lib/kwento-invite';
import { eventWordsFor } from '@/app/[slug]/_lib/event-words';
import { papicOwnerTag } from '@/lib/papic-upload/owner-tag.server';
import { readPoolSoftStopPct } from '@/lib/papic-event-pool';
import { guestReusesAccountFace } from '@/lib/account-face-profile';
import { guestGateWords } from '@/lib/papic-guest-gate-words';
import { ADD_PHONE_PHOTOS_OVER_WORDS, addPhonePhotosUntilWords, afterTheDayAdds, asksToAddPhonePhotos } from '@/lib/after-the-day-adds';
import { AddPhonePhotosDoor } from './_components/add-phone-photos-door';
import { actionButtonClass } from '@/components/action-button-class';
import { Camera, Images, MailOpen } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { OpenMyInvitation } from '@/app/_components/door/open-my-invitation';
import { DoorShell } from '@/app/_components/door/door-shell';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { hostCameraDoor } from '@/lib/papic-host-door.server';
import { hostCameraHref } from '@/lib/papic-host-door';
import { readGuestSession } from '@/lib/guest-session';
import { readGuestViewerForEvent } from '@/lib/guest-one-path.server';
import { AdoptSeatSession } from '@/app/[slug]/_components/adopt-seat-session';
import { createAdminClient } from '@/lib/supabase/admin';
import { eventPapicGuestAccess, fetchGuestQuota } from '@/lib/papic-guest';
import { guestCaptureGate, GUEST_CAPTURE_GATE_COLUMNS } from '@/lib/papic-guest-window';
import { eventKwentoEnabled } from '@/lib/kwento-access';
import { asPapicStyle } from '@/lib/papic-photo-styles';
import { resolveFaceMode } from '@/lib/papic-face-mode';
import { dayOfFaceCatchShows } from '@/lib/face-tagging-wish';
import { isDataPrivacyControlActive } from '@/lib/data-privacy-controls';
import { PapicGuestCapture } from './_components/papic-guest-capture';
import { readGuestShareChoice } from '@/lib/papic-share-choice';
import { getGuestOwnShots, OWN_SHOTS_SHOWN } from '@/lib/guest-live-gallery';
import { cameraBackTab } from '@/app/[slug]/_lib/hub-tabs';
import { PapicGuestBuyPanel } from '@/app/papic/_components/papic-guest-buy-panel';
import { isStoreShellRequest } from '@/lib/request-platform';
import { resolveGuestOwnCamera } from '@/lib/papic-guest-own-camera';
import { papicGuestBuyEnabled } from '@/lib/papic-guest-buy-flag';
import { GuestColumnCard } from '@/app/[slug]/_components/guest-column-card';
import { guestColumnsActive } from '@/lib/guest-columns-gate';
import { WRITE_A_COLUMN_SHOWN_IN_APP } from '@/lib/hidden-guest-extras';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import { cameraDressTintOfEvent } from '@/lib/camera-dress-of-event';
import { cameraProFor } from '@/lib/papic-photo-mark.server';
import { photoMarkOfEvent } from '@/lib/papic-photo-mark-of-event';
import { EventMonogram } from '@/app/_components/event-monogram';
import { HERO_MONOGRAM_COLUMNS } from '@/lib/hero-monogram-data';
import { papicCameraChapter } from '@/lib/papic-chapter.server';
import { cameraPhotoMoments } from '@/lib/camera-photo-moments.server';
import '@/app/papic/guest/_components/papic-challenges.css';

// Papic · guest camera (PAPIC_GUEST — "Every guest's phone, a candid camera").
// This is the shared "Papic Pool" pass: unlimited guest phones draw from one
// shared shot pool, so nothing here is priced per-camera. The public
// guest-camera surface: a guest who has redeemed their invite carries a
// setnayan_guest_session cookie (guest_id + event_id); this page reads it,
// confirms the event owns the guest-camera pass, and hands the guest a browser
// camera with their per-guest quota.
//
// No sign-in, no app install — the cookie is the identity. Capture goes through
// POST /api/papic/guest-capture (server-side R2 PUT + the quota-enforcing
// papic_record_guest_capture RPC), so nothing here trusts the client for the
// credit cap. Admin client because this is a public surface with no RLS session.
//
// EVENT-TYPE NEUTRAL (Phase-0 gate 0g, access-scope verdict 2026-07-20): the
// flat pass (PAPIC_GUEST · "Papic Pool") opens beyond weddings, so no copy on
// this page may say "wedding" or assume a couple. Which types may be sold the
// pass is lib/papic-event-access.ts — this page does not decide it.

export const dynamic = 'force-dynamic';

export default async function PapicGuestPage({
  searchParams,
}: {
  searchParams?: Promise<{ papic_buy_error?: string; papic_release?: string; from?: string; back?: string; add?: string }>;
}) {
  const sp = await searchParams;
  const buyError = sp?.papic_buy_error ?? null;
  const storeShell = await isStoreShellRequest();
  /**
   * The event this camera was opened FROM, so a refusal can hand the visitor
   * back their invitation instead of ejecting them to the marketing homepage.
   *
   * 🔒 VALIDATED AS A SLUG, NEVER USED AS A URL. It arrives in a query string
   * on a public page, so anything that ends up in an `href` must be built from
   * a value we have re-checked — `/${slug}` after this test can only ever be a
   * one-segment internal path. Taking the parameter as a path (or a URL) would
   * be an open redirect on the most-shared link in the product.
   */
  const backSlug =
    typeof sp?.from === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(sp.from) ? sp.from : null;
  /** 📸 The Event Hub tab the camera was opened from — its × returns there
   *  (Live when it was opened directly). Re-checked against the tab keys. */
  const backTab = backSlug ? cameraBackTab(sp?.back) : null;
  /** The event behind `?from=` (null when none, or when the slug names no event). */
  let fromEventIdUpFront: string | null = null;
  if (backSlug) {
    const { data: fromEv, error: fromEvErr } = await createAdminClient()
      .from('events')
      .select('event_id')
      .eq('slug', backSlug)
      .maybeSingle();
    if (fromEvErr) throw new Error(`papic/guest: could not read the event: ${fromEvErr.message}`);
    fromEventIdUpFront = (fromEv?.event_id as string | undefined) ?? null;
  }
  // 🐛 (owner bug 2026-12-03): the camera opened from Kale & Ice's hub asked the Kwento for "Ana & Miguel" — the
  // ACTIVE pass in this browser named another event, and the page took it without asking which event it was opened
  // from (so the shot was also filed to that other event). Ask for the pass OF the event it was opened from; a pass
  // for any other event is no pass here (the doors below then decide: host camera, seat adopt, or "open your invite").
  const heldSession = await readGuestSession(fromEventIdUpFront ? { eventId: fromEventIdUpFront } : undefined);
  const session =
    fromEventIdUpFront && heldSession && heldSession.event_id !== fromEventIdUpFront ? null : heldSession;

  if (!session) {
    // 📷 A HOST GETS THEIR OWN CAMERA (owner 2026-11-22, live fix — `lib/papic-host-door.ts`): the Hub's bar sends the
    // couple here, and a host carries no guest session. Their own host camera is the one they already have; a refusal
    // says why and where to go. Anyone else falls through to the guest's door below, unchanged.
    const host = backSlug ? await hostCameraDoor(backSlug) : ({ kind: 'not_host' } as const);
    if (host.kind === 'camera') redirect(hostCameraHref(host.token, backTab));
    if (host.kind === 'refused') {
      return (
        <DoorShell
          tone="dead_end"
          eyebrow={
            <>
              <Camera aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
              Your camera
            </>
          }
          title={host.title}
          sub={host.words}
        >
          {/* The shared button, and ONE way on: Memories is where each refusal is fixed (no hand-drawn back link). */}
          <ActionButton tone="brand" main icon={<Images aria-hidden strokeWidth={1.9} />} label="Open Memories" href={`/dashboard/${host.eventId}/memories`} />
        </DoorShell>
      );
    }
    /* 🔑 A4-B11 (owner, final check Add 34): a SIGNED-IN account that holds a seat on the event this camera was opened
       from is a guest here, with no invite link in this browser. The camera's uploads read the pass, so the existing
       adopt action writes it (that account's own seat only) and the page reloads into the camera. Anyone else — no
       account, no seat, another guest's seat — still meets "Open your invitation first." */
    if (backSlug) {
      const { data: fromEvent, error: fromEventErr } = await createAdminClient()
        .from('events')
        .select('event_id')
        .eq('slug', backSlug)
        .maybeSingle();
      if (fromEventErr) throw new Error(`papic/guest: could not read the event: ${fromEventErr.message}`);
      const fromEventId = (fromEvent?.event_id as string | undefined) ?? null;
      if (fromEventId && (await readGuestViewerForEvent(fromEventId)).kind === 'seat') {
        return (
          <DoorShell
            eyebrow={
              <>
                <Camera aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                Guest camera
              </>
            }
            title="Opening your camera…"
            sub="You’re signed in with your invitation."
          >
            <AdoptSeatSession eventId={fromEventId} thenRefresh />
            {/* The one way on while it opens (or if it cannot): the invitation this camera was opened from. */}
            <ActionButton tone="brand" icon={<MailOpen aria-hidden strokeWidth={1.9} />} label="Open your invitation" href={`/${backSlug}`} />
          </DoorShell>
        );
      }
    }
    return (
      <DoorShell
        tone="dead_end"
        eyebrow={
          <>
            <Camera aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Guest camera
          </>
        }
        title="Open your invitation first."
        sub="Scan your personal QR or open your invite link, then come back here to start shooting candids for the host."
      >
        {/* ⚠ THIS PAGE USED TO END HERE — a heading, a sentence, and nothing to
            press. It is reached from the day-of bar by exactly the people who do
            NOT have an invite (the cousin who scanned the poster at the venue),
            so the browser back button was their only way out on the wedding day.
            A link was added — to SETNAYAN'S HOMEPAGE, which still ejects them
            from the event. One tap of one of five tabs and the celebration is
            gone, with no route back to it. The camera link now carries the
            event, so the way out goes back to the invitation they were standing
            on. A bare visit that names no event draws no back (lib/page-home.ts, owner 2026-10-28:
            a guest page never sends anyone to the marketing front page). */}
        {backSlug ? (
          <OpenMyInvitation slug={backSlug} />
        ) : null}
      </DoorShell>
    );
  }

  const admin = createAdminClient();

  // De-wedded copy (Papic access-scope verdict 2026-07-20, Phase-0 gate 0g):
  // this surface is guest-facing on EVERY event type the Buong Araw pass opens
  // (debut · birthday · christening · gender reveal · graduation · personally
  // owned anniversary), so it must not say "wedding" or name an organizer role.
  // The event's OWN display name carries the specificity instead; the neutral
  // "this event" is the only fallback. Read in parallel with the ownership
  // check (same query count as before) so the not-yet-on branch can name the
  // event too.
  const [access, { data: ev }, ownCamera] = await Promise.all([
    eventPapicGuestAccess(admin, session.event_id),
    admin
      .from('events')
      .select(`display_name, slug, papic_face_mode, event_type, face_tagging_declined_by_couple, venue_latitude, venue_longitude, archived, papic_uploads_open, ${GUEST_CAPTURE_GATE_COLUMNS}`)
      .eq('event_id', session.event_id)
      .maybeSingle(),
    // Resolved only for spec § 7b's "change your mind" offer. The buy panel
    // self-gates on the flag too, but skipping this read when it is off saves
    // a query nobody will see the result of.
    papicGuestBuyEnabled()
      ? resolveGuestOwnCamera(admin, session.event_id, session.guest_id)
      : Promise.resolve(null),
  ]);
  /** This event's own Event Hub, for the camera's ✕ when it was not opened from a hub tab (re-checked as a slug). */
  const ownHubSlug = typeof (ev as { slug?: unknown } | null)?.slug === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test((ev as { slug: string }).slug) ? (ev as { slug: string }).slug : null;
  const eventName = (ev?.display_name as string | null) || 'this event';
  /** 🔌 A4-60: every refusal below offers the way back to THIS event's Event Hub — the tab it came from, else its own. */
  const exitSlug = backSlug ?? ownHubSlug;
  // Face-tag mode gate (One-Pool spec §3.4). Fail-closed to mode_b: a
  // pre-migration DB (column absent → null) yields no embedding on this camera.
  // The couple's own "turn it off for my event" is the last word here too: the
  // camera used to ask `resolveFaceMode` WITHOUT it — i.e. "what did the admin
  // set", not "what runs on this event" — so a declined event still embedded.
  const coupleDeclinedFaceTagging =
    (ev as { face_tagging_declined_by_couple?: boolean | null } | null)?.face_tagging_declined_by_couple === true;
  const faceMode = resolveFaceMode(
    (ev as { papic_face_mode?: string | null } | null)?.papic_face_mode,
    (ev as { event_type?: string | null } | null)?.event_type,
    coupleDeclinedFaceTagging,
    // ⚖ Automatic (owner 2026-09-30): Papic active turns face tagging on.
    access === 'on',
  );

  // The face step is offered HERE, from the camera's "add your face" chip (since
  // 13 Dec 2026 it no longer pops on the first open). So this is where it is asked, and it must be gated on
  // the SAME data-privacy control the matcher enforces: a DPO switch-off
  // retires the ask instead of collecting a selfie nothing can use. Pinned by
  // `papic-face-mode-gate.test.ts`.
  const faceEnrollOn = await isDataPrivacyControlActive('face_enrollment');

  // 🔴 THREE STATES, NOT TWO. This is the page every guest reaches on the day —
  // the invitation's Camera button, the day-of bar, and the personal QR all land
  // here. It used to ask the BOOLEAN gate, which folds "we could not find out"
  // into false, so a failed pool read told a guest standing at the reception
  // that cameras "haven't been turned on" for the event — a decision nobody
  // made. The pool applies on every production event, so that sentence was
  // only ever reachable through a failed read. The gate still fails closed:
  // anything but 'on' gets no camera; only the words know the difference.
  if (access !== 'on') {
    return (
      <DoorShell
        tone="dead_end"
        eyebrow={
          <>
            <Camera aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Guest camera
          </>
        }
        title={access === 'unknown' ? 'We couldn’t check just now.' : 'Guest cameras aren’t on yet.'}
        sub={
          access === 'unknown'
            ? 'Something on our side didn’t answer, so we can’t open your camera yet. Give it a moment and try again — nothing is wrong with your invitation.'
            : `Guest cameras haven’t been turned on for ${eventName} yet.`
        }
      >
        {exitSlug ? (
          <OpenMyInvitation slug={exitSlug} />
        ) : null}
      </DoorShell>
    );
  }

  // WHEN, as distinct from WHETHER (owner 2026-08-07). The check above asks if
  // this event has guest cameras at all; this one asks whether today is a day
  // they may be used. Default is the event day; the host has a button to open
  // them earlier.
  //
  // ⚠ This is a COURTESY, not the enforcement — the upload route runs the same
  // resolver and is what actually refuses. Showing a camera that would reject
  // every shot is how the seat cameras spent weeks telling photographers their
  // photos were saved.
  const gate = guestCaptureGate({
    earlyAllowed: (ev as { papic_guest_capture_early?: boolean | null } | null)
      ?.papic_guest_capture_early,
    eventDate: (ev as { event_date?: string | null } | null)?.event_date,
    eventDatePrecision: (ev as { event_date_precision?: string | null } | null)?.event_date_precision,
    eventEndDate: (ev as { event_end_date?: string | null } | null)?.event_end_date,
    dateMode: (ev as { date_mode?: string | null } | null)?.date_mode,
    dateMonths: (ev as { date_months?: string[] | null } | null)?.date_months,
    windowStart: (ev as { papic_window_start?: string | null } | null)?.papic_window_start,
    windowEnd: (ev as { papic_window_end?: string | null } | null)?.papic_window_end,
  });
  // 📷 THE CHAPTER HAPPENING NOW (owner 2026-11-01): a meeting before the day turns Papic on at its start and off at
  // its end — for the people in it. Resolved by the database (its window + its photo rule), the SAME refusal the
  // capture route asks at the shutter. Null = the whole event; the event-day gate above then decides, unchanged.
  const chapter = await papicCameraChapter(admin, { eventId: session.event_id, guestId: session.guest_id });
  if (gate.state !== 'open' && !chapter) {
    const gateWords = guestGateWords(gate.state === 'closed' ? 'closed' : 'not_open_yet', gate.eventDay, eventName, gate.opensDay);
    // 📲 THE DOOR AFTER THE DAY (owner 20 Dec 2026: "yes give guests 30 days for phone photos"). The camera stays
    // closed; for 30 days after the event's last day a guest can still add the day's photos from their phone — the ONE
    // gate (`afterTheDayAdds`), the same one the upload route refuses by. Before the day nothing changes; after the 30
    // days the door is gone and the words say so; a put-away event has no door.
    const adds =
      gate.state === 'closed'
        ? afterTheDayAdds({
            eventDate: (ev as { event_date?: string | null } | null)?.event_date,
            eventDatePrecision: (ev as { event_date_precision?: string | null } | null)?.event_date_precision,
            eventEndDate: (ev as { event_end_date?: string | null } | null)?.event_end_date,
            archived: (ev as { archived?: boolean | null } | null)?.archived,
          })
        : null;
    const phoneDoor =
      adds?.state === 'open' && (ev as { papic_uploads_open?: boolean | null } | null)?.papic_uploads_open !== false
        ? await phonePhotosDoor(admin, session, eventName, addPhonePhotosUntilWords(adds), asksToAddPhonePhotos(sp?.add))
        : null;
    return (
      <DoorShell
        tone="dead_end"
        eyebrow={
          <>
            <Camera aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Guest camera
          </>
        }
        title={gateWords.title}
        /* 📸 The day IN WORDS, on the venue's clock (owner 2026-10-13): "switches on Saturday, 12 December" — never
           "on on 2026-12-12". ONE wording with the personal-QR page (`lib/papic-guest-gate-words.ts`). */
        sub={adds?.state === 'over' ? `${gateWords.sub} ${ADD_PHONE_PHOTOS_OVER_WORDS}` : gateWords.sub}
      >
        {phoneDoor}
        {/* ⚠ THESE TWO SCREENS USED TO END AT THE SENTENCE. "Your photos are
            still in your gallery" named a place and gave no way to reach it,
            and a guest who tapped Camera on the invitation the week before
            the wedding had only the browser's back button. The gallery is the
            guest's own personal-QR page, which the session already names. */}
        {gate.state === 'closed' ? (
          <Link
            href={`/papic/me/${encodeURIComponent(session.qr_token)}`}
            /* One main action a screen: with the phone door drawn, "See your photos" steps back to the quiet button. */
            className={phoneDoor ? actionButtonClass('neutral', { extra: 'w-full justify-center' }) : 'button-primary w-full'}
          >
            <span className="lbl">See your photos</span>
          </Link>
        ) : null}
        {exitSlug ? (
          <OpenMyInvitation slug={exitSlug} />
        ) : null}
      </DoorShell>
    );
  }

  const [
    { data: g, error: guestReadError },
    quota,
    { data: liveEnrollment, error: liveEnrollmentError },
    canKwento,
    { data: styleRow },
    storyWords,
    shareChoice,
  ] = await Promise.all([
      admin
        .from('guests')
        // qr_token rides along so the Papic Challenges reward CTA can link the
        // guest into THEIR OWN Story maker (/papic/me/[token]) — resolved
        // server-side from the cookie session, never client-supplied.
        .select('first_name, display_name, ugc_terms_accepted_at, qr_token, face_tagging_wanted')
        .eq('guest_id', session.guest_id)
        .maybeSingle(),
      fetchGuestQuota(admin, session.event_id, session.guest_id),
      // Active face enrollment? Drives the in-camera "add your face" fallback for
      // the guest who skipped the optional RSVP selfie.
      admin
        .from('guest_face_enrollments')
        .select('id')
        .eq('event_id', session.event_id)
        .eq('guest_id', session.guest_id)
        .is('revoked_at', null)
        // A guest may hold TWO live selfies (an early and an event-day one, owner 13 Dec 2026): `.maybeSingle()`
        // alone would read two rows as an error and ask an enrolled guest for a face again.
        .limit(1)
        .maybeSingle(),
      // Kwento is a paid unlock — NEW EVENTS ONLY (grandfathered events stay
      // free; newer events need KWENTO directly or via a bundle). When the event
      // isn't enabled the composer must NOT show the "tell the story" prompt —
      // POST /api/papic/kwento 403s feature_not_owned, so an ungated prompt would
      // just silently fail. Mirror the server gate on the client.
      eventKwentoEnabled(admin, session.event_id),
      // Locked event-wide Papic look. Separate read (not folded into the event
      // select) so a pre-migration DB without papic_style can't break the
      // guest/event name above — asPapicStyle falls back to ORIG on a null.
      admin
        .from('events')
        .select('papic_style')
        .eq('event_id', session.event_id)
        .maybeSingle(),
      // 💌 The story box's example fits the event's type (a party has no first dance).
      eventWordsFor((ev as { event_type?: string | null } | null)?.event_type),
      // 🔒 "Can the hosts feature your shots?" — the switch on the terms card (owner 13 Dec 2026); none saved = private.
      readGuestShareChoice(admin, session.guest_id),
    ]);

  const guestName =
    (g?.first_name as string | null) || (g?.display_name as string | null) || 'friend';
  // "Reuse the face on my account for this event" (owner 2026-09-30) → no
  // selfie to ask for. Flag OFF → false with no read (lib/account-face-profile.ts).
  const [reusesAccountFace, ownShots, softStopPct] = await Promise.all([
    guestReusesAccountFace(admin, session.event_id, session.guest_id),
    // 📸 The guest's OWN shots: the newest is the thumbnail beside the shutter,
    // and the rest fill "My shots", the sheet over the camera (owner 2026-10-24).
    getGuestOwnShots(session.event_id, session.guest_id, OWN_SHOTS_SHOWN),
    // 🔌 A4-65: the owner's live soft-stop line for the "running low" pill (not the last-resort default).
    readPoolSoftStopPct(admin),
  ]);
  // The guest's own "Want to be tagged in the photos?" answer — null when never
  // answered. A FAILED read turns the catch off (below) rather than reading as
  // "never answered": a guest who said "No thanks" must not be asked again
  // because one query failed.
  const faceTaggingWish =
    (g as { face_tagging_wanted?: boolean | null } | null)?.face_tagging_wanted ?? null;
  const eventStyle = asPapicStyle(
    (styleRow as { papic_style?: string } | null)?.papic_style,
  );

  // UGC moderation gate (Apple 1.2 / Google Play UGC): a guest can't be blocked
  // from this event's gallery and must have accepted the objectionable-content
  // terms before their first upload. The terms checkbox is shown when this is
  // null; the block short-circuits the whole surface.
  const termsAccepted = Boolean(
    (g as { ugc_terms_accepted_at?: string | null } | null)?.ugc_terms_accepted_at,
  );

  const { data: blockRow, error: blockErr } = await admin
    .from('event_blocked_users')
    .select('id')
    .eq('event_id', session.event_id)
    .eq('blocked_guest_id', session.guest_id)
    .maybeSingle();

  // 🔌 A4-67: an unread block list does not hand out the camera (the capture route would then refuse every shot) —
  // the closed door below says "we couldn't check", as the pool gate above does. One door, one way back.
  if (blockErr || blockRow) {
    return (
      <DoorShell
        tone="dead_end"
        eyebrow={
          <>
            <Camera aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Guest camera
          </>
        }
        title={blockErr ? 'We couldn’t check just now.' : 'Camera unavailable.'}
        sub={
          blockErr
            ? 'Something on our side didn’t answer, so we can’t open your camera yet. Give it a moment and try again — nothing is wrong with your invitation.'
            : `Your guest camera for ${eventName} has been turned off. Photos you already shared stay in Memories. If you think this is a mistake, reach out to the host directly.`
        }
      >
        {exitSlug ? (
          <OpenMyInvitation slug={exitSlug} />
        ) : null}
      </DoorShell>
    );
  }

  // 📷 ONE CAMERA, AND ITS PRO DRESS (owner 2026-10-24, final ruling — lib/camera-dress.ts):
  // free = the plain camera, and a small Setnayan mark on the photos' copies;
  // Pro (the event's Logo & QR part or Full Pro — the existing part gate) = the
  // event's logo on the shutter, the theme's colour, and their monogram on the
  // copies. A failed read is the free camera — never a guess at Pro.
  const [dressRead, pro, photoMoments] = await Promise.all([
    admin
      .from('events')
      .select(`${HERO_MONOGRAM_COLUMNS}, logo_wanted, invite_theme, role_palette`)
      .eq('event_id', session.event_id)
      .maybeSingle(),
    cameraProFor(admin, session.event_id),
    cameraPhotoMoments(admin, session.event_id),
  ]);
  if (dressRead.error) console.error('[supabase-error] app/papic/guest/page.tsx · from:events.select (camera dress)', dressRead.error);
  const dressRow = (dressRead.data ?? null) as
    | (Parameters<typeof EventMonogram>[0]['event'] & { logo_wanted?: boolean | null; invite_theme?: string | null; role_palette?: unknown })
    | null;
  const cameraDress = {
    pro,
    tint: cameraDressTintOfEvent(pro, dressRow),
    logo: pro && dressRow ? <EventMonogram event={dressRow} size="lg" /> : null,
  };
  const photoMark = photoMarkOfEvent(dressRow, pro);

  return (
    <>
    <PapicGuestCapture
      /* Standalone: the card IS the page (full-height, centred). */
      embedded={false}
      guestName={guestName}
      eventName={eventName}
      eventId={session.event_id}
      uploadOwner={papicOwnerTag('guest', session.guest_id, session.event_id)}
      initialRemaining={quota.remaining}
      remainingUnread={quota.countUnread === true}
      total={quota.total}
      termsAccepted={termsAccepted}
      /* ⚖ Owner 2026-09-29: the face step depends ONLY on whether the guest
         wants to be tagged. "No thanks" (stored) → never asked again; never
         answered → asked the one question first (DayOfFaceEnroll); the
         couple's decline, or an unreadable event → not asked at all. */
      needsFaceEnroll={dayOfFaceCatchShows({
        /* 📸 Papic is 'on' and the camera is open by the time this renders
           (both refused above), so what is left of `faceTaggingAskable` is the
           mode: only a mode_a event matches faces, and a mode_b one stores no
           selfie (`enrollGuestFace` refuses) — asking there asks for nothing.
           `faceMode` already carries the couple's decline (owner 2026-09-30). */
        askable: faceEnrollOn && Boolean(ev) && faceMode === 'mode_a' && !coupleDeclinedFaceTagging && !guestReadError,
        // 🔒 A failed read is silence — never a fresh ask for a face the guest may already have given.
        enrolled: Boolean(liveEnrollment) || Boolean(liveEnrollmentError) || reusesAccountFace,
        wish: faceTaggingWish,
      })}
      faceTaggingWish={faceTaggingWish}
      canKwento={canKwento}
      storyExample={storyExampleFor(storyWords)}
      hostsSaid={hostsSaidFor(storyWords)}
      solemn={storyWords.solemn}
      capApplies={quota.capApplies}
      poolLow={quota.poolLow}
      poolEmpty={quota.poolEmpty}
      sponsorShare={quota.sponsorShare}
      eventStyle={eventStyle}
      faceMode={faceMode}
      storyToken={((g as { qr_token?: string | null } | null)?.qr_token as string | null) ?? null}
      // ✕ ALWAYS returns to the Event Hub (owner 31 Oct, "needs exit to return to event hub"): the tab it came from,
      // else this event's own hub (its slug, read above and re-checked) — never a camera with no way out.
      exitTo={backSlug ? { slug: backSlug, tab: backTab } : ownHubSlug ? { slug: ownHubSlug, tab: null } : null}
      lastShotUrl={ownShots?.shots[0]?.url ?? null}
      dress={cameraDress}
      photoMark={photoMark}
      myShots={ownShots?.shots ?? null}
      myShotsNext={ownShots?.next ?? null}
      myShotsUnread={ownShots === null}
      softStopPct={softStopPct}
      chapter={chapter}
      photoMoments={photoMoments}
      shareChoice={shareChoice}
      addPhonePressed={asksToAddPhonePhotos(sp?.add)}
    />
    {/* ✍ "WRITE A COLUMN" ON THE DAY LIVES IN THE CAMERA (owner 2026-10-04,
        DECISION_LOG "STORY-TAB PLACEMENT CORRECTED AND APPROVED"), under the
        camera — the shutter stays the page's one main action. Same gates as
        ever (GUEST_COLUMNS_ENABLED + the `guest_columns` DPO control); this is
        the open-camera branch, so it shows only while the guest can shoot. */}
    <CameraColumn
      eventId={session.event_id}
      guestId={session.guest_id}
      eventDate={(ev as { event_date?: string | null } | null)?.event_date ?? null}
      datePrecision={(ev as { event_date_precision?: string | null } | null)?.event_date_precision ?? null}
      eventTz={eventTimezoneFromCoords(
        (ev as { venue_latitude?: number | null } | null)?.venue_latitude ?? null,
        (ev as { venue_longitude?: number | null } | null)?.venue_longitude ?? null,
      )}
      eventEndDate={(ev as { event_end_date?: string | null } | null)?.event_end_date ?? null}
    />
    {/* ✂ No first-visit spotlight on the camera (owner 13 Dec 2026, a real bridal shower: "too many buttons to press.
        Too many texts"): the first frame carries one overlay, the face chip. The tour itself stays in lib/tours.ts. */}
    {/* Guest "Add credits" doorway (owner-locked 2026-07-29), flag-dark behind
        NEXT_PUBLIC_PAPIC_GUEST_BUY — self-gates to null when off, so this page
        is byte-identical today. No seat token: this surface's identity is the
        signed setnayan_guest_session cookie, which the buy action re-reads. */}
    {/* canReloadOwnCamera TRUE here since 2026-08-02: this surface has no seat,
        but the buy action mints the guest a camera of their own at purchase
        (paparazzi_seats.guest_id — the shape host-bought Limited cameras already
        use), so the "this camera only" rungs now have somewhere to land. Before
        this the event-site guest — the free-pool guest the owner asked about —
        could only top up the HOST's pool. */}
    {/* 🔒 Withheld in the store shell (App Review 3.1.1): this panel prints
        live camera rung prices and takes a purchase. The guest's FREE camera
        above is untouched — a guest who scanned a QR can still shoot; they
        just are not sold anything inside the app. See lib/store-shell.ts. */}
    {!storeShell && (
    <PapicGuestBuyPanel
      returnTo="/papic/guest"
      error={buyError}
      eventId={session.event_id}
      canReloadOwnCamera
      ownSeatId={ownCamera?.seatId ?? null}
      guestId={session.guest_id}
    />
    )}
    </>
  );
}

/**
 * The guest's column card, framed for the Camera page (a cream band under the
 * dark camera). Asks the column gate first, so a switched-off feature draws no
 * empty band; the event's date and the venue's clock come from the page's own
 * event read (no second query), as the Event Hub's own mount passes them.
 */
async function CameraColumn({
  eventId,
  guestId,
  eventDate,
  datePrecision,
  eventTz,
  eventEndDate,
}: {
  eventId: string;
  guestId: string;
  eventDate: string | null;
  datePrecision: string | null;
  eventTz: string;
  eventEndDate: string | null;
}) {
  // 🙈 HIDDEN UNTIL THE OWNER SAYS SO (31 Oct, "hide this for now") — asked BEFORE the env flag, so no flag draws
  // it. Bring-back steps: lib/hidden-guest-extras.ts.
  if (!WRITE_A_COLUMN_SHOWN_IN_APP) return null;
  if (!(await guestColumnsActive())) return null;
  return (
    <div className="bg-cream text-ink empty:hidden" data-camera-column="">
      <GuestColumnCard
        className="mx-auto w-full max-w-3xl px-4 py-12"
        eventId={eventId}
        guestId={guestId}
        eventDate={eventDate}
        datePrecision={datePrecision}
        eventTz={eventTz}
        eventEndDate={eventEndDate}
      />
    </div>
  );
}

/**
 * 📲 The after-the-day door's own reads (owner 20 Dec 2026) — asked ONLY when the gate says the 30 days are running, so
 * the closed screen costs nothing more on any other day. A blocked guest, or a block list / guest row that did not
 * answer, draws no door (the route would refuse every photo). The mark and the credits are the camera's own reads.
 */
async function phonePhotosDoor(
  admin: ReturnType<typeof createAdminClient>,
  session: { event_id: string; guest_id: string },
  eventName: string,
  untilWords: string,
  pressed: boolean,
) {
  const [{ data: guestRow, error: guestErr }, { data: blockRow, error: blockErr }, quota, dressRead, pro] = await Promise.all([
    admin.from('guests').select('ugc_terms_accepted_at').eq('guest_id', session.guest_id).maybeSingle(),
    admin
      .from('event_blocked_users')
      .select('id')
      .eq('event_id', session.event_id)
      .eq('blocked_guest_id', session.guest_id)
      .maybeSingle(),
    fetchGuestQuota(admin, session.event_id, session.guest_id),
    admin
      .from('events')
      .select(`${HERO_MONOGRAM_COLUMNS}, logo_wanted, invite_theme, role_palette`)
      .eq('event_id', session.event_id)
      .maybeSingle(),
    cameraProFor(admin, session.event_id),
  ]);
  if (guestErr) console.error('[supabase-error] app/papic/guest/page.tsx · from:guests.select (phone door)', guestErr);
  if (blockErr) console.error('[supabase-error] app/papic/guest/page.tsx · from:event_blocked_users.select (phone door)', blockErr);
  if (dressRead.error) console.error('[supabase-error] app/papic/guest/page.tsx · from:events.select (phone door mark)', dressRead.error);
  const uploadOwner = papicOwnerTag('guest', session.guest_id, session.event_id);
  // No owner tag (its signing secret is not set) → the queue cannot send from here: no door, as in the camera.
  if (guestErr || blockErr || blockRow || !uploadOwner) return null;
  const dressRow = (dressRead.data ?? null) as Parameters<typeof photoMarkOfEvent>[0];
  return (
    <AddPhonePhotosDoor
      eventId={session.event_id}
      eventName={eventName}
      uploadOwner={uploadOwner}
      mark={photoMarkOfEvent(dressRow, pro)}
      termsAccepted={Boolean((guestRow as { ugc_terms_accepted_at?: string | null } | null)?.ugc_terms_accepted_at)}
      untilWords={untilWords}
      pressed={pressed}
      creditsLeft={quota.capApplies ? quota.remaining : null}
      poolEmpty={quota.poolEmpty === true}
    />
  );
}
