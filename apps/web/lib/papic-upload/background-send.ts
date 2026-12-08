// lib/papic-upload/background-send.ts — record step (b): the server records a shot when its file LANDS.
//
// Pure (no I/O): the capture routes, /api/papic/landed, the upload sweep and the unit tests read the same words.
//
// Plan: build-sessions/next-app-version-plan-2026-12-08/PLAN.md § 2.2 · § 9.1b (owner OK 8 Dec 2026).
//
// Today a shot is recorded only when the PHONE calls `record` after its PUT, carrying the guest's pass cookie or the
// supplier's / seat claimer's sign-in. iOS's background uploader (app 1.1, `SetnayanBackgroundSend`) runs without the
// page and without its cookies, so a shot that finished uploading after the person left the app waited for the app
// to open again. Now:
//
//   1. `stage` (each lane's route, in the FOREGROUND, cookie present): the lane's OWN sign step signs one phase's
//      PUTs for longer (APP_BACKGROUND_PUT_TTL_SECONDS) and the record fields are kept in `papic_pending_records`
//      beside the hash of a one-time landing token (lib/papic-upload/stage.server.ts);
//   2. the native uploader PUTs the bytes, then POSTs { client_capture_id, phase, token } to /api/papic/landed — no
//      cookie. The route checks the token, checks the objects are in R2, and runs the lane's ONE record function
//      (lib/papic-upload/landed.server.ts);
//   3. the upload sweep's job 0 records a staged phase whose file landed without a ping, and forgets the rest;
//   4. the phone's own `record` on the next open stays the last fallback — every record is idempotent on the shot.
//
// 🔒 INERT UNTIL A BUILD SAYS SO: a route stages only for a request whose user-agent carries
// `SetnayanBackgroundSend/1` (BACKGROUND_SEND_UA_MARKER). No shipped build announces it (apps/mobile/capacitor.config.ts),
// so on live nothing is staged and the landed route and the sweep's job 0 have nothing to record.

import { PHASE_ORDER, isCaptureTier, type CaptureLane, type CapturePhase, type CaptureTier } from './tiers';

/** The token a build with the background-send plugin appends to its user-agent (app 1.1, PR 3). */
export const BACKGROUND_SEND_UA_MARKER = 'SetnayanBackgroundSend/1';

/** Does this user-agent belong to a build whose plugin can finish a send in the background? Version 1 and up. */
export function hasBackgroundSend(ua: string | null | undefined): boolean {
  if (typeof ua !== 'string') return false;
  const m = /(?:^|\s)SetnayanBackgroundSend\/(\d{1,4})(?=\s|$)/.exec(ua);
  return !!m && Number(m[1]) >= 1;
}

/**
 * How long a PUT signed by `stage` stays usable. The web's own sign keeps `CAPTURE_PUT_TTL_SECONDS` (5 minutes,
 * lib/papic-upload/tiers.ts) — UNCHANGED. iOS decides when a queued background upload starts, and a phone locked at a
 * reception may first find signal the next morning; R2 would refuse a 5-minute URL by then. The URL is still bound to
 * one key, one Content-Type and one Content-Length. ⚠ NOT MEASURED (PLAN § 8): how late iOS starts a queued upload in
 * practice — this is a constant to tune, never a price or a promise.
 */
export const APP_BACKGROUND_PUT_TTL_SECONDS = 12 * 60 * 60;

/** A staged phase no signed URL can still land on is forgotten: the URL's life plus an hour. */
export const PENDING_RECORD_EXPIRE_MS = APP_BACKGROUND_PUT_TTL_SECONDS * 1000 + 60 * 60 * 1000;
/** A recorded phase is kept a day (a replayed ping answers "spent", never "unknown"), then forgotten. */
export const PENDING_RECORD_FORGET_RECORDED_MS = 24 * 60 * 60 * 1000;
/** Two workers (a ping and the sweep) never record one phase at once: whoever leased it holds it this long. */
export const PENDING_RECORD_LEASE_MS = 2 * 60 * 1000;
/** The sweep leaves a fresh stage to its ping for this long before recording it itself. */
export const PENDING_RECORD_SWEEP_AFTER_MS = 60 * 1000;

/** The tiers a phase may stage (lib/papic-upload/tiers.ts `phaseOf`). */
export const STAGE_PHASE_TIERS: Readonly<Record<CapturePhase, readonly CaptureTier[]>> = {
  record: ['thumb', 'original', 'poster', 'clip_web', 'clip_raw'],
  display: ['tile', 'display'],
  full: ['original', 'clip_raw'],
};

