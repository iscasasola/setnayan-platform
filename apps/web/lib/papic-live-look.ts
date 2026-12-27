// 📸 THE HOST'S LOOK REACHES AN OPEN CAMERA (owner ruling 13 Dec 2026: *"They can set it anytime. So if in the middle
// of the event they changed the filter, everybody gets that filter."*).
//
// The camera page reads `events.papic_style` once, at load. A guest (or a seat) with the camera already open kept the
// old look until they left and came back. This keeps the open camera's look current, from the next shot on:
//   · a light poll while the camera is open (`LOOK_POLL_MS`, jittered, skipped while the page is hidden),
//   · a read when the page becomes visible again,
//   · and, at the shutter, a read when the cached look is older than `LOOK_STALE_MS` — waited on for at most
//     `LOOK_SHOT_WAIT_MS`, inside the develop step, never on the shutter itself.
// Shots already taken keep their look (owner: expected).
//
// 🔌 A FAILED READ KEEPS THE LAST KNOWN LOOK. A network error, a non-2xx, or an answer that is not a known look id is a
// failure: the look stays as it was (never ORIG by accident) and the failure is logged.
//
// The one reader is GET /api/papic/event-look (the guest's session cookie, or the seat's claim token under the
// claimer's own session). Pure logic here; the camera (`papic-guest-capture.tsx`) wires it.

import { isPapicStyle, type PapicStyle } from '@/lib/papic-photo-styles';

/** How often an open camera asks for the event's look (plus up to `LOOK_POLL_JITTER_MS`). */
export const LOOK_POLL_MS = 60_000;
/** Spread so hundreds of guests who opened together don't ask together. */
export const LOOK_POLL_JITTER_MS = 20_000;
/** A cached look older than this is re-read at the shutter. */
export const LOOK_STALE_MS = 60_000;
/** The longest a shot's develop step waits for that read before using the cached look. */
export const LOOK_SHOT_WAIT_MS = 1_500;
/** After a failed read, the shutter does not wait on another for this long (offline bursts stay fast). */
export const LOOK_RETRY_AFTER_FAIL_MS = 15_000;

export type LookRefresher = {
  /** The last known look. */
  current(): PapicStyle;
  /** Ask now (one read in flight at a time). Resolves to the look after the read, the old one on a failure. */
  refresh(): Promise<PapicStyle>;
  /** The look a shot is developed with: the cached one when fresh, else a refresh waited on for at most `waitMs`. */
  forShot(waitMs?: number): Promise<PapicStyle>;
  /** A newer look from the page itself (a re-render brought a new prop). */
  adopt(style: PapicStyle): void;
};

export function createLookRefresher(opts: {
  initial: PapicStyle;
  /** Returns the event's look id; throws (or returns anything else) on a failure. */
  read: () => Promise<unknown>;
  onChange?: (style: PapicStyle) => void;
  log?: (message: string, detail?: unknown) => void;
  now?: () => number;
}): LookRefresher {
  const now = opts.now ?? Date.now;
  const log = opts.log ?? ((m: string, d?: unknown) => console.warn(`[papic-live-look] ${m}`, d ?? ''));
  let style = opts.initial;
  let fetchedAt = now();
  let failedAt = -Infinity;
  let inflight: Promise<PapicStyle> | null = null;

  const set = (next: PapicStyle) => {
    fetchedAt = now();
    if (next === style) return;
    style = next;
    opts.onChange?.(next);
  };

  const refresh = (): Promise<PapicStyle> => {
    if (inflight) return inflight;
    inflight = (async () => {
      try {
        const value = await opts.read();
        if (isPapicStyle(value)) set(value);
        else {
          failedAt = now();
          log('unreadable look answer — keeping the last look', { value, kept: style });
        }
      } catch (err) {
        failedAt = now();
        log('look read failed — keeping the last look', { err: err instanceof Error ? err.message : err, kept: style });
      } finally {
        inflight = null;
      }
      return style;
    })();
    return inflight;
  };

  return {
    current: () => style,
    refresh,
    adopt: (next) => set(next),
    forShot: (waitMs = LOOK_SHOT_WAIT_MS) => {
      const t = now();
      if (t - fetchedAt <= LOOK_STALE_MS) return Promise.resolve(style);
      if (t - failedAt < LOOK_RETRY_AFTER_FAIL_MS) return Promise.resolve(style);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<PapicStyle>((resolve) => {
        timer = setTimeout(() => resolve(style), waitMs);
      });
      return Promise.race([refresh(), timeout]).finally(() => clearTimeout(timer));
    },
  };
}

