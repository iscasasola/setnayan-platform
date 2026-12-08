import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { r2Head, R2_BUCKETS } from '@/lib/r2';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { isVendorPapicCaptureEnabled } from '@/lib/vendor-dayof-flags';
import { runAsLandedSeatClaimer } from '@/lib/papic-landed-claimer.server';
import { runGuestCaptureOp } from './guest-lane.server';
import { runVendorCaptureOp } from './vendor-lane.server';
import { runSeatCaptureOp, seatShotRecorded } from './seat-lane.server';
import { landTokenHash } from './stage.server';
import { claimStagedPhase, settleStagedClaim } from './staged-claim.server';
import {
  LAND_PASS_FIELD,
  PENDING_RECORD_EXPIRE_MS,
  PENDING_RECORD_FORGET_RECORDED_MS,
  PENDING_RECORD_LEASE_MS,
  PENDING_RECORD_SWEEP_AFTER_MS,
  classifyLaneAnswer,
  decideLanding,
  landOnePhase,
  landedOpBody,
  landedPassStillCurrent,
  type LandAnswer,
  type LandOutcome,
  type StagedPiece,
} from './background-send';
import {
  PHASE_ORDER,
  captureTierKey,
  refHoldsTier,
  stagingKeyFor,
  type CaptureLane,
  type CapturePhase,
  type CaptureTier,
} from './tiers';

// lib/papic-upload/landed.server.ts — a staged phase is RECORDED when its file lands (app 1.1, PR 2; PLAN § 2.2).
//
// Two ways in, one way through:
//   · POST /api/papic/landed — the native uploader's ping, with the one-time token and NO cookie (`landWithToken`);
//   · the upload sweep's job 0 — a staged phase whose file landed with no ping (`landStagedRecords`).
// Both reach `landShot`, which checks the pieces are in R2 and hands the phase to the lane's ONE record function
// (runGuestCaptureOp · runVendorCaptureOp · runSeatCaptureOp — the same function the capture routes call), so every
// pass, window, moderation and credit check runs again against the database and the screen runs before anything is
// shown. Identity comes from the staged row, which the lane's own sign step wrote with the person's cookie.
//
// ONE CLAIM per phase (lib/papic-upload/staged-claim.server.ts): the ping, the sweep and the phone's own `record` all
// take the same lease on the staged row before they record, so they never record one shot at the same moment. A phase
// already on the lane's row (the phone recorded it) is marked recorded before R2 is asked (`landOnePhase`).

type Admin = SupabaseClient;

interface PendingRow {
  pending_id: number;
  lane: CaptureLane;
  event_id: string;
  owner_id: string;
  actor_user_id: string | null;
  client_capture_id: string;
  phase: CapturePhase;
  pieces: StagedPiece[];
  payload: Record<string, unknown>;
  staged_at: string;
  recorded_at: string | null;
}

const BUCKET = R2_BUCKETS.media;

// ── the ping ────────────────────────────────────────────────────────────────

/**
 * The cookie-less ping: the token works ONCE. Its first use is claimed atomically (`token_used_at` set where it was
 * null); a second use answers `spent` and records nothing. A phase the ping cannot finish (a piece not there yet, a
 * fault) is not lost: the sweep's job 0 and the phone's own record are still behind it.
 */
export async function landWithToken(input: {
  clientCaptureId: string;
  phase: CapturePhase;
  token: string;
}): Promise<LandAnswer> {
  const admin = createAdminClient();
  const hash = landTokenHash(input.token);
  return decideLanding({
    claim: async () => {
      const { data, error } = await admin
        .from('papic_pending_records')
        .update({ token_used_at: new Date().toISOString() })
        .eq('land_token_hash', hash)
        .eq('client_capture_id', input.clientCaptureId)
        .eq('phase', input.phase)
        .is('token_used_at', null)
        .select('pending_id, lane, event_id, owner_id, actor_user_id, client_capture_id, phase, pieces, payload, staged_at, recorded_at')
        .maybeSingle();
      if (error) {
        console.error('[supabase-error] lib/papic-upload/landed.server.ts · from:papic_pending_records.update(token)', error);
        return 'unavailable';
      }
      return (data as PendingRow | null) ?? null;
    },
    seen: async () => {
      const { data, error } = await admin
        .from('papic_pending_records')
        .select('pending_id')
        .eq('land_token_hash', hash)
        .maybeSingle();
      if (error) {
        console.error('[supabase-error] lib/papic-upload/landed.server.ts · from:papic_pending_records.select(token)', error);
        return 'unavailable';
      }
      return !!data;
    },
    land: async (row) => landShot(admin, row as PendingRow),
  });
}

