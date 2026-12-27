// lib/papic-upload/seat-lane.server.ts — a claimed SEAT camera's sign · record · attach (moved here unchanged from
// app/api/papic/seat-capture/route.ts so the cookie-less /api/papic/landed runs the SAME code; app 1.1 PR 2,
// build-sessions/next-app-version-plan-2026-12-08/PLAN.md § 2.2). The route's header says what each op does; the
// record itself is still `recordSeatCapture` (app/papic/actions.ts), the seat's whole fence.
import 'server-only';
// 🚫 JSON ONLY. The bytes go straight to R2 on the presigned PUT (Vercel refuses a body over 4.5 MB).

import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { recordUnderStagedClaim } from '@/lib/papic-upload/staged-claim.server';
import { isR2Configured, r2Head, R2_BUCKETS } from '@/lib/r2';
import { presignUploadUrl, encodeR2Ref } from '@/lib/uploads';
import {
  CAPTURE_PUT_TTL_SECONDS,
  TIER_RULES,
  captureTierKey,
  isCaptureTier,
  validateTierRequest,
  type CaptureTier,
} from '@/lib/papic-upload/tiers';
import { autoTagSeatCapture, recordSeatCapture } from '@/app/papic/actions';
import { RECORD_TYPES, SEAT_TIERS, faceVectorsOf, geoOf, seatRefusal } from '@/lib/papic-seat-lane';
import { shotScanRefOf } from '@/lib/supplier-shot-photos';

const BUCKET = R2_BUCKETS.media;

type Body = Record<string, unknown>;

function json(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** WHO is shooting: the seat the caller already proved is theirs (its claimer, at its event, not revoked). */
export interface SeatShot {
  seatId: string;
  /** The seat's claim token (the shot's owner tag) — `recordSeatCapture` resolves the seat by it again. */
  token: string;
  eventId: string;
  clientCaptureId: string;
  media: 'photo' | 'clip';
}

/** What a caller other than the web may ask of the lane. The web's own calls pass nothing. */
export interface SeatLaneOptions {
  /** A background stage's longer URL life (APP_BACKGROUND_PUT_TTL_SECONDS). Omitted = CAPTURE_PUT_TTL_SECONDS. */
  putTtlSeconds?: number;
  /**
   * The caller already holds this shot's staged claim (lib/papic-upload/staged-claim.server.ts): /api/papic/landed and
   * the upload sweep, and this lane calling itself under the claim. The web never passes it.
   */
  stagedClaimHeld?: boolean;
}

/**
 * The photo this seat shot already made, if any — found by the keys only this shot can own. The lane asks it before a
 * sign or a record (a first answer that was lost), and /api/papic/landed asks it before R2 (a shot the phone recorded
 * in the foreground). Read-only.
 */
export async function seatShotRecorded(
  shot: Pick<SeatShot, 'seatId' | 'eventId' | 'clientCaptureId' | 'media'>,
): Promise<{ photo_id: string } | null | 'error'> {
  const mainTier: CaptureTier = shot.media === 'clip' ? 'clip_raw' : 'original';
  const refs = (RECORD_TYPES[mainTier] ?? [])
    .map((t) =>
      captureTierKey({
        lane: 'seat',
        ownerId: shot.seatId,
        eventId: shot.eventId,
        clientCaptureId: shot.clientCaptureId,
        tier: mainTier,
        contentType: t,
      }),
    )
    .filter((k): k is string => !!k)
    .map((k) => encodeR2Ref(BUCKET, k));
  if (refs.length === 0) return null;
  const { data, error } = await createAdminClient()
    .from('papic_photos')
    .select('photo_id')
    .eq('paparazzi_seat_id', shot.seatId)
    .in('r2_object_key', refs)
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error('[supabase-error] lib/papic-upload/seat-lane.server.ts · from:papic_photos.select(r2_object_key)', error);
    return 'error';
  }
  return (data as { photo_id: string } | null) ?? null;
}

/**
 * 🔑 THE SEAT LANE'S ONE RECORD FUNCTION — sign, record and attach for one shot. The capture route calls it after the
 * claimer's session found the seat; /api/papic/landed and the upload sweep call it with the staged row's seat, inside
 * `runAsLandedSeatClaimer` (lib/papic-landed-claimer.server.ts) so `recordSeatCapture` asks the same questions of the
 * same claimer without a cookie. There is no second recorder.
 */
