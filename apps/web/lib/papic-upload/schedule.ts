// lib/papic-upload/schedule.ts — the replayer's decisions, with no I/O.
//
// Pure so every rule here is a unit test: what to send next, how long to wait
// after a failure, which answers mean "try again", "stop for good" or "wait for
// credits", and what the status chip says. `replayer.ts` is the thin I/O loop
// that runs these against IndexedDB, fetch and the page's events.

import type { PapicMark } from '../papic-photo-mark';
import { formatCount } from '../format-number';
import type { ShotScanRef } from '../supplier-shot-photos';
import {
  PHASE_ORDER,
  phaseOf,
  type CaptureLane,
  type CapturePhase,
  type CaptureTier,
} from './tiers';

/** One tier of one shot, as the queue remembers it (the bytes live beside it). */
export interface QueuedTier {
  contentType: string;
  size: number;
  /** The PUT to R2 finished (2xx). */
  uploaded: boolean;
}

/**
 * One shot in the queue. Written at the shutter, rewritten as it progresses,
 * deleted when every phase it needs has been settled with the server.
 */
export interface QueuedShot {
  /** = the shutter's clientCaptureId. Also the IndexedDB item id. */
  id: string;
  lane: CaptureLane;
  eventId: string;
  media: 'photo' | 'clip';
  capturedAtMs: number;
  queuedAtMs: number;
  durationMs?: number;
  sharePublicly?: boolean;
  /** Guest lane, mode_a events only: run the on-device face pass before record. */
  wantsFaceVectors?: boolean;
  /**
   * 🏷 The small mark burned into this shot's COPIES (thumb · tile · display ·
   * poster) as they are made on the phone — never into the original
   * (lib/papic-photo-mark.ts). Absent = no mark (the supplier camera).
   */
  mark?: PapicMark | null;
  /** The copies made on this phone carry `mark` (false when the phone could not make them). */
  copiesMarked?: boolean;
  faceVectors?: number[][];
  subjectCenter?: { x: number; y: number } | null;
  /** Vendor lane: the controller's consent gate was passed for this shot. */
  consent?: boolean;
  deviceModel?: string;
  /** 📷 The chapter the camera showed at the shutter (owner 2026-11-01) — the server re-asks if it may go in. */
  chapterId?: string | null;
  /** 🏆 Guest lane: the challenge this shot plays — kept with it, so it counts from whichever page sends it. */
  missionId?: string | null;
  /** 📸 Seat lane, a supplier's camera: the shot it was taken for — kept with the photo, so it lands on its own number. */
  scan?: ShotScanRef | null;
  /**
   * 📍 Seat lane only: the location stamped at the shutter, when the RA 10173 control `papic_geo_metadata` is on
   * (the seat page resolves it; `recordSeatCapture` re-gates on write). Absent = no location asked for.
   */
  geo?: { lat?: number | null; lon?: number | null; accuracyM?: number | null; unavailable?: boolean };
  /**
   * 📲 'phone' = added from the phone's gallery, not taken by this camera (guest upload v2, owner 2026-11-13). Every
   * call carries it: the route then charges the UPLOAD price and checks the taken-date is on the event day.
   * `capturedAtMs` is the file's own taken-date.
   */
  source?: 'phone' | null;
  /** Tiers made from the saved original (false until the prepare step ran). */
  prepared: boolean;
  tiers: Partial<Record<CaptureTier, QueuedTier>>;
  /** Phases the server has acknowledged. */
  settled: Partial<Record<CapturePhase, boolean>>;
  /** Server's answer at record: does this event keep full-res? null = not asked yet. */
  wantFull: boolean | null;
  captureId?: string | null;
  attempts: number;
  nextAttemptAtMs: number;
  /**
   * A refusal that waits for someone else rather than for signal:
   *   credits — a top-up;
   *   kept    — the event's window / put-away / an answer waiting can't fix today:
   *             the shot is KEPT on this phone, never deleted (review 2026-10-23);
   *   context — the shot belongs to another event or another person on this
   *             phone: it waits until THAT camera is open again.
   */
  hold?: 'credits' | 'kept' | 'context' | null;
  /** Why a 'kept' shot was not accepted (for the ⓘ). */
  keptReason?: string | null;
  /**
   * The server's tag for WHO took this shot, at WHICH event (an HMAC — no id is
   * readable from it). Every call carries it; a different signed-in person or
   * guest pass on this phone answers `other_owner` and the shot waits. Absent on
   * shots adopted from the old queue — see `adopted`.
   */
  ownerTag?: string | null;
  /**
   * Adopted from the OLD queue, which never wrote down who took a shot. Held on
   * the phone — never sent, never aged out — until the person holding the
   * camera for its event taps "Send as me", which stamps THEIR tag on it
   * (re-review 2026-10-24: never record it under whoever happens to be signed in).
   */
  adopted?: boolean;
  /** The phone refused to store the bytes (a private mode): they live in this page only. */
  memoryOnly?: boolean;
  lastError?: string | null;
}

