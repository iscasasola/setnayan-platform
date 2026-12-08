import 'server-only';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { classifyLaneAnswer, recordOnce } from './background-send';
import { claimStagedPhase, settleStagedClaim } from './staged-claim';
import type { CaptureLane } from './tiers';

// lib/papic-upload/staged-claim.server.ts — ONE claim per staged phase (app 1.1, PR 2; controller review of #8888).
//
// A staged phase can be recorded three ways: the phone's own foreground `record`, the cookie-less ping
// (/api/papic/landed) and the upload sweep's job 0. All three take the same claim (lib/papic-upload/staged-claim.ts,
// where its rules are written down) before they record. This file is the phone's side: its own `record`, under it.
// A shot that was never staged has no row and is recorded exactly as before.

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
