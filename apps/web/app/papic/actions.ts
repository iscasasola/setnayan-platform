'use server';

import { headers } from 'next/headers';
import { seatClaimability } from '@/lib/papic-seat-claimability';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { shownLabelsByStored } from '@/lib/table-auto-name.server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
// ⚠ `releaseCaptureCredits` is NOT imported here any more, and that is
// deliberate. The seat path's spend and its row commit in one transaction, so
// there is nothing to hand back; the guest route still imports it, because that
// path's reserve and insert are genuinely two steps. See the record block below.
import { enqueueDriveCopy, runDriveCopyBatch } from '@/lib/drive-copy';
import { screenCapture } from '@/lib/nsfw-screen';
import { ingestToWall } from '@/lib/live-wall';
import { enforceRateLimit } from '@/lib/with-rate-limit';
// ⚠ In a plain module, NOT here: a 'use server' file may only export async
// functions, and exporting a constant from one typechecks and then fails the
// production build. See lib/papic-capture-ceiling.ts.
import {
  PAPIC_SEAT_BURST,
  PAPIC_SEAT_BURST_WINDOW_S,
} from '@/lib/papic-capture-ceiling';
import { parsePapicTagScan } from '@/lib/papic-tag';
import { autoTagCapture } from '@/lib/face-match';
import { isDataPrivacyControlActive } from '@/lib/data-privacy-controls';
import { buildPapicGeoFields, type PapicGeoInput } from '@/lib/papic-geo';
import { capturedAtIso } from '@/lib/papic-capture-minute';
import { papicSeatAnonEnabled } from '@/lib/papic-seats';
import { readBoothToolOpen } from '@/lib/booth-tool.server';
import { SUPPLIER_CAMERA_SKU, type ShotScanRef } from '@/lib/supplier-shot-photos';
import {
  papicPerCameraTier,
  isPaidCameraTier,
  papicCameraOrderPaid,
  papicCaptureCost,
  papicCountdownPrice,
  isPapicCountdownKey,
  papicSeatCaptureSource,
} from '@/lib/papic-cameras';
import { papicManualUploadsClosed } from '@/lib/papic-uploads-open';
import { countdownPricedUploadAllowed, settleCountdownOverflow } from '@/lib/countdown-video-upload.server';
import { readEventPoolStatus } from '@/lib/papic-event-pool';
import { captchaOptions, captchaTokenFromForm, isCaptchaRefusal } from '@/lib/turnstile';
import { venueDoorThrottleEnabled } from '@/lib/venue-door-flag';
import { allowVenueDoorAttempt, VENUE_DOORS, VENUE_DOOR_STATE } from '@/lib/venue-door-throttle';
import { clipWebKeyDistinct } from '@/lib/papic-display-ref';
import { papicSeatCapturePolicy, parseClientRef } from '@/lib/r2-client-ref';
import { seatWindowRefusal } from '@/lib/papic-window';
import { seatCameraWindow } from '@/lib/papic-seat-window.server';
import { judgedTakenAtClaim } from '@/lib/photo-taken-at';
import { takenAtFromStoredOriginal, writeHandAddedTakenAt } from '@/lib/photo-taken-at.server';
import { eventAcceptsNewCaptures } from '@/lib/event-accepts-captures';
import { papicChapterCaptureDecision, readChapterId } from '@/lib/papic-chapter';
import { linkCaptureToChapter, papicChapterRefusal } from '@/lib/papic-chapter.server';
import { seatClaimer } from '@/lib/papic-landed-claimer.server';

// Server-side 10-second clip cap (owner 2026-07-22 · §0 · not configurable). The
// client enforces 10s with a recorder timer; this tolerance (10.5s) absorbs
// MediaRecorder stop latency while still rejecting clips that are clearly long.
const CLIP_MAX_MS_SERVER_TOLERANCE = 10_500;

// Papic · paparazzo (claimer) actions — the public photo-crew surface.
//
// These run under the SIGNED-IN FRIEND's session (not a couple), so they lean
// on the iteration-0012 RLS that gives a claimer rights on their OWN seat:
//   • paparazzi_seats_claimer_read — SELECT a seat where claimer = auth.uid()
//   • papic_photos_claimer_own      — INSERT/SELECT photos on a seat they
//     claimed (WITH CHECK also requires the seat is not revoked)
// and the SECURITY DEFINER papic_claim_seat() RPC (migration 20260718000000)
// for the claim itself (the seat isn't theirs yet, so RLS can't grant it —
// the token is the capability, auth.uid() is the claimer).
//
// SAFETY — nothing here runs on an always-rendered page; both actions are
// reached only from the token-gated /papic/claim + /papic/seat routes. Until
// migration 20260718000000 is applied, papic_claim_seat() is absent, so the
// claim action surfaces a friendly error rather than throwing.

type SeatClaimStatus =
  | 'claimed'
  | 'taken'
  | 'invalid'
  | 'unauthenticated'
  | string;

// `seatClaimability` lives in lib/papic-seat-claimability.ts (final check A4-B03: the claim PAGE asks it on arrival).
// A REFUSED read is 'unreadable' — never 'invalid', which tells a crew member holding a perfectly good link that it
// "isn't active" (S41b).

/**
 * Claim the seat a token points at and route to the capture surface. When the
 * login-free flag is ON, a friend with no account never sees a login wall: we
 * mint a Supabase NATIVE anonymous session (a real auth.uid()) right here — but
 * ONLY after confirming the token is a claimable seat, so a stale/taken/
 * prefetched link can't leak an orphan anon row. The minted uid satisfies the
 * authenticated-only papic_claim_seat() RPC and every claimer-keyed RLS policy
 * downstream, so nothing else changes. Flag OFF → unchanged /login bounce.
 */
export async function claimPapicSeat(formData: FormData) {
  const rawToken = formData.get('token');
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!token) redirect('/dashboard');

  const supabase = await createClient();
  let {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    if (papicSeatAnonEnabled()) {
      // ⚖ Venue-sized throttle, OFF until the owner rules on the seat-claim
      // trade (lib/venue-door-flag.ts). Runs BEFORE the admin token lookup —
      // that lookup is what an enumerating script would be spending.
      if (venueDoorThrottleEnabled()) {
        const venueThrottle = await allowVenueDoorAttempt(
          VENUE_DOORS.papicSeatClaim,
          null,
          await headers(),
        );
        if (!venueThrottle.allowed) {
          redirect(`/papic/claim/${token}?state=${VENUE_DOOR_STATE}`);
        }
      }
      const claimability = await seatClaimability(token);
      if (claimability === 'taken') redirect(`/papic/claim/${token}?state=taken`);
      // A refused read is not a dead link — back to the form, retryable (S41b).
      if (claimability === 'unreadable') redirect(`/papic/claim/${token}?state=unreadable`);
      if (claimability !== 'claimable') {
        redirect(`/papic/claim/${token}?state=invalid`);
      }
      const { data: anon, error: anonError } =
        await supabase.auth.signInAnonymously({
          // Global Supabase captcha gates anonymous sign-in too. The claim form
          // carries a <TurnstileField> once captcha is on; empty → {} → no-op.
          options: captchaOptions(captchaTokenFromForm(formData)),
        });
      if (anonError || !anon.user) {
        console.error('[claimPapicSeat] anon sign-in failed:', anonError?.message);
        // 🔴 A BOT-CHECK REFUSAL IS NOT A DEAD LINK. `?state=error` renders
        // "This link isn't active — ask the host for your latest claim link",
        // which is a TERMINAL screen with no form and no retry. Told that, a
        // photo-crew member at a wedding re-scans the same QR and hits the same
        // wall; their link was fine all along. Captcha makes this reachable for
        // the most ordinary reason there is — tapping a moment before the check
        // finished — so it gets its own retryable state.
        redirect(
          `/papic/claim/${token}?state=${
            isCaptchaRefusal(anonError) ? 'verify' : 'error'
          }`,
        );
      }
      user = anon.user;
    } else {
      redirect(`/login?next=${encodeURIComponent(`/papic/claim/${token}`)}`);
    }
  }

  const { data, error } = await supabase.rpc('papic_claim_seat', {
    p_token: token,
  });

  if (error) {
    // Missing RPC (pre-migration · 42883) or any failure → soft error state.
    redirect(`/papic/claim/${token}?state=error`);
  }

  const status = ((data ?? {}) as { status?: SeatClaimStatus }).status ?? 'error';

  switch (status) {
    case 'claimed':
      redirect(`/papic/seat/${token}`);
      break;
    case 'taken':
      redirect(`/papic/claim/${token}?state=taken`);
      break;
    case 'invalid':
      redirect(`/papic/claim/${token}?state=invalid`);
      break;
    case 'unauthenticated':
      redirect(`/login?next=${encodeURIComponent(`/papic/claim/${token}`)}`);
      break;
    default:
      redirect(`/papic/claim/${token}?state=error`);
  }
}