// ── one shot ────────────────────────────────────────────────────────────────

/**
 * Record what has landed of ONE shot, earliest phase first: a display piece is attached only once the record is in.
 * Each phase goes through `landOnePhase` (claim → already on the row? → in R2? → the lane). Answers for the phase the
 * caller came about.
 */
async function landShot(admin: Admin, about: PendingRow): Promise<'recorded' | 'waiting' | 'handed_back'> {
  if (about.recorded_at) return 'recorded';
  const { data, error } = await admin
    .from('papic_pending_records')
    .select('pending_id, lane, event_id, owner_id, actor_user_id, client_capture_id, phase, pieces, payload, staged_at, recorded_at')
    .eq('lane', about.lane)
    .eq('owner_id', about.owner_id)
    .eq('client_capture_id', about.client_capture_id)
    .is('recorded_at', null);
  if (error) {
    console.error('[supabase-error] lib/papic-upload/landed.server.ts · from:papic_pending_records.select(shot)', error);
    return 'waiting';
  }
  const open = ((data ?? []) as PendingRow[]).sort(
    (a, b) => PHASE_ORDER.indexOf(a.phase) - PHASE_ORDER.indexOf(b.phase),
  );
  let aboutDone = false;
  for (const row of open) {
    const outcome = await landOnePhase({
      claim: () => claimStagedPhase(admin, { pendingId: row.pending_id }),
      onRow: () => phaseOnRow(admin, row),
      piecesLanded: () => piecesLanded(row),
      record: () => recordPhase(admin, row),
      settle: (held, recorded) => settleStagedClaim(admin, held, recorded),
    });
    if (outcome === 'refused') {
      // A definite no: the shot is the phone's again. Its own `record` on the next open hears the same answer.
      await forgetShot(admin, row);
      return 'handed_back';
    }
    if (outcome !== 'recorded') break;
    if (row.pending_id === about.pending_id) aboutDone = true;
  }
  return aboutDone ? 'recorded' : 'waiting';
}

/** The pieces a lane's row already holds, read the way the lane's attach reads them. */
function rowHolds(row: { tile_r2_key: string | null; display_r2_key: string | null; r2_object_key: string | null }, tier: CaptureTier): boolean {
  return tier === 'tile' ? !!row.tile_r2_key : tier === 'display' ? !!row.display_r2_key : refHoldsTier(row.r2_object_key, tier);
}

/**
 * 🔁 Is this phase ALREADY on the lane's row? Asked before R2: a lane's record removes the staging copies, so a phase
 * the phone recorded in the foreground has nothing left to find in staging. Read-only — it records nothing.
 *   record  — the shot's row exists (a seat: the photo its keys name);
 *   display / full — the row holds every piece the phase staged (a guest row screened out counts: its attach answers
 *   `blocked` and accepts nothing more). A seat sends every piece with its record, so its later phases follow it.
 */
async function phaseOnRow(admin: Admin, row: PendingRow): Promise<boolean | 'unavailable'> {
  if (row.lane === 'seat') {
    const media = row.payload.media_type === 'clip' ? 'clip' : 'photo';
    const recorded = await seatShotRecorded({
      seatId: row.owner_id,
      eventId: row.event_id,
      clientCaptureId: row.client_capture_id,
      media,
    });
    return recorded === 'error' ? 'unavailable' : !!recorded;
  }
  const { data, error } =
    row.lane === 'guest'
      ? await admin
          .from('papic_guest_captures')
          .select('capture_id, r2_object_key, display_r2_key, tile_r2_key, moderation_state')
          .eq('guest_id', row.owner_id)
          .eq('client_capture_id', row.client_capture_id)
          .maybeSingle()
      : await admin
          .from('vendor_papic_captures')
          .select('capture_id, r2_object_key, display_r2_key, tile_r2_key')
          .eq('vendor_profile_id', row.owner_id)
          .eq('client_capture_id', row.client_capture_id)
          .maybeSingle();
  if (error) {
    console.error('[supabase-error] lib/papic-upload/landed.server.ts · phase on row', error);
    return 'unavailable';
  }
  if (!data) return false;
  if (row.phase === 'record') return true;
  const shot = data as { r2_object_key: string | null; display_r2_key: string | null; tile_r2_key: string | null; moderation_state?: string };
  if (shot.moderation_state === 'nsfw_blocked') return true;
  return row.pieces.length > 0 && row.pieces.every((p) => rowHolds(shot, p.tier));
}

