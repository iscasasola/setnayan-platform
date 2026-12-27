// lib/papic-upload/transport.ts — THE ONE PLACE bytes leave the phone.
//
// Strategy B (owner 2026-10-23) PUTs from the page with fetch. Strategy C — the
// native iPhone build's background URLSession uploader (app 1.1, build 12; PLAN
// § 2.3 / § 9.1c) — plugs in HERE: the app registers a transport that also
// carries `phases`, and the replayer then hands each shot PHASE (its PUTs plus
// the cookie-less "landed" ping) to iOS, which keeps sending after the app is
// backgrounded (lib/papic-upload/native-send.ts). A per-PUT socket was not
// enough: a background send must also finish the record step without the page.
// Ordering, the record step's last fallback and the status chip stay exactly
// as they are. Without `phases` (every browser, and every build that does not
// announce `SetnayanBackgroundSend/1`) nothing here changes.

import { holdPage } from '../page-holds';
import type { CaptureTier, CapturePhase } from './tiers';

export interface PutRequest {
  url: string;
  contentType: string;
  body: Blob;
  /** Aborts the PUT (the replayer sizes a timeout to the bytes). */
  signal?: AbortSignal;
}

/** ok — stored. retry — try again later (fresh signature). */
export type PutResult = { ok: true } | { ok: false; status: number | null };

export interface PapicTransport {
  /** Short name for diagnostics ('fetch', 'ios-background', …). */
  name: string;
  put(req: PutRequest): Promise<PutResult>;
  /** 📤 The native background sender (app 1.1+). Absent = the page sends every byte itself, as before. */
  phases?: PhaseSender;
}

/** One piece of a staged phase: the URL its `stage` call signed, and the bytes on this phone. */
export interface PhasePiece {
  tier: CaptureTier;
  url: string;
  /** The base Content-Type the URL was signed for. */
  contentType: string;
  body: Blob;
}

/** A shot phase handed to iOS: its PUTs, then the "landed" ping with the one-time token `stage` answered. */
export interface PhaseJob {
  clientCaptureId: string;
  phase: CapturePhase;
  pieces: PhasePiece[];
  landToken: string;
  /** How long iOS may hold its answer while the phase still sends; past it, iOS answers `pending` itself. */
  holdMs: number;
}

/**
 * sent — every PUT of the phase is in storage; `landed` is what the ping heard ('recorded', 'waiting', …, or
 *        'unreachable' — the server's sweep records it then, and the page's own record is the last fallback).
 * failed — a PUT did not land (`status` null = no answer): the page stages and sends the phase again.
 */
export type PhaseResult =
  | { sent: true; landed: string | null }
  | { sent: false; status: number | null; tier: CaptureTier | null }
  | PhasePending
  | PhaseRefused;

/**
 * iOS still has the phase — its PUTs are on their way, or wait for any connection to come back (the hold ended
 * first). Never staged again while it does. Every phase sends on any connection, mobile data too (owner, 9 Dec 2026).
 */
export type PhasePending = { sent: false; pending: 'sending' };

/** Narrows a result to iOS-still-has-it. */
export function isPhasePending(r: PhaseResult): r is PhasePending {
  return 'pending' in r;
}

/**
 * The phone refused the hand-off itself — no space, a chunk it would not take, a job it did not know, a bridge error.
 * Never a network failure (the bridge is on the phone): this phase goes up the web's way instead (review 2 of PR 3).
 */
export type PhaseRefused = { sent: false; refused: string };

/** Narrows a result to the-phone-refused-the-hand-off. */
export function isPhaseRefused(r: PhaseResult): r is PhaseRefused {
  return 'refused' in r;
}

/** A phase iOS finished while the page was away, reported on the next open. */
export interface FinishedPhase {
  key: string;
  clientCaptureId: string;
  phase: CapturePhase;
  result: PhaseResult;
}

export interface PhaseSender {
  /**
   * A phase this phone already handed to iOS: its result, held up to `holdMs` while it still sends (then `pending`).
   * Null = never handed (or its bytes never finished crossing the bridge).
   */
  handedOver(clientCaptureId: string, phase: CapturePhase, holdMs: number): Promise<PhaseResult | null>;
  /** Hand a staged phase to iOS; settles when iOS has sent it, could not, or still has it after `job.holdMs`. */
  send(job: PhaseJob): Promise<PhaseResult>;
  /** Phases iOS finished while the page was away. */
  finished(): Promise<FinishedPhase[]>;
  /** Those results are applied: iOS may forget them. */
  forget(keys: readonly string[]): Promise<void>;
  /** Level 1: the page has shots to send (iOS keeps the app awake a little when it is left). */
  busy(on: boolean): void;
}

export const fetchTransport: PapicTransport = {
  name: 'fetch',
  async put(req) {
    const sent = holdPage();
    try {
      const res = await fetch(req.url, {
        method: 'PUT',
        // Content-Type is signed into the URL; the browser derives the signed
        // Content-Length from the Blob itself.
        headers: { 'Content-Type': req.contentType },
        body: req.body,
        signal: req.signal,
      });
      return res.ok ? { ok: true } : { ok: false, status: res.status };
    } catch {
      return { ok: false, status: null };
    } finally {
      sent();
    }
  },
};

let current: PapicTransport = fetchTransport;

/** The native app calls this once at start (strategy C). */
export function setPapicTransport(t: PapicTransport): void {
  current = t;
}

export function papicTransport(): PapicTransport {
  return current;
}

/** A PUT gets 30 s plus time for its bytes at a slow 32 KB/s. */
export function putTimeoutMs(bytes: number): number {
  return 30_000 + Math.ceil(bytes / 32_000) * 1000;
}