/**
 * The event-scoped pass pool's live state, returned on a successful capture so
 * the camera can show a SOFT-STOP warning before the hard stop. `undefined`
 * (omitted) for every event without a flat per-event pass — those have no fence.
 *
 * 🔒 A WARNING, NEVER A BALANCE (owner-locked, PRIV-1). This signal used to
 * carry `remaining` and `total`, and `/papic/seat/[token]` printed `remaining`
 * into "Running low — about N credits left for this event." That page's own
 * comment says the claimer ISN'T AN EVENT MEMBER: a seat token is what a guest
 * is handed at the table, so the couple's pot balance was being read by the
 * friend holding the camera. The owner's ruling is that a credit balance shown
 * to a stranger must be hidden — it is the couple's money.
 *
 * 🔑 THE FIGURE IS GONE FROM THE WIRE, NOT JUST FROM THE PIXELS. Both numbers
 * crossed to the browser in the server-action response on EVERY successful
 * capture, whether or not `soft` was true and whether or not anything drew
 * them — readable in the network tab regardless. Suppressing them only in the
 * render would have left the disclosure exactly where it was.
 *
 * ⚠ AND THE REMOVAL IS UNCONDITIONAL, WHICH IS THE POINT. A figure withheld
 * only while the pot is low turns its own ABSENCE into the answer: the reader
 * infers "healthy" from the silence and the leak survives as an oracle. No
 * reader of this type ever gets a number, in either state.
 *
 * The couple and the coordinator still see the real figure — on
 * /dashboard/[eventId]/studio/papic, which is theirs. Nothing there changed.
 */
export type EventPoolSignal = {
  /** True once usage crosses the admin-set soft-stop line (default 85%). */
  soft: boolean;
};

export type RecordSeatCaptureResult =
  | {
      ok: true;
      count: number;
      photoId: string | null;
      eventPool?: EventPoolSignal;
    }
  | { ok: false; error: string };

/** 📸 Why a supplier's camera may not record this right now, in the uploader's words. Null = it may. */
async function supplierCameraRefusal(
  seatId: string,
  eventId: string,
  userId: string,
  kind: 'photo' | 'clip',
  scan: ShotScanRef | null,
): Promise<string | null> {
  if (!scan) return 'no_shot';
  if (kind !== 'photo') return 'missing_input';
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from('supplier_shot_cameras')
      .select('vendor_profile_id')
      .eq('seat_id', seatId)
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      logQueryError('recordSeatCapture.supplierCamera', error, { seat_id: seatId }, 'graceful_degrade');
      return 'lookup_failed';
    }
    const vendorProfileId = (data as { vendor_profile_id: string } | null)?.vendor_profile_id;
    if (!vendorProfileId) return 'not_your_seat';
    const open = await readBoothToolOpen(admin, { vendorProfileId, userId, eventId });
    if (open.status !== 'ok') return 'lookup_failed';
    return open.data ? null : 'not_owned';
  } catch {
    return 'lookup_failed';
  }
}

/**
 * Record one captured photo for a claimed seat. The bytes are already in R2
 * (the client PUT them via /api/upload); this weighs the capture and then
 * writes the papic_photos row.
 *
 * 🔑 THIS FUNCTION IS THE WHOLE FENCE, and that is a change. It used to write
 * the row under the CLAIMER'S SESSION and lean on RLS, and this docblock said
 * so — while `authenticated` held INSERT on all 39 grantable columns, so the
 * same person could POST straight to PostgREST and skip every check below: the
 * burst limiter, the 10-second cap, the capture window, the paid-order gate,
 * the put-away gate, the RA 10173 geo control and the credit reservation. As of
 * migration 20271169487222 that grant is gone and the row goes in through the
 * SERVICE ROLE, so nothing enforces those rules except the code in this
 * function. Do not move a check out of it without moving the enforcement.
 *
 * ⚠ The authorization it replaced is done EXPLICITLY here, not inherited: the
 * seat is resolved under the caller's own session (so RLS still scopes the
 * lookup), `claimer_user_id` is compared to `auth.uid()` by hand, and a revoked
 * seat is refused — the three things the old WITH CHECK asserted. All three are
 * then asked AGAIN inside the record function, against the row.
 *
 * ✅ THE CREDIT AND THE PHOTOGRAPH ARE NOW ONE TRANSACTION (migration
 * 20271170528490). This used to reserve the credits and then write the row in
 * two round trips, with an application-side unwind for the ordinary failure —
 * which could not cover a process death, a timeout or a deploy landing in the
 * gap, each of which left the couple charged for a photograph that does not
 * exist. `papic_record_seat_capture` does the authorization, the split reserve
 * and the insert in one SECURITY DEFINER function: they commit together or
 * neither happens, and there is nothing left for an unwind to do. This follows
 * the shape `papic_record_guest_capture` has used for the guest half of Papic
 * since it shipped.
 *
 * ⛔ THE FIVE GATES BELOW STILL LIVE HERE, and every one of them refuses BEFORE
 * a credit is touched: the Upstash burst limiter (which cannot move into
 * Postgres and fails open by design), the 10-second clip cap, the capture
 * window, the paid-order gate and the put-away gate. Moving one of them out of
 * this function without moving its enforcement re-opens exactly what
 * 20271169487222 closed.
 *
 * Returns the friend's new running capture count, or a soft error the capture
 * UI can show without crashing (never throws — the camera should keep working).
 */
