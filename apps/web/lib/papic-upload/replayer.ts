// lib/papic-upload/replayer.ts — THE ONE page-side sender for saved Papic shots.
//
// Owner 2026-10-23: *"each phone can shoot continuously while uploading online
// works on the background"* — priorities reliability, speed, ease of use. The
// shutter saves a shot to this phone (IndexedDB) and is free at once; this loop
// sends it, piece by piece, whenever there is signal:
//
//   • ONE replayer per phone. No service-worker replayer and no Background Sync
//     (iOS has neither; two senders over one queue race). Between tabs, the Web
//     Locks API elects one sender; the others only save and announce.
//   • Two pieces in flight at once, in the order lib/papic-upload/schedule.ts
//     decides (every thumbnail before any display copy before any original).
//   • Woken by: a new shot, `online`, the page becoming visible, page open, and
//     its own back-off timer.
//   • Retries with exponential back-off + jitter on signal / server trouble.
//     DROPS a shot only when the hosts blocked the guest. Everything else is
//     KEPT on the phone, visibly, and asked again: credits (a top-up), the
//     capture window / put-away / event over / photo terms (review 2026-10-23
//     blocker 1 · 2026-10-24) — a kept shot never ages out.
//   • Sends only a shot whose event AND person have a camera open on this page
//     (`register` / `canSend`, review 2026-10-23 blocker 2); a shot adopted from
//     the old queue waits for "Send as me" (`confirmAdopted`).
//   • Idempotent end to end by the shutter's clientCaptureId: a replayed PUT
//     overwrites one staging object, a replayed record answers `duplicate`.
//   • Screen Wake Lock while anything waits (Safari 16.4+), released when empty.
//
// Everything with I/O is injected (`UploaderDeps`) so the unit test drives the
// whole loop — offline, reconnect, duplicates — without a browser.

import type { PapicMark } from '../papic-photo-mark';
import {
  SHOT_TTL_MS,
  agesOut,
  backoffMs,
  chipState,
  classifyAnswer,
  CREDITS_RECHECK_MS,
  currentPhase,
  jobKey,
  nextJobs,
  waitingForTheLine,
  ORIGINAL_EXPIRED,
  shotFinished,
  tiersInPhase,
  worseRefusal,
  type ChipState,
  type QueuedShot,
  type UploadJob,
} from './schedule';
import type { CaptureLane, CapturePhase, CaptureTier } from './tiers';
import type { LocalPiece } from './store';
import type { LaneAnswer } from './lanes';
import { isPhasePending, isPhaseRefused, putTimeoutMs, type PapicTransport, type PhaseResult, type PhaseSender } from './transport';

export { SHOT_TTL_MS };
export const PARALLEL_PUTS = 2;
/**
 * The small pieces are made only after the camera has been quiet this long, so
 * the decode + resize never competes with a burst of shutter presses (it all
 * runs on the page's one thread).
 */
export const PREPARE_QUIET_MS = 800;
/** …but never deferred longer than this, so a guest who never stops shooting still uploads. */
export const PREPARE_MAX_DEFER_MS = 3000;
/**
 * ⏳ ONE SLOW SHOT HOLDS NOBODY UP (live fault 6 Dec 2026, the owner's seat camera: "Not sent · 4 on this phone", the
 * shots crawling). While a photo is being prepared its thumbnail is a moment away, so no display copy or original jumps
 * ahead of it — but only while that prepare is quick. A prepare running longer than this (a face pass waiting for the
 * camera to go quiet, a slow decode) no longer holds back the shots that are already prepared.
 */
export const PREPARE_HOLD_MS = 3000;

/*
 * ⏱ EVERY WAIT ON THE WAY UP HAS AN END (live fault 1 Dec 2026). The owner's seat camera on a mode_a event said
 * "Sending 1 of 1" and never moved: nothing reached the server. Three waits between the shutter and the record had
 * no end — the on-device face pass (a ~12 MB model download, then the read, on the phone), the PUT to R2
 * (`putTimeoutMs` was written and never passed), and the small JSON call to the lane. Any one of them hanging left
 * the shot "in progress" for ever, and "in progress" drew "Sending". Each now has a budget; past it the step is
 * given up the way its own failure always was (a face pass that does not finish = no face tag; a PUT or a call =
 * a network failure, tried again), and the chip's own watchdog (`stuckReason`) says so if it still does not move.
 */
/** The face pass is a nicety (a tag): it may never hold a shot back longer than this. */
export const FACE_PASS_BUDGET_MS = 12_000;
/** Making a photo's small copies or a clip's poster. The server makes them when the phone cannot. */
export const PIECES_BUDGET_MS = 20_000;
/** A clip's web copy (ffmpeg on the phone): the clip then sends its raw. */
export const CLIP_WEB_BUDGET_MS = 180_000;
/** One sign / record / attach call. Its answer is idempotent, so giving up and asking again is safe. */
export const LANE_CALL_BUDGET_MS = 30_000;
/**
 * 📤 A phase handed to the iPhone app's background sender (app 1.1): on top of its bytes' own PUT budget, the time to
 * copy them across the bridge into the app's files. Past it the page stops waiting (iOS keeps sending); the next try
 * asks iOS for that phase's answer before anything is staged again.
 */
export const PHASE_HANDOFF_EXTRA_MS = 30_000;
/**
 * 📶 THE ORIGINAL NEVER HOLDS A SLOT (review 1 of PR 3). Once its bytes are in the app's files, iOS owns the `full`
 * phase: the page waits only this long for iOS to say how it is going, then frees the slot, so a new shot's web copy
 * never queues behind an original. The original sends on any connection, mobile data too (owner, 9 Dec 2026).
 */
export const FULL_PHASE_HOLD_MS = 2_000;
/** iOS still sending a phase it was handed: ask it again in this long. Not a failure, not an attempt. */
export const HANDED_RECHECK_MS = 60_000;

/** A shot phase the replayer hands to the native sender as ONE job (its PUTs + the landed ping). */
type PhaseHandoff = { kind: 'phase'; shotId: string; phase: CapturePhase };
/**
 * A `stage` answered with these did not refuse the SHOT: the lane does not know `stage` (a server without app 1.1's
 * server half answers an unknown op `bad_request`) or could not read it. The phase goes the web's way instead —
 * where the same words from `sign` keep the shot by today's rules — never kept on the strength of a stage alone.
 */
const STAGE_NOT_UNDERSTOOD: ReadonlySet<string> = new Set(['bad_request', 'bad_tier']);

/** Wait for `p`, but no longer than `ms` — then settle with `fallback` (the late answer is dropped). */
export function withinMs<T>(
  p: Promise<T>,
  ms: number,
  fallback: T,
  timers: { setTimer: (fn: () => void, ms: number) => unknown; clearTimer: (t: unknown) => void },
): Promise<T> {
  return new Promise<T>((resolve) => {
    let done = false;
    const t = timers.setTimer(() => {
      if (done) return;
      done = true;
      resolve(fallback);
    }, ms);
    p.then(
      (v) => {
        if (done) return;
        done = true;
        timers.clearTimer(t);
        resolve(v);
      },
      () => {
        if (done) return;
        done = true;
        timers.clearTimer(t);
        resolve(fallback);
      },
    );
  });
}

