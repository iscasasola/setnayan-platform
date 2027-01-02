import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { LinkNotActive } from '@/app/_components/door/link-not-active';
import { createClient } from '@/lib/supabase/server';
import { isStoreShellRequest } from '@/lib/request-platform';
import { createAdminClient } from '@/lib/supabase/admin';
import { asPapicStyle } from '@/lib/papic-photo-styles';
import { resolveFaceTagging } from '@/lib/face-tagging-gate';
import { isDataPrivacyControlActive } from '@/lib/data-privacy-controls';
import { PapicGuestCapture } from '@/app/papic/guest/_components/papic-guest-capture';
import { getSeatOwnShots, OWN_SHOTS_SHOWN } from '@/lib/guest-live-gallery';
import { cameraBackTab } from '@/app/[slug]/_lib/hub-tabs';
import { cameraDressTintOfEvent } from '@/lib/camera-dress-of-event';
import { cameraProFor } from '@/lib/papic-photo-mark.server';
import { photoMarkOfEvent } from '@/lib/papic-photo-mark-of-event';
import { EventMonogram } from '@/app/_components/event-monogram';
import { HERO_MONOGRAM_COLUMNS } from '@/lib/hero-monogram-data';
import { CameraBridgePanel } from './_components/camera-bridge-panel';
import { PapicGuestBuyPanel } from '@/app/papic/_components/papic-guest-buy-panel';
import { papicGuestBuyEnabled } from '@/lib/papic-guest-buy-flag';
import { envFlagEnabled } from '@/lib/env-flag';
import { CAMERA_BRIDGE_SHOWN_ON_CAMERA } from '@/lib/hidden-guest-extras';
import { papicCameraChapter } from '@/lib/papic-chapter.server';
import { cameraPhotoMoments } from '@/lib/camera-photo-moments.server';
import { seatCameraWindow } from '@/lib/papic-seat-window.server';
import { eventAcceptsNewCaptures } from '@/lib/event-accepts-captures';
import { seatGateWords } from '@/lib/papic-guest-gate-words';
import { fetchSeatChallenges } from '@/lib/papic-games';
import { fetchPauseState, isPaused } from '@/lib/papic-challenge-pause';
import { eventWordsForEvent } from '@/app/[slug]/_lib/event-words';
import { SeatCameraClosed } from './_components/seat-camera-closed';
import '@/app/papic/guest/_components/papic-challenges.css';

// Papic · seat capture (public, claimer-only)
//
// 📷 ONE CAMERA (owner 2026-11-22: *"we only have one camera interface and that should be it"* · *"a no scroll
// full screen camera page"*). A seat — the host's own camera, and every camera a host hands out — opens the ONE
// approved camera (`PapicGuestCapture`, prototype papic_camera_complete_2026-10-24), full screen, in seat mode. It
// used to open its own older screen (`papic-seat-capture.tsx`, retired): tag and ⓘ on rows of their own, the roll
// under a "Your credits" label, and the first photo's face pass run in the foreground. Its shots now go through the
// shared uploader's 'seat' lane (app/api/papic/seat-capture) to the same `recordSeatCapture` fence and meter.
//
// A friend who has claimed a seat reaches this on their phone. The page
// validates — purely through RLS — that the signed-in user is THIS seat's
// claimer (paparazzi_seats_claimer_read returns the row only when claimer =
// auth.uid()), then hands off to the client camera. Captures write to
// papic_photos under the friend's own session (papic_photos_claimer_own).
//
// Token-gated; not reachable without a claim. Force-dynamic — per-request auth.

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ bridge?: string; papic_buy_error?: string; papic_release?: string; back?: string }>;
};

