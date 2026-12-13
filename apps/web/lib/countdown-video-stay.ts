/**
 * ⏳ STAYING ON THE PAGE WHILE THE COUNTDOWN VIDEO IS MADE (Event Ultra; owner, 7 Dec 2026, "Yes, add both").
 *
 * The MP4 is made in the couple's browser (₱0), so leaving the page used to stall the make silently — a failure that
 * looked exactly like "still working". The rules:
 *
 *   · PAUSE: when the page is hidden the frame loop holds at the next frame boundary (`createVisibilityHold` →
 *     `renderPaintedVideo({ holdFrame })`): nothing is painted or encoded, and progress does not move. The page says
 *     "Paused — come back to finish your video" with the % reached.
 *   · RESUME: on return the make goes on from the same frame with the same encoder, if the browser kept it.
 *   · LOST: if the browser closed or reclaimed the encoder while the couple was away (or it raised an error), the
 *     page says "Your browser stopped the video while you were away" with one tap, "Start this shape again". The
 *     photos and choices stay; a file already made stays. The make is never resumed with a fresh encoder mid-stream
 *     (see `PaintedVideoEncoderLostError`).
 *   · An encoder that dies while the couple never left is the plain failure line, never "while you were away".
 *
 * The phases are one pure reducer so lib/countdown-video-stay.test.ts proves a lost encoder always reaches the
 * visible restart state and never hangs.
 */

export const MAKE_FAILED_LINE = "We couldn't make the video. Try again; if it stops again, try on a laptop in Chrome.";
/** Said ONLY when the page was hidden during this make and the browser stopped the encoder meanwhile. */
export const LOST_LINE = 'Your browser stopped the video while you were away.';

export type MakePhase =
  | { kind: 'idle' }
  /** `progress` is encoded frames only (0–1); `paused` while the page is hidden; `away` once it was hidden this make. */
  | { kind: 'making'; progress: number; paused: boolean; away: boolean }
  | { kind: 'uploading' }
  /** The browser stopped the encoder while the couple was away. `progress` = how far it had got. */
  | { kind: 'lost'; progress: number }
  | { kind: 'failed'; reason: string };

export type MakeEvent =
  | { type: 'start'; hidden?: boolean }
  | { type: 'progress'; fraction: number }
  | { type: 'hidden' }
  | { type: 'visible' }
  | { type: 'encoder-lost' }
  | { type: 'failed'; reason: string }
  | { type: 'made' }
  | { type: 'saved' }
  | { type: 'cancelled' }
  /** The couple picked another screen shape: a "Start this shape again" for the old one no longer fits. */
  | { type: 'shape-changed' };

export const MAKE_IDLE: MakePhase = { kind: 'idle' };

export function makeReducer(phase: MakePhase, ev: MakeEvent): MakePhase {
  switch (ev.type) {
    case 'start':
      return { kind: 'making', progress: 0, paused: !!ev.hidden, away: !!ev.hidden };
    case 'progress': {
      // Only a running make moves, and never backwards. A paused make shows the % it reached.
      if (phase.kind !== 'making' || phase.paused) return phase;
      const p = Number.isFinite(ev.fraction) ? Math.max(0, Math.min(1, ev.fraction)) : phase.progress;
      return p > phase.progress ? { ...phase, progress: p } : phase;
    }
    case 'hidden':
      return phase.kind === 'making' ? { ...phase, paused: true, away: true } : phase;
    case 'visible':
      return phase.kind === 'making' ? { ...phase, paused: false } : phase;
    case 'encoder-lost':
      if (phase.kind !== 'making') return phase;
      return phase.away ? { kind: 'lost', progress: phase.progress } : { kind: 'failed', reason: MAKE_FAILED_LINE };
    case 'failed':
      return { kind: 'failed', reason: ev.reason };
    case 'made':
      return phase.kind === 'making' ? { kind: 'uploading' } : phase;
    case 'saved':
    case 'cancelled':
      return MAKE_IDLE;
    case 'shape-changed':
      return phase.kind === 'lost' ? MAKE_IDLE : phase;
  }
}

/** Is the make running (the screen is kept on and the Make button is busy)? */
export function makeIsBusy(phase: MakePhase): boolean {
  return phase.kind === 'making' || phase.kind === 'uploading';
}

export type VisibilityEnv = {
  isHidden: () => boolean;
  onVisibility: (cb: () => void) => () => void;
};

export function browserVisibilityEnv(): VisibilityEnv {
  return {
    isHidden: () => typeof document !== 'undefined' && document.hidden,
    onVisibility: (cb) => {
      if (typeof document === 'undefined') return () => {};
      document.addEventListener('visibilitychange', cb);
      return () => document.removeEventListener('visibilitychange', cb);
    },
  };
}

export type VisibilityHold = {
  /**
   * For `renderPaintedVideo({ holdFrame })`: nothing while the page is visible; while it is hidden, a promise that
   * settles when the page is visible again or the make is cancelled.
   */
  holdFrame: () => Promise<void> | void;
  /** Stop listening (and let a pending hold go, so nothing is left waiting). */
  dispose: () => void;
};

/**
 * Pause the make while the page is hidden. `onHidden` / `onVisible` tell the page (the reducer's `hidden` /
 * `visible`) the moment the page changes, not only at the next frame.
 */
export function createVisibilityHold(
  opts: { signal?: AbortSignal; onHidden?: () => void; onVisible?: () => void },
  env: VisibilityEnv = browserVisibilityEnv(),
): VisibilityHold {
  let waiters: Array<() => void> = [];
  const letGo = () => {
    const w = waiters;
    waiters = [];
    for (const r of w) r();
  };
  const unlisten = env.onVisibility(() => {
    if (env.isHidden()) {
      opts.onHidden?.();
    } else {
      opts.onVisible?.();
      letGo();
    }
  });
  const onAbort = () => letGo();
  opts.signal?.addEventListener('abort', onAbort);
  let disposed = false;
  return {
    holdFrame: () => {
      if (disposed || !env.isHidden() || opts.signal?.aborted) return;
      return new Promise<void>((resolve) => waiters.push(resolve));
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      unlisten();
      opts.signal?.removeEventListener('abort', onAbort);
      letGo();
    },
  };
}