/** How long a saved shot may wait before the phone gives up on it (= the old queue's TTL). */
export const SHOT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Is this shot deleted from the phone once it has waited `SHOT_TTL_MS`? One KEPT for a refusal (the window, put-away),
 *  or waiting for its own camera, never is: "kept on this phone" means kept. */
export function agesOut(shot: Pick<QueuedShot, 'hold' | 'keptReason' | 'adopted'>): boolean {
  return !(shot.hold === 'kept' || shot.hold === 'context' || shot.keptReason || shot.adopted);
}

export type UploadJob =
  | { kind: 'put'; shotId: string; tier: CaptureTier }
  | { kind: 'settle'; shotId: string; phase: CapturePhase };

export function jobKey(job: UploadJob): string {
  return job.kind === 'put' ? `put:${job.shotId}:${job.tier}` : `settle:${job.shotId}:${job.phase}`;
}

/** Tiers of a shot that belong to one phase (only those the shot actually has). */
export function tiersInPhase(shot: QueuedShot, phase: CapturePhase): CaptureTier[] {
  const hasClipWeb = !!shot.tiers.clip_web;
  const hasThumb = shot.media === 'photo' ? !!shot.tiers.thumb : undefined;
  return (Object.keys(shot.tiers) as CaptureTier[]).filter(
    (t) => phaseOf(t, { hasClipWeb, hasThumb }) === phase,
  );
}

/** Is there anything left to do in this phase? A phase with no tiers is trivially done. */
export function phaseDone(shot: QueuedShot, phase: CapturePhase): boolean {
  if (shot.settled[phase]) return true;
  if (tiersInPhase(shot, phase).length === 0) return true;
  // 'full' is only ever wanted when the server said so at record.
  if (phase === 'full' && shot.wantFull === false) return true;
  return false;
}

/** The phase this shot is working on, or null when it is finished. */
export function currentPhase(shot: QueuedShot): CapturePhase | null {
  for (const p of PHASE_ORDER) if (!phaseDone(shot, p)) return p;
  return null;
}

export function shotFinished(shot: QueuedShot): boolean {
  return currentPhase(shot) === null;
}

/**
 * The next jobs to start, at most `slots` of them.
 *
 * Order (owner relay 2026-10-23, "all tier-1s before any tier-3"): every
 * runnable 'record' job in the queue, oldest shot first; then 'display'; then
 * 'full' — and 'full' only when `fullAllowed` (Wi-Fi, or the connection type is
 * unknown) AND nothing earlier is left to start. A shot in back-off or held for
 * credits does not block the others.
 */
