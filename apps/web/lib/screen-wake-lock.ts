/**
 * 🔆 KEEP THE SCREEN ON WHILE SOMETHING LONG RUNS IN THIS TAB (first user: the Event Ultra countdown video, made in
 * the couple's browser; owner, 7 Dec 2026, "Yes, add both").
 *
 *   · `navigator.wakeLock.request('screen')` is held while the work runs;
 *   · the browser drops the lock whenever the page is hidden, so it is taken AGAIN on `visibilitychange` → visible;
 *   · it is let go on done, failure or cancel (`release()`), and a lock that lands after that is let go at once;
 *   · it is feature-detected. Where it is missing or refused the status says so (`unavailable` / `refused`), and the
 *     page tells the person to keep the screen on themselves. 🔒 Only `held` may be shown as "the screen stays on":
 *     a pending, dropped, missing or refused lock is never claimed as awake.
 *
 * The browser objects are passed in (`WakeEnv`) so lib/screen-wake-lock.test.ts drives every path in node.
 */

export type WakeStatus =
  /** Asking the browser (or waiting for the page to be visible to ask). Not awake. */
  | 'asking'
  /** The browser holds the screen on. The only status that may be shown as awake. */
  | 'held'
  /** The browser has no Screen Wake Lock. */
  | 'unavailable'
  /** The browser said no (battery saver, a policy, not allowed here). */
  | 'refused'
  /** Let go: by `release()`, or dropped by the browser while the page was hidden (taken again on return). */
  | 'off';

export type WakeSentinelLike = {
  release: () => Promise<void>;
  addEventListener?: (type: 'release', cb: () => void) => void;
};

export type WakeEnv = {
  /** `navigator.wakeLock`, or undefined where the browser has none. */
  wakeLock: { request: (type: 'screen') => Promise<WakeSentinelLike> } | undefined;
  isVisible: () => boolean;
  onVisibility: (cb: () => void) => () => void;
};

export function browserWakeEnv(): WakeEnv {
  const nav =
    typeof navigator === 'undefined'
      ? undefined
      : (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeSentinelLike> } });
  return {
    wakeLock: nav?.wakeLock && typeof nav.wakeLock.request === 'function' ? nav.wakeLock : undefined,
    isVisible: () => typeof document === 'undefined' || document.visibilityState === 'visible',
    onVisibility: (cb) => {
      if (typeof document === 'undefined') return () => {};
      document.addEventListener('visibilitychange', cb);
      return () => document.removeEventListener('visibilitychange', cb);
    },
  };
}

export type ScreenKeeper = {
  /** Let the lock go and stop taking it again. Safe to call twice. */
  release: () => void;
};

/**
 * Hold the screen on until `release()`. `onStatus` hears every change (the first call is synchronous:
 * `unavailable` at once where the browser has none, otherwise `asking`).
 */
export function keepScreenAwake(onStatus: (s: WakeStatus) => void, env: WakeEnv = browserWakeEnv()): ScreenKeeper {
  const api = env.wakeLock;
  if (!api) {
    onStatus('unavailable');
    return { release: () => {} };
  }
  let stopped = false;
  let held: WakeSentinelLike | null = null;
  let asking = false;
  let status: WakeStatus | null = null;
  const say = (s: WakeStatus) => {
    if (s === status) return;
    status = s;
    onStatus(s);
  };

  const take = async () => {
    if (stopped || held || asking || !env.isVisible()) return;
    asking = true;
    say('asking');
    try {
      const lock = await api.request('screen');
      asking = false;
      if (stopped) {
        // It landed after the work ended: never keep a screen on for nothing.
        void lock.release().catch(() => {});
        return;
      }
      held = lock;
      lock.addEventListener?.('release', () => {
        if (held !== lock) return;
        held = null;
        if (!stopped) say('off');
      });
      say('held');
    } catch {
      asking = false;
      if (!stopped) say('refused');
    }
  };

  const unlisten = env.onVisibility(() => {
    if (stopped) return;
    if (env.isVisible()) void take();
  });
  void take();
  if (!env.isVisible()) say('off');

  return {
    release: () => {
      if (stopped) return;
      stopped = true;
      unlisten();
      const lock = held;
      held = null;
      if (lock) void lock.release().catch(() => {});
      say('off');
    },
  };
}