export interface UploaderStore {
  saveShot(shot: QueuedShot): Promise<void>;
  saveBlob(shot: Pick<QueuedShot, 'id' | 'eventId'>, piece: LocalPiece, blob: Blob): Promise<void>;
  loadBlob(shotId: string, piece: LocalPiece): Promise<Blob | null>;
  deleteBlob(shotId: string, piece: LocalPiece): Promise<void>;
  deleteShot(shot: Pick<QueuedShot, 'id'>, pieces: readonly LocalPiece[]): Promise<void>;
  loadShots(): Promise<QueuedShot[]>;
}

export interface UploaderPrepare {
  /** The copies of a photo — with `mark` burned into each, never into `original`. */
  photoPieces(original: Blob, mark?: PapicMark | null): Promise<{ thumb: Blob; tile: Blob; display: Blob } | null>;
  poster(source: Blob, mark?: PapicMark | null): Promise<Blob | null>;
  clipWeb(clip: Blob): Promise<Blob | null>;
  faceVectors(clean: Blob): Promise<{ vectors: number[][]; subjectCenter: { x: number; y: number } | null }>;
}

export interface UploaderDeps {
  store: UploaderStore;
  transport: () => PapicTransport;
  call: (lane: CaptureLane, body: Record<string, unknown>) => Promise<LaneAnswer>;
  bodies: {
    sign: (shot: QueuedShot, tier: CaptureTier) => Record<string, unknown>;
    record: (shot: QueuedShot) => Record<string, unknown>;
    attach: (shot: QueuedShot, tiers: readonly CaptureTier[]) => Record<string, unknown>;
  };
  prepare: UploaderPrepare;
  now: () => number;
  random: () => number;
  /** Wi-Fi (or unknown) — when an original may go. */
  fullAllowed: () => boolean;
  online: () => boolean;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (t: unknown) => void;
  /**
   * 📝 How a shot ended, left where every tab of this phone can read it (localStorage in the browser). A tab that
   * did not send a shot sees it leave the queue — and only this note says whether it landed or was refused.
   */
  outcomes?: {
    note: (shotId: string, outcome: ShotOutcome) => void;
    read: (shotId: string) => ShotOutcome | null;
    /** A PHOTO left this phone without reaching the event: the page says so once (lib/papic-upload/lost.ts). */
    lost?: (shot: QueuedShot, code: string) => void;
  };
  /** "Try again" on a page that is not the elected sender: take the send over from the tab holding it. */
  takeOver?: () => void;
}

/** How a shot left the queue. */
export type ShotOutcome = { kind: 'done' } | { kind: 'refused'; code: string };

export type UploaderEvent =
  | { type: 'recorded'; shot: QueuedShot; body: Record<string, unknown> }
  | { type: 'refused'; shot: QueuedShot; code: string; body: Record<string, unknown> | null }
  | { type: 'credits'; shot: QueuedShot; code: string; body: Record<string, unknown> | null }
  /** Refused today, KEPT on the phone (the window, put-away …) — never deleted. */
  | { type: 'kept'; shot: QueuedShot; code: string; body: Record<string, unknown> | null }
  /** A phase the server acknowledged ('display' = the display copy is on the row). */
  | { type: 'settled'; shot: QueuedShot; phase: CapturePhase }
  | { type: 'done'; shot: QueuedShot };

/** A camera open on this page: the shots it may send (its event + its person). */
export interface UploadContext {
  lane: CaptureLane;
  eventId: string;
  /** The server-stamped owner tag of the person holding this camera. */
  ownerTag: string | null;
  /**
   * 📤 false = no camera on this page, only the sender (the Event Hub — live fault 6 Dec 2026: sending stopped when the
   * guest tapped ✕). Such a page sends and makes the small copies, but never loads the face reader: a shot whose face
   * pass has not run yet sends without its face tags (a tag is a nicety — see FACE_PASS_BUDGET_MS). Absent = a camera.
   */
  camera?: boolean;
}

export interface UploaderSnapshot {
  shots: QueuedShot[];
  chip: ChipState;
  online: boolean;
  /** A camera is open on this page (it draws its own chip) — not only the Event Hub's sender. */
  camera: boolean;
}

/** What the shutter hands over. Bytes are written before the shutter is freed. */
export interface NewShot {
  id: string;
  lane: CaptureLane;
  eventId: string;
  media: 'photo' | 'clip';
  capturedAtMs: number;
  durationMs?: number;
  sharePublicly?: boolean;
  consent?: boolean;
  deviceModel?: string;
  /** Photo: the saved JPEG. Clip: the recording. */
  primary: Blob;
  /** Clip: the poster frame (full size; shrunk in the background). */
  poster?: Blob | null;
  /** Guest mode_a only: the clean frame for the on-device face pass. */
  faceSource?: Blob | null;
  /** The camera's owner tag (see QueuedShot.ownerTag). */
  ownerTag?: string | null;
  /** 🏷 The mark for this shot's copies (see QueuedShot.mark). */
  mark?: PapicMark | null;
  /** From the old queue: held until confirmed (see QueuedShot.adopted). */
  adopted?: boolean;
  /** 📷 The chapter the camera showed at the shutter (see QueuedShot.chapterId). */
  chapterId?: string | null;
  /** 🏆 The challenge this shot plays (see QueuedShot.missionId). */
  missionId?: string | null;
  /** 📸 The supplier's shot this photo is for (see QueuedShot.scan). */
  scan?: QueuedShot['scan'];
  /** 📲 Added from the phone's gallery (see QueuedShot.source). */
  source?: 'phone' | null;
  /** 📍 Seat lane: the location at the shutter (see QueuedShot.geo). */
  geo?: QueuedShot['geo'];
}

/** A 'kept' shot is asked again on this beat (and on every wake). */
export const KEPT_RECHECK_MS = 30 * 60 * 1000;

const ALL_PIECES: readonly LocalPiece[] = [
  'thumb', 'tile', 'display', 'original', 'poster', 'clip_web', 'clip_raw', 'face', 'source',
];

export class PapicUploader {
  private shots = new Map<string, QueuedShot>();
  private inFlight = new Set<string>();
  private doneThisVisit = 0;
  /** When a phase of any shot last landed (see `stuckReason`). */
  private landedAtMs = 0;
  /** When the line came back with shots waiting. Set once until something lands: a line that never sends stays red. */
  private lineBackAtMs = 0;
  private lineWasDown = true;
  private refused: { count: number; reason: string } | null = null;
  private listeners = new Set<(s: UploaderSnapshot) => void>();
  private eventListeners = new Set<(e: UploaderEvent) => void>();
  private preparing = false;
  /** 📤 Lanes whose `stage` was not understood this visit: they send the web's way (see STAGE_NOT_UNDERSTOOD). */
  private noStageLanes = new Set<CaptureLane>();
  /** 📤 Shots the phone refused to take a hand-off for this visit: they send the web's way (review 2 of PR 3). */
  private noNativeShots = new Set<string>();
  /** The phone is out of space: no hand-off at all this visit — every shot sends the web's way. */
  private nativeOff = false;
  private pumping = false;
  private pumpAgain = false;
  private timer: unknown = null;
  private netFailedAt = 0;
  private lastShotAtMs = 0;
  private prepareTimer: unknown = null;
  /** When the prepare now running began (null = none running) — see PREPARE_HOLD_MS. */
  private preparingSince: number | null = null;
  /** Shutter presses still being developed on this page (see `shutterBusy`). */
  private shutterBusyCount = 0;
  private contexts: UploadContext[] = [];
  private loaded: Promise<void> | null = null;
  /** False in a tab that is not the elected sender — it saves, never sends. */
  sender = true;