export function nextJobs(
  shots: readonly QueuedShot[],
  opts: {
    nowMs: number;
    slots: number;
    /** May this page send this shot? Others wait (another event / person). */
    canSend?: (shot: QueuedShot) => boolean;
    inFlight: ReadonlySet<string>;
    fullAllowed: boolean;
    /** A shot is still having its small pieces made — its thumbnail is coming,
     *  so no display copy or original may jump ahead of it. */
    preparing?: boolean;
  },
): UploadJob[] {
  const out: UploadJob[] = [];
  if (opts.slots <= 0) return out;
  const ordered = [...shots].sort((a, b) => a.capturedAtMs - b.capturedAtMs);
  const busyShots = new Set<string>();
  for (const k of opts.inFlight) {
    const id = k.split(':')[1];
    if (id) busyShots.add(id);
  }
  let earlierPending = false;
  for (const phase of PHASE_ORDER) {
    if (phase === 'full' && (!opts.fullAllowed || earlierPending)) break;
    if (phase !== 'record' && opts.preparing) break;
    for (const shot of ordered) {
      if (out.length >= opts.slots) return out;
      if (!shot.prepared || shot.hold || shot.nextAttemptAtMs > opts.nowMs) continue;
      if (opts.canSend && !opts.canSend(shot)) continue;
      if (currentPhase(shot) !== phase) continue;
      const tiers = tiersInPhase(shot, phase);
      const missing = tiers.filter((t) => !shot.tiers[t]!.uploaded);
      if (missing.length > 0) {
        for (const tier of missing) {
          const job: UploadJob = { kind: 'put', shotId: shot.id, tier };
          if (opts.inFlight.has(jobKey(job))) continue;
          if (out.length >= opts.slots) return out;
          out.push(job);
          earlierPending = true;
        }
        continue;
      }
      // Everything in the phase is up — settle it, once, when no PUT of this
      // shot is still running.
      if (busyShots.has(shot.id)) continue;
      const job: UploadJob = { kind: 'settle', shotId: shot.id, phase };
      if (opts.inFlight.has(jobKey(job))) continue;
      out.push(job);
      earlierPending = true;
    }
    // Anything of this phase still waiting to START keeps the later phases shut.
    if (ordered.some((s) => s.prepared && !s.hold && (!opts.canSend || opts.canSend(s)) && currentPhase(s) === phase)) {
      earlierPending = true;
    }
  }
  return out;
}

/** Exponential back-off with jitter: ~1 s, 2 s, 4 s … capped at 5 minutes. */
export const BACKOFF_BASE_MS = 1000;
export const BACKOFF_CAP_MS = 5 * 60 * 1000;
/** A shot held for credits is asked again on this beat (and on every trigger). */
export const CREDITS_RECHECK_MS = 2 * 60 * 1000;

export function backoffMs(attempts: number, random: number): number {
  const exp = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempts));
  const jitter = 0.5 + Math.min(1, Math.max(0, random));
  return Math.round(Math.min(BACKOFF_CAP_MS, exp * jitter));
}

// ── Answers ─────────────────────────────────────────────────────────────────

/**
 * What the replayer does with one server answer.
 *   ok       — move on
 *   retry    — signal / server trouble: back off and try again
 *   credits  — the event (or this guest) is out of credits: keep the shot, wait
 *   kept     — refused today (the window, put-away, the day is over …): KEEP the
 *              shot on this phone and ask again later — never delete it
 *   context  — the shot is another event's or another person's: wait for that camera
 *   reupload — the server could not find / accept a tier's object: PUT it again
 *   drop     — this shot can never land and holds nothing to keep (blocked, terms)
 *   no_full  — the event does not keep full-res: forget the original / raw
 */
export type AnswerVerdict =
  | { verdict: 'ok' }
  | { verdict: 'retry'; error: string }
  | { verdict: 'credits'; error: string }
  | { verdict: 'kept'; error: string }
  | { verdict: 'context'; error: string }
  | { verdict: 'reupload'; tiers: CaptureTier[]; error: string }
  | { verdict: 'drop'; error: string }
  | { verdict: 'no_full' };

/**
 * The ONLY refusal that deletes a shot from the phone: the hosts BLOCKED this
 * guest from the event. Everything else is kept (review 2026-10-23, blocker 1:
 * a shot taken inside the window must never be erased because it ARRIVED after
 * it) — including `terms_required` (re-review 2026-10-24): the guest accepts the
 * photo terms and the very same shots send.
 */
export const DROP_REFUSALS: ReadonlySet<string> = new Set(['blocked']);

/** Refused today, kept on the phone, asked again later. */
export const KEPT_REFUSALS: ReadonlySet<string> = new Set([
  // guest lane — 📲 a phone upload: the couple turned adding-by-hand off, or the file was not taken on the event day
  'uploads_closed',
  'not_event_day',
  'terms_required',
  'guest_capture_not_open_yet',
  'guest_capture_closed',
  'event_put_away',
  'not_owned',
  'invalid_guest',
  // vendor lane
  'disabled',
  'consent_required',
  'no_vendor',
  'not_allowed',
  'video_not_allowed',
  // 📸 the plan's event limit (owner 2026-11-23: Free · Verified 10 photos) and a full storage — a move to Plus, or
  // room made, lets the very same shot send later
  'event_photo_limit',
  'supplier_storage_full',
  'event_over',
  'no_event',
  // both — the shot itself was refused (never seen in practice; kept, not lost)
  'bad_type',
  'too_large',
  'too_small',
  'too_long',
  'bad_request',
  'bad_tier',
  // 📷 the chapter the camera showed said no, and it was the camera's only way in (lib/papic-chapter.ts)
  'chapter_not_open',
  'chapter_closed',
  'not_in_chapter',
  'not_a_chapter',
  // seat lane (`recordSeatCapture`) — the camera's window, its paid order, a seat handed to someone else
  'capture_not_started',
  'capture_window_closed',
  'awaiting_payment',
  'revoked',
  'not_your_seat',
  // 📸 a supplier's shot — the shop's own Papic credits ran out (its pack sends it later), or the number is not found
  'shop_credits_out',
  'no_shot',
]);

