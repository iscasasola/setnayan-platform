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
// ⚠ NOT A SECURITY GATE. A route stages only for a request whose user-agent carries `SetnayanBackgroundSend/1`
// (BACKGROUND_SEND_UA_MARKER). No shipped build announces it (apps/mobile/capacitor.config.ts), so today's apps keep the
// old path. But a user-agent is whatever the client says, so ANYONE can stage. That is why a stage runs the lane's own
// sign checks with the caller's own cookie, and why every way a staged phase is recorded is held to the same rules as
// the phone's own record:
//   · ONE CLAIM per phase (`StagedClaim`): the phone's foreground `record`, the ping and the sweep each take the same
//     lease on the staged row before they record, so two of them never insert one shot twice (`recordOnce`,
//     `landOnePhase`, lib/papic-upload/staged-claim.server.ts);
//   · a guest's PASS is asked again when the shot lands: the stage keeps a sha-256 of the pass's QR token, and a
//     rotated or removed pass records nothing (`landedPassStillCurrent`);
//   · a phase the phone ALREADY recorded is marked recorded, never left blocking the phases behind it (`landOnePhase`).

import { createHash } from 'node:crypto';
import { guestSessionSurvivesTokenCheck } from '@/lib/guest-session-token-rule';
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
/**
 * A holder records only while its lease has at least this long left (`landOnePhase`). A lane's record can take a few
 * seconds; a holder that started late (a slow R2 HEAD, a stalled worker) gives the lease back instead of recording on
 * a lease another recorder may take mid-record — which, for a seat, would charge the shot twice.
 */
export const PENDING_RECORD_MIN_LEASE_LEFT_MS = 20 * 1000;
/** A hard ceiling on each R2 HEAD a landing asks (`piecesLanded`): a HEAD that hangs answers "not there yet". */
export const PENDING_RECORD_HEAD_TIMEOUT_MS = 10 * 1000;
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
  return withoutServerFields(rest);
}

/**
 * Fields only the SERVER writes into a staged payload (the guest's pass digest). A phone can never set one: the stage
 * strips them from what the phone sent before writing its own, and the lane is never handed them.
 */
export const LAND_SERVER_FIELD_PREFIX = '_land_';
/** sha-256 hex of the guest pass's QR token at stage — re-checked against `guests.qr_token` when the shot lands. */
export const LAND_PASS_FIELD = '_land_pass_sha256';

function withoutServerFields(o: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith(LAND_SERVER_FIELD_PREFIX)));
}