  /**
   * Bytes this visit could not write to the phone (no IndexedDB at all — some
   * private modes). The shot still sends while the page is open; it is just
   * not durable across a reload, which is no worse than the camera before.
   */
  private memBlobs = new Map<string, Blob>();

  constructor(private deps: UploaderDeps) {}

  private async putBlob(shot: Pick<QueuedShot, 'id' | 'eventId'>, piece: LocalPiece, blob: Blob): Promise<void> {
    try {
      await this.deps.store.saveBlob(shot, piece, blob);
    } catch {
      this.memBlobs.set(`${shot.id}:${piece}`, blob);
    }
  }

  private async getBlob(shotId: string, piece: LocalPiece): Promise<Blob | null> {
    const mem = this.memBlobs.get(`${shotId}:${piece}`);
    if (mem) return mem;
    return this.deps.store.loadBlob(shotId, piece).catch(() => null);
  }

  private async dropBlob(shotId: string, piece: LocalPiece): Promise<void> {
    this.memBlobs.delete(`${shotId}:${piece}`);
    await this.deps.store.deleteBlob(shotId, piece).catch(() => {});
  }

  /** Load what an earlier visit left behind. Idempotent. */
  load(): Promise<void> {
    if (!this.loaded) {
      this.loaded = (async () => {
        try {
          for (const s of await this.deps.store.loadShots()) {
            if (!this.shots.has(s.id)) this.shots.set(s.id, { ...s, hold: null, nextAttemptAtMs: 0 });
          }
        } catch {
          // IndexedDB unavailable (private mode): the live session still works.
        }
        await this.applyFinishedPhases();
        this.notify();
      })();
    }
    return this.loaded;
  }

  /**
   * Re-read the queue (another tab saved or sent a shot). The SENDER only adds
   * shots it does not know; a tab that is NOT the sender takes the stored state
   * as the truth, so its chip follows what the sender is doing instead of saying
   * "Sending" about shots that already landed (review 2026-10-23, minor 9).
   */
  async reload(): Promise<void> {
    try {
      const stored = await this.deps.store.loadShots();
      this.settleGone(new Set(stored.map((s) => s.id)));
      if (this.sender) {
        for (const s of stored) if (!this.shots.has(s.id)) this.shots.set(s.id, s);
      } else {
        const keep = [...this.shots.values()].filter((s) => s.memoryOnly);
        this.shots = new Map(stored.map((s) => [s.id, s]));
        for (const s of keep) this.shots.set(s.id, s);
      }
    } catch {
      /* keep what we have */
    }
    this.notify();
    this.kick();
  }

  /**
   * 📤 SHOTS ANOTHER TAB FINISHED (walkthrough 4, 1 Dec 2026). The owner's phone: three shots, every tier on the
   * server, Memories said "3 photos" — and the camera's chip said "Sending 1 of 3" until the page was closed. The page
   * was not the elected sender; the tab that was sent them, and this page's copies stayed in its memory (a sender's
   * reload only ADDS, and a non-sender heard of the change only through a broadcast that may never arrive). A stored
   * shot that is gone from the phone's queue has ended: it leaves this page's list too, counted by the note the
   * sender left — saved, or refused (never guessed: an unnoted end is neither). Shots only in memory, or in flight
   * here, are this page's own and are never touched.
   */
  private settleGone(storedIds: ReadonlySet<string>): void {
    for (const s of [...this.shots.values()]) {
      if (s.memoryOnly || storedIds.has(s.id)) continue;
      if ([...this.inFlight].some((k) => k.includes(`:${s.id}:`))) continue;
      this.shots.delete(s.id);
      const outcome = this.deps.outcomes?.read(s.id) ?? null;
      if (outcome?.kind === 'done') this.doneThisVisit += 1;
      else if (outcome?.kind === 'refused') {
        this.refused = { count: (this.refused?.count ?? 0) + 1, reason: worseRefusal(this.refused?.reason ?? null, outcome.code) };
      }
    }
  }

  /**
   * A camera opened on this page. Only the shots of an open camera's event and
   * person are sent; the rest wait on the phone (review 2026-10-23, blocker 2).
   */
  register(ctx: UploadContext): () => void {
    this.contexts.push(ctx);
    for (const s of this.shots.values()) if (s.hold === 'context' && this.canSend(s)) s.hold = null;
    this.notify();
    this.kick();
    return () => {
      this.contexts = this.contexts.filter((c) => c !== ctx);
      this.notify();
    };
  }

  /** Is a camera for this shot's event and person open here? */
  canSend(shot: QueuedShot): boolean {
    // Nobody wrote down who took an adopted shot: it waits for "Send as me".
    if (shot.adopted && !shot.ownerTag) return false;
    return this.contexts.some(
      (c) =>
        c.lane === shot.lane &&
        c.eventId === shot.eventId &&
        // A camera page with no seal (no tag at all) is bound by the server's
        // own session checks; otherwise the tags must match.
        (!shot.ownerTag || !c.ownerTag || c.ownerTag === shot.ownerTag),
    );
  }

  subscribe(fn: (s: UploaderSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.snapshot());
    return () => this.listeners.delete(fn);
  }

  on(fn: (e: UploaderEvent) => void): () => void {
    this.eventListeners.add(fn);
    return () => this.eventListeners.delete(fn);
  }

  snapshot(): UploaderSnapshot {
    const shots = [...this.shots.values()];
    const online = this.isOnline();
    return {
      shots,
      online,
      camera: this.cameraOpen(),
      chip: chipState({
        shots,
        online,
        doneThisVisit: this.doneThisVisit,
        refused: this.refused,
        canSend: (s) => this.canSend(s),
        nowMs: this.deps.now(),
        sender: this.sender,
        landedAtMs: this.landedAtMs,
        lineBackAtMs: this.lineBackAtMs,
        inFlight: (s) => [...this.inFlight].some((k) => k.includes(`:${s.id}:`) || k.endsWith(`:${s.id}`)),
      }),
    };
  }

  pending(): number {
    return this.shots.size;
  }

  /** For the lab and the diagnostic page: what the loop is doing right now. */
  debugState(): { sender: boolean; inFlight: string[]; pumping: boolean; preparing: boolean; netFailedAt: number; camera: boolean } {
    return {
      sender: this.sender,
      inFlight: [...this.inFlight],
      pumping: this.pumping,
      preparing: this.preparing,
      netFailedAt: this.netFailedAt,
      camera: this.cameraOpen(),
    };
  }

  private isOnline(): boolean {
    if (!this.deps.online()) return false;
    // A network failure reads as offline until something lands again (or the
    // browser says the link came back) — the browser's own flag says "online"
    // on a venue Wi-Fi that reaches nothing.
    return this.netFailedAt === 0;
  }

  private noteTheLine(): void {
    const online = this.isOnline();
    if (this.shots.size === 0) this.lineBackAtMs = 0;
    else if (online && this.lineWasDown && this.lineBackAtMs <= this.landedAtMs) this.lineBackAtMs = this.deps.now();
    this.lineWasDown = !online;
  }