/** The shot belongs to another event / another person on this phone. */
export const CONTEXT_REFUSALS: ReadonlySet<string> = new Set(['other_owner', 'other_event']);

/** "No credits right now" — a top-up can still land the shot later. */
export const CREDIT_REFUSALS: ReadonlySet<string> = new Set([
  'camera_points_exhausted',
  'quota_exhausted',
  'out_of_points',
]);

export function classifyAnswer(
  httpStatus: number,
  body: { status?: string; error?: string; missing?: unknown } | null,
): AnswerVerdict {
  const code = body?.error ?? body?.status ?? '';
  if (httpStatus >= 200 && httpStatus < 300 && (body?.status === 'ok' || body?.status === undefined)) {
    return { verdict: 'ok' };
  }
  if (code === 'full_not_wanted') return { verdict: 'no_full' };
  if (code === 'object_missing' || code === 'object_rejected') {
    const missing = Array.isArray(body?.missing)
      ? (body!.missing as unknown[]).filter((t): t is CaptureTier => typeof t === 'string')
      : [];
    return { verdict: 'reupload', tiers: missing, error: code };
  }
  if (CREDIT_REFUSALS.has(code)) return { verdict: 'credits', error: code };
  if (CONTEXT_REFUSALS.has(code)) return { verdict: 'context', error: code };
  if (DROP_REFUSALS.has(code)) return { verdict: 'drop', error: code };
  if (KEPT_REFUSALS.has(code)) return { verdict: 'kept', error: code };
  // 408 / 429 / 5xx / an unknown 4xx / a body we could not read — try again.
  return { verdict: 'retry', error: code || `http_${httpStatus}` };
}

// ── The status chip (corpus 0012_papic_offline_note.md §6, house words) ──────

export type ChipState =
  | { kind: 'idle' }
  | { kind: 'saved' }
  | { kind: 'sending'; n: number; of: number }
  | { kind: 'offline'; waiting: number }
  | { kind: 'credits'; waiting: number }
  | { kind: 'kept'; waiting: number; reason: string | null }
  | { kind: 'memory'; waiting: number }
  | { kind: 'refused'; count: number; reason: string }
  /**
   * 🚫 NOT SENDING, AND SAYING SO (live fault 1 Dec 2026 — the owner's camera said "Sending 1 of 1" for good while
   * nothing left the phone). A shot that has waited past `STUCK_AFTER_MS` with nothing in flight, or whose sends keep
   * failing, is no longer "Sending": the chip names the reason and offers Try again.
   */
  | { kind: 'stuck'; waiting: number; reason: string };

/** A saved shot that has waited this long with nothing on its way is not "Sending" any more. */
export const STUCK_AFTER_MS = 20_000;
/**
 * Failures of the LINE, not of the server or the shot. A shot waiting one of these out may go as soon as another shot
 * gets through (`waitingForTheLine`); a server's fault or "too fast" keeps its full pause.
 */
export const LINE_FAILURES: ReadonlySet<string> = new Set(['network', 'timeout', 'put_network', 'put_timeout']);

/**
 * 📶 A shot just landed, so the line is back: the next few shots that wait only because the line had failed them, oldest
 * first. A few at a time and never all at once: each one that lands lets the next few go, and a room of phones that get
 * their line back in the same minute stays inside what each phone may send at once anyway.
 */
export function waitingForTheLine(
  shots: readonly QueuedShot[],
  opts: { nowMs: number; few: number; canSend: (shot: QueuedShot) => boolean },
): QueuedShot[] {
  return shots
    .filter((s) => !s.hold && s.nextAttemptAtMs > opts.nowMs && LINE_FAILURES.has(s.lastError ?? '') && opts.canSend(s))
    .sort((a, b) => a.capturedAtMs - b.capturedAtMs)
    .slice(0, opts.few);
}

