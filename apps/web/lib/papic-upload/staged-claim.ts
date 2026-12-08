import type { SupabaseClient } from '@supabase/supabase-js';
import { PENDING_RECORD_LEASE_MS, type HeldClaim, type StagedClaim, type StagedPiece } from './background-send';
import type { CaptureLane, CapturePhase } from './tiers';

// lib/papic-upload/staged-claim.ts — ONE claim per staged phase (app 1.1, PR 2; controller reviews of #8888).
//
// Every write to a staged row's `tried_at` / `recorded_at`, and the two other writes that could disturb them (a
// stage, and the sweep's read of what to try next), live HERE and nowhere else (held by
// lib/papic-upload/a-shot-records-when-it-lands.test.ts, which runs these functions against an in-memory table).
//
// A staged phase can be recorded three ways: the phone's own foreground `record`, the cookie-less ping
// (/api/papic/landed) and the upload sweep's job 0. All three take `claimStagedPhase`, a compare-and-set lease on
// `tried_at`, before they record, so no two record one shot at the same moment. The rules that keep it one:
//   · a lease is never CLEARED (`tried_at` never goes back to null) — giving it back EXPIRES it, and only where
//     `tried_at = leasedAt`. So a phase whose file never lands goes to the BACK of the sweep's queue, a ping that
//     arrives next is not stuck behind it, and a lease can never be wiped from under another holder;
//   · a re-stage never writes `tried_at` or `recorded_at` (`writeStagedPhase`): a phone re-staging the same phase
//     mid-record cannot free the lease for a second recorder, and a recorded phase stays recorded;
//   · only the holder whose lease is still the row's marks it recorded (`tried_at = leasedAt`), and a holder
//     records only while its lease has PENDING_RECORD_MIN_LEASE_LEFT_MS left (`landOnePhase`);
//   · every route that can hold a lease ends before it runs out (`maxDuration` below PENDING_RECORD_LEASE_MS).
// Plain module (no `server-only`): the caller hands in the service-role client.

type Admin = SupabaseClient;

const COLUMNS = 'pending_id, lane, event_id, owner_id, actor_user_id, client_capture_id, phase, pieces, payload, staged_at, recorded_at';

export type StagedPhaseAt =
  | { pendingId: number }
  | { lane: CaptureLane; ownerId: string; clientCaptureId: string; phase: CapturePhase };

/** Take the lease on a staged phase, or say why not (background-send.ts `StagedClaim`). */
export async function claimStagedPhase(admin: Admin, at: StagedPhaseAt, nowMs = Date.now()): Promise<StagedClaim> {
  let read = admin.from('papic_pending_records').select('pending_id, recorded_at');
  read =
    'pendingId' in at
      ? read.eq('pending_id', at.pendingId)
      : read
          .eq('lane', at.lane)
          .eq('owner_id', at.ownerId)
          .eq('client_capture_id', at.clientCaptureId)
          .eq('phase', at.phase);
  const { data: row, error } = await read.maybeSingle();
  if (error) {
    console.error('[supabase-error] lib/papic-upload/staged-claim.ts · from:papic_pending_records.select(claim)', error);
    return { kind: 'unavailable' };
  }
  if (!row) return { kind: 'not_staged' };
  const pendingId = Number((row as { pending_id: number }).pending_id);
  if ((row as { recorded_at: string | null }).recorded_at) return { kind: 'recorded' };

  const leasedAt = new Date(nowMs).toISOString();
  const { data: took, error: leaseErr } = await admin
    .from('papic_pending_records')
    .update({ tried_at: leasedAt })
    .eq('pending_id', pendingId)
    .is('recorded_at', null)
    .or(`tried_at.is.null,tried_at.lt.${new Date(nowMs - PENDING_RECORD_LEASE_MS).toISOString()}`)
    .select('pending_id');
  if (leaseErr) {
    console.error('[supabase-error] lib/papic-upload/staged-claim.ts · from:papic_pending_records.update(lease)', leaseErr);
    return { kind: 'unavailable' };
  }
  if ((took ?? []).length > 0) return { kind: 'held', pendingId, leasedAt };

  // Someone else has it, or recorded it a moment ago.
  const { data: again, error: againErr } = await admin
    .from('papic_pending_records')
    .select('recorded_at')
    .eq('pending_id', pendingId)
    .maybeSingle();
  if (againErr) {
    console.error('[supabase-error] lib/papic-upload/staged-claim.ts · from:papic_pending_records.select(after lease)', againErr);
    return { kind: 'unavailable' };
  }
  if (!again || (again as { recorded_at: string | null }).recorded_at) return { kind: 'recorded' };
  return { kind: 'busy' };
}