export async function recordSeatCapture(
  token: string,
  r2ObjectKey: string,
  kind: 'photo' | 'clip' = 'photo',
  posterR2Key?: string,
  durationMs?: number,
  geo?: PapicGeoInput,
  /** 🕐 The shutter instant, from the device that took it. Optional and last:
   *  a caller that does not know (the dashboard's add-to-library import) sends
   *  nothing and the row falls to the upload minute, exactly as before. */
  capturedAtMs?: number,
  /** 📷 The chapter the camera showed at the shutter (owner 2026-11-01). Optional and last: no chapter = event-wide. */
  chapterId?: string | null,
  /** 📤 Added by hand — sent ONLY by Memories' "Add photos" (owner 2026-11-22: a host's LIVE shot costs the camera
   *  price; a file added from the device is × PAPIC_UPLOAD_MULTIPLIER, = 1 since 14 Dec 2026). Counted only on a host camera's seat. */
  addedByHand?: boolean,
  /** 📅 When a hand-added file was TAKEN, as the phone read it (`takenAtClaim`: its EXIF date, else its lastModified).
   *  Owner 13 Dec 2026: the album is grouped by the day a photo was taken. Judged here (`judgedTakenAtClaim`); used only
   *  for a hand-added file on a host camera's seat. Optional and last. */
  takenAt?: unknown,
  /** 📸 A SUPPLIER's camera only: the shot it was taken for (the shop's service + number). Checked by the database
   *  (`supplier_shot_record`); a supplier's camera records nothing without it, any other camera ignores it. */
  scan?: ShotScanRef | null,
): Promise<RecordSeatCaptureResult> {
  // RAW-ONLY record path (Papic storage PR-1): this writes the raw clip/photo row
  // with NULL clip_web columns. The small H.264 web copy is a separate, off-drain
  // FIRE-AND-FORGET step (persistSeatClipWebCopy) fired by the capture client AFTER
  // this returns — never inline here, so a multi-second wasm transcode can't delay
  // the raw record or occupy the serial drain worker. Mirrors the guest path, where
  // papic_record_guest_capture also records the raw only and the web copy follows.
  const cleanToken = token?.trim();
  const cleanKey = r2ObjectKey?.trim();
  // Poster frame (clips only) — the NSFW screen's image proxy for the video.
  const cleanPoster = kind === 'clip' ? posterR2Key?.trim() || null : null;
  if (!cleanToken || !cleanKey) return { ok: false, error: 'missing_input' };

  // ⏱ ONE CAMERA CANNOT EMPTY THE POT — the accepts/sec limiter the Papic plan
  // asked for (Papic_Build_Brief_2026-07-17 · Papic_v3_Whats_Next_2026-07-18,
  // both under "Open risks / must-hold invariants"). It was written, wired to
  // three other routes, and put on no capture path at all.
  //
  // 🔑 PER CAMERA, NEVER PER EVENT, and that is the whole design. The owner's
  // stated peak is 1–250 captures per second FOR AN EVENT, spread over many
  // phones; an event-level limiter would have to sit above that to avoid
  // capping the product, at which point it protects nothing. A single camera
  // shooting faster than this is not a person — it is a stuck loop, a replayed
  // request, or a script, and each one of those spends real credits from the
  // couple's pot.
  //
  // ⚖ THE CEILING IS DELIBERATELY FAR ABOVE A HUMAN. `PAPIC_SEAT_BURST` in five
  // seconds is ~12/second sustained with a full second of burst headroom — a
  // paparazzo hammering the shutter never meets it, and a runaway client meets
  // it immediately.
  //
  // 🪤 IT FAILS OPEN BY CONSTRUCTION (see lib/with-rate-limit.ts): a limiter
  // outage must never stop a wedding being photographed. That is the correct
  // direction here — the thing being protected is a credit balance, not a
  // security boundary.
  const burst = await enforceRateLimit('papic_seat_capture', cleanToken, {
    limit: PAPIC_SEAT_BURST,
    windowSecs: PAPIC_SEAT_BURST_WINDOW_S,
  });
  if (!burst.ok) return { ok: false, error: 'too_fast' };

  // Server-side 10-second clip cap (defense-in-depth · owner 2026-07-22 · §0).
  // The client enforces it with a recorder timer, but the 10s cap must not rely
  // on the browser alone: a measured duration over the tolerance is rejected
  // here. Spoofable by a hostile direct caller, but raises the bar beyond
  // "client setTimeout only"; the tight per-object byte ceiling on the upload
  // presign (api/upload, papic seat branch) is the backstop against long clips.
  if (
    kind === 'clip' &&
    typeof durationMs === 'number' &&
    Number.isFinite(durationMs) &&
    durationMs > CLIP_MAX_MS_SERVER_TOLERANCE
  ) {
    return { ok: false, error: 'clip_too_long' };
  }

  // 📲 WHO IS SHOOTING. The claimer's sign-in — or, for a shot that LANDED in the background (app 1.1), the claimer
  // the staged row names, set only by server code (lib/papic-landed-claimer.server.ts; never an argument a browser
  // could choose). The landed read is the service role held to the same claimer (the filter below), so it finds
  // exactly the row the claimer's own RLS read would.
  const claimer = await seatClaimer();
  if (!claimer) return { ok: false, error: 'unauthenticated' };
  const { reader, claimerId, landed } = claimer;

  // RLS (paparazzi_seats_claimer_read) only returns the row when this user is
  // the claimer — so resolving the seat by token doubles as the auth check.
  let seatQuery = reader
    .from('paparazzi_seats')
    .select(
      'seat_id, event_id, revoked_at, claimer_user_id, tier, sku_code, paid_order_id, valid_from, valid_until, seat_index',
    )
    .eq('claim_qr_token', cleanToken);
  if (landed) seatQuery = seatQuery.eq('claimer_user_id', claimerId);
  const { data: seat, error: seatError } = await seatQuery.maybeSingle();

  if (seatError) {
    if (seatError.code === '42P01' || seatError.code === '42703') {
      return { ok: false, error: 'unavailable' };
    }
    return { ok: false, error: 'lookup_failed' };
  }
  if (!seat || seat.claimer_user_id !== claimerId) {
    return { ok: false, error: 'not_your_seat' };
  }
  if (seat.revoked_at) return { ok: false, error: 'revoked' };

  // 🔒 THE FILE MUST BE THIS CAMERA'S OWN (2026-09-10). The keys arrive as
  // arguments and the row goes in through the SERVICE ROLE, so nothing else
  // asks where they point — and the full-resolution sweep later DELETES whatever
  // `r2_object_key` names, with the admin client, on a clock. A claimer handing
  // this action a stranger's key (another couple's photo, a supplier's ID in the
  // private bucket) would have had it recorded as their own capture and then
  // destroyed. `/api/upload`'s seat branch mints every legitimate key under this
  // seat's folder, so a ref outside it is refused — terminal, because retrying
  // the same key can never succeed. See papicSeatCapturePolicy.
  {
    const seatPolicy = papicSeatCapturePolicy(
      seat.event_id as string,
      seat.seat_id as string,
      typeof seat.seat_index === 'number' ? seat.seat_index : null,
    );
    if (
      !parseClientRef(cleanKey, seatPolicy) ||
      (cleanPoster !== null && !parseClientRef(cleanPoster, seatPolicy))
    ) {
      return { ok: false, error: 'missing_input' };
    }
  }

  // Per-camera seats (sku_code PAPIC_CAMERA_*) have their OWN paid-gate + daily
  // quota (below) and are NOT the legacy PAPIC_SEATS pack — so they skip the
  // pack ownership check. null for legacy pack seats (unchanged).
  const cameraTier = papicPerCameraTier(
    seat.sku_code as string | null,
    seat.tier as string | null,
  );

  // Entitlement re-check (legacy PAPIC_SEATS pack only). A claimed seat must not
  // keep accepting captures forever if the event's PAPIC_SEATS order was
  // cancelled / refunded / lapsed. Mirrors the guest disposable-camera path,
  // which gates every insert on ownership.
  //
  // Read on the ADMIN client, not the friend's session: a claimer (esp. an
  // anonymous one) is NOT an event member, so the orders RLS read would return
  // nothing under their session and wrongly block every capture. Fail-OPEN on a
  // config/transient error (admin client unavailable) — a refunded event still
  // capturing is far better than the camera breaking for a paying couple.
  //
  // 🛑 THE PACK IS RETIRED (owner 2026-11-05: "no one. remove both"). A pack
  // seat shot UNMETERED (cost 0) while its event owned PAPIC_SEATS; nobody owns
  // it now, so such a seat is refused outright — the same 'not_owned' it already
  // got from every event that did not hold the pack. Never a free shot.
  //
  // 📸 A SUPPLIER'S CAMERA (Photobooth / Photoman, 27 Dec 2026) is neither: it is the shop's own, paid from the SHOP
  // WALLET, and it takes a photo only for one of its shots, while the shop may use the tool. The couple can write a
  // seat's `sku_code`, so the proof is `supplier_shot_cameras`, asked here and again in the database.
  const supplierCamera = seat.sku_code === SUPPLIER_CAMERA_SKU;
  if (supplierCamera) {
    const refused = await supplierCameraRefusal(seat.seat_id as string, seat.event_id as string, claimerId, kind, scan ?? null);
    if (refused) return { ok: false, error: refused };
  } else if (!cameraTier) return { ok: false, error: 'not_owned' };

  // ── Per-CAMERA enforcement (per-camera model · PR3) ─────────────────────
  // Every seat that reaches here is a per-camera seat (the retired pack was
  // refused just above). A paid camera
  // (roll/unlimited) only shoots once its order is PAID; the daily capture-
  // POINTS budget is reserved atomically at the record layer (the
  // authoritative gate; the presign probe in /api/upload is the orphan-byte
  // leak guard). Free cameras (tier 'free' · provisionFreeCamerasAdmin) meter
  // through the same points gate at the free budget.
  //
  // ⚠ THERE IS NO LONGER AN ABORT SCOPE HERE, AND THAT IS THE FIX, NOT AN
  // OMISSION. Two locals used to carry the seat + event through the function so
  // a failed insert could hand the reserved credits back. The spend and the row
  // now commit in one transaction (papic_record_seat_capture), so there is no
  // state between them for anything to clean up — and no window in which a
  // process death could leave credits spent on a photograph that does not exist.
  // Do not reintroduce a release on this path: it would refund a spend that
  // either committed with its row or never happened.
  /*
    ── PUT AWAY = the shutter stops (owner 2026-08-16) ───────────────────────
    OUTSIDE the `if (cameraTier)` block, deliberately. It sat inside on the
    first cut, which scoped a rule about the EVENT to a per-camera SKU
    allow-list: a seat whose `sku_code` is outside PER_CAMERA_SKUS (the legacy
    PAPIC_SEATS pack) resolves `cameraTier === null` and skipped the gate
    entirely, while this function's own docblock claims the rule covers
    recordSeatCapture unqualified. No live seat escapes today — checkout refuses
    the retired SKU — so this is a latent hole, not a live one, which is exactly
    the kind that gets found by the first person to buy the wrong thing.

    🪤 AND THE POSITION TEST COULD NOT SEE IT. Asserting
    `indexOf('eventAcceptsNewCaptures(') < indexOf('if (!unlocked)')` is
    satisfied by the buggy placement too — an ORDER check says nothing about
    which conditional you are nested inside.

    Not folded into the record call below either: a rule about the EVENT
    belongs before the spend, not inside it.

    Fails OPEN — see the helper for why a read failure must never stop a live
    celebration's cameras. Wrapped, because an unavailable admin client must
    take the same fail-OPEN branch as an unreadable row: a config error must
    never be the thing that stops a wedding's cameras.
  */
  let acceptsCaptures = true;
  try {
    acceptsCaptures = await eventAcceptsNewCaptures(
      createAdminClient(),
      seat.event_id as string,
    );
  } catch {
    acceptsCaptures = true;
  }
  if (!acceptsCaptures) {
    return { ok: false, error: 'event_put_away' };
  }

  /*
    ── "MAY PHOTOS BE ADDED BY HAND?" — READ ON THE SERVER, NOT ON THE SCREEN ──

    The couple's switch (`events.papic_uploads_open`) shipped governing the
    studio PAGE: it hides the file picker. That was honest while the couple was
    the only person it could stop, and dishonest the moment anything else can
    reach this function — a hidden button is one `fetch` away from not being
    hidden, and a server action is a public endpoint.

    🔑 THE SEAT IS WHAT ANSWERS IT. The picker is not a separate capture path; it
    is the Uploads camera taking a shot. So the gate keys on the seat's own
    `seat_index`, a fact in the database rather than a claim the client makes,
    and it therefore holds for a surface nobody has written yet.

    ⛔ EVERY OTHER SEAT PASSES THROUGH UNTOUCHED. Turning this off must never
    stop a paparazzo photographing a wedding — the OFF copy promises exactly
    that: "Only what your cameras capture."

    ⚠ Above the metering on purpose: a refused upload must not have spent a
    credit. Fails OPEN on an unreadable switch — see the helper for why.
  */
  {
    let uploadsClosed = false;
    try {
      uploadsClosed = await papicManualUploadsClosed(
        createAdminClient(),
        seat.event_id as string,
        seat.seat_index as number | null,
      );
    } catch {
      uploadsClosed = false;
    }
    if (uploadsClosed) return { ok: false, error: 'uploads_closed' };
  }

  // The capture's price, in credits. ONE number describing what this capture is
  // worth, handed to the record function, which spends it or refuses. It is
  // never 0 for a real capture any more: the two things that used to zero it
  // (the Unlock pass and the PAPIC_SEATS pack) are retired, owner 2026-11-05.
  // 📤 Live shot or added by hand — asked ONCE (`papicSeatCaptureSource`): the window gate, the price and the taken date
  // below all read it.
  const captureSource = papicSeatCaptureSource(typeof seat.seat_index === 'number' ? seat.seat_index : null, addedByHand === true);
  let meterCost = 0;
  // 💰 Set only when this photo is priced at the countdown rate: what it would have cost without it. The record step's
  // after-the-write check (`settleCountdownOverflow`) charges the difference if the photo landed past the cap.
  let countdownFullCost: number | null = null;
  {
    if (cameraTier) {
      // ── Capture WINDOW gate (owner 2026-06-26) ──────────────────────────
      // The camera only shoots inside the event's chosen window: the seat's own dates AND the event's as they are today
      // (`seatCameraWindow` — a date that moved moves the cameras).
      // Closing the window ends CAPTURE only — the gallery + delivery stay open
      // forever. Fail-OPEN on absent/null bounds (legacy seats had none) so a
      // pre-window camera is never broken. Applies to per-camera seats only.
      // ⚠ SHARED HELPER — it reads the dates through captureWindowState(). Parsing the DATE columns
      // with Date.parse() reads them as midnight UTC (08:00 Manila) and makes a
      // one-day window zero-width.
      // 📤 A file the host ADDS BY HAND is not held back by the window's START (owner 13 Dec 2026: older photos and
      // preparations are added manually) — `seatWindowRefusal`, the one rule the presign asks too.
      const windowRefused = seatWindowRefusal(
        (
          await seatCameraWindow({
            event_id: seat.event_id as string,
            valid_from: seat.valid_from as string | null,
            valid_until: seat.valid_until as string | null,
          })
        ).state,
        captureSource,
      );
      if (windowRefused === 'capture_not_started') return { ok: false, error: 'capture_not_started' };
      if (windowRefused) return { ok: false, error: 'capture_window_closed' };

      // 🛑 NO UNLOCK PASS. The "Unlock all of Papic" pass used to make every
      // camera on its event shoot unmetered (cost 0) and, through its two
      // umbrellas, free the paid rungs. It is retired (owner 2026-11-05:
      // "no one. remove both"): every capture is metered.
      // Every PAID rung (mini · legacy roll · ltd · unlimited) is gated; only the
      // free tier skips. Expressed as "not free" so a new rung can never slip
      // through the paid-gate by being missing from an allow-list.
      if (isPaidCameraTier(cameraTier)) {
        let paid = false;
        try {
          const admin = createAdminClient();
          paid = await papicCameraOrderPaid(
            admin,
            seat.paid_order_id as string | null,
          );
        } catch {
          paid = false;
        }
        if (!paid) return { ok: false, error: 'awaiting_payment' };
      }
      // 🔑 THE LENGTH IS KNOWN HERE, so this is where a video is billed for
      // what it actually was (owner 2026-08-11: 1-2s=2 · 3s=3 · 4-6s=5 ·
      // 7-10s=8). The presign seam above could not know it — no file exists
      // yet — so it gates on the cheapest band and the reserve is the gate of
      // record, exactly as it already was for the flat price.
      //
      // `durationMs` is client-stamped and this file already calls it
      // spoofable (see the clip_too_long check). papicSnippetCost bills an absent
      // or nonsense length at the TOP band, so the only thing a tampered client
      // can do by lying is pay MORE.
      // 📤 Added by hand (a host camera's seat AND the Add-photos door said so) → the camera price ×
      // PAPIC_UPLOAD_MULTIPLIER (= 1, owner 14 Dec 2026 — the camera price). 📷 A host's LIVE shot on that same seat → the camera price
      // (owner 2026-11-22, "Make it 1."). The split is `papicSeatCaptureSource`.
      // ⏳ A hand-added PHOTO whose key the upload route put in the seat's countdown folder (it checked the countdown
      // is open first) → `PAPIC_COUNTDOWN_PHOTO_COST` (owner 8 Dec 2026, "1 credit"). `papicCountdownPrice` only ever
      // lowers a hand-added photo's price; a camera shot, a clip or a library upload keeps its price.
      meterCost = papicCaptureCost(
        kind === 'clip' ? 'clip' : 'photo',
        durationMs,
        captureSource,
      );
      const priceWithoutCountdown = meterCost;
      meterCost = papicCountdownPrice(meterCost, kind === 'clip' ? 'clip' : 'photo', addedByHand === true, cleanKey);
      // 💰 The countdown price is asked of the server AGAIN here, where it is spent (controller review of #8846): the
      // window still open and room left (≤ COUNTDOWN_PHOTOS_ASKED per event). A URL granted earlier cannot be spent at
      // 1 credit once the room is gone. Fails closed — nothing is recorded or charged on a refusal or a failed read.
      if (addedByHand === true && kind !== 'clip' && isPapicCountdownKey(cleanKey)) {
        const room = await countdownPricedUploadAllowed(seat.event_id as string);
        if (room !== 'open') {
          return { ok: false, error: room === 'unread' ? 'countdown_unread' : room === 'full' ? 'countdown_full' : 'countdown_closed' };
        }
        if (priceWithoutCountdown > meterCost) countdownFullCost = priceWithoutCountdown;
      }
    }
  }

  // Capture geolocation (papic_geo_metadata, RA 10173). Fail-closed: geo is
  // written ONLY when the data-privacy control is active — a hostile direct
  // caller that transmits geo to a control-off event has it dropped here (the
  // client also self-gates and won't request a fix when off). buildPapicGeoFields
  // returns {} when off → the record call then names no coordinates at all and
  // the columns stay NULL, with `geo_unavailable` at its FALSE default. The rule
  // itself stays in that one helper; this passes its DECISION to the database.
  //
  // ⚠ THAT SENTENCE WAS ASPIRATIONAL UNTIL 2026-08-26 and is true now. A direct
  // caller did not have to come through here at all — `authenticated` held
  // INSERT on papic_photos (at column level, so a table-level audit read clean),
  // and a POST straight to PostgREST wrote whatever geolocation it liked onto an
  // event that had switched the control off.
  const geoEnabled = await isDataPrivacyControlActive('papic_geo_metadata');
  const geoFields = buildPapicGeoFields(geoEnabled, geo) as {
    geo_lat?: number;
    geo_lon?: number;
    geo_accuracy_m?: number | null;
    geo_unavailable?: boolean;
  };

  let insertedPhotoId: string | null = null;

  /*
    ── ONE CALL: AUTHORIZE, SPEND, WRITE — OR NONE OF THE THREE ────────────────

    Everything above this line — the burst limiter, the 10-second cap, the
    capture window, the paid-order gate, the put-away gate, the uploads switch
    and the geo privacy control — used to be advice. The insert went in through
    the CLAIMER'S OWN SESSION, and `authenticated` held INSERT on papic_photos,
    so the same person could skip this function and POST straight to
    /rest/v1/papic_photos with the public anon key: no credits spent, no length
    checked, no window, no payment, geo written on an event that had switched
    geo off.

    🔑 THE GRANT WAS INVISIBLE AT TABLE LEVEL. It was held on all 39 grantable
    COLUMNS, so `role_table_grants` reported no INSERT at all and an audit read
    clean. Migration 20271169487222 revoked it — at TABLE level, because that is
    what drops column grants — and split the claimer's FOR ALL policy so it no
    longer declares an INSERT arm nobody can use.

    ✅ AND THE SPEND AND THE ROW ARE NOW ONE TRANSACTION (20271170528490). This
    block used to reserve the credits several statements above and write the row
    here, unwinding in application code when the insert came back with an error.
    That unwind is deleted, and its absence is the point: it could only ever run
    if this process was still alive to run it, so a death, a timeout or a deploy
    landing in the gap left the couple charged for a photograph that does not
    exist. `papic_record_seat_capture` re-checks the seat, spends the credits and
    inserts the row inside one SECURITY DEFINER function — they commit together
    or neither happens.

    ⚠ THE FUNCTION IS SERVICE-ROLE ONLY, so `writer` must be the admin client.
    Calling it from the caller's session both fails (no EXECUTE) and, if that
    were ever granted, would let a claimer walk past all five gates above.

    ⚠ An unavailable admin client is a REFUSAL here, not a fail-open. The reads
    above fail open on purpose — a config error must never stop a wedding being
    photographed by wrongly answering a question. This is not a question: with
    the grant gone there is no second path to fall back to, so the honest
    outcome is a soft error the camera can show and retry.
  */
  let writer: SupabaseClient;
  try {
    writer = createAdminClient();
  } catch {
    return { ok: false, error: 'unavailable' };
  }

  /*
    📷 THE CHAPTER THE CAMERA SHOWED (owner 2026-11-01, "THE PAPIC CARD ON HOME SHOOTS INTO A CHAPTER"). Asked of the
    database BEFORE the spend below — may THIS claimer shoot into it at THE SHUTTER (its window, its photo rule)? A seat
    camera is open by its own window (checked above), so a "no" never refuses the shot: it lands event-wide, exactly as
    before chapters (`papicChapterCaptureDecision` — laneOpen). A "yes" is linked once the row exists, and the link's
    trigger asks the same question again.
  */
  let intoChapter: string | null = null;
  {
    const cleanChapter = readChapterId(chapterId);
    if (cleanChapter) {
      // The guest a seat camera was handed to (read here on the service role — the claimer's own read is kept to the
      // columns it always asked for).
      const { data: seatGuest } = await writer.from('paparazzi_seats').select('guest_id').eq('seat_id', seat.seat_id as string).maybeSingle();
      const verdict = await papicChapterRefusal(writer, {
        blockId: cleanChapter,
        eventId: seat.event_id as string,
        guestId: ((seatGuest as { guest_id?: string | null } | null)?.guest_id as string | null) ?? null,
        userId: claimerId,
        atMs: typeof capturedAtMs === 'number' && Number.isFinite(capturedAtMs) ? Math.min(capturedAtMs, Date.now()) : Date.now(),
      });
      const decision = papicChapterCaptureDecision({ chapterId: cleanChapter, verdict, laneOpen: true });
      if (decision.kind === 'into') intoChapter = decision.blockId;
    }
  }

  /*
    🕐 THE SHUTTER RIDES THIS CALL, as `p_captured_at` — the same
    client-supplied / server-validated shape as the p_geo_* arguments, and for
    the same reason: only the device that took the picture knows the minute, and
    nothing it says is trusted. `public.papic_capture_minute` refuses a future
    time and a clock from before the celebration existed, and answers now() in
    either case, so a wrong clock costs a shot its exact minute and never the
    shot. null means "you decide", which is what every row got before 20271214644139.

    ⚠ AND THERE IS DELIBERATELY NO SIGNATURE-FALLBACK RUNG, which is a departure
    from the guest route's ladder. Two measured reasons, not one assumption:

      • `deploy-prod.yml` applies migrations BEFORE it triggers the Vercel deploy
        hook (gate step printed "✅ Configured" on the 2026-09-08 main runs), so
        the window where this code is live and the migration is not does not
        exist on this pipeline;
      • and if it did, the 42883 falls to the refusal below as 'unavailable',
        which is NOT in PAPIC_TERMINAL_ERRORS — the capture UI queues the shot
        and a later drain lands it. Nothing is lost by waiting.

    A rung would therefore buy nothing, and would cost the ONE-CALL-SITE property
    that `app/papic/the-meter-is-the-only-door.test.ts` exists to hold: exactly
    one `writer.rpc('papic_record_seat_capture')` in this file, on the
    service-role client. That guard is about money safety and outranks a
    convenience retry.
  */
  if (supplierCamera) {
    // 📸 The shop wallet's spend, the photo, its shot and its guests' tags: one transaction, or none of it.
    const { data: shot, error: shotError } = await writer.rpc('supplier_shot_record', {
      p_seat_id: seat.seat_id,
      p_event_id: seat.event_id,
      p_user_id: claimerId,
      p_coverage_id: scan!.coverageId,
      p_scan_number: scan!.number,
      p_r2_object_key: cleanKey,
      p_cost: papicCaptureCost('photo', undefined, 'camera'),
      p_captured_at: capturedAtIso(capturedAtMs),
    });
    if (shotError) {
      logQueryError('recordSeatCapture.supplierShot', shotError, { seat_id: seat.seat_id }, 'will_throw');
      return { ok: false, error: 'record_failed' };
    }
    const answer = (shot ?? {}) as { status?: string; photo_id?: string | null };
    if (answer.status !== 'ok' || !answer.photo_id) {
      const said: Record<string, string> = {
        insufficient: 'shop_credits_out',
        no_shot: 'no_shot',
        not_your_seat: 'not_your_seat',
        revoked: 'revoked',
      };
      return { ok: false, error: said[answer.status ?? ''] ?? 'record_failed' };
    }
    insertedPhotoId = answer.photo_id;
  } else {
    const { data: recorded, error: recordError } = await writer.rpc(
      'papic_record_seat_capture',
      {
        p_seat_id: seat.seat_id,
        p_event_id: seat.event_id,
        // 🔑 IDENTITY IS AN ARGUMENT, RESOLVED HERE. Inside the function
        // `current_user` is its OWNER and `auth.uid()` is empty (we call as the
        // service role), so neither can answer "who is shooting". This is the
        // id RLS already scoped the seat lookup by, and the function compares it
        // to the seat's claimer again on its own side.
        p_claimer_user_id: claimerId,
        p_r2_object_key: cleanKey,
        p_photo_type: kind === 'clip' ? 'clip' : 'photo',
        // clip_web_r2_key / clip_web_bytes are left NULL — the web copy is
        // stamped by the off-drain persistSeatClipWebCopy follow-up.
        p_poster_r2_key: cleanPoster,
        p_cost: meterCost,
        p_geo_lat: geoFields.geo_lat ?? null,
        p_geo_lon: geoFields.geo_lon ?? null,
        p_geo_accuracy_m: geoFields.geo_accuracy_m ?? null,
        p_geo_unavailable: geoFields.geo_unavailable ?? null,
        // 🕐 The shutter — see the note above this block.
        p_captured_at: capturedAtIso(capturedAtMs),
      },
    );

    if (recordError) {
      // ⚠ NO FUNCTION-NOT-FOUND CARVE-OUT, DELIBERATELY. `resolvePointsGate`
      // treats a missing RPC as "allow" because a missing METER should not stop
      // a camera. This RPC is not the meter — it is the write. There is nothing
      // to fall through to (the INSERT grant is gone), so a missing function is
      // an outage, and the honest answer is a soft error the camera retries
      // rather than a success it invents.
      logQueryError(
        'recordSeatCapture.record',
        recordError,
        { seat_id: seat.seat_id },
        'will_throw',
      );
      return {
        ok: false,
        error: recordError.code === '42883' ? 'unavailable' : 'record_failed',
      };
    }

    const result = (recorded ?? {}) as { status?: string; photo_id?: string | null };
    switch (result.status) {
      case 'ok':
        break;
      case 'exhausted':
        return { ok: false, error: 'camera_points_exhausted' };
      case 'not_your_seat':
        return { ok: false, error: 'not_your_seat' };
      case 'revoked':
        return { ok: false, error: 'revoked' };
      default:
        // An unrecognised or absent status is fail-CLOSED. Metering is money
        // logic; a missing answer must never be reported to the camera as a
        // photograph that landed.
        return { ok: false, error: 'record_failed' };
    }
    insertedPhotoId = result.photo_id ?? null;
  }
  // 💰 THE CAP, ASKED AGAIN NOW THE ROW EXISTS. The room was counted before the spend, but two records landing together
  // at photo 59 could both pass that count. Ranked after the write, the photo past the cap pays the difference to the
  // price it would have paid without the countdown (lib/countdown-video-upload.server.ts). Never refuses the shot: the
  // row and its countdown-price spend already committed together; this only books what is still owed.
  if (countdownFullCost !== null && insertedPhotoId) {
    await settleCountdownOverflow({
      seatId: seat.seat_id as string,
      eventId: seat.event_id as string,
      photoId: insertedPhotoId,
      fullCost: countdownFullCost,
      chargedCost: meterCost,
    });
  }
  if (intoChapter && insertedPhotoId) {
    // Non-fatal: a link that fails leaves the shot event-wide (Unsorted), never unrecorded.
    await linkCaptureToChapter(writer, intoChapter, { seatPhotoId: insertedPhotoId });
  }

  /*
    📅 THE DATE A HAND-ADDED FILE WAS TAKEN (owner 13 Dec 2026: *"Can we still detect the dates, so they are albumed
    together?"*; migration 20271387412785). A camera's shot is dated by its shutter (the insert trigger). A file the host
    added from the device carries the date the phone read (EXIF, else lastModified); with none, the server reads the
    original's EXIF below, before the fidelity step re-encodes it; with nothing, it stays the upload minute ('uploaded').
    Best-effort: a date never refuses or undoes the photo.
  */
  const handAdded = captureSource === 'upload';
  const takenClaim = handAdded ? judgedTakenAtClaim(takenAt, Date.now()) : null;
  if (handAdded && insertedPhotoId) await writeHandAddedTakenAt(writer, insertedPhotoId, takenClaim);

  // Always-on NSFW screen (Apple 1.2 filter · corpus hard constraint) — runs in
  // the BACKGROUND with after() so the camera stays responsive. The bytes are
  // already in R2 (client PUT via /api/upload), so the screen fetches them back
  // by the stored r2:// ref. Fail-open: any error leaves the row 'unscreened'.
  // Salamisim chain: screen FIRST (the wall is an allowlist — only 'clean'
  // projects), THEN run the wall gate. ingestToWall never throws; a non-clean
  // or non-LIVE_WALL event is a silent no-op.
  after(async () => {
    // 📅 The server fallback for a hand-added photo the phone could not date — FIRST, while the original still holds
    // its EXIF (the fidelity step below may re-encode it).
    if (handAdded && !takenClaim && insertedPhotoId && kind !== 'clip') {
      const fromOriginal = await takenAtFromStoredOriginal(cleanKey);
      if (fromOriginal) await writeHandAddedTakenAt(writer, insertedPhotoId, fromOriginal);
    }
    // Per-event fidelity tier (brief PR-4): the ingest READ seam of the single
    // `events.papic_quality_tier` column the setup surface writes. Runs FIRST
    // so the screen, derivatives, Drive sync, and downloads all flow from the
    // tiered original. STILLS only (clips are never transcoded server-side);
    // full_res / legacy / pre-migration rows are a strict no-op. Best-effort —
    // the module never throws.
    if (kind !== 'clip') {
      try {
        const { applyEventFidelityToOriginal } = await import(
          '@/lib/papic-ingest-fidelity'
        );
        await applyEventFidelityToOriginal(seat.event_id as string, cleanKey);
      } catch {
        // best-effort — fidelity never breaks a capture
      }
    }
    // NSFW screen ALWAYS runs (Apple 1.2 / corpus hard constraint), then the
    // FaceBlock bake + wall gate.
    await screenCapture({ table: 'papic_photos', r2ObjectKey: cleanKey }).catch(() => {});
    // Cheap display + thumbnail derivatives (best-effort, AFTER the screen) so
    // the gallery serves compressed tiles instead of full-res originals.
    // Dynamic import keeps the sharp/R2 cost off the capture hot path. Never
    // throws (the module wraps everything) — a missing thumb falls back to the
    // original at read time. Clips have no transcode; derive the thumb from the
    // poster.
    if (insertedPhotoId) {
      try {
        const { generatePhotoDerivatives, generateClipThumb } = await import(
          '@/lib/papic-derivatives'
        );
        if (kind === 'clip') {
          if (cleanPoster) {
            await generateClipThumb(cleanPoster, 'papic_photos', 'photo_id', insertedPhotoId);
          }
        } else {
          await generatePhotoDerivatives(cleanKey, 'papic_photos', 'photo_id', insertedPhotoId);
        }
      } catch {
        // best-effort — derivatives never break a capture
      }
    }
    if (insertedPhotoId) {
      // P2 FaceBlock bake between the screen and the wall gate: a FaceBlock
      // event requires the baked blur derivative before ingest admits the
      // row. Cheap no-op on non-FaceBlock events; FAILS CLOSED on any error.
      const { bakeFaceBlurForCapture } = await import('@/lib/face-blur');
      await bakeFaceBlurForCapture({
        table: 'papic_photos',
        sourceId: insertedPhotoId,
      });
      await ingestToWall('papic_photos', insertedPhotoId);
    }
  });

  // Auto-sync this capture into the couple's Google Drive (Phase 2), cron-free:
  // enqueue the artifact, then copy it in the BACKGROUND with after() so the
  // action returns immediately. No-op until the couple connects Drive;
  // best-effort (a sync hiccup never fails a capture); dedup is per
  // drive_copy_artifacts.r2_object_key. The manual "Release to Drive" backfills
  // anything a dropped background task missed.
  try {
    await enqueueDriveCopy({
      eventId: seat.event_id as string,
      artifactType: 'papic',
      files: [
        {
          r2ObjectKey: cleanKey,
          fileName: cleanKey.split('/').pop() || (kind === 'clip' ? 'papic.webm' : 'papic.jpg'),
          mimeType: kind === 'clip' ? 'video/webm' : 'image/jpeg',
          sourceTable: 'papic_photos',
        },
      ],
    });
    after(() =>
      runDriveCopyBatch({ eventId: seat.event_id as string }).catch(() => {}),
    );
  } catch {
    // best-effort
  }

  // ⚠ `{ count }` IS A DIFFERENT SHAPE FROM `{ data }`, and this read never
  // checked its error — so a refused count came back null and the `?? 0` below
  // turned it into "0 photos taken" on a camera that had just taken one. An
  // unread count is not zero. Supabase resolves with { error } rather than
  // throwing, so this explicit check is the only one there is.
  const { count, error: countError } = await reader
    .from('papic_photos')
    .select('photo_id', { count: 'exact', head: true })
    .eq('paparazzi_seat_id', seat.seat_id)
    .is('superseded_at', null);
  if (countError) {
    logQueryError('recordSeatCapture.galleryCount', countError, { seat_id: seat.seat_id }, 'graceful_degrade');
  }

  // SOFT-STOP signal (Phase 0c): the event-scoped pass pool's live state rides
  // back on every successful capture so the camera can warn BEFORE the hard
  // stop ("running low on this event's shots") instead of only discovering the
  // fence when a shot is refused. Absent (applies=false) for every non-pass
  // event, and a pure display read — degrades to "no fence" on any error, which
  // can never widen the actual gate (the reserve RPC above is the gate).
  // ⚠ THIS USED `fetchEventPoolStatus`, WHICH CANNOT TELL YOU IT FAILED.
  // That function returns the ABSENT sentinel on a read error, and absent means
  // "this event has no fence" — so a refused read reached the camera as good
  // news and the soft-stop warning silently stopped existing. `readEventPoolStatus`
  // was split out for exactly this distinction (its own docblock says so); this
  // caller was still on the wrong one.
  //
  // ⚠ AND THE try/catch WAS DECORATION. Supabase resolves with { error } rather
  // than throwing, so the catch could never have fired on the case that matters.
  //
  // The direction of failure is unchanged and deliberate: on an unreadable pool
  // the camera shows NO fence rather than inventing one. It can never widen the
  // actual gate — the reserve RPC above is the gate; this is a display hint.
  let eventPool: EventPoolSignal | undefined;
  if (cameraTier) {
    const read = await readEventPoolStatus(createAdminClient(), seat.event_id as string);
    if (!read.ok) {
      logQueryError(
        'recordSeatCapture.eventPoolSignal',
        { message: 'event pool unreadable — the camera shows no soft-stop warning' },
        { event_id: seat.event_id },
        'graceful_degrade',
      );
    } else if (read.status.applies) {
      // 🔒 `soft` ONLY — see EventPoolSignal. `remainingPoints` / `totalPoints`
      // are read here (the status object carries them) and deliberately not
      // forwarded: the claimer is not an event member, and the pot's balance is
      // the couple's money. Adding either field back re-opens PRIV-1.
      eventPool = { soft: read.status.soft };
    }
  }

  // photoId rides back so the capture UI can offer "tag who's in it" on the
  // shot just saved (tagSeatCapture below). Null only in the degraded path
  // where the insert returned no id — tagging is simply unavailable then.
  return { ok: true, count: count ?? 0, photoId: insertedPhotoId, eventPool };
}