/** Failed sends in a row (signal fine, the answer a fault) before the chip names the reason. */
export const STUCK_AFTER_ATTEMPTS = 2;

/**
 * What the chip says. A failure must never read like success or like nothing
 * (repo rule: the measurement must reach the render) — so "All saved" appears
 * ONLY when the queue is genuinely empty after this visit sent something, and a
 * shot that lives only in this page's memory says so first.
 */
export function chipState(input: {
  shots: readonly QueuedShot[];
  online: boolean;
  /** Shots that finished during this visit (the M in "N of M"). */
  doneThisVisit: number;
  /** Shots dropped this visit for a permanent refusal, newest reason. */
  refused: { count: number; reason: string } | null;
  /** May THIS page send this shot? (its event + person have a camera open here) */
  canSend?: (shot: QueuedShot) => boolean;
  /** Now — for "has this waited too long with nothing happening?". Absent: never judged stuck. */
  nowMs?: number;
  /** False when another tab on this phone holds the send (Web Locks). */
  sender?: boolean;
  /** Is a piece of this shot on its way right now? */
  inFlight?: (shot: QueuedShot) => boolean;
  /** When a shot (any of them) last landed at the event. Absent or 0: none did. */
  landedAtMs?: number;
  /** When the line came back with these shots waiting (`stuckReason` gives them their wait once). */
  lineBackAtMs?: number;
}): ChipState {
  const { online, refused } = input;
  /* 📸 SAVED MEANS ON SETNAYAN (walk M4, 9 Dec 2026): a shot whose record and display copies have landed is in the
     event's photos — the chip said "Sending 1 of 1" for seconds after that (and, on mobile data, until Wi-Fi: the
     full-size original waits for Wi-Fi by design). Such a shot counts as done here; only its original is still on
     its way, quietly, and nothing about it is dropped — it stays in the queue until `finish`. */
  const shots = input.shots.filter((s) => !shotLandedForTheChip(s));
  const doneThisVisit = input.doneThisVisit + (input.shots.length - shots.length);
  const canSend = input.canSend ?? (() => true);
  const waiting = shots.length;
  if (refused && refused.count > 0 && waiting === 0) {
    return { kind: 'refused', count: refused.count, reason: refused.reason };
  }
  if (waiting === 0) return doneThisVisit > 0 ? { kind: 'saved' } : { kind: 'idle' };
  if (shots.some((s) => s.memoryOnly)) return { kind: 'memory', waiting };
  const active = shots.filter((s) => !s.hold && canSend(s));
  if (active.length === 0) {
    if (shots.some((s) => s.adopted && !s.ownerTag)) return { kind: 'kept', waiting, reason: 'confirm_owner' };
    if (shots.every((s) => s.hold === 'credits')) return { kind: 'credits', waiting };
    const kept = shots.find((s) => s.hold === 'kept');
    return { kind: 'kept', waiting, reason: kept?.keptReason ?? null };
  }
  if (!online) return { kind: 'offline', waiting };
  const stuck = stuckReason(active, input);
  if (stuck) return { kind: 'stuck', waiting, reason: stuck };
  const of = doneThisVisit + waiting;
  return { kind: 'sending', n: Math.min(of, doneThisVisit + 1), of };
}

/** The photo is on Setnayan: its record and display phases are done (only a full-size original may be left). */
export function shotLandedForTheChip(shot: QueuedShot): boolean {
  return phaseDone(shot, 'record') && phaseDone(shot, 'display');
}

/**
 * Why the shots that may send are not sending — or null while something is genuinely on its way. Never a guess at
 * "working": the measurement (nothing in flight, the last answer a fault) is what the chip shows.
 */