/** Keeps a refresher current while the camera is open: a jittered poll while visible, and a read on coming back.
 *  Returns the cleanup. `doc` and the timers are injectable for tests. */
export function watchLook(
  look: Pick<LookRefresher, 'refresh'>,
  env: {
    doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
    random?: () => number;
    setTimer?: (fn: () => void, ms: number) => unknown;
    clearTimer?: (handle: unknown) => void;
  },
): () => void {
  const random = env.random ?? Math.random;
  const setTimer = env.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = env.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let handle: unknown = null;
  let stopped = false;
  const schedule = () => {
    if (stopped) return;
    handle = setTimer(tick, LOOK_POLL_MS + Math.floor(random() * LOOK_POLL_JITTER_MS));
  };
  function tick() {
    if (stopped) return;
    if (env.doc.visibilityState === 'visible') void look.refresh();
    schedule();
  }
  const onVisible = () => {
    if (env.doc.visibilityState === 'visible') void look.refresh();
  };
  env.doc.addEventListener('visibilitychange', onVisible);
  schedule();
  return () => {
    stopped = true;
    if (handle !== null) clearTimer(handle);
    env.doc.removeEventListener('visibilitychange', onVisible);
  };
}

/** Why this camera is shut: the event's shared credits ran out, or the host's limit for this guest. */
export type CameraShutFor = 'credits' | 'host';
/** What this guest may still shoot, as the page reads it at open. */
export type CameraCount = { remaining: number; total: number; capApplies: boolean; poolLow: boolean; poolEmpty: boolean; countUnread: boolean };
/** A shut camera's answer (`lib/papic-camera-again.ts`). A seat's camera has no count of its own. */
export type CameraAgain = { again: false; /** The host's limit for this guest, all of it used. */ usedUp?: number } | { again: true; count?: CameraCount };

/**
 * The address of the one reader: the guest's session cookie, or `?seat=<claim token>` for a seat camera. A camera that
 * is shut asks in the SAME request whether it may start again (`shut=`) — no second poll.
 */
export function eventLookUrl(seatToken: string | null, shutFor: CameraShutFor | null = null): string {
  const q = [seatToken ? `seat=${encodeURIComponent(seatToken)}` : '', shutFor ? `shut=${shutFor}` : ''].filter(Boolean).join('&');
  return `/api/papic/event-look${q ? `?${q}` : ''}`;
}

/**
 * May this guest's camera take a shot now? The decorator asks before the guest starts and again before it sends. `null`:
 * no answer in time (no signal), and then nothing is decided: the photo is kept on the phone and judged when it is sent.
 */
export async function cameraTakesShotsNow(waitMs = 3000): Promise<boolean | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), waitMs);
  try {
    const res = await fetch('/api/papic/event-look?open=1', { cache: 'no-store', credentials: 'same-origin', signal: ctl.signal });
    const { open } = res.ok ? ((await res.json()) as { open?: string }) : {};
    return open ? open === 'open' : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** Browser read: the look id, or a throw on any failure. `onAgain` hears a shut camera's answer. */
export async function fetchEventLook(seatToken: string | null, shutFor: CameraShutFor | null = null, onAgain?: (answer: CameraAgain) => void): Promise<unknown> {
  const res = await fetch(eventLookUrl(seatToken, shutFor), { cache: 'no-store', credentials: 'same-origin' });
  if (!res.ok) throw new Error(`event-look ${res.status}`);
  const body = (await res.json()) as { style?: unknown; camera?: CameraAgain | null };
  if (shutFor && body.camera) onAgain?.(body.camera);
  return body.style;
}
