import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Camera, CircleAlert, Clock, Share, Images, Sparkles } from 'lucide-react';
import { LinkNotActive } from '@/app/_components/door/link-not-active';
import { DoorShell } from '@/app/_components/door/door-shell';
import { createAdminClient } from '@/lib/supabase/admin';
import { readGuestSession } from '@/lib/guest-session';
import { resolveGuestCamera } from '@/lib/papic-limited';
import { eventPapicGuestAccess } from '@/lib/papic-guest';
import { newYearThatMayBeTheDay } from '@/lib/event-date-words';
import { guestCaptureGate, GUEST_CAPTURE_GATE_COLUMNS } from '@/lib/papic-guest-window';
import { papicCameraChapter } from '@/lib/papic-chapter.server';
import { guestGateWords } from '@/lib/papic-guest-gate-words';
import { ADD_PHONE_PHOTOS_OVER_WORDS, addPhonePhotosUntilWords, afterTheDayAdds } from '@/lib/after-the-day-adds';
import { AddPhonePhotosLink } from '@/app/papic/_components/add-phone-photos-link';
import { getGuestLiveGallery, getGuestOwnShots, OWN_SHOTS_SHOWN } from '@/lib/guest-live-gallery';
import { YourShotsGallery } from '@/app/[slug]/_components/your-shots-gallery';
import { groupIntoChapters, type ChapterContext } from '@/lib/papic-chapters';
import { papicPoolGalleryActive } from '@/lib/papic-pool-gate';
import { GuestStoryMaker } from './_components/guest-story-maker';
import { GuestSpotlight } from '@/app/_components/guest-spotlight';
import { SaveFileLink } from '@/app/_components/save-file-link';
import { TOURS } from '@/lib/tours';
import { RiseDoor } from './_components/rise-door';

// Papic · MY camera (guest personal-QR → Limited roll camera).
//
// Limited = the guest list (owner-locked 2026-06-26): every non-declined guest
// becomes a Limited camera whose credential is their EXISTING personal QR
// (guests.qr_token). This route is the bridge that turns that QR into a camera:
//   1. resolve the guest by qr_token (the capability — same as the ?invite= flow),
//   2. resolve THEIR active roll seat under the event's Limited snapshot,
//   3. if the snapshot is active (paid) → hand off to the existing capture
//      surface at /papic/seat/[claim_qr_token] (NO duplicated camera UI — the
//      seat's own claim token keys the same claim → capture pipeline a crew seat
//      uses); if it's still pending → "payment under review", no capture.
//
// We also surface the guest's personal gallery ("photos of you so far") right
// here so the one QR opens BOTH their camera and their photos, per the owner's
// intent. The gallery read is the same per-guest, clean-screened photo_tags
// pipeline the day-of landing page uses (lib/guest-live-gallery).
//
// Public, qr_token-gated; admin reads scoped by the resolved guest_id. Nothing
// here runs on an always-rendered page. force-dynamic — per-request resolution.

export const dynamic = 'force-dynamic';

// The URL of this page carries the guest's bearer QR token (guests.qr_token)
// as a path segment — a standing credential. It must never be indexed or
// followed by any crawler (open-browse privacy hardening, council §3 row 5(f);
// robots.ts also pre-fetch-disallows /papic/me). Sibling token routes
// (/papic/seat|join|claim|demo/[token]) carry the same exposure and warrant
// the same treatment in a follow-up.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ token: string }>;
};

/** Doorway to the Shared Pool Gallery ("Everyone's photos") — renders ONLY
 *  when the env flag + the 'papic_pool_gallery' DPO control are on AND the
 *  couple opened the pool for this event
 *  (events.pool_gallery_open, DEFAULT FALSE). When either is off there is no
 *  door at all (owner rule: guests see NOTHING, no dead door). The link goes
 *  through the token→session bridge so the pool page is session-scoped and no
 *  guest token appears in the pool URL. */
async function PoolDoorway({ eventId, token }: { eventId: string; token: string }) {
  if (!(await papicPoolGalleryActive())) return null;
  const admin = createAdminClient();
  const { data: ev, error } = await admin
    .from('events')
    .select('pool_gallery_open')
    .eq('event_id', eventId)
    .maybeSingle();
  // A refused read draws no door, like a closed pool: an absent door claims nothing (owner rule: no dead door).
  if (error) console.error('[supabase-error] app/papic/me/[token]/page.tsx · from:events.select', error);
  if (!ev?.pool_gallery_open) return null;
  return (
    /* ⤴ A4-81 (drawing § 06): rises over My photos (`RiseDoor`); the bridge stays the link without script. */
    <RiseDoor
      href={`/papic/me/${encodeURIComponent(token)}/session?next=pool`}
      pageHref="/papic/pool"
      className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-md bg-ink/5 px-4 py-2 text-sm font-medium text-ink/80 transition hover:bg-ink/10"
    >
      <Images aria-hidden className="h-4 w-4" strokeWidth={2} />
      Browse everyone&rsquo;s photos
    </RiseDoor>
  );
}