export default async function PapicSeatPage({ params, searchParams }: Props) {
  const { token } = await params;
  const storeShell = await isStoreShellRequest();
  const { bridge, papic_buy_error: buyError, back } = await searchParams;
  // ↩️ The Event Hub tab this camera was opened from (owner 2026-11-22: "back to where they were last") — re-checked
  // against the tab keys; the ✕ is built from the event's own slug, never from this value.
  const backTab = cameraBackTab(back);
  // Camera Bridge dark launch (build plan U1): mock-driven, no SKU active —
  // visible only via ?bridge=demo or the env flag, never by default.
  // 🙈 AND HIDDEN UNTIL THE OWNER SAYS SO (31 Oct, "hide this for now"): the constant is asked FIRST, so neither
  // ?bridge=demo nor the env flag draws it. Bring-back steps: lib/hidden-guest-extras.ts.
  const bridgeEnabled =
    CAMERA_BRIDGE_SHOWN_ON_CAMERA &&
    (bridge === 'demo' || envFlagEnabled(process.env.NEXT_PUBLIC_CAMERA_BRIDGE_ENABLED));

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect(`/papic/claim/${token}`);

  // RLS only returns the row if this user is the claimer — so this read is
  // both the lookup and the authorization. A non-claimer (or pre-claim) gets
  // null and is bounced to the claim page.
  const { data: seat, error } = await supabase
    .from('paparazzi_seats')
    .select('seat_id, event_id, seat_index, revoked_at, claimer_user_id')
    .eq('claim_qr_token', token)
    .maybeSingle();

  // 🔌 A4-82: a failed read is not "you never claimed this seat" — the claim page's retryable notice says so.
  if (error) redirect(`/papic/claim/${token}?state=unreadable`);
  if (!seat || seat.claimer_user_id !== user.id) {
    redirect(`/papic/claim/${token}`);
  }

  if (seat.revoked_at) {
    return (
      <LinkNotActive
        title="This seat was reissued."
        broke="The host handed this seat to someone else."
        survived="Photos you already took are kept."
        todo="Ask the host for a fresh claim link if you'd still like to shoot."
      />
    );
  }

  // The locked event-wide look. The claimer isn't an event member, so events
  // is read on the admin client. Defensive: pre-migration the papic_style column
  // is absent → error (not throw) → asPapicStyle falls back to ORIG.
  const admin = createAdminClient();
  const [{ data: styleRow, error: styleErr }, pro, acceptsCaptures, { data: seatMore }, ownShots] = await Promise.all([
    admin
      .from('events')
      .select(`papic_style, papic_face_mode, event_type, slug, display_name, ${HERO_MONOGRAM_COLUMNS}, logo_wanted, invite_theme, role_palette`)
      .eq('event_id', seat.event_id as string)
      .maybeSingle(),
    cameraProFor(admin, seat.event_id as string),
    // Fails OPEN inside, like the shutter's own check — a read failure never closes a live camera.
    eventAcceptsNewCaptures(admin, seat.event_id as string).catch(() => true),
    // The seat's own window and guest, on the admin client once RLS above proved this is the claimer's seat.
    admin.from('paparazzi_seats').select('guest_id, valid_from, valid_until').eq('seat_id', seat.seat_id as string).maybeSingle(),
    // 📷 This seat's own shots for My shots (live fault 6 Dec 2026: "0 from this phone" on a seat that had shot) — the
    // one own-shots reader, its seat-lane half. Null = the read failed, and the sheet says so, never "0".
    getSeatOwnShots(seat.event_id as string, seat.seat_id as string, OWN_SHOTS_SHOWN),
  ]);
  const more = (seatMore ?? {}) as { guest_id?: string | null; valid_from?: string | null; valid_until?: string | null };
  if (styleErr) console.error('[supabase-error] app/papic/seat/[token]/page.tsx · from:events.select', styleErr);
  const hubSlug = hubSlugOf((styleRow as { slug?: string | null } | null)?.slug);
  const eventName = ((styleRow as { display_name?: string | null } | null)?.display_name as string | null) || 'this event';

  // 📷 CLOSED SAYS SO BEFORE THE FIRST SHOT (live fault 1 Dec 2026). The shutter's own fence (`recordSeatCapture`)
  // refuses outside the seat's window and on a put-away event; a camera drawn anyway took the shot and then could not
  // send it. The same two rules, asked here first — a courtesy, the record step still enforces.
  const { state: windowState, opensDay } = await seatCameraWindow({ event_id: seat.event_id as string, valid_from: more.valid_from, valid_until: more.valid_until });
  const gate: 'not_started' | 'closed' | 'put_away' | null = !acceptsCaptures
    ? 'put_away'
    : windowState === 'open'
      ? null
      : windowState;
  if (gate) {
    return <SeatCameraClosed words={seatGateWords(gate, opensDay, eventName)} hubSlug={hubSlug} />;
  }

  const eventStyle = asPapicStyle(
    (styleRow as { papic_style?: string } | null)?.papic_style,
  );
  // Face-tag mode gate (One-Pool spec §3.4). Fail-closed to mode_b: a
  // pre-migration DB (column absent → row read null) yields no embedding.
  // The EFFECTIVE mode (lib/face-tagging-gate.ts): automatic when the event's
  // Papic is active (owner 2026-09-30), the couple's "off" still wins — this
  // page used to ask only what the admin set, and ignored the couple.
  const faceMode = (await resolveFaceTagging(admin, seat.event_id as string)).mode;

  // Geo-stamp gate (papic_geo_metadata, RA 10173). Resolved server-side so the
  // client only requests a location fix when the owner has activated the control;
  // the server re-gates on write (recordSeatCapture). Fail-closed → OFF by default.
  const geoEnabled = await isDataPrivacyControlActive('papic_geo_metadata');

  // Guest "Add credits" doorway (owner-locked 2026-07-29), flag-dark behind
  // NEXT_PUBLIC_PAPIC_GUEST_BUY — the panel self-gates and renders null when the
  // flag is off, so this page is byte-identical today.
  //
  // ── ANY camera the holder claimed may buy its OWN shots (owner 2026-08-02) ──
  //
  // This used to require a camera that ALREADY held a dedicated balance, which
  // is circular: a guest could not buy their first private shots without
  // already having private shots. So a pool guest whose shared pot ran dry had
  // no way to keep shooting, and the only purchase on offer topped up the
  // HOST's pool — money that anyone else could then spend.
  //
  // The old note warned that granting a pool seat dedicated points "silently
  // moves it off the pool the host is watching". True, and it is the intended
  // behaviour rather than a hazard: `papic_reserve_capture_split` spends
  // `papic_seat_dedicated_points(seat)` FIRST and takes only the remainder from
  // the shared pool, so a camera spends what its holder paid for first and falls
  // back to the pool the moment those run out. The host is never billed for shots a guest bought,
  // and the guest is never stranded once they are spent.
  //
  // Entitlement is still decided in app/papic/buy/actions.ts from the
  // credential — this is only an offer.
  const canReloadOwnCamera = papicGuestBuyEnabled();

  // 📷 THE CHAPTER THIS CAMERA SHOOTS INTO (owner 2026-11-01): the event's chapter now, only when this claimer may
  // shoot into it (the database's own refusal — its window and its photo rule). Null = the whole event, as before.
  const chapter = await papicCameraChapter(admin, {
    eventId: seat.event_id as string,
    guestId: more.guest_id ?? null,
    userId: user.id,
  });

  // 🎨 The camera's dress, exactly as the guest camera reads it: Pro wears the event's logo on the shutter and its
  // theme colour; a failed read is the free camera, never a guess at Pro.
  const dressRow = (styleRow ?? null) as
    | (Parameters<typeof EventMonogram>[0]['event'] & { logo_wanted?: boolean | null; invite_theme?: string | null; role_palette?: unknown })
    | null;
  const cameraDress = {
    pro,
    tint: cameraDressTintOfEvent(pro, dressRow),
    logo: pro && dressRow ? <EventMonogram event={dressRow} size="lg" /> : null,
  };

  // 🏆 THE EVENT'S CHALLENGES ON THIS CAMERA (live fault 1 Dec 2026 — the owner's own camera showed none while his
  // board held twenty). Read once here; drawn as prompts for the next shot. A failed read draws no pill (null).
  let organizer: string | null = null;
  let eventWord: string | null = null;
  try {
    const w = await eventWordsForEvent(seat.event_id as string);
    organizer = w.organizer;
    eventWord = w.eventWord;
  } catch {
    /* neutral words — never a raw token */
  }
  const [board, pause, photoMoments] = await Promise.all([
    fetchSeatChallenges(admin, {
      eventId: seat.event_id as string,
      guestId: more.guest_id ?? null,
      words: { organizer, eventWord },
    }),
    fetchPauseState(admin, seat.event_id as string),
    cameraPhotoMoments(admin, seat.event_id as string),
  ]);
  const { solemn } = await eventWordsForEvent(seat.event_id as string);
  const seatChallenges = board.measured ? { missions: board.missions, paused: isPaused(pause) } : null;

  return (
    <>
      <PapicGuestCapture
        /* Standalone and full screen: the camera IS the page (no scroll — CameraPageLock). */
        embedded={false}
        guestName=""
        eventName={eventName}
        solemn={solemn}
        eventId={(seat.event_id as string) ?? ''}
        /* A seat's shots carry the seat token (the seat lane), never a guest's owner tag. */
        uploadOwner={null}
        /* No personal countdown on a seat: the record step meters the seat and the event's pot, and a credit refusal
           turns the camera to its "credits ran out" state (PRIV-1 keeps the pot's figure off a handed-out camera). */
        initialRemaining={0}
        total={0}
        capApplies={false}
        sponsorShare={false}
        /* Guest-only parts stay off: the photo terms, the face step, Kwento. */
        termsAccepted
        needsFaceEnroll={false}
        canKwento={false}
        eventStyle={eventStyle}
        faceMode={faceMode}
        // ✕ back to the Event Hub tab this was opened from (Live when opened directly) — the event's own slug.
        exitTo={hubSlug ? { slug: hubSlug, tab: backTab } : null}
        dress={cameraDress}
        photoMark={photoMarkOfEvent(dressRow, pro)}
        chapter={chapter}
        photoMoments={photoMoments}
        seat={{ token, geoEnabled, isAnon: Boolean(user.is_anonymous) }}
        lastShotUrl={ownShots?.shots[0]?.url ?? null}
        myShots={ownShots?.shots ?? null}
        myShotsUnread={ownShots === null}
        seatChallenges={seatChallenges}
      />
      {bridgeEnabled ? (
        <CameraBridgePanel
          token={token}
          seatIndex={seat.seat_index as number}
          eventId={(seat.event_id as string) ?? ''}
        />
      ) : null}
      {/* 🔒 Withheld in the store shell — same reason as /papic/guest: rung
          prices plus a purchase. The seat's capture surface is untouched.
          The "Add credits" doorway floats over the camera (as on the guest camera); it never adds a row below it. */}
      {!storeShell && (
      <PapicGuestBuyPanel
        seatToken={token}
        returnTo={`/papic/seat/${token}`}
        error={buyError ?? null}
        canReloadOwnCamera={canReloadOwnCamera}
        eventId={(seat.event_id as string) ?? null}
        ownSeatId={(seat.seat_id as string) ?? null}
      />
      )}
    </>
  );
}

/** The event's own slug as a one-segment internal path, or null — never a URL. */
function hubSlugOf(slug: string | null | undefined): string | null {
  return typeof slug === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(slug) ? slug : null;
}
