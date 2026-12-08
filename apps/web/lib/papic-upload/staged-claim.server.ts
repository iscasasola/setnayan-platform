import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  PENDING_RECORD_LEASE_MS,
  classifyLaneAnswer,
  recordOnce,
  type HeldClaim,
  type StagedClaim,
} from './background-send';
import type { CaptureLane, CapturePhase } from './tiers';

// lib/papic-upload/staged-claim.server.ts — ONE claim per staged phase (app 1.1, PR 2; controller review of #8888).
//
// A staged phase can be recorded three ways: the phone's own foreground `record`, the cookie-less ping
// (/api/papic/landed) and the upload sweep's job 0. All three take THIS claim, a compare-and-set lease on the staged
// row's `tried_at`, before they record, so no two record one shot at the same moment. A shot that was never staged has
// no row and is recorded exactly as before. Nothing else in the app writes `tried_at` or `recorded_at`.

type Admin = SupabaseClient;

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
    console.error('[supabase-error] lib/papic-upload/staged-claim.server.ts · from:papic_pending_records.select(claim)', error);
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
    console.error('[supabase-error] lib/papic-upload/staged-claim.server.ts · from:papic_pending_records.update(lease)', leaseErr);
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
    console.error('[supabase-error] lib/papic-upload/staged-claim.server.ts · from:papic_pending_records.select(after lease)', againErr);
    return { kind: 'unavailable' };
  }
  if (!again || (again as { recorded_at: string | null }).recorded_at) return { kind: 'recorded' };
  return { kind: 'busy' };
}

/** Mark a held phase recorded, or give the lease back (only our own: `tried_at` still the time we took it). */
export async function settleStagedClaim(admin: Admin, held: HeldClaim, recorded: boolean): Promise<boolean> {
  const { error } = recorded
    ? await admin
        .from('papic_pending_records')
        .update({ recorded_at: new Date().toISOString() })
        .eq('pending_id', held.pendingId)
    : await admin
        .from('papic_pending_records')
        .update({ tried_at: null })
        .eq('pending_id', held.pendingId)
        .eq('tried_at', held.leasedAt)
        .is('recorded_at', null);
  if (error) {
    console.error(
      `[supabase-error] lib/papic-upload/staged-claim.server.ts · from:papic_pending_records.update(${recorded ? 'recorded' : 'release'})`,
      error,
    );
    return false;
  }
  return true;
}

const json = (body: Record<string, unknown>, status: number) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * The phone's own `record`, under the staged phase's claim. Each lane's run…CaptureOp calls this for op `record`
 * (unless the caller already holds the claim: /api/papic/landed and the sweep, `stagedClaimHeld`). `busy` answers
 * 503 `record_busy`, which the phone's queue retries; the retry then hears `duplicate` from its lane.
 */
export async function recordUnderStagedClaim(
  at: { lane: CaptureLane; ownerId: string; clientCaptureId: string },
  run: () => Promise<NextResponse>,
): Promise<NextResponse> {
  const admin = createAdminClient();
  return recordOnce<NextResponse>({
    claim: () => claimStagedPhase(admin, { ...at, phase: 'record' }),
    run,
    recorded: async (res) =>
      classifyLaneAnswer(res.status, (await res.clone().json().catch(() => null)) as Record<string, unknown> | null) ===
      'recorded',
    settle: (held, recorded) => settleStagedClaim(admin, held, recorded),
    busy: () => json({ error: 'record_busy' }, 503),
    unavailable: () => json({ error: 'lookup_failed' }, 503),
  });
}