/** "Photos of you so far" — the guest's tagged, clean-screened captures. Reuses
 *  the day-of landing gallery read so the QR opens camera + gallery together. */
async function GuestGallery({
  eventId,
  guestId,
  token,
  chapters,
  canDecorate,
}: {
  eventId: string;
  guestId: string;
  token: string;
  /** How to chapter this guest's photos — the same rule the shared gallery uses. */
  chapters: ChapterContext;
  /** The guest camera takes a photo shot now: the same gate a decorated photo is sent through. */
  canDecorate: boolean;
}) {
  const gallery = await getGuestLiveGallery(eventId, guestId);
  // 🔌 A4-74: null is a FAILED read (an empty gallery is `{ photos: [] }`) — it says so, distinct from having none.
  if (!gallery) {
    return (
      <section aria-label="Memories of you" className="mt-6" data-tour="me-photos">
        <p role="status" className="text-sm text-ink/70">
          Couldn’t read your photos just now. Reload the page in a moment to see them.
        </p>
      </section>
    );
  }
  if (gallery.photos.length === 0) return null;
  const groups = groupIntoChapters(gallery.photos, (p) => p.capturedAt ?? '', chapters);
  return (
    <section aria-label="Memories of you" className="mt-6" data-tour="me-photos">
      <div className="flex items-center justify-between gap-3">
        <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-mulberry">
          <Images aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
          Memories of you
        </p>
        <p className="text-sm text-ink/60">{gallery.total.toLocaleString()}</p>
      </div>
      {/* Chaptered like the shared gallery (owner 2026-08-02) — a guest's own
          photos are part of the same journey, so they read in the same units.
          Grouping is DERIVED from when each photo was shot, so a guest tagged
          today into a five-month-old planning photo still sees it under the
          chapter it was TAKEN in. */}
      {groups.map((chapter) => (
      <div key={chapter.key} className="mt-4">
        {/* Headings only earn their space when there is more than one chapter —
            a lone "The day" over a handful of photos is chrome, not orientation. */}
        {groups.length > 1 ? (
          <h3 className="sn-eye mb-2 text-ink/55">{chapter.label}</h3>
        ) : null}
        <div className="grid grid-cols-3 gap-2">
        {chapter.items.map((p) => (
          <a
            key={p.id}
            // Thumbnail is the light derivative (`p.url`); the LINK opens the
            // FULL-RES original with EXIF/GPS stripped on the fly (owner 2026-07-16),
            // never the raw geo-bearing original (RA 10173).
            href={`/papic/me/${token}/photo?id=${encodeURIComponent(p.id)}&src=${
              p.sourceTable === 'papic_photos' ? 'seat' : 'guest'
            }`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open full size to save"
            className="block aspect-square overflow-hidden rounded-lg bg-ink/5"
          >
            {/* Presigned URL — raw <img> (the optimizer would cache the expiry). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.url} alt="" loading="lazy" className="h-full w-full object-cover" />
          </a>
        ))}
        </div>
      </div>
      ))}
      {/* Download all — the full set of tagged captures as a ZIP (not just the
          preview grid above), streamed from the token-scoped download route. */}
      <SaveFileLink
        href={`/papic/me/${token}/download`}
        filename="my-setnayan-photos.zip"
        data-tour="me-download"
        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md bg-ink/5 px-4 py-2 text-sm font-medium text-ink/80 transition hover:bg-ink/10"
      >
        <Share aria-hidden className="h-4 w-4" strokeWidth={2} />
        Download my photos
      </SaveFileLink>
      {/* Kwento Decorator — go through the token→session bridge (route handler)
          so a guest who only has the raw token link still gets a session before
          the session-scoped /papic/decorate. ⤴ A4-55 (drawing § 05): with script the
          bridge is asked in the background and the decorator RISES over this page
          (`RiseDoor`); the bridge stays the link without script. */}
      {canDecorate ? (
        <RiseDoor
          href={`/papic/me/${token}/session`}
          pageHref="/papic/decorate"
          className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-md bg-ink/5 px-4 py-2 text-sm font-medium text-ink/80 transition hover:bg-ink/10"
        >
          <Sparkles aria-hidden className="h-4 w-4" strokeWidth={2} />
          Decorate a photo
        </RiseDoor>
      ) : null}
      {/* FREE Guest Stories — one-tap 30s reel from these tagged photos. */}
      <GuestStoryMaker token={token} />
    </section>
  );
}

export default async function PapicMyCameraPage({ params }: Props) {
  const { token } = await params;
  const cleanToken = token?.trim();

  const admin = createAdminClient();

  // Resolve the guest by their personal QR token (the capability — mirrors the
  // /[slug]?invite= redeem read). Deleted guests don't resolve. The event slug
  // (for the "back to your invitation" link) is a second cheap read so we avoid
  // a PostgREST embed (keeps this off the typed-relationship path).
  let guest:
    | {
        guest_id: string;
        event_id: string;
        first_name: string | null;
        slug: string | null;
        /** Chapter context for "Photos of you" — resolved once, used by all three
         *  render paths so they cannot label the same photo differently. */
        chapters: ChapterContext;
        /** The event's name and the columns `guestCaptureGate` reads — the camera page's own gate (walkthrough 4). */
        eventName: string;
        gate: { earlyAllowed: boolean | null; eventDate: string | null; eventDatePrecision: string | null; eventEndDate: string | null; windowStart: string | null; windowEnd: string | null };
        /** What the after-the-day gate reads (`afterTheDayAdds`, owner 20 Dec 2026) + the couple's own adding switch. */
        adds: { eventEndDate: string | null; archived: boolean | null; uploadsOpen: boolean };
      }
    | null = null;
  if (cleanToken) {
    // 🔌 A REFUSED READ IS NOT A REPLACED LINK (reads-are-honest, 2026-11-05).
    // Supabase RESOLVES with `{ error }`, so a blip used to arrive here as "no
    // guest" and the page told a guest holding their own QR "This link isn't
    // active… it may have been replaced". A refusal now THROWS, so the guest
    // error page (./error.tsx — the invitation's own) says "Your link is fine"
    // and tries again. Only a read that ANSWERED "no such guest" reaches the
    // dead end below.
    const { data, error: guestError } = await admin
      .from('guests')
      .select('guest_id, event_id, first_name')
      .eq('qr_token', cleanToken)
      .is('deleted_at', null)
      .maybeSingle();
    if (guestError) {
      throw new Error(`PapicMyCameraPage: could not read the guest for this QR: ${guestError.message}`);
    }
    if (data) {
      const { data: ev, error: eventError } = await admin
        .from('events')
        .select(`slug, display_name, event_type, papic_uploads_open, archived, ${GUEST_CAPTURE_GATE_COLUMNS}`)
        .eq('event_id', data.event_id as string)
        .maybeSingle();
      // The guest IS real; a refused event read would drop their "Back to your
      // invitation" link and chapter their photos wrongly — say it, don't guess.
      if (eventError) {
        throw new Error(`PapicMyCameraPage: could not read the event ${String(data.event_id)}: ${eventError.message}`);
      }
      guest = {
        guest_id: data.guest_id as string,
        event_id: data.event_id as string,
        first_name: (data.first_name as string | null) ?? null,
        slug: (ev?.slug as string | null) ?? null,
        chapters: {
          eventDateIso: (ev?.event_date as string | null) ?? null,
          mode: (ev?.event_type as string | null) === 'travel' ? 'trip' : 'countdown',
          tripStartIso: (ev?.papic_window_start as string | null) ?? null,
        },
        eventName: (ev?.display_name as string | null) || 'this event',
        gate: {
          earlyAllowed: (ev?.papic_guest_capture_early as boolean | null) ?? null,
          eventDate: (ev?.event_date as string | null) ?? null,
          eventDatePrecision: (ev?.event_date_precision as string | null) ?? null,
          eventEndDate: (ev?.event_end_date as string | null) ?? null,
          windowStart: (ev?.papic_window_start as string | null) ?? null,
          windowEnd: (ev?.papic_window_end as string | null) ?? null,
        },
        adds: {
          eventEndDate: (ev?.event_end_date as string | null) ?? null,
          archived: (ev?.archived as boolean | null) ?? null,
          uploadsOpen: (ev?.papic_uploads_open as boolean | null) !== false,
        },
      };
    }
  }

  // Bad / reissued / deleted token → friendly dead-end (never leak why).
  if (!guest) {
    return (
      <LinkNotActive
        title="This link isn't active."
        broke="This personal QR may have been replaced with a new one."
        survived="Your invitation and your photos are unchanged."
        todo="Ask your host for your current QR or link, then open it."
      />
    );
  }

  const backToInvite = guest.slug
    ? `/${guest.slug}?invite=${encodeURIComponent(cleanToken!)}`
    : null;
  const backLink = backToInvite ? (
    <Link
      href={backToInvite}
      className="mt-5 inline-flex items-center justify-center rounded-md bg-ink/5 px-4 py-2 text-sm font-medium text-ink/70 hover:bg-ink/10"
    >
      Back to your invitation
    </Link>
  ) : null;


  /** A decorated photo is a shot taken now, so it is offered only while this gate would take it (and never after the day). */
  const canDecorate = guestCaptureGate({ ...guest.gate }).state === 'open';

  // Resolve THIS guest's Limited roll camera. sync:true self-heals a late "yes"
  // RSVP whose camera hasn't been materialized yet (provision-on-scan).
  const camera = await resolveGuestCamera(admin, guest.event_id, guest.guest_id, {
    sync: true,
  });

  /* 🔴 NO ROLL CAMERA IS NOT THE SAME AS NO CAMERA — and this page told 40 of
     40 production guests it was.
     `resolveGuestCamera` answers only about the PAID Limited roll. Production
     holds ZERO Limited snapshots, ever (measured 2026-08-25), so every guest on
     every event landed here and read "the host hasn't turned on Papic for the
     guest list yet" — while the guest camera was OPEN on all five events, the
     free pool applying to each. The page asked the wrong question and then blamed
     the host for its own answer.
     So: when the roll has nothing for this guest, ask the gate that actually
     decides whether they may shoot. If it says yes, hand them the camera that is
     already theirs, through the same token→session bridge the pool gallery link
     below already uses — no token in the destination URL, allowlisted target. */
  if (camera.status === 'none') {
    const access = await eventPapicGuestAccess(admin, guest.event_id);

    /* 📷 WHETHER IS NOT WHEN (walkthrough 4, 1 Dec 2026). `access` says this event HAS guest cameras; it never said they
       are open TODAY. The page said "Your camera’s ready" a season before the day, its button led to the camera page's
       "Guest cameras open on the day", and Memories said the same. So it asks the camera page's own gate — and the
       chapter happening now, which opens a camera early for the people in it — and says that page's words. */
    if (access === 'on') {
      const gate = guestCaptureGate({ ...guest.gate });
      const chapter = gate.state === 'open' ? null : await papicCameraChapter(admin, { eventId: guest.event_id, guestId: guest.guest_id });
      if (gate.state !== 'open' && !chapter) {
        const words = guestGateWords(gate.state === 'closed' ? 'closed' : 'not_open_yet', gate.eventDay, guest.eventName, gate.opensDay);
        // 📲 The door after the day (owner 20 Dec 2026, 30 days) — the ONE gate; it leads to the closed camera screen,
        // where the guest adds the day's photos from their phone. After the 30 days: no door, and the words say so.
        // ⏳ A 'year' on 1 January may be a real day (`newYearThatMayBeTheDay`): its door shows after it, as it always has.
        const asked =
          gate.state === 'closed' || newYearThatMayBeTheDay(guest.gate.eventDate, guest.gate.eventDatePrecision)
            ? afterTheDayAdds({ eventDate: guest.gate.eventDate, eventEndDate: guest.adds.eventEndDate, archived: guest.adds.archived })
            : null;
        const adds = gate.state === 'closed' || asked?.state === 'open' ? asked : null;
        return (
          <DoorShell
            tone="dead_end"
            eyebrow={
              <>
                <Clock aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                Your camera
              </>
            }
            title={words.title}
            sub={adds?.state === 'over' ? `${words.sub} ${ADD_PHONE_PHOTOS_OVER_WORDS}` : words.sub}
          >
            {adds?.state === 'open' && guest.adds.uploadsOpen ? (
              <AddPhonePhotosLink
                href={`/papic/me/${encodeURIComponent(cleanToken!)}/session?next=guest${guest.slug ? `&from=${encodeURIComponent(guest.slug)}` : ''}`}
                untilWords={addPhonePhotosUntilWords(adds)}
              />
            ) : null}
            {/* 📸 "See your photos" lands here once the camera is closed, and it showed only photos they are TAGGED in:
                a guest who had taken or added photos met none of them (guest walk, 24 Dec 2026). */}
            <div className="mt-6 text-left">
              <YourShotsGallery
                shots={await getGuestOwnShots(guest.event_id, guest.guest_id, OWN_SHOTS_SHOWN)}
                /* Memory lane and Delete answer the guest's own session, not the link alone: drawn when this phone holds it. */
                wallEventId={(await readGuestSession())?.guest_id === guest.guest_id ? guest.event_id : null}
                qrToken={cleanToken!}
                cameraOn={false}
                everyoneHref={null}
              />
            </div>
            <GuestGallery
              eventId={guest.event_id}
              guestId={guest.guest_id}
              token={cleanToken!}
              chapters={guest.chapters}
              canDecorate={canDecorate}
            />
            <PoolDoorway eventId={guest.event_id} token={cleanToken!} />
            {backLink}
          </DoorShell>
        );
      }

      return (
        <DoorShell
          eyebrow={
            <>
              <Camera aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
              Your camera
            </>
          }
          title="Your camera’s ready"
          sub="Tap below and your phone turns into a candid camera. Every photo you shoot lands straight in the host's Memories — no app to install."
        >
          <a
            href={`/papic/me/${encodeURIComponent(cleanToken!)}/session?next=guest`}
            data-tour="me-camera"
            className="button-primary w-full gap-2"
          >
            <Camera aria-hidden className="h-4 w-4" strokeWidth={2} />
            Open my camera
            <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={2} />
          </a>
          <GuestGallery
            eventId={guest.event_id}
            guestId={guest.guest_id}
            token={cleanToken!}
            chapters={guest.chapters}
              canDecorate={canDecorate}
          />
          <PoolDoorway eventId={guest.event_id} token={cleanToken!} />
          {backLink}
          {/* First visit only (owner 2026-09-25) — on the two pages where the
              guest's camera is ready; a dead-end page gets no welcome. */}
          <GuestSpotlight tourKey="guest_papic_me_v2" script={TOURS.guest_papic_me_v2.spotlight!} />
        </DoorShell>
      );
    }

    /* Still no camera. Say which of the three things is actually true, and stop
       asserting anything about the host that we have not checked. */
    const title =
      access === 'unknown' ? 'We couldn’t check just now.' : 'No camera for you yet.';
    const sub =
      access === 'unknown'
        ? 'Something on our side didn’t answer, so we can’t open your camera yet. Give it a moment and try again — your invitation is fine.'
        : camera.reason === 'no_seat'
          ? 'Cameras are set up for this event, but there isn’t one under your name yet. Ask your host to add you — it takes them a moment.'
          : 'Guest cameras aren’t on for this event yet. Check back closer to the day.';

    return (
      <DoorShell
        tone="dead_end"
        eyebrow={
          <>
            <Camera aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Your camera
          </>
        }
        title={title}
        sub={sub}
      >
        <GuestGallery
          eventId={guest.event_id}
          guestId={guest.guest_id}
          token={cleanToken!}
          chapters={guest.chapters}
              canDecorate={canDecorate}
        />
        <PoolDoorway eventId={guest.event_id} token={cleanToken!} />
        {backLink}
      </DoorShell>
    );
  }

  // Camera exists but the Limited order is awaiting reconciliation → no capture.
  if (camera.status === 'pending') {
    return (
      <DoorShell
        tone="dead_end"
        eyebrow={
          <>
            <Clock aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Your camera
          </>
        }
        title="Payment under review."
        sub="Your camera is reserved! The Setnayan team is confirming the host's payment — this usually clears within a day. Come back and your camera will be ready to shoot."
      >
        <GuestGallery
          eventId={guest.event_id}
          guestId={guest.guest_id}
          token={cleanToken!}
          chapters={guest.chapters}
              canDecorate={canDecorate}
        />
        <PoolDoorway eventId={guest.event_id} token={cleanToken!} />
        {backLink}
      </DoorShell>
    );
  }

  // Ready (paid + active). Hand off to the existing capture surface via the
  // seat's claim token, and surface the guest's gallery alongside it.
  return (
    <DoorShell
      eyebrow={
        <>
          <Camera aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          Your camera
        </>
      }
      title="Your camera’s ready"
      sub="Tap below and your phone turns into a candid camera for the day. Every photo you shoot lands straight in the host's Memories — no app to install."
    >
      <Link
        href={`/papic/seat/${encodeURIComponent(camera.claimToken)}`}
        data-tour="me-camera"
        className="button-primary w-full gap-2"
      >
        <Camera aria-hidden className="h-4 w-4" strokeWidth={2} />
        Open my camera
        <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={2} />
      </Link>
      <GuestGallery
          eventId={guest.event_id}
          guestId={guest.guest_id}
          token={cleanToken!}
          chapters={guest.chapters}
              canDecorate={canDecorate}
        />
      <PoolDoorway eventId={guest.event_id} token={cleanToken!} />
      {backLink}
      <GuestSpotlight tourKey="guest_papic_me_v2" script={TOURS.guest_papic_me_v2.spotlight!} />
    </DoorShell>
  );
}