export type PersistSeatClipWebCopyResult =
  | { ok: true; already?: boolean }
  | { ok: false; error: string };

/**
 * Persist the small H.264 web copy of an ALREADY-RECORDED seat clip (Papic
 * storage PR-1). Mirrors the guest `mode=web_copy` follow-up: the client
 * transcodes the ~0.5 MB copy off the main thread AFTER recordSeatCapture has
 * already written the raw row (with NULL web columns), PUTs it to R2 via
 * /api/upload (which UUID-prefixes every key, so the copy is provably distinct
 * from the raw + poster), and then calls this to stamp clip_web_r2_key +
 * clip_web_bytes on the row — a FIRE-AND-FORGET step that never blocks the raw
 * record or the next capture.
 *
 * AUTH is scoped to the seat session exactly like autoTagSeatCapture: the seat is
 * resolved by token under the claimer's RLS session (paparazzi_seats_claimer_read
 * returns the row ONLY for the claimer, so resolving it IS the auth check), and
 * the photo must belong to THAT seat — so a crafted call can never write onto
 * another seat's / event's row (the UPDATE is additionally scoped by
 * paparazzi_seat_id, and papic_photos_claimer_own RLS re-enforces ownership on
 * the write). Idempotent: a row that already carries a web copy is left alone.
 * Never throws — a failed persist just leaves the raw as the only playable copy.
 */