/** Is every piece this phase signed for in R2? (Guest and supplier: the STAGING key; a seat writes its key directly.) */
async function piecesLanded(row: PendingRow): Promise<boolean> {
  for (const p of row.pieces) {
    const key = captureTierKey({
      lane: row.lane,
      ownerId: row.owner_id,
      eventId: row.event_id,
      clientCaptureId: row.client_capture_id,
      tier: p.tier,
      contentType: p.content_type,
    });
    const at = key ? (row.lane === 'seat' ? key : stagingKeyFor(key)) : null;
    if (!at) return false;
    if (!(await r2Head({ bucket: BUCKET, key: at }))) return false;
  }
  return true;
}

async function forgetShot(admin: Admin, row: PendingRow): Promise<void> {
  const { error } = await admin
    .from('papic_pending_records')
    .delete()
    .eq('lane', row.lane)
    .eq('owner_id', row.owner_id)
    .eq('client_capture_id', row.client_capture_id)
    .is('recorded_at', null);
  if (error) console.error('[supabase-error] lib/papic-upload/landed.server.ts · from:papic_pending_records.delete(handed back)', error);
}

async function answerOf(res: NextResponse): Promise<LandOutcome> {
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return classifyLaneAnswer(res.status, body);
}

// ── who is shooting, asked again, then the lane's ONE record function ───────────

async function recordPhase(admin: Admin, row: PendingRow): Promise<LandOutcome> {
  const body = landedOpBody(row.payload, row.phase, row.pieces);
  try {
    switch (row.lane) {
      case 'guest':
        return await recordGuestPhase(admin, row, body);
      case 'vendor':
        return await recordVendorPhase(admin, row, body);
      case 'seat':
        return await recordSeatPhase(admin, row, body);
      default:
        return 'refused';
    }
  } catch (err) {
    console.error('[papic-landed] record failed', err instanceof Error ? err.message : err);
    return 'wait';
  }
}

/**
 * A guest: the pass that staged the shot is STILL the guest's pass — the same question `readGuestSession` asks of a
 * cookie: the guest of THIS event, not removed, whose current QR token is the one the stage saw (kept only as its
 * sha-256, `LAND_PASS_FIELD`). A pass the couple rotated or removed records nothing. Blocked, terms, window, credits:
 * the lane asks them itself.
 */
async function recordGuestPhase(admin: Admin, row: PendingRow, body: Record<string, unknown>): Promise<LandOutcome> {
  const { data, error } = await admin
    .from('guests')
    .select('guest_id, qr_token')
    .eq('guest_id', row.owner_id)
    .eq('event_id', row.event_id)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) console.error('[supabase-error] lib/papic-upload/landed.server.ts · from:guests.select(landed)', error);
  const pass = landedPassStillCurrent(
    row.payload[LAND_PASS_FIELD],
    error ? 'failed' : { dbToken: ((data as { qr_token?: string | null } | null)?.qr_token ?? null) || null },
  );
  if (pass === 'unavailable') return 'wait';
  if (!pass) return 'refused';
  return answerOf(
    await runGuestCaptureOp({ guest_id: row.owner_id, event_id: row.event_id }, body, { stagedClaimHeld: true }),
  );
}

/**
 * A supplier. The web inserts the row under the supplier's own session, so the insert policy
 * (`vendor_papic_captures_vendor_insert`) asks two questions; a landed shot has no session and is inserted on the
 * service role, so the SAME two are asked here first: is the person still an owner or admin of this shop
 * (`current_vendor_profile_ids()`), and is this shop still booked on the event (`BOOKED_EVENT_VENDOR_STATUSES`).
 * An unread answer waits; a "no" hands the shot back.
 */
async function recordVendorPhase(admin: Admin, row: PendingRow, body: Record<string, unknown>): Promise<LandOutcome> {
  if (!row.actor_user_id) return 'refused';
  if (!(await isVendorPapicCaptureEnabled())) return 'refused';
  const userId = row.actor_user_id;
  const vendorProfileId = row.owner_id;
  const landedGate = async (eventId: string): Promise<NextResponse | null> => {
    const [own, team, booked] = await Promise.all([
      admin
        .from('vendor_profiles')
        .select('vendor_profile_id')
        .eq('vendor_profile_id', vendorProfileId)
        .eq('user_id', userId)
        .maybeSingle(),
      admin
        .from('vendor_team_members')
        .select('vendor_profile_id')
        .eq('vendor_profile_id', vendorProfileId)
        .eq('user_id', userId)
        .is('deactivated_at', null)
        .in('role', ['owner', 'admin'])
        .limit(1),
      admin
        .from('event_vendors')
        .select('event_id')
        .eq('event_id', eventId)
        .eq('marketplace_vendor_id', vendorProfileId)
        .in('status', BOOKED_EVENT_VENDOR_STATUSES as unknown as string[])
        .limit(1),
    ]);
    if (own.error || team.error || booked.error) {
      console.error('[supabase-error] lib/papic-upload/landed.server.ts · landed supplier gate', own.error ?? team.error ?? booked.error);
      return NextResponse.json({ error: 'lookup_failed' }, { status: 503 });
    }
    const member = !!own.data || (team.data ?? []).length > 0;
    if (!member || (booked.data ?? []).length === 0) return NextResponse.json({ error: 'not_allowed' }, { status: 403 });
    return null;
  };
  return answerOf(
    await runVendorCaptureOp({ resolveProfileId: async () => vendorProfileId, db: admin, landedGate }, body, {
      stagedClaimHeld: true,
    }),
  );
}

