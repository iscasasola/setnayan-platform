/**
 * GUARD — THE SCREEN IS KEPT ON WHILE THE COUNTDOWN VIDEO IS MADE, AND NEVER CLAIMED ON WHEN IT ISN'T
 * (owner, 7 Dec 2026, "Yes, add both"; lib/screen-wake-lock.ts):
 *
 *   1 · acquire: `navigator.wakeLock.request('screen')` → `held`;
 *   2 · the browser drops it when the page is hidden → `off`; it is taken AGAIN when the page is visible;
 *   3 · release on done / failure / cancel lets it go, stops re-taking it, and a lock that lands late is let go at once;
 *   4 · no Wake Lock in the browser → `unavailable` at once; a refusal → `refused`. Neither is ever `held`.
 *
 * Each property was sabotaged once and seen red before this shipped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { keepScreenAwake, type WakeEnv, type WakeSentinelLike, type WakeStatus } from './screen-wake-lock';

function fakeBrowser(opts: { has?: boolean; refuse?: boolean; visible?: boolean } = {}) {
  const listeners = new Set<() => void>();
  const sentinels: Array<WakeSentinelLike & { released: boolean; drop: () => void }> = [];
  const pending: Array<() => void> = [];
  const b = {
    visible: opts.visible ?? true,
    refuse: opts.refuse ?? false,
    /** Hold requests until `land()` (to test a lock that lands after release). */
    slow: false,
    requests: 0,
    sentinels,
    listeners,
    env: null as unknown as WakeEnv,
    land() {
      for (const p of pending.splice(0)) p();
    },
    show(v: boolean) {
      b.visible = v;
      // The browser drops a held lock when the page is hidden, then tells the page.
      if (!v) for (const s of sentinels) if (!s.released) s.drop();
      for (const cb of [...listeners]) cb();
    },
  };
  const makeSentinel = () => {
    const onRelease: Array<() => void> = [];
    const s = {
      released: false,
      release: async () => {
        if (s.released) return;
        s.released = true;
        for (const cb of onRelease) cb();
      },
      drop: () => void s.release(),
      addEventListener: (_t: 'release', cb: () => void) => void onRelease.push(cb),
    };
    sentinels.push(s);
    return s;
  };
  b.env = {
    wakeLock:
      opts.has === false
        ? undefined
        : {
            request: (type) => {
              assert.equal(type, 'screen');
              b.requests++;
              if (b.refuse) return Promise.reject(new DOMException('Not allowed', 'NotAllowedError'));
              if (b.slow) return new Promise((r) => pending.push(() => r(makeSentinel())));
              return Promise.resolve(makeSentinel());
            },
          },
    isVisible: () => b.visible,
    onVisibility: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
  return b;
}

const flush = () => new Promise<void>((r) => setImmediate(r));

test('acquire → held; hidden → the browser drops it (off); visible → taken again (held); release → let go', async () => {
  const b = fakeBrowser();
  const said: WakeStatus[] = [];
  const keeper = keepScreenAwake((s) => said.push(s), b.env);
  await flush();
  assert.deepEqual(said, ['asking', 'held']);
  assert.equal(b.requests, 1);

  b.show(false);
  await flush();
  assert.equal(said.at(-1), 'off', 'a dropped lock is never shown as held');
  assert.equal(b.requests, 1, 'nothing is asked while hidden');

  b.show(true);
  await flush();
  assert.equal(said.at(-1), 'held', 're-acquired on visible');
  assert.equal(b.requests, 2);

  keeper.release();
  await flush();
  assert.equal(said.at(-1), 'off');
  assert.ok(b.sentinels.every((s) => s.released), 'every lock is let go');
  assert.equal(b.listeners.size, 0, 'it stops listening');
  b.show(false);
  b.show(true);
  await flush();
  assert.equal(b.requests, 2, 'never taken again after release');
  keeper.release(); // twice is safe
});

test('no Wake Lock in this browser → unavailable at once, never held', () => {
  const b = fakeBrowser({ has: false });
  const said: WakeStatus[] = [];
  const keeper = keepScreenAwake((s) => said.push(s), b.env);
  assert.deepEqual(said, ['unavailable']);
  keeper.release();
  assert.deepEqual(said, ['unavailable']);
});

test('the browser refuses → refused, never held; it asks again when the page comes back', async () => {
  const b = fakeBrowser({ refuse: true });
  const said: WakeStatus[] = [];
  const keeper = keepScreenAwake((s) => said.push(s), b.env);
  await flush();
  assert.deepEqual(said, ['asking', 'refused']);
  b.show(false);
  b.refuse = false;
  b.show(true);
  await flush();
  assert.equal(said.at(-1), 'held');
  keeper.release();
  assert.ok(!said.slice(0, 2).includes('held'));
});

test('a lock that lands after release is let go at once and never reported as held', async () => {
  const b = fakeBrowser();
  b.slow = true;
  const said: WakeStatus[] = [];
  const keeper = keepScreenAwake((s) => said.push(s), b.env);
  keeper.release();
  b.land();
  await flush();
  assert.ok(!said.includes('held'));
  assert.ok(b.sentinels.length === 1 && b.sentinels[0]!.released);
});

test('started on a hidden page → off, and asks only once visible', async () => {
  const b = fakeBrowser({ visible: false });
  const said: WakeStatus[] = [];
  const keeper = keepScreenAwake((s) => said.push(s), b.env);
  await flush();
  assert.equal(b.requests, 0);
  assert.deepEqual(said, ['off']);
  b.show(true);
  await flush();
  assert.equal(said.at(-1), 'held');
  keeper.release();
});