export async function persistSeatClipWebCopy(
  token: string,
  photoId: string,
  clipWebR2Key: string,
  clipWebBytes?: number,
): Promise<PersistSeatClipWebCopyResult> {
  try {
    const cleanToken = token?.trim();
    const cleanPhotoId = photoId?.trim();
    const cleanClipWeb = clipWebR2Key?.trim();
    if (!cleanToken || !cleanPhotoId || !cleanClipWeb) {
      return { ok: false, error: 'missing_input' };
    }
    const cleanBytes =
      typeof clipWebBytes === 'number' && Number.isFinite(clipWebBytes) && clipWebBytes > 0
        ? Math.round(clipWebBytes)
        : null;

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: 'unauthenticated' };

    // RLS (paparazzi_seats_claimer_read) returns the seat only for its claimer —
    // resolving it by token doubles as the auth check.
    const { data: seat } = await supabase
      .from('paparazzi_seats')
      .select('seat_id, event_id, revoked_at, claimer_user_id')
      .eq('claim_qr_token', cleanToken)
      .maybeSingle();
    if (!seat || seat.claimer_user_id !== user.id || seat.revoked_at) {
      return { ok: false, error: 'not_your_seat' };
    }

    // The photo must belong to THIS seat and be a clip. Read the still/raw keys so
    // the poster-trap guard can assert the web key is distinct before persisting.
    const { data: photo, error: photoErr } = await supabase
      .from('papic_photos')
      .select('photo_id, photo_type, r2_object_key, poster_r2_key, display_r2_key, clip_web_r2_key')
      .eq('photo_id', cleanPhotoId)
      .eq('paparazzi_seat_id', seat.seat_id)
      .maybeSingle();
    // Pre-migration env (clip_web_r2_key column absent → 42703): the raw clip is
    // already saved and playable — silently skip persisting the web copy.
    if (photoErr) {
      if (photoErr.code === '42703' || photoErr.code === '42P01') {
        return { ok: false, error: 'unavailable' };
      }
      return { ok: false, error: 'lookup_failed' };
    }
    if (!photo) return { ok: false, error: 'not_your_photo' };
    if ((photo.photo_type as string | null) !== 'clip') {
      return { ok: false, error: 'not_a_clip' };
    }
    // Idempotent: a web copy already landed for this clip — don't overwrite it.
    if (photo.clip_web_r2_key) return { ok: true, already: true };

    // 🔒 THE WEB COPY MUST BE THIS CAMERA'S OWN FILE (2026-09-10) — the client
    // uploads it through the same seat presign, so it lands under this seat's
    // folder; anything else is refused before it is stored. The database holds
    // the same line (a restrictive policy on papic_photos in migration
    // 20271219262486_every_cleanup_delete_is_pinned), and the cleanup sweeps refuse to
    // delete a key outside the event's folder whatever gets stored.
    if (!parseClientRef(cleanClipWeb, papicSeatCapturePolicy(seat.event_id as string, seat.seat_id as string, null))) {
      return { ok: false, error: 'not_this_seats_file' };
    }

    // POSTER-TRAP guard (parity with the guest route): never persist a web key
    // equal to the poster/display still or the raw video — that would collide the
    // still + play resolvers and let PR-2's drop delete a key a play surface still
    // points at. Structurally impossible (the /api/upload UUID prefix makes the
    // web key unique), but assert it anyway.
    if (
      !clipWebKeyDistinct(cleanClipWeb, {
        poster_r2_key: (photo.poster_r2_key as string | null) ?? null,
        display_r2_key: (photo.display_r2_key as string | null) ?? null,
        r2_object_key: (photo.r2_object_key as string | null) ?? null,
      })
    ) {
      return { ok: false, error: 'key_collision' };
    }

    // UPDATE under the claimer's RLS session — papic_photos_claimer_own re-enforces
    // that this user owns the seat this photo hangs off, and the explicit
    // paparazzi_seat_id scope means a crafted photo_id can't touch a foreign row.
    const { error: updErr } = await supabase
      .from('papic_photos')
      .update({ clip_web_r2_key: cleanClipWeb, clip_web_bytes: cleanBytes })
      .eq('photo_id', cleanPhotoId)
      .eq('paparazzi_seat_id', seat.seat_id);
    if (updErr) {
      // Column absent pre-migration, or a transient write error — the raw clip is
      // already the playable copy, so this is a soft failure, never a broken clip.
      return { ok: false, error: updErr.code === 'PGRST204' ? 'unavailable' : 'persist_failed' };
    }
    return { ok: true };
  } catch {
    // best-effort — a failed web-copy persist never affects the saved clip
    return { ok: false, error: 'persist_failed' };
  }
}