/** A seat: its claimer, at its event, not revoked — then `recordSeatCapture` as that claimer (no cookie). */
async function recordSeatPhase(admin: Admin, row: PendingRow, body: Record<string, unknown>): Promise<LandOutcome> {
  const token = typeof row.payload.owner_tag === 'string' ? row.payload.owner_tag.trim() : '';
  if (!row.actor_user_id || !token) return 'refused';
  const claimerId = row.actor_user_id;
  const { data: seat, error } = await admin
    .from('paparazzi_seats')
    .select('seat_id, event_id, revoked_at, claimer_user_id')
    .eq('claim_qr_token', token)
    .eq('claimer_user_id', claimerId)
    .maybeSingle();
  if (error) {
    console.error('[supabase-error] lib/papic-upload/landed.server.ts · from:paparazzi_seats.select(landed)', error);
    return 'wait';
  }
  if (!seat || seat.seat_id !== row.owner_id || seat.event_id !== row.event_id || seat.revoked_at) return 'refused';
  const who = {
    seatId: row.owner_id,
    token,
    eventId: row.event_id,
    clientCaptureId: row.client_capture_id,
    media: (row.payload.media_type === 'clip' ? 'clip' : 'photo') as 'photo' | 'clip',
  };
  return answerOf(
    await runAsLandedSeatClaimer(claimerId, () => runSeatCaptureOp(who, body, { stagedClaimHeld: true })),
  );
}

// ── the sweep's job 0 ─────────────────────────────────────────────────────────

/**
 * Job 0 of `runPapicUploadSweep`: record staged phases whose file landed without a ping, then forget what can no
 * longer land (staged before the longest signed URL could still be used) and what was recorded a day ago. The
 * staging objects themselves stay with `papic_upload_intents` and its own jobs. Answers how many phases it recorded.
 */
export async function landStagedRecords(nowMs: number, deadlineMs: number): Promise<number> {
  const admin = createAdminClient();
  let recorded = 0;

  const { error: oldErr } = await admin
    .from('papic_pending_records')
    .delete()
    .lt('recorded_at', new Date(nowMs - PENDING_RECORD_FORGET_RECORDED_MS).toISOString());
  if (oldErr) console.error('[supabase-error] lib/papic-upload/landed.server.ts · from:papic_pending_records.delete(recorded)', oldErr);
  const { error: expErr } = await admin
    .from('papic_pending_records')
    .delete()
    .is('recorded_at', null)
    .lt('staged_at', new Date(nowMs - PENDING_RECORD_EXPIRE_MS).toISOString());
  if (expErr) console.error('[supabase-error] lib/papic-upload/landed.server.ts · from:papic_pending_records.delete(expired)', expErr);

  const { data, error } = await admin
    .from('papic_pending_records')
    .select('pending_id, lane, event_id, owner_id, actor_user_id, client_capture_id, phase, pieces, payload, staged_at, recorded_at')
    .is('recorded_at', null)
    .lt('staged_at', new Date(nowMs - PENDING_RECORD_SWEEP_AFTER_MS).toISOString())
    .or(`tried_at.is.null,tried_at.lt.${new Date(nowMs - PENDING_RECORD_LEASE_MS).toISOString()}`)
    // Never tried first, then the longest since a try: a hundred files that never arrive rotate to the back instead
    // of holding the front of the queue (and newer landed shots behind it) until they expire.
    .order('tried_at', { ascending: true, nullsFirst: true })
    .order('staged_at', { ascending: true })
    .limit(100);
  if (error) {
    console.error('[supabase-error] lib/papic-upload/landed.server.ts · from:papic_pending_records.select(open)', error);
    return recorded;
  }
  const seen = new Set<string>();
  for (const row of (data ?? []) as PendingRow[]) {
    if (Date.now() > deadlineMs) break;
    const shot = `${row.lane}:${row.owner_id}:${row.client_capture_id}`;
    if (seen.has(shot)) continue;
    seen.add(shot);
    if ((await landShot(admin, row)) === 'recorded') recorded += 1;
  }
  return recorded;
}
