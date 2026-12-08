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
import { runSeatCaptureOp } from './seat-lane.server';
import { landTokenHash } from './stage.server';
import {
  PENDING_RECORD_EXPIRE_MS,
  PENDING_RECORD_FORGET_RECORDED_MS,
  PENDING_RECORD_LEASE_MS,
  PENDING_RECORD_SWEEP_AFTER_MS,
  classifyLaneAnswer,
  decideLanding,
  landedOpBody,
  type LandAnswer,
  type LandOutcome,
  type StagedPiece,
} from './background-send';
import { PHASE_ORDER, captureTierKey, stagingKeyFor, type CaptureLane, type CapturePhase } from './tiers';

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
// Idempotent on the shot: every lane already answers a replayed record `duplicate` / `already`, so a ping, the sweep
// and the phone's own `record` on the next open can all arrive and the shot lands once.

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
 * Answers for the phase the caller came about.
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
    if (!(await lease(admin, row))) break; // the ping or the sweep is on it right now
    if (!(await piecesLanded(row))) break;
    const outcome = await recordPhase(admin, row);
    if (outcome === 'refused') {
      // A definite no: the shot is the phone's again. Its own `record` on the next open hears the same answer.
      await forgetShot(admin, row);
      return 'handed_back';
    }
    if (outcome !== 'recorded') break;
    const { error: doneErr } = await admin
      .from('papic_pending_records')
      .update({ recorded_at: new Date().toISOString() })
      .eq('pending_id', row.pending_id);
    if (doneErr) {
      // Recorded on the row all the same; a later try answers `duplicate` and sets it.
      console.error('[supabase-error] lib/papic-upload/landed.server.ts · from:papic_pending_records.update(recorded)', doneErr);
      break;
    }
    if (row.pending_id === about.pending_id) aboutDone = true;
  }
  return aboutDone ? 'recorded' : 'waiting';
}

/** Take a short lease on a phase, so a ping and the sweep never record it at the same moment. */
async function lease(admin: Admin, row: PendingRow): Promise<boolean> {
  const now = Date.now();
  const { data, error } = await admin
    .from('papic_pending_records')
    .update({ tried_at: new Date(now).toISOString() })
    .eq('pending_id', row.pending_id)
    .is('recorded_at', null)
    .or(`tried_at.is.null,tried_at.lt.${new Date(now - PENDING_RECORD_LEASE_MS).toISOString()}`)
    .select('pending_id');
  if (error) {
    console.error('[supabase-error] lib/papic-upload/landed.server.ts · from:papic_pending_records.update(lease)', error);
    return false;
  }
  return (data ?? []).length > 0;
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

/** A guest: still a guest of THIS event (not removed). Blocked, terms, window, credits: the lane asks them itself. */
async function recordGuestPhase(admin: Admin, row: PendingRow, body: Record<string, unknown>): Promise<LandOutcome> {
  const { data, error } = await admin
    .from('guests')
    .select('guest_id')
    .eq('guest_id', row.owner_id)
    .eq('event_id', row.event_id)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) {
    console.error('[supabase-error] lib/papic-upload/landed.server.ts · from:guests.select(landed)', error);
    return 'wait';
  }
  if (!data) return 'refused';
  return answerOf(await runGuestCaptureOp({ guest_id: row.owner_id, event_id: row.event_id }, body));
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
    await runVendorCaptureOp({ resolveProfileId: async () => vendorProfileId, db: admin, landedGate }, body),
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
  return answerOf(await runAsLandedSeatClaimer(claimerId, () => runSeatCaptureOp(who, body)));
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