export type TagSeatCaptureResult =
  | {
      ok: true;
      kind: 'guest' | 'table';
      /** How many NEW tags this scan added (0 on a re-scan of the same code). */
      added: number;
      /** Display names of the guest(s) this scan tagged. */
      names: string[];
      /** Running total tags on the photo (cap 10). */
      tagCount: number;
      capReached: boolean;
      /** Table fan-out only: more seated guests existed than the cap could fit. */
      truncated?: boolean;
      totalAtTable?: number;
      tableLabel?: string;
      /** Individual QR re-scan of a guest already on the photo. */
      already?: boolean;
    }
  | { ok: false; error: string };

/**
 * Tag a just-captured photo with whoever a scanned QR points at — one guest
 * (place-card / invitation QR) or a whole table (seating-sign QR, fanned out to
 * the seated guests, alphabetized, capped at 10/photo).
 *
 * The write itself happens in the SECURITY DEFINER papic_tag_capture RPC
 * (migration 20270108000000): photo_tags has no user-facing write policy, so a
 * direct insert under the claimer's session is RLS-blocked. The RPC re-checks
 * seat ownership (claimer + token) and photo ownership before writing, and
 * resolves the guest/table only within the seat's event. Never throws — a tag
 * miss must never break the camera; an un-tagged photo still reaches the gallery.
 */