export async function runSeatCaptureOp(who: SeatShot, body: Body, opts: SeatLaneOptions = {}): Promise<NextResponse> {
  if (!isR2Configured()) return json({ error: 'uploads_unavailable' }, 503);

  const { seatId, token, eventId, clientCaptureId, media } = who;
  // 🔒 ONE CLAIM (controller review of #8888): `papic_record_seat_capture` has no dedupe and `papic_photos` no unique on
  // the key, so a seat shot recorded by the phone AND by /api/papic/landed at once was charged twice. A record takes the
  // shot's staged claim first, as the ping and the sweep do (a no-op for a shot that was never staged).
  if (body.op === 'record' && !opts.stagedClaimHeld) {
    return recordUnderStagedClaim({ lane: 'seat', ownerId: seatId, clientCaptureId }, () =>
      runSeatCaptureOp(who, body, { ...opts, stagedClaimHeld: true }),
    );
  }
  const keyFor = (tier: CaptureTier, contentType: string) =>
    captureTierKey({ lane: 'seat', ownerId: seatId, eventId, clientCaptureId, tier, contentType });
  const mainTier: CaptureTier = media === 'clip' ? 'clip_raw' : 'original';

  /** The row this shot already made, if a first answer was lost — found by the keys only this shot can own. */
  const recordedRow = () => seatShotRecorded({ seatId, eventId, clientCaptureId, media });

  const op = body.op;

  // ── sign ──────────────────────────────────────────────────────────────────
  if (op === 'sign') {
    const tier = body.tier;
    if (!isCaptureTier(tier) || !SEAT_TIERS[media].includes(tier)) return json({ error: 'bad_tier' }, 400);
    const contentType = typeof body.content_type === 'string' ? body.content_type : '';
    const sizeBytes = Number(body.size_bytes);
    const valid = validateTierRequest({ tier, contentType, sizeBytes });
    if (!valid.ok) return json({ error: valid.error }, 400);
    const prior = await recordedRow();
    if (prior === 'error') return json({ error: 'lookup_failed' }, 503);
    if (prior) return json({ status: 'ok', already: true, captureId: prior.photo_id }, 200);
    const key = keyFor(tier, contentType);
    if (!key) return json({ error: 'bad_tier' }, 400);
    try {
      const uploadUrl = await presignUploadUrl({
        bucket: BUCKET,
        key,
        contentType: contentType.split(';')[0]!.trim().toLowerCase(),
        sizeBytes,
        // The web's own sign: CAPTURE_PUT_TTL_SECONDS. A background stage only: APP_BACKGROUND_PUT_TTL_SECONDS.
        ttlSeconds: opts.putTtlSeconds ?? CAPTURE_PUT_TTL_SECONDS,
      });
      return json({ status: 'ok', uploadUrl }, 200);
    } catch (err) {
      console.error('[papic-seat-capture] presign failed', err instanceof Error ? err.message : err);
      return json({ error: 'sign_failed' }, 503);
    }
  }

  // ── record ────────────────────────────────────────────────────────────────
  if (op === 'record') {
    const prior = await recordedRow();
    if (prior === 'error') return json({ error: 'lookup_failed' }, 503);
    if (prior) return json({ status: 'ok', captureId: prior.photo_id, wantFull: false }, 200);

    /** Find the object the phone wrote for a tier (whichever allowed type it carried), within that tier's size rule. */
    const landed = async (tier: CaptureTier): Promise<string | null> => {
      for (const type of RECORD_TYPES[tier] ?? []) {
        const key = keyFor(tier, type);
        if (!key) continue;
        const head = await r2Head({ bucket: BUCKET, key });
        if (!head) continue;
        const rule = TIER_RULES[tier];
        if (!Number.isFinite(head.size) || head.size < rule.minBytes || head.size > rule.maxBytes) return null;
        return encodeR2Ref(BUCKET, key);
      }
      return null;
    };
    const mainRef = await landed(mainTier);
    if (!mainRef) return json({ error: 'object_missing', missing: [mainTier] }, 409);
    const posterRef = media === 'clip' ? await landed('poster') : null;

    const durationMs =
      typeof body.duration_ms === 'number' && Number.isFinite(body.duration_ms) && body.duration_ms > 0
        ? Math.round(body.duration_ms)
        : undefined;
    const capturedAtMs =
      typeof body.captured_at_ms === 'number' && Number.isFinite(body.captured_at_ms) ? body.captured_at_ms : undefined;
    const chapterId = typeof body.chapter_id === 'string' && body.chapter_id ? body.chapter_id : null;

    const result = await recordSeatCapture(
      token,
      mainRef,
      media,
      posterRef ?? undefined,
      durationMs,
      geoOf(body.geo),
      capturedAtMs,
      chapterId,
      false,
      null,
      shotScanRefOf(body.scan),
    );
    if (!result.ok) {
      const r = seatRefusal(result.error);
      return json({ error: r.error }, r.status);
    }

    // 🙂 Faces read ON THE PHONE (only the vectors travel) → the seat's matcher. Best-effort, exactly as before:
    // a missed face tag never touches the photograph.
    const vectors = media === 'photo' ? faceVectorsOf(body.face_vectors) : [];
    if (result.photoId && vectors.length > 0) {
      try {
        await autoTagSeatCapture(token, result.photoId, vectors);
      } catch {
        /* best-effort */
      }
    }
    return json(
      {
        status: 'ok',
        captureId: result.photoId,
        wantFull: false,
        count: result.count,
        ...(result.eventPool?.soft ? { poolLow: true } : {}),
      },
      200,
    );
  }

  // ── attach ────────────────────────────────────────────────────────────────
  // A seat sends every piece in its record step; there is nothing later to attach.
  if (op === 'attach') return json({ status: 'ok', wantFull: false }, 200);

  return json({ error: 'bad_request' }, 400);
}