export function isCapturePhase(v: unknown): v is CapturePhase {
  return typeof v === 'string' && (PHASE_ORDER as readonly string[]).includes(v);
}

export interface StagedPiece {
  tier: CaptureTier;
  content_type: string;
  size_bytes: number;
}

/** The pieces a stage call names for its phase: 1–3, each tier once and of that phase. Null when malformed. */
export function readStagePieces(raw: unknown, phase: CapturePhase): StagedPiece[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 3) return null;
  const out: StagedPiece[] = [];
  for (const p of raw) {
    if (!p || typeof p !== 'object') return null;
    const { tier, content_type, size_bytes } = p as Record<string, unknown>;
    if (!isCaptureTier(tier) || !STAGE_PHASE_TIERS[phase].includes(tier)) return null;
    if (out.some((o) => o.tier === tier)) return null;
    if (typeof content_type !== 'string' || typeof size_bytes !== 'number' || !Number.isFinite(size_bytes)) return null;
    out.push({ tier, content_type, size_bytes });
  }
  return out;
}

/** The record fields a stage keeps: the body minus the stage's own words (they belong to this call, not the shot). */
export function stagePayload(body: Record<string, unknown>): Record<string, unknown> {
  const { op: _op, phase: _phase, pieces: _pieces, tier: _tier, content_type: _ct, size_bytes: _sz, tiers: _tiers, ...rest } =
    body;
  return rest;
}

/** The body the lane's ONE record function is handed for a landed phase: `record` first, `attach` after. */
export function landedOpBody(
  payload: Record<string, unknown>,
  phase: CapturePhase,
  pieces: readonly StagedPiece[],
): Record<string, unknown> {
  return phase === 'record'
    ? { ...payload, op: 'record' }
    : { ...payload, op: 'attach', tiers: pieces.map((p) => p.tier) };
}

/**
 * What a lane's answer means for a landed phase.
 *   recorded — the lane says it is on the row (a duplicate, an `already` and a screened-out `blocked` included);
 *   wait     — not yet: a piece is missing, the record has not happened, a fault — the next ping or sweep tries again;
 *   refused  — a definite no (credits, window, put away, blocked …): handed back to the phone, whose own `record`
 *              on the next open hears the same answer and keeps the shot by its own rules.
 */
export type LandOutcome = 'recorded' | 'wait' | 'refused';

const WAIT_ERRORS = new Set(['object_missing', 'object_rejected', 'not_recorded_yet', 'screen_unavailable', 'chapter_unread']);

export function classifyLaneAnswer(httpStatus: number, body: Record<string, unknown> | null): LandOutcome {
  if (httpStatus >= 200 && httpStatus < 300) {
    return body && body.status === 'ok' && body.error === undefined ? 'recorded' : 'wait';
  }
  if (httpStatus === 0 || httpStatus === 401 || httpStatus === 429 || httpStatus >= 500) return 'wait';
  const err = body && typeof body.error === 'string' ? body.error : null;
  if (err && WAIT_ERRORS.has(err)) return 'wait';
  return 'refused';
}

/** The lane names a pending row may carry (the table's CHECK). */
export const PENDING_LANES: readonly CaptureLane[] = ['guest', 'vendor', 'seat'];

/** What /api/papic/landed answers. `spent` — the token was used before; `unknown` — no such token. */
export type LandAnswer = 'recorded' | 'waiting' | 'handed_back' | 'spent' | 'unknown' | 'unavailable';

/**
 * 🔒 A LANDING TOKEN WORKS ONCE. `claim` marks the token used where it was not yet used and answers the staged row —
 * an atomic compare-and-set in the database (`token_used_at IS NULL`), so two pings with one token can never both
 * get the row. Only a claimed row is ever handed to `land`; a token that claims nothing records nothing.
 */
export async function decideLanding<Row>(deps: {
  claim: () => Promise<Row | null | 'unavailable'>;
  seen: () => Promise<boolean | 'unavailable'>;
  land: (row: Row) => Promise<'recorded' | 'waiting' | 'handed_back'>;
}): Promise<LandAnswer> {
  const claimed = await deps.claim();
  if (claimed === 'unavailable') return 'unavailable';
  if (claimed === null) {
    const seen = await deps.seen();
    if (seen === 'unavailable') return 'unavailable';
    return seen ? 'spent' : 'unknown';
  }
  return deps.land(claimed);
}

/** A landing token as the app sends it: 32 random bytes, base64url (lib/papic-upload/stage.server.ts newLandToken). */
export function readLandToken(raw: unknown): string | null {
  return typeof raw === 'string' && /^[A-Za-z0-9_-]{43}$/.test(raw) ? raw : null;
}
