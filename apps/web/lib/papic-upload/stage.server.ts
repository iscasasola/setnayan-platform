import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { CLIENT_CAPTURE_ID_FIELD, readClientCaptureId } from '@/lib/papic-client-capture-id';
import {
  APP_BACKGROUND_PUT_TTL_SECONDS,
  LAND_PASS_FIELD,
  isCapturePhase,
  passTokenDigest,
  readStagePieces,
  stagePayload,
  type StagedPiece,
} from './background-send';
import type { CaptureLane } from './tiers';

// lib/papic-upload/stage.server.ts — `stage`: a phase of one shot, signed for the background (app 1.1, PR 2).
//
// Called by each capture route ONLY for a request that announces `SetnayanBackgroundSend/1` (the route checks;
// lib/papic-upload/background-send.ts). The phone is in the FOREGROUND with its cookie, so this runs the lane's OWN
// sign step for every piece — the same identity, pass, window, moderation and credit checks, nothing skipped — with
// the longer app-lane URL life. Then it writes the phase to `papic_pending_records` with the record fields only the
// phone has and the HASH of a one-time landing token, and answers the URLs and the token. The token itself is never
// stored. Recording happens later, through the lane's ONE record function (lib/papic-upload/landed.server.ts).

type Body = Record<string, unknown>;

/** The lane's own sign op (runGuestCaptureOp · runVendorCaptureOp · runSeatCaptureOp with op 'sign'). */
export type LaneSign = (
  signBody: Body,
  opts: { putTtlSeconds: number; recordStaged: boolean },
) => Promise<NextResponse>;

export interface StageInput {
  lane: CaptureLane;
  eventId: string;
  /** guest_id · vendor_profile_id · seat_id. */
  ownerId: string;
  /** The signed-in person (vendor, seat); null for a guest's pass. */
  actorUserId: string | null;
  /**
   * A guest: the QR token of the pass that is staging (from `readGuestSession`). Only its sha-256 is kept, and the
   * landing asks it again, so a pass the couple rotates or removes records nothing (landed.server.ts).
   */
  guestPassToken?: string;
  body: Body;
  sign: LaneSign;
}

const json = (body: Record<string, unknown>, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** sha-256 hex of a landing token — the only form the database ever holds. */
export function landTokenHash(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** A fresh one-time landing token: 32 random bytes, base64url (43 characters). */
export function newLandToken(): string {
  return randomBytes(32).toString('base64url');
}

export async function stageCapturePhase(input: StageInput): Promise<NextResponse> {
  const { lane, eventId, ownerId, actorUserId, body } = input;
  const clientCaptureId = readClientCaptureId(body[CLIENT_CAPTURE_ID_FIELD]);
  if (!clientCaptureId) return json({ error: 'bad_request' }, 400);
  const phase = body.phase;
  if (!isCapturePhase(phase)) return json({ error: 'bad_request' }, 400);
  const pieces = readStagePieces(body.pieces, phase);
  if (!pieces) return json({ error: 'bad_tier' }, 400);

  const admin = createAdminClient();
  // A display phase may be staged behind its shot's STAGED record (the phone leaves before either lands): that
  // record's stage ran every gate. Anything else signs exactly as the web does.
  let recordStaged = false;
  if (phase === 'display') {
    const { data: staged, error: stagedErr } = await admin
      .from('papic_pending_records')
      .select('pending_id')
      .eq('lane', lane)
      .eq('owner_id', ownerId)
      .eq('client_capture_id', clientCaptureId)
      .eq('phase', 'record')
      .is('recorded_at', null)
      .maybeSingle();
    if (stagedErr) {
      console.error('[supabase-error] lib/papic-upload/stage.server.ts · from:papic_pending_records.select(record staged)', stagedErr);
      return json({ error: 'stage_failed' }, 503);
    }
    recordStaged = !!staged;
  }

  if (lane === 'guest' && !input.guestPassToken) return json({ error: 'no_session' }, 401);
  const payload = stagePayload(body);
  const uploads: Array<{ tier: string; uploadUrl: string }> = [];
  const signedPieces: StagedPiece[] = [];
  for (const piece of pieces) {
    const res = await input.sign(
      { ...payload, op: 'sign', tier: piece.tier, content_type: piece.content_type, size_bytes: piece.size_bytes },
      { putTtlSeconds: APP_BACKGROUND_PUT_TTL_SECONDS, recordStaged },
    );
    // The lane said no (or could not ask): the same answer the web's sign gives, word for word.
    if (res.status < 200 || res.status >= 300) return res;
    const answer = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (answer?.already === true) continue; // already on the row — nothing to send
    if (typeof answer?.uploadUrl !== 'string') return json({ error: 'sign_failed' }, 503);
    uploads.push({ tier: piece.tier, uploadUrl: answer.uploadUrl });
    signedPieces.push(piece);
  }
  if (uploads.length === 0) return json({ status: 'ok', phase, already: true });

  // Written after the lane signed: the lane is never handed a server field.
  if (lane === 'guest') payload[LAND_PASS_FIELD] = passTokenDigest(input.guestPassToken!);
  const token = newLandToken();
  const { error } = await admin.from('papic_pending_records').upsert(
    {
      lane,
      event_id: eventId,
      owner_id: ownerId,
      actor_user_id: actorUserId,
      client_capture_id: clientCaptureId,
      phase,
      pieces: signedPieces,
      payload,
      land_token_hash: landTokenHash(token),
      staged_at: new Date().toISOString(),
      // A re-stage (the URL ran out) is a fresh, open phase with a fresh token.
      token_used_at: null,
      tried_at: null,
      recorded_at: null,
    },
    { onConflict: 'lane,owner_id,client_capture_id,phase' },
  );
  if (error) {
    console.error('[supabase-error] lib/papic-upload/stage.server.ts · from:papic_pending_records.upsert', error);
    // The URLs are not handed out: the phone sends this phase the web's way instead.
    return json({ error: 'stage_failed' }, 503);
  }
  return json({ status: 'ok', phase, uploads, landToken: token, expiresIn: APP_BACKGROUND_PUT_TTL_SECONDS });
}