export function stuckReason(
  active: readonly QueuedShot[],
  input: { nowMs?: number; sender?: boolean; inFlight?: (shot: QueuedShot) => boolean; landedAtMs?: number; lineBackAtMs?: number },
): string | null {
  if (active.length === 0) return null;
  // 📶 On a poor line some shots fail while others land: that IS sending, and one struggling shot does not speak for all
  // of them. Only what LANDED counts, and only for as long as a waiting shot is given.
  if (input.nowMs !== undefined && input.landedAtMs && input.nowMs - input.landedAtMs <= STUCK_AFTER_MS) return null;
  // 📶 The line came back just now: what failed while it was down says nothing about this one. The same wait, once; a
  // server's own refusal is still named at once.
  const lineIsNew = input.nowMs !== undefined && !!input.lineBackAtMs && input.nowMs - input.lineBackAtMs <= STUCK_AFTER_MS;
  // Sends that keep failing name their own reason, at once — no clock needed.
  const failing = active.find(
    (s) => s.attempts >= STUCK_AFTER_ATTEMPTS && !!s.lastError && !(lineIsNew && LINE_FAILURES.has(s.lastError)),
  );
  if (failing) return failing.lastError!;
  if (input.nowMs === undefined || lineIsNew) return null;
  const nowMs = input.nowMs;
  const inFlight = input.inFlight ?? (() => false);
  const waitedTooLong = (s: QueuedShot) => nowMs - s.queuedAtMs > STUCK_AFTER_MS;
  // Another tab holds the send and this phone's shots are not moving: say so.
  if (input.sender === false && active.some(waitedTooLong)) return 'other_tab';
  // Nothing on its way, nothing waiting out a back-off, and it has sat here too long.
  const silent = active.find((s) => waitedTooLong(s) && !inFlight(s) && s.nextAttemptAtMs <= nowMs);
  if (silent) return silent.prepared ? 'not_started' : 'preparing';
  return null;
}

/**
 * The plain words for why a shot is not sending (the chip's ⓘ). Every code a sender can leave — the routes' own
 * refusals that mean "try again", this phone's watchdogs, a missing sign-in — reads as a reason a person can act on.
 */
export function stuckWords(reason: string): string {
  switch (reason) {
    case 'unauthenticated':
      return 'You’re signed out on this phone. Sign in again, then tap Try again.';
    case 'other_tab':
      return 'Another Setnayan tab on this phone was holding the send. Tap Try again to send from this one.';
    case 'preparing':
      return 'This phone is still getting the shot ready and it’s taking too long. Tap Try again.';
    case 'not_started':
      return 'The send didn’t start. Tap Try again.';
    case 'timeout':
    case 'put_timeout':
      return 'The connection stalled while sending. Tap Try again, or move to a stronger signal.';
    case 'too_fast':
      return 'Too many shots at once. Wait a moment, then tap Try again.';
    case 'no_url':
    case 'sign_failed':
    case 'uploads_unavailable':
      return 'Setnayan couldn’t open the upload just now. Your shot is kept on this phone. Tap Try again.';
    default:
      if (reason.startsWith('put_')) {
        return 'The photo store refused the upload. Your shot is kept on this phone. Tap Try again.';
      }
      return 'Setnayan couldn’t take the shot just now. It’s kept on this phone. Tap Try again.';
  }
}

/**
 * A shot whose photo reached the event (record and web copy landed) but whose full-quality original could not be
 * sent within SHOT_TTL_MS. Not a lost photo: the chip says only the original was not sent (owner ruling 9 Dec 2026).
 */
export const ORIGINAL_EXPIRED = 'original_expired';

/** When shots end for different reasons, the chip names the one that matters most: a lost photo beats a lost original. */
export function worseRefusal(had: string | null, next: string): string {
  return had && had !== ORIGINAL_EXPIRED ? had : next;
}

export function chipLabel(state: ChipState): string | null {
  switch (state.kind) {
    case 'idle':
      return null;
    case 'saved':
      return 'All saved';
    case 'sending':
      return `Sending ${formatCount(state.n)} of ${formatCount(state.of)}`;
    case 'offline':
      return `Offline · ${formatCount(state.waiting)} waiting`;
    case 'credits':
      return `Credits ran out · ${formatCount(state.waiting)} not sent`;
    case 'kept':
      return `Not sent · ${formatCount(state.waiting)} kept on this phone`;
    case 'memory':
      return 'Keep this page open · not saved on the phone';
    case 'refused':
      // The photos are saved; only their originals were not sent. Never imply the photo is gone.
      if (state.reason === ORIGINAL_EXPIRED) return `Full quality not sent · ${formatCount(state.count)}`;
      // A failure says so in words ("couldn't"), never in a shape that reads as done.
      return `Couldn’t save ${formatCount(state.count)}`;
    case 'stuck':
      return `Not sent · ${formatCount(state.waiting)} on this phone`;
  }
}