  private notify(): void {
    this.noteTheLine();
    // 📤 Level 1 (app 1.1): while shots wait, iOS is asked to keep the app awake a little when it is left.
    this.deps.transport().phases?.busy(this.shots.size > 0);
    const snap = this.snapshot();
    for (const fn of this.listeners) fn(snap);
  }

  private emit(e: UploaderEvent): void {
    for (const fn of this.eventListeners) fn(e);
  }

  /**
   * THE SHUTTER'S HAND-OFF. Writes the bytes to this phone, then returns —
   * no network. Where the phone refuses to store them (a private mode with no
   * IndexedDB), the bytes stay in this page's memory and still send while it is
   * open: the camera never refuses a shot over storage.
   */
  async addShot(input: NewShot): Promise<void> {
    await this.load();
    const nowMs = this.deps.now();
    const shot: QueuedShot = {
      id: input.id,
      lane: input.lane,
      eventId: input.eventId,
      media: input.media,
      capturedAtMs: input.capturedAtMs,
      queuedAtMs: nowMs,
      durationMs: input.durationMs,
      sharePublicly: input.sharePublicly,
      consent: input.consent,
      deviceModel: input.deviceModel,
      wantsFaceVectors: !!input.faceSource,
      prepared: false,
      tiers: {},
      settled: {},
      wantFull: null,
      attempts: 0,
      nextAttemptAtMs: 0,
      hold: null,
      lastError: null,
      ownerTag: input.ownerTag ?? null,
      adopted: input.adopted === true && !input.ownerTag,
      mark: input.mark ?? null,
      chapterId: input.chapterId ?? null,
      ...(input.lane === 'guest' && input.missionId ? { missionId: input.missionId } : {}),
      source: input.source === 'phone' ? 'phone' : null,
      ...(input.lane === 'seat' && input.geo ? { geo: input.geo } : {}),
      ...(input.lane === 'seat' && input.scan ? { scan: input.scan } : {}),
    };
    const type = input.primary.type || (input.media === 'clip' ? 'video/mp4' : 'image/jpeg');
    const kept = this.memBlobs.size;
    if (input.media === 'photo') {
      await this.putBlob(shot, 'original', input.primary);
      shot.tiers.original = { contentType: type, size: input.primary.size, uploaded: false };
    } else {
      await this.putBlob(shot, 'clip_raw', input.primary);
      shot.tiers.clip_raw = { contentType: type, size: input.primary.size, uploaded: false };
      if (input.poster) await this.putBlob(shot, 'source', input.poster);
    }
    if (input.faceSource) await this.putBlob(shot, 'face', input.faceSource);
    // The phone refused the bytes: they live in this page only — and the chip
    // says so ("Keep this page open · not saved on the phone"), never "safe".
    if (this.memBlobs.size > kept) shot.memoryOnly = true;
    try {
      await this.deps.store.saveShot(shot);
    } catch {
      shot.memoryOnly = true;
    }
    this.shots.set(shot.id, shot);
    this.lastShotAtMs = nowMs;
    // A new shot is a reason to re-ask anything held for credits.
    for (const s of this.shots.values()) if (s.hold === 'credits') s.hold = null;
    this.notify();
    this.kick();
  }

  /**
   * "Send as me": the person holding a camera open on this page claims the
   * old-queue shots of THAT camera's event — their tag goes on, and they send.
   * Shots of an event with no camera open here stay held. Returns how many.
   */
  async confirmAdopted(): Promise<number> {
    let n = 0;
    for (const s of this.shots.values()) {
      if (!s.adopted || s.ownerTag) continue;
      const ctx = this.contexts.find((c) => c.lane === s.lane && c.eventId === s.eventId);
      if (!ctx) continue;
      s.ownerTag = ctx.ownerTag;
      s.adopted = false;
      // Its week starts now — the time it waited for the person is not "no signal".
      s.queuedAtMs = this.deps.now();
      n += 1;
      await this.deps.store.saveShot(s).catch(() => {});
    }
    if (n > 0) this.wake();
    return n;
  }

  /**
   * 📲 "Save to Photos" in My shots (owner 14 Dec 2026): the shot as it was taken, while this phone still holds it — a
   * photo's `original`, a clip's `clip_raw`. Null once it was sent and dropped (the phone keeps only what it has not
   * sent), and the sheet then fetches the served copy. Read only; never changes the queue. Never throws.
   */
  async localOriginal(shotId: string): Promise<Blob | null> {
    try {
      return (await this.getBlob(shotId, 'original')) ?? (await this.getBlob(shotId, 'clip_raw'));
    } catch {
      return null;
    }
  }

  /**
   * 🗑 The person removes shots the event would not take. Only shots with a refusal written on them, and only on a page
   * that speaks for whoever took them (`canSend`): never one that may still go, never someone else's. Returns how many.
   */
  async removeKept(ids: readonly string[]): Promise<number> {
    let n = 0;
    for (const id of ids) {
      const s = this.shots.get(id);
      if (!s || !s.keptReason || !this.canSend(s)) continue;
      this.shots.delete(id);
      for (const p of ALL_PIECES) this.memBlobs.delete(`${id}:${p}`);
      await this.deps.store.deleteShot(s, ALL_PIECES).catch(() => {});
      n += 1;
    }
    this.notify();
    return n;
  }

  /** Wake the loop (a trigger: shot, online, visible, open). Clears back-off. */
  wake(): void {
    const nowMs = this.deps.now();
    for (const s of this.shots.values()) {
      if (s.hold === 'credits' || s.hold === 'kept') s.hold = null;
      if (s.hold === 'context' && this.canSend(s)) s.hold = null;
      if (s.nextAttemptAtMs > nowMs) s.nextAttemptAtMs = nowMs;
    }
    this.netFailedAt = 0;
    this.notify();
    this.kick();
  }

  /**
   * "Try again" on the chip (live fault 1 Dec 2026): this page takes the send over if another tab held it, and every
   * waiting shot is asked again now.
   */
  retryNow(): void {
    if (!this.sender) this.deps.takeOver?.();
    for (const s of this.shots.values()) s.attempts = 0;
    this.wake();
  }