export async function tagSeatCapture(
  token: string,
  photoId: string,
  scanned: string,
): Promise<TagSeatCaptureResult> {
  const parsed = parsePapicTagScan(scanned ?? '');
  if (!parsed) return { ok: false, error: 'unrecognized' };
  const cleanPhotoId = photoId?.trim();
  if (!cleanPhotoId) return { ok: false, error: 'missing_input' };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'unauthenticated' };

  const { data, error } = await supabase.rpc('papic_tag_capture', {
    p_token: token?.trim() ?? '',
    p_photo_id: cleanPhotoId,
    p_guest_token: parsed.kind === 'guest' ? parsed.token : null,
    p_table_ref: parsed.kind === 'table' ? parsed.ref : null,
  });

  if (error) {
    // Missing RPC (pre-migration · 42883) → soft "unavailable" the UI can show
    // without crashing the camera.
    if (error.code === '42883') return { ok: false, error: 'unavailable' };
    return { ok: false, error: 'tag_failed' };
  }

  const r = (data ?? {}) as Record<string, unknown>;
  if (!r.ok) return { ok: false, error: String(r.error ?? 'tag_failed') };

  return {
    ok: true,
    kind: r.kind === 'table' ? 'table' : 'guest',
    added: Number(r.added ?? 0),
    names: Array.isArray(r.names) ? (r.names as string[]) : [],
    tagCount: Number(r.tag_count ?? 0),
    capReached: Boolean(r.cap_reached),
    truncated: Boolean(r.truncated),
    totalAtTable: r.total_at_table != null ? Number(r.total_at_table) : undefined,
    tableLabel: typeof r.table_label === 'string' ? await shownTagTableLabel(token, r.table_label) : undefined,
    already: Boolean(r.already),
  };
}