/** The body the lane's ONE record function is handed for a landed phase: `record` first, `attach` after. */
export function landedOpBody(
  payload: Record<string, unknown>,
  phase: CapturePhase,
  pieces: readonly StagedPiece[],
): Record<string, unknown> {
  const fields = withoutServerFields(payload);
  return phase === 'record'
    ? { ...fields, op: 'record' }
    : { ...fields, op: 'attach', tiers: pieces.map((p) => p.tier) };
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

// ── a guest's pass, asked again when the shot lands ───────────────────────────

/** sha-256 hex of a guest pass's QR token. The token itself is never written to a staged row. */
export function passTokenDigest(qrToken: string): string {
  return createHash('sha256').update(qrToken, 'utf8').digest('hex');
}

/**
 * Is the pass that staged this shot still the guest's pass? The SAME rule `readGuestSession` applies to a cookie
 * (lib/guest-session-token-rule.ts `guestSessionSurvivesTokenCheck`), asked of the digest kept at stage: a rotated QR
 * token, a removed guest (`dbToken` null) or a stage with no digest records nothing. Unlike a page read, a lookup that
 * did not complete never passes here: it is `unavailable`, and the shot waits for the next try.
 */
export function landedPassStillCurrent(
  stagedDigest: unknown,
  lookup: { dbToken: string | null } | 'failed',
): boolean | 'unavailable' {
  if (lookup === 'failed') return 'unavailable';
  if (typeof stagedDigest !== 'string' || !/^[0-9a-f]{64}$/.test(stagedDigest)) return false;
  return guestSessionSurvivesTokenCheck({
    cookieToken: stagedDigest,
    // An empty column is no pass at all (the digest of '' is not empty, so the rule's own empty check cannot see it).
    dbToken: lookup.dbToken ? passTokenDigest(lookup.dbToken) : null,
    lookupFailed: false,
  });
}

// ── ONE CLAIM per staged phase ────────────────────────────────────────────────

/**
 * Where a staged phase stands when a recorder asks for it (lib/papic-upload/staged-claim.server.ts claimStagedPhase):
 *   not_staged  — no staged row: a plain web shot, recorded exactly as before;
 *   held        — this caller took the lease (`tried_at`, a compare-and-set) and alone may record it now;
 *   recorded    — already recorded: the lane's own duplicate check answers;
 *   busy        — another recorder holds the lease right now;
 *   unavailable — the claim could not be read.
 */
export type StagedClaim =
  | { kind: 'not_staged' }
  | { kind: 'held'; pendingId: number; leasedAt: string }
  | { kind: 'recorded' }
  | { kind: 'busy' }
  | { kind: 'unavailable' };
export type HeldClaim = Extract<StagedClaim, { kind: 'held' }>;

/**
 * 🔒 THE PHONE'S OWN `record` TAKES THE SAME CLAIM as the ping and the sweep. A shot whose background PUT landed and
 * whose app then reopened can be recorded by the queued foreground `record` and by /api/papic/landed at the same
 * moment; without one claim both insert, and a seat shot is charged twice (`papic_record_seat_capture` has no dedupe).
 * Now whoever holds the lease records; the other hears `busy` (the phone retries) or `recorded` (its lane answers
 * `duplicate`). The holder marks the phase recorded, or gives the lease back.
 */
export async function recordOnce<R>(deps: {
  claim: () => Promise<StagedClaim>;
  run: () => Promise<R>;
  recorded: (answer: R) => Promise<boolean>;
  settle: (held: HeldClaim, recorded: boolean) => Promise<boolean>;
  busy: () => R;
  unavailable: () => R;
}): Promise<R> {
  const claim = await deps.claim();
  if (claim.kind === 'busy') return deps.busy();
  if (claim.kind === 'unavailable') return deps.unavailable();
  const answer = await deps.run();
  if (claim.kind === 'held') await deps.settle(claim, await deps.recorded(answer));
  return answer;
}

/** How long a held lease has left at `nowMs` (negative once it has run out). */
export function leaseLeftMs(held: HeldClaim, nowMs: number): number {
  return Date.parse(held.leasedAt) + PENDING_RECORD_LEASE_MS - nowMs;
}

/**
 * ONE staged phase, as the ping or the sweep lands it:
 *   1. the claim (the same lease the phone's own `record` takes);
 *   2. 🔁 is the phase ALREADY on the lane's row? (the phone recorded it in the foreground, or a mark below failed) —
 *      then it is marked recorded. This comes BEFORE the R2 check: a lane's record removes the staging copies, so a
 *      phase the phone recorded has nothing left in staging and would otherwise block every phase behind it;
 *   3. are its pieces in R2? Not yet: the lease is given back and the next try asks again;
 *   4. ⏱ the lease still has PENDING_RECORD_MIN_LEASE_LEFT_MS left — else it is given back, nothing recorded;
 *   5. the lane's ONE record function.
 * A mark that fails answers `wait`; the next try finds the phase on the row at step 2 and marks it then.
 */
export async function landOnePhase(deps: {
  claim: () => Promise<StagedClaim>;
  onRow: () => Promise<boolean | 'unavailable'>;
  piecesLanded: () => Promise<boolean>;
  record: () => Promise<LandOutcome>;
  settle: (held: HeldClaim, recorded: boolean) => Promise<boolean>;
  /** The clock (tests stall it). */
  now?: () => number;
}): Promise<LandOutcome> {
  const now = deps.now ?? Date.now;
  const claim = await deps.claim();
  if (claim.kind === 'recorded') return 'recorded';
  if (claim.kind !== 'held') return 'wait';
  const giveBack = async (): Promise<LandOutcome> => {
    await deps.settle(claim, false);
    return 'wait';
  };
  const on = await deps.onRow();
  if (on === 'unavailable') return giveBack();
  if (on === true) return (await deps.settle(claim, true)) ? 'recorded' : 'wait';
  if (!(await deps.piecesLanded())) return giveBack();
  // ⏱ The checks above can stall (an R2 HEAD, a slow read). Record only on a lease with time left to finish it.
  if (leaseLeftMs(claim, now()) < PENDING_RECORD_MIN_LEASE_LEFT_MS) return giveBack();
  const outcome = await deps.record();
  if (outcome === 'refused') return 'refused';
  if (outcome !== 'recorded') return giveBack();
  return (await deps.settle(claim, true)) ? 'recorded' : 'wait';
}