/**
 * End a held claim. Every write is conditioned on `tried_at = leasedAt`, so a holder only ever touches its OWN lease:
 *   · recorded — mark it. A holder whose lease ran out (and was retaken) marks nothing and answers false; the next try
 *     finds the phase on the lane's row and marks it then;
 *   · not recorded — give the lease back by EXPIRING it: `tried_at` moves to just past the lease's end, never to null.
 *     The phase is free at once (a ping that arrives next is not stuck behind it) and its `tried_at` is the newest of
 *     any free phase, so it goes to the BACK of the sweep's queue. A lease another recorder holds by then is untouched.
 */
export async function settleStagedClaim(
  admin: Admin,
  held: HeldClaim,
  recorded: boolean,
  nowMs = Date.now(),
): Promise<boolean> {
  if (!recorded) {
    const { error } = await admin
      .from('papic_pending_records')
      .update({ tried_at: expiredLeaseAt(nowMs) })
      .eq('pending_id', held.pendingId)
      .eq('tried_at', held.leasedAt)
      .is('recorded_at', null);
    if (error) {
      // Not given back: the lease runs out on its own.
      console.error('[supabase-error] lib/papic-upload/staged-claim.ts · from:papic_pending_records.update(give back)', error);
      return false;
    }
    return true;
  }
  const { data, error } = await admin
    .from('papic_pending_records')
    .update({ recorded_at: new Date().toISOString() })
    .eq('pending_id', held.pendingId)
    .eq('tried_at', held.leasedAt)
    .is('recorded_at', null)
    .select('pending_id');
  if (error) {
    console.error('[supabase-error] lib/papic-upload/staged-claim.ts · from:papic_pending_records.update(recorded)', error);
    return false;
  }
  return (data ?? []).length > 0;
}

/** A `tried_at` that has already run out at `nowMs`, by a millisecond: free now, and the newest of the free. */
export function expiredLeaseAt(nowMs: number): string {
  return new Date(nowMs - PENDING_RECORD_LEASE_MS - 1).toISOString();
}

/** What a stage writes: everything a phase is, and never its lease or its recorded mark. */
export interface StagedPhaseWrite {
  lane: CaptureLane;
  event_id: string;
  owner_id: string;
  actor_user_id: string | null;
  client_capture_id: string;
  phase: CapturePhase;
  pieces: StagedPiece[];
  payload: Record<string, unknown>;
  land_token_hash: string;
}

/**
 * Stage (or re-stage) one phase: a fresh token, fresh pieces and payload, a fresh `staged_at`. On an existing row
 * ONLY these columns change — `tried_at` and `recorded_at` are never in the write, so a re-stage while a recorder
 * holds the lease leaves the lease where it is, and a recorded phase stays recorded (its new ping answers recorded).
 */
export async function writeStagedPhase(admin: Admin, w: StagedPhaseWrite, nowMs = Date.now()): Promise<{ error: unknown }> {
  const { error } = await admin.from('papic_pending_records').upsert(
    {
      lane: w.lane,
      event_id: w.event_id,
      owner_id: w.owner_id,
      actor_user_id: w.actor_user_id,
      client_capture_id: w.client_capture_id,
      phase: w.phase,
      pieces: w.pieces,
      payload: w.payload,
      land_token_hash: w.land_token_hash,
      staged_at: new Date(nowMs).toISOString(),
      // The new token has not been used.
      token_used_at: null,
    },
    { onConflict: 'lane,owner_id,client_capture_id,phase' },
  );
  return { error };
}

/**
 * The sweep's next batch: open phases older than `sweepAfterMs` whose lease is free, NEVER TRIED first, then the
 * longest since a try. A phase whose file never lands is given back with a just-expired `tried_at` (never null), so it
 * rotates to the back instead of holding the front of the queue until it expires.
 */
export async function readSweepBatch(
  admin: Admin,
  opts: { nowMs: number; sweepAfterMs: number; limit: number },
): Promise<{ rows: unknown[]; error: unknown }> {
  const { data, error } = await admin
    .from('papic_pending_records')
    .select(COLUMNS)
    .is('recorded_at', null)
    .lt('staged_at', new Date(opts.nowMs - opts.sweepAfterMs).toISOString())
    .or(`tried_at.is.null,tried_at.lt.${new Date(opts.nowMs - PENDING_RECORD_LEASE_MS).toISOString()}`)
    .order('tried_at', { ascending: true, nullsFirst: true })
    .order('staged_at', { ascending: true })
    .limit(opts.limit);
  return { rows: (data ?? []) as unknown[], error };
}