/**
 * 🪑 The toast names the table as it SHOWS (the ONE reader, `tableDisplayNames` — lib/table-auto-name.ts), not the
 * stored label the RPC answers with. Read with the service role only AFTER the RPC has authorised this seat's claimer,
 * scoped to that seat's own event, and only table names come back. A failed read keeps the RPC's own label: this is
 * a confirmation toast, never a sign or a seat.
 */
async function shownTagTableLabel(token: string, stored: string): Promise<string> {
  try {
    const admin = createAdminClient();
    const { data: seat, error } = await admin.from('paparazzi_seats').select('event_id').eq('claim_qr_token', token?.trim() ?? '').maybeSingle();
    if (error) logQueryError('papic.tagSeatCapture.seatEvent', error, {}, 'graceful_degrade');
    if (error || !seat?.event_id) return stored;
    return (await shownLabelsByStored(admin, seat.event_id as string)).get(stored.trim()) ?? stored;
  } catch (e) {
    logQueryError('papic.tagSeatCapture.shownTableLabel', e, {}, 'graceful_degrade');
    return stored;
  }
}

/**
 * Best-effort FACE auto-tag for a just-captured seat photo. The capturing phone
 * detected faces + computed their descriptors ON-DEVICE (lib/face-embed) and
 * sends only the tiny 128-d vectors here — the face IMAGE never leaves the phone.
 *
 * We re-check (under the claimer's RLS session) that the caller owns this seat
 * and that the photo belongs to it, then hand the vectors to the server matcher
 * (autoTagCapture), which compares them to the event's CONSENTED enrollments and
 * writes auto_face photo_tags. The matcher is the only place the small guest
 * vectors are read, and they never leave our server.
 *
 * Dormant until enrollments carry vectors + a face model is hosted
 * (NEXT_PUBLIC_FACE_MODEL_URL): with no enrolled vectors this is a clean no-op.
 * Never throws — a face-tag miss must never break the camera; the photo is
 * already saved (untagged-still-delivered) before this ever runs.
 */
export async function autoTagSeatCapture(
  token: string,
  photoId: string,
  faceVectors: number[][],
): Promise<{ autoTagged: number }> {
  try {
    const cleanToken = token?.trim();
    const cleanPhotoId = photoId?.trim();
    if (
      !cleanToken ||
      !cleanPhotoId ||
      !Array.isArray(faceVectors) ||
      faceVectors.length === 0
    ) {
      return { autoTagged: 0 };
    }

    // 📲 The claimer's sign-in — or a LANDED shot's claimer (lib/papic-landed-claimer.server.ts), read on the
    // service role held to that claimer: the same row their own RLS read would find.
    const claimer = await seatClaimer();
    if (!claimer) return { autoTagged: 0 };
    const { reader, claimerId, landed } = claimer;

    // RLS (paparazzi_seats_claimer_read) returns the row only for the claimer —
    // resolving the seat by token doubles as the auth check.
    let seatQuery = reader
      .from('paparazzi_seats')
      .select('seat_id, event_id, revoked_at, claimer_user_id')
      .eq('claim_qr_token', cleanToken);
    if (landed) seatQuery = seatQuery.eq('claimer_user_id', claimerId);
    const { data: seat } = await seatQuery.maybeSingle();
    if (!seat || seat.claimer_user_id !== claimerId || seat.revoked_at) {
      return { autoTagged: 0 };
    }

    // The photo must belong to THIS seat — no cross-photo vector injection.
    const { data: photo } = await reader
      .from('papic_photos')
      .select('photo_id')
      .eq('photo_id', cleanPhotoId)
      .eq('paparazzi_seat_id', seat.seat_id)
      .maybeSingle();
    if (!photo) return { autoTagged: 0 };

    return await autoTagCapture({
      eventId: seat.event_id as string,
      sourceTable: 'papic_photos',
      photoId: cleanPhotoId,
      faceVectors,
    });
  } catch {
    // best-effort — face tagging never affects the saved photo
    return { autoTagged: 0 };
  }
}