  /**
   * 📷 A shutter press on this page: until the returned release is called (the shot is developed and saved), and for
   * PREPARE_QUIET_MS after, the face pass waits — it is the heaviest thing on the page's thread, and it must never run
   * while a shot is being taken (live fault 6 Dec 2026). Never holds a SEND: sending is network only.
   */
  shutterBusy(): () => void {
    this.shutterBusyCount += 1;
    this.lastShotAtMs = this.deps.now();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.shutterBusyCount = Math.max(0, this.shutterBusyCount - 1);
      this.lastShotAtMs = this.deps.now();
    };
  }

  /** Is a camera (not only a sender) open on this page? Only then may the face pass run here. */
  private cameraOpen(): boolean {
    return this.contexts.some((c) => c.camera !== false);
  }

  /** The camera is quiet: no press being developed, none in the last PREPARE_QUIET_MS. */
  private shutterQuiet(): boolean {
    return this.shutterBusyCount === 0 && this.deps.now() - this.lastShotAtMs >= PREPARE_QUIET_MS;
  }

  /** Wait until the camera is quiet, but never past `deadlineMs`. True when it went quiet in time. */
  private async untilQuiet(deadlineMs: number): Promise<boolean> {
    for (;;) {
      if (this.shutterQuiet()) return true;
      const nowMs = this.deps.now();
      if (nowMs >= deadlineMs) return false;
      const wait = Math.max(50, Math.min(PREPARE_QUIET_MS - (nowMs - this.lastShotAtMs), deadlineMs - nowMs));
      await new Promise<void>((resolve) => {
        this.deps.setTimer(resolve, Math.max(50, wait));
      });
    }
  }

  /**
   * Do the later phases (display copies, originals) wait for a photo still being prepared? Only while its prepare is
   * quick (PREPARE_HOLD_MS) — one slow shot never holds back shots that are already prepared.
   */
  private holdsLaterPhases(nowMs: number): boolean {
    const waiting = [...this.shots.values()].some((s) => !s.prepared && s.media === 'photo' && !s.hold && this.canSend(s));
    if (!waiting) return false;
    return this.preparingSince === null || nowMs - this.preparingSince < PREPARE_HOLD_MS;
  }

  kick(): void {
    if (!this.sender) return;
    void this.prepareNext();
    void this.pump();
  }

  // ── prepare: the small pieces, one shot at a time, off the shutter ───────
  private async prepareNext(): Promise<void> {
    if (this.preparing) return;
    this.preparing = true;
    try {
      for (;;) {
        const nowMs = this.deps.now();
        const quietFor = nowMs - this.lastShotAtMs;
        const oldestWaiting = Math.min(
          ...[...this.shots.values()].filter((s) => !s.prepared).map((s) => s.queuedAtMs),
        );
        // A press still being developed counts as shooting (see `shutterBusy`).
        const shooting = quietFor < PREPARE_QUIET_MS || this.shutterBusyCount > 0;
        if (shooting && nowMs - oldestWaiting < PREPARE_MAX_DEFER_MS) {
          if (!this.prepareTimer) {
            const wait = Math.min(PREPARE_QUIET_MS - quietFor, PREPARE_MAX_DEFER_MS - (nowMs - oldestWaiting));
            this.prepareTimer = this.deps.setTimer(() => {
              this.prepareTimer = null;
              void this.prepareNext();
            }, Math.max(100, wait + 20));
          }
          break;
        }
        // A guest clip's web copy needs the ffmpeg core from the network: made
        // offline it would fail, and the clip would then send its whole raw.
        // So a guest clip waits for signal to be prepared; photos never wait.
        const next = [...this.shots.values()]
          .filter((s) => !s.prepared && (s.media === 'photo' || s.lane !== 'guest' || this.deps.online()))
          .sort((a, b) => a.capturedAtMs - b.capturedAtMs)[0];
        if (!next) break;
        this.preparingSince = this.deps.now();
        try {
          await this.prepareShot(next);
        } finally {
          this.preparingSince = null;
        }
        this.notify();
        void this.pump();
      }
    } finally {
      this.preparing = false;
    }
  }

  private async prepareShot(shot: QueuedShot): Promise<void> {
    const { prepare } = this.deps;
    const within = <T,>(p: Promise<T>, ms: number, fallback: T) => withinMs(p, ms, fallback, this.deps);
    try {
      if (shot.media === 'photo') {
        const original = await this.getBlob(shot.id, 'original');
        if (!original) return this.lose(shot, 'lost_on_phone');
        // 🏷 The mark goes on the COPIES only; `original` is stored and sent as taken.
        // 📷 A SEAT sends its original alone: `recordSeatCapture` records one object and the server makes the
        // copies, exactly as the seat camera always has — so the original IS its first (record) step.
        const pieces = shot.lane === 'seat' ? null : await within(prepare.photoPieces(original, shot.mark ?? null), PIECES_BUDGET_MS, null);
        shot.copiesMarked = !!pieces && !!shot.mark;
        if (pieces) {
          for (const tier of ['thumb', 'tile', 'display'] as const) {
            await this.putBlob(shot, tier, pieces[tier]);
            shot.tiers[tier] = { contentType: pieces[tier].type, size: pieces[tier].size, uploaded: false };
          }
        }
      } else {
        const source = await this.getBlob(shot.id, 'source');
        if (source) {
          const made = await within(prepare.poster(source, shot.mark ?? null), PIECES_BUDGET_MS, null);
          // An unmade poster is the raw frame — unmarked; the server then marks its copies.
          shot.copiesMarked = !!made && !!shot.mark;
          const poster = made ?? source;
          await this.putBlob(shot, 'poster', poster);
          shot.tiers.poster = { contentType: poster.type || 'image/jpeg', size: poster.size, uploaded: false };
          await this.dropBlob(shot.id, 'source');
        }
        if (shot.lane === 'guest') {
          const raw = await this.getBlob(shot.id, 'clip_raw');
          const web = raw ? await within(prepare.clipWeb(raw), CLIP_WEB_BUDGET_MS, null) : null;
          if (web) {
            await this.putBlob(shot, 'clip_web', web);
            shot.tiers.clip_web = { contentType: 'video/mp4', size: web.size, uploaded: false };
          }
        }
      }
      // 🧊 THE FACE PASS NEVER RUNS WHILE A SHOT IS BEING TAKEN (live fault 6 Dec 2026: face-api's read froze the
      // owner's camera after each shot). It waits for the camera to go quiet — never past the shot's own budget — and
      // runs only where a camera is open: the Event Hub and the dashboard send, it does not load the face reader. A pass that cannot
      // run in time is a missed tag, never a shot held back (see FACE_PASS_BUDGET_MS).
      if (shot.wantsFaceVectors) {
        const clean = await this.getBlob(shot.id, 'face');
        const quiet = clean && this.cameraOpen() ? await this.untilQuiet(shot.queuedAtMs + FACE_PASS_BUDGET_MS) : false;
        if (clean && quiet) {
          const fe = await within(prepare.faceVectors(clean), FACE_PASS_BUDGET_MS, { vectors: [], subjectCenter: null });
          shot.faceVectors = fe.vectors;
          shot.subjectCenter = fe.subjectCenter;
        }
        await this.dropBlob(shot.id, 'face');
        shot.wantsFaceVectors = false;
      }
    } catch {
      // A piece that could not be made is simply not sent; the server makes it.
    }
    shot.prepared = true;
    await this.persist(shot);
  }

  // ── the send loop ─────────────────────────────────────────────────────────
  private async pump(): Promise<void> {
    if (!this.sender) return;
    if (this.pumping) {
      this.pumpAgain = true;
      return;
    }
    this.pumping = true;
    try {
      do {
        this.pumpAgain = false;
        this.expireOld();
        const jobs = nextJobs([...this.shots.values()], {
          nowMs: this.deps.now(),
          slots: PARALLEL_PUTS - this.inFlight.size,
          inFlight: this.inFlight,
          fullAllowed: this.deps.fullAllowed(),
          canSend: (s) => this.canSend(s),
          // A PHOTO still being prepared has its thumbnail in a moment (~0.1 s
          // a shot) — hold the later phases for it, but only while that prepare
          // is quick (PREPARE_HOLD_MS). A clip is not waited for: its web copy
          // can take a minute to make, and nothing should stall behind that.
          preparing: this.holdsLaterPhases(this.deps.now()),
        });
        const phases = this.deps.transport().phases;
        for (const { job, keys } of phases ? this.byPhase(jobs) : jobs.map((j) => ({ job: j, keys: [jobKey(j)] }))) {
          for (const k of keys) this.inFlight.add(k);
          const running = job.kind === 'phase' && phases ? this.runPhase(job, phases) : this.run(job as UploadJob);
          void running.finally(() => {
            for (const k of keys) this.inFlight.delete(k);
            this.notify();
            void this.pump();
          });
        }
      } while (this.pumpAgain);
    } finally {
      this.pumping = false;
    }
    this.armTimer();
  }

  /** Sleep until the earliest back-off ends. */
  private armTimer(): void {
    if (this.timer) this.deps.clearTimer(this.timer);
    this.timer = null;
    const nowMs = this.deps.now();
    const waits = [...this.shots.values()]
      .filter((s) => s.prepared && s.hold !== 'context' && s.nextAttemptAtMs > nowMs)
      .map((s) => s.nextAttemptAtMs - nowMs);
    // A slow prepare stops holding the later phases at PREPARE_HOLD_MS: be awake then to send them.
    if (this.preparingSince !== null && this.holdsLaterPhases(nowMs)) waits.push(this.preparingSince + PREPARE_HOLD_MS - nowMs);
    if (waits.length === 0) return;
    this.timer = this.deps.setTimer(() => {
      this.timer = null;
      void this.pump();
    }, Math.max(250, Math.min(...waits)));
  }

  private expireOld(): void {
    const nowMs = this.deps.now();
    for (const s of [...this.shots.values()]) {
      if (!agesOut(s)) continue;
      // Only the original left: the photo itself reached the event, so say just that the original was not sent.
      if (nowMs - s.queuedAtMs > SHOT_TTL_MS) void this.drop(s, currentPhase(s) === 'full' ? ORIGINAL_EXPIRED : 'expired', null);
    }
  }

  /**
   * 📤 ONE JOB PER SHOT PHASE (app 1.1 — PLAN § 2.1, § 2.3). The scheduler still decides WHAT goes next, piece by
   * piece; with a background sender those pieces are grouped into their phase, and every piece of the phase is held
   * in flight while it runs, so the scheduler never offers a second hand-off of the same phase. Settles are unchanged.
   */
  private byPhase(jobs: readonly UploadJob[]): Array<{ job: UploadJob | PhaseHandoff; keys: string[] }> {
    const out: Array<{ job: UploadJob | PhaseHandoff; keys: string[] }> = [];
    const seen = new Set<string>();
    for (const job of jobs) {
      if (job.kind !== 'put') {
        out.push({ job, keys: [jobKey(job)] });
        continue;
      }
      const shot = this.shots.get(job.shotId);
      const phase = shot ? currentPhase(shot) : null;
      if (!shot || !phase) continue;
      if (this.noStageLanes.has(shot.lane) || this.noNativeShots.has(shot.id) || this.nativeOff) {
        out.push({ job, keys: [jobKey(job)] });
        continue;
      }
      const id = `${shot.id}:${phase}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const keys = tiersInPhase(shot, phase)
        .filter((t) => !shot.tiers[t]!.uploaded)
        .map((tier) => jobKey({ kind: 'put', shotId: shot.id, tier }));
      out.push({ job: { kind: 'phase', shotId: shot.id, phase }, keys });
    }
    return out;
  }

  /**
   * 📤 Hand one shot phase to the iPhone app's background sender (lib/papic-upload/native-send.ts):
   *   1 · ask iOS first — a phase it already sent (or is still sending) is never staged twice;
   *   2 · `stage` on the shot's own lane (PR 2's op: the lane's sign checks, a longer URL life, a one-time token);
   *   3 · iOS PUTs the bytes and pings /api/papic/landed — the server records the shot even if the page never opens
   *       again. Back here, the pieces are marked sent and today's `record` / `attach` settle runs as it always did:
   *       it is idempotent (`duplicate` / `already`), so it is the last fallback, never a second row.
   * A lane that cannot stage (no `stage` yet, `stage_failed`, a fault) sends this phase the web's way instead.
   */
  private async runPhase(job: PhaseHandoff, sender: PhaseSender): Promise<void> {
    const shot = this.shots.get(job.shotId);
    if (!shot || currentPhase(shot) !== job.phase) return;
    const { phase } = job;
    const missing = tiersInPhase(shot, phase).filter((t) => !shot.tiers[t]!.uploaded);
    if (missing.length === 0) return;
    const bytes = missing.reduce((n, t) => n + (shot.tiers[t]?.size ?? 0), 0);
    // iOS answers by itself once `hold` ends (sent · failed · still pending), so no waiter is left behind on its
    // side. The budgets are only the page's give-up for a bridge that never answers at all. A send also copies the
    // bytes across the bridge first, so its budget grows with their size (review 2: a large original's copy no longer
    // outlives a fixed budget and loops re-staging).
    const hold = phase === 'full' ? FULL_PHASE_HOLD_MS : putTimeoutMs(bytes);
    const askBudget = hold + PHASE_HANDOFF_EXTRA_MS;
    const sendBudget = putTimeoutMs(bytes) + hold + PHASE_HANDOFF_EXTRA_MS;
    const gaveUp = 'gave_up' as const;
    // A sender that throws instead of answering: the phone refused, never the network.
    const refusedBy = (e: unknown): PhaseResult => ({ sent: false, refused: e instanceof Error ? e.message : 'bridge' });

    const before = await withinMs<PhaseResult | null | typeof gaveUp>(
      sender.handedOver(shot.id, phase, hold).catch(refusedBy),
      askBudget,
      gaveUp,
      this.deps,
    );
    if (before === gaveUp) return this.netFail(shot, 'put_timeout');
    if (before && isPhaseRefused(before)) return this.sendItself(shot, missing, before.refused);
    if (before && isPhasePending(before)) return this.stillWithIos(shot, phase);
    if (before && before.sent) return this.markPhaseUploaded(shot, missing);

    const pieces: Array<{ tier: CaptureTier; blob: Blob }> = [];
    for (const tier of missing) {
      const blob = await this.getBlob(shot.id, tier);
      // A piece gone from this phone: the web path knows what that means for the shot.
      if (!blob) return this.runPut(shot, tier);
      pieces.push({ tier, blob });
    }

    const base = phase === 'record' ? this.deps.bodies.record(shot) : this.deps.bodies.attach(shot, missing);
    const answer = await this.callLane(shot.lane, {
      ...base,
      op: 'stage',
      phase,
      ...(shot.durationMs ? { duration_ms: shot.durationMs } : {}),
      pieces: missing.map((tier) => ({ tier, content_type: shot.tiers[tier]!.contentType, size_bytes: shot.tiers[tier]!.size })),
    });
    if (answer.httpStatus === 0) return this.netFail(shot, answer.body?.error === 'timeout' ? 'timeout' : 'network');
    const verdict = classifyAnswer(answer.httpStatus, answer.body);
    const notUnderstood = verdict.verdict === 'kept' && STAGE_NOT_UNDERSTOOD.has(verdict.error);
    if (notUnderstood) this.noStageLanes.add(shot.lane);
    if (verdict.verdict === 'retry' || notUnderstood) {
      // Not staged, and not a refusal of the shot: this phase goes up the web's way, piece by piece, this time.
      return this.putTheWebWay(shot, missing);
    }
    if (verdict.verdict !== 'ok') return this.applyVerdict(shot, verdict, answer);
    if (answer.body?.already === true) return this.markPhaseUploaded(shot, missing);

    const token = typeof answer.body?.landToken === 'string' ? answer.body.landToken : null;
    const signed = new Map<CaptureTier, string>();
    for (const u of Array.isArray(answer.body?.uploads) ? (answer.body.uploads as unknown[]) : []) {
      const o = u as { tier?: unknown; uploadUrl?: unknown } | null;
      const tier = o?.tier as CaptureTier;
      if (missing.includes(tier) && typeof o?.uploadUrl === 'string') signed.set(tier, o.uploadUrl);
    }
    if (!token || signed.size === 0) return this.retry(shot, 'no_url');
    // A piece the stage did not sign is already on the row (its `already`).
    for (const tier of missing) if (!signed.has(tier)) shot.tiers[tier]!.uploaded = true;

    const sending = pieces.filter((p) => signed.has(p.tier));
    const result = await withinMs<PhaseResult | typeof gaveUp>(
      sender.send({
        clientCaptureId: shot.id,
        phase,
        landToken: token,
        holdMs: hold,
        pieces: sending.map((p) => ({
          tier: p.tier,
          url: signed.get(p.tier)!,
          contentType: shot.tiers[p.tier]!.contentType.split(';')[0]!,
          body: p.blob,
        })),
      }).catch(refusedBy),
      sendBudget,
      gaveUp,
      this.deps,
    );
    // Still sending (iOS carries on) or the bridge never answered: the next try asks iOS first.
    if (result === gaveUp) return this.netFail(shot, 'put_timeout');
    if (isPhaseRefused(result)) return this.sendItself(shot, sending.map((p) => p.tier), result.refused);
    if (isPhasePending(result)) return this.stillWithIos(shot, phase);
    if (result.sent) return this.markPhaseUploaded(shot, sending.map((p) => p.tier));
    if (result.status === null) return this.netFail(shot, 'put_network');
    return this.retry(shot, `put_${result.status}`);
  }

  /**
   * 📵 THE PHONE REFUSED THE HAND-OFF (review 2 of PR 3): no space, a chunk or job it would not take, a bridge error.
   * That is never a network failure, and the shot must not wait on it for a week: this shot sends the web's way for
   * the rest of this visit, starting with this phase now. Out of space, no shot is handed over this visit.
   */
  private async sendItself(shot: QueuedShot, tiers: readonly CaptureTier[], word: string): Promise<void> {
    this.noNativeShots.add(shot.id);
    if (word === 'no_space') this.nativeOff = true;
    return this.putTheWebWay(shot, tiers.filter((t) => !shot.tiers[t]!.uploaded));
  }

  /** This phase's pieces up the web's way (sign + PUT), one by one, until one of them stops the shot. */
  private async putTheWebWay(shot: QueuedShot, tiers: readonly CaptureTier[]): Promise<void> {
    for (const tier of tiers) {
      await this.runPut(shot, tier);
      if (!this.shots.has(shot.id) || shot.nextAttemptAtMs > this.deps.now() || shot.hold) return;
    }
  }

  /**
   * iOS still has this phase after the hold. The ORIGINAL is iOS's to finish: on its way, or waiting for any connection
   * to come back — that is neither a failure nor an attempt, the chip never says offline for it, and the page only asks again later. A
   * record or display phase still sending after its whole PUT budget is slow like any PUT: a network failure, as on
   * the web path (the next try asks iOS first, so it is never staged twice).
   */
  private async stillWithIos(shot: QueuedShot, phase: CapturePhase): Promise<void> {
    if (phase !== 'full') return this.netFail(shot, 'put_timeout');
    shot.nextAttemptAtMs = this.deps.now() + HANDED_RECHECK_MS;
    await this.persist(shot);
  }

  private async markPhaseUploaded(shot: QueuedShot, tiers: readonly CaptureTier[]): Promise<void> {
    for (const t of tiers) if (shot.tiers[t]) shot.tiers[t]!.uploaded = true;
    this.netFailedAt = 0;
    await this.persist(shot);
  }

  /**
   * 📤 What iOS finished while the page was away (app 1.1): a phase it sent is marked sent here, so the page settles it
   * instead of sending it again; a phase it could not send is simply sent again. Both are then forgotten by iOS.
   */
  private async applyFinishedPhases(): Promise<void> {
    const sender = this.deps.transport().phases;
    if (!sender) return;
    let finished;
    try {
      finished = await sender.finished();
    } catch {
      return;
    }
    const applied: string[] = [];
    for (const f of finished) {
      const shot = this.shots.get(f.clientCaptureId);
      if (shot && f.result.sent) {
        const tiers = tiersInPhase(shot, f.phase).filter((t) => !shot.tiers[t]!.uploaded);
        if (tiers.length > 0) await this.markPhaseUploaded(shot, tiers);
      }
      applied.push(f.key);
    }
    await sender.forget(applied).catch(() => {});
  }

  private async run(job: UploadJob): Promise<void> {
    const shot = this.shots.get(job.shotId);
    if (!shot) return;
    if (job.kind === 'put') await this.runPut(shot, job.tier);
    else await this.runSettle(shot, job.phase);
  }

  private async runPut(shot: QueuedShot, tier: CaptureTier): Promise<void> {
    const blob = await this.getBlob(shot.id, tier);
    if (!blob) {
      // The bytes are gone from this phone (storage cleared). Nothing to send.
      delete shot.tiers[tier];
      if (tier === 'original' || tier === 'clip_raw' || tier === 'thumb' || tier === 'poster' || tier === 'clip_web') {
        if (currentPhase(shot) === 'record' && tiersInPhase(shot, 'record').length === 0) {
          return this.lose(shot, 'lost_on_phone');
        }
      }
      await this.persist(shot);
      return;
    }
    const answer = await this.callLane(shot.lane, this.deps.bodies.sign(shot, tier));
    if (answer.httpStatus === 0) return this.netFail(shot, answer.body?.error === 'timeout' ? 'timeout' : 'network');
    const verdict = classifyAnswer(answer.httpStatus, answer.body);
    if (verdict.verdict === 'ok') {
      if (answer.body?.already === true) return this.markUploaded(shot, tier);
      const url = typeof answer.body?.uploadUrl === 'string' ? answer.body.uploadUrl : null;
      if (!url) return this.retry(shot, 'no_url');
      const t = shot.tiers[tier]!;
      // ⏱ The PUT ends: sized to its bytes (`putTimeoutMs`), aborted past it, and given up as a network failure.
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      let timedOut = false;
      const timer = this.deps.setTimer(() => {
        timedOut = true;
        ctl?.abort();
      }, putTimeoutMs(blob.size));
      const put = await withinMs(
        this.deps.transport().put({ url, contentType: t.contentType.split(';')[0]!, body: blob, signal: ctl?.signal }),
        putTimeoutMs(blob.size) + 1000,
        { ok: false as const, status: null },
        this.deps,
      );
      this.deps.clearTimer(timer);
      if (put.ok) return this.markUploaded(shot, tier);
      if (put.status === null) return this.netFail(shot, timedOut ? 'put_timeout' : 'put_network');
      return this.retry(shot, `put_${put.status}`);
    }
    return this.applyVerdict(shot, verdict, answer);
  }

  private async runSettle(shot: QueuedShot, phase: CapturePhase): Promise<void> {
    const tiers = tiersInPhase(shot, phase);
    const body =
      phase === 'record' ? this.deps.bodies.record(shot) : this.deps.bodies.attach(shot, tiers);
    const answer = await this.callLane(shot.lane, body);
    if (answer.httpStatus === 0) return this.netFail(shot, answer.body?.error === 'timeout' ? 'timeout' : 'network');
    const verdict = classifyAnswer(answer.httpStatus, answer.body);
    if (verdict.verdict !== 'ok') return this.applyVerdict(shot, verdict, answer);

    shot.settled[phase] = true;
    shot.attempts = 0;
    shot.lastError = null;
    this.netFailedAt = 0;
    this.landedAtMs = this.deps.now();
    // 📶 The line works: the next few that waited for it go now, not at the end of their pause.
    const few = { nowMs: this.landedAtMs, few: PARALLEL_PUTS, canSend: (s: QueuedShot) => this.canSend(s) };
    for (const s of waitingForTheLine([...this.shots.values()], few)) s.nextAttemptAtMs = 0;
    for (const t of tiers) await this.dropBlob(shot.id, t);
    this.emit({ type: 'settled', shot, phase });
    if (phase === 'record') {
      shot.captureId = typeof answer.body?.captureId === 'string' ? answer.body.captureId : null;
      shot.wantFull = answer.body?.wantFull === false ? false : true;
      if (!shot.wantFull) await this.forgetFull(shot);
      this.emit({ type: 'recorded', shot, body: answer.body ?? {} });
    }
    // A display copy the screen refused ends the shot: nothing more to send.
    if (answer.body?.blocked === true) {
      for (const p of ['tile', 'display', 'original'] as const) delete shot.tiers[p];
      shot.settled.display = true;
      shot.settled.full = true;
    }
    if (shotFinished(shot)) return this.finish(shot);
    await this.persist(shot);
  }

  /** One lane call, never longer than LANE_CALL_BUDGET_MS (a stalled call reads as a network failure, 'timeout'). */
  private callLane(lane: CaptureLane, body: Record<string, unknown>): Promise<LaneAnswer> {
    return withinMs(this.deps.call(lane, body), LANE_CALL_BUDGET_MS, { httpStatus: 0, body: { error: 'timeout' } }, this.deps);
  }

  private async applyVerdict(
    shot: QueuedShot,
    verdict: ReturnType<typeof classifyAnswer>,
    answer: LaneAnswer,
  ): Promise<void> {
    switch (verdict.verdict) {
      case 'ok':
        return;
      case 'no_full':
        await this.forgetFull(shot);
        if (shotFinished(shot)) return this.finish(shot);
        return this.persist(shot);
      case 'kept':
        // 🔒 KEPT, never deleted (review 2026-10-23, blocker 1). Asked again on
        // every wake and every KEPT_RECHECK_MS — the host can reopen, the
        // server judges by the shutter's own time.
        shot.hold = 'kept';
        shot.keptReason = verdict.error;
        shot.lastError = verdict.error;
        shot.nextAttemptAtMs = this.deps.now() + KEPT_RECHECK_MS;
        this.emit({ type: 'kept', shot, code: verdict.error, body: answer.body });
        return this.persist(shot);
      case 'context':
        // This phone now speaks for another event or person: wait for this
        // shot's own camera to be open again. Never recorded elsewhere.
        shot.hold = 'context';
        shot.lastError = verdict.error;
        return this.persist(shot);
      case 'credits':
        shot.hold = 'credits';
        shot.lastError = verdict.error;
        shot.nextAttemptAtMs = this.deps.now() + CREDITS_RECHECK_MS;
        this.emit({ type: 'credits', shot, code: verdict.error, body: answer.body });
        return this.persist(shot);
      case 'reupload': {
        const redo = verdict.tiers.length > 0 ? verdict.tiers : (Object.keys(shot.tiers) as CaptureTier[]);
        for (const t of redo) if (shot.tiers[t]) shot.tiers[t]!.uploaded = false;
        return this.retry(shot, verdict.error);
      }
      case 'drop':
        return this.drop(shot, verdict.error, answer.body);
      case 'retry':
        return this.retry(shot, verdict.error);
    }
  }

  private async markUploaded(shot: QueuedShot, tier: CaptureTier): Promise<void> {
    if (shot.tiers[tier]) shot.tiers[tier]!.uploaded = true;
    this.netFailedAt = 0;
    await this.persist(shot);
  }

  private async retry(shot: QueuedShot, error: string): Promise<void> {
    shot.attempts += 1;
    shot.lastError = error;
    shot.nextAttemptAtMs = this.deps.now() + backoffMs(shot.attempts - 1, this.deps.random());
    await this.persist(shot);
  }

  private async netFail(shot: QueuedShot, error: string): Promise<void> {
    this.netFailedAt = this.deps.now();
    await this.retry(shot, error);
  }

  private async forgetFull(shot: QueuedShot): Promise<void> {
    shot.wantFull = false;
    for (const t of tiersInPhase(shot, 'full')) {
      delete shot.tiers[t];
      await this.dropBlob(shot.id, t);
    }
  }

  private async finish(shot: QueuedShot): Promise<void> {
    this.shots.delete(shot.id);
    this.doneThisVisit += 1;
    // Noted BEFORE the stored copy goes, so a tab that sees it leave knows it landed.
    this.deps.outcomes?.note(shot.id, { kind: 'done' });
    for (const p of ALL_PIECES) this.memBlobs.delete(`${shot.id}:${p}`);
    await this.deps.store.deleteShot(shot, ALL_PIECES).catch(() => {});
    this.emit({ type: 'done', shot });
    this.notify();
  }

  private async drop(shot: QueuedShot, code: string, body: Record<string, unknown> | null): Promise<void> {
    if (!this.shots.has(shot.id)) return;
    this.shots.delete(shot.id);
    this.refused = { count: (this.refused?.count ?? 0) + 1, reason: worseRefusal(this.refused?.reason ?? null, code) };
    this.deps.outcomes?.note(shot.id, { kind: 'refused', code });
    // Only its original was left: the photo itself is at the event, nothing is lost.
    if (code !== ORIGINAL_EXPIRED) this.deps.outcomes?.lost?.(shot, code);
    for (const p of ALL_PIECES) this.memBlobs.delete(`${shot.id}:${p}`);
    await this.deps.store.deleteShot(shot, ALL_PIECES).catch(() => {});
    this.emit({ type: 'refused', shot, code, body });
    this.notify();
  }

  private async lose(shot: QueuedShot, code: string): Promise<void> {
    return this.drop(shot, code, null);
  }

  private async persist(shot: QueuedShot): Promise<void> {
    if (!this.shots.has(shot.id)) return;
    try {
      await this.deps.store.saveShot(shot);
    } catch {
      // The in-memory copy still sends this visit.
    }
    this.notify();
  }
}
