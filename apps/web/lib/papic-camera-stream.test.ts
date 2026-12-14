/**
 * papic-camera-stream.test.ts — the Papic camera keeps cool (owner 4 Dec 2026,
 * "the phone is overheating when camera is open"):
 *
 *   1. the live view asks for ≤30 fps at the same QHD ideal, and a camera that
 *      refuses the `max` (OverconstrainedError) is asked once more without it;
 *   2. the camera rests while the page is hidden and wakes when it returns —
 *      one stream at a time, a recording clip stopped (and its close waited
 *      for) before the rest, the lens the guest chose kept;
 *   3. the plain look (ORIG) previews with no filter, and its photo pass stays.
 *
 * `navigator.mediaDevices` and `document.visibilityState` are faked on the
 * globals, and the "page" below follows `usePapicCamera`'s own shape: its
 * acquire runs while `enabled && !resting`, its cleanup stops the tracks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PAPIC_LIVE_VIEW_FPS,
  PAPIC_REST_HOLD_POLL_MS,
  openPapicStream,
  papicVideoConstraints,
  restWhileHidden,
} from '@/lib/papic-camera-stream';
import { PAPIC_STYLES, cssPreviewFilter, liveViewFilter } from '@/lib/papic-photo-styles';
import { stripComments } from '@/lib/strip-comments';

// ── fakes ────────────────────────────────────────────────────────────────────

class Target {
  private ls = new Map<string, Set<() => void>>();
  addEventListener(type: string, l: () => void) {
    if (!this.ls.has(type)) this.ls.set(type, new Set());
    this.ls.get(type)!.add(l);
  }
  removeEventListener(type: string, l: () => void) {
    this.ls.get(type)?.delete(l);
  }
  emit(type: string) {
    for (const l of [...(this.ls.get(type) ?? [])]) l();
  }
  count(type: string) {
    return this.ls.get(type)?.size ?? 0;
  }
}

class FakeTrack {
  readyState: 'live' | 'ended' = 'live';
  stop() {
    this.readyState = 'ended';
  }
}

class FakeStream {
  tracks = [new FakeTrack()];
  getTracks() {
    return this.tracks;
  }
  getVideoTracks() {
    return this.tracks;
  }
}

class FakeDoc extends Target {
  visibilityState: 'visible' | 'hidden' = 'visible';
  setVisibility(v: 'visible' | 'hidden') {
    this.visibilityState = v;
    this.emit('visibilitychange');
  }
}

/** A clock whose timers run only when the test moves it. */
class Clock {
  t = 0;
  private timers: Array<{ at: number; fn: () => void; id: number }> = [];
  private next = 1;
  setTimeout = (fn: () => void, ms: number) => {
    const id = this.next++;
    this.timers.push({ at: this.t + ms, fn, id });
    return id;
  };
  clearTimeout = (h: unknown) => {
    this.timers = this.timers.filter((x) => x.id !== h);
  };
  advance(ms: number) {
    const end = this.t + ms;
    for (;;) {
      this.timers.sort((a, b) => a.at - b.at);
      const due = this.timers[0];
      if (!due || due.at > end) break;
      this.timers.shift();
      this.t = due.at;
      due.fn();
    }
    this.t = end;
  }
}

type Ask = { constraints: MediaStreamConstraints; stream: FakeStream };

/** A fake `navigator.mediaDevices`: records every ask; `refuse` decides what fails. */
function fakeMediaDevices(refuse: (c: MediaStreamConstraints) => Error | null = () => null) {
  const asks: Ask[] = [];
  const md = {
    asks,
    live: () => asks.filter((a) => a.stream.tracks.some((t) => t.readyState === 'live')).length,
    getUserMedia: async (constraints: MediaStreamConstraints) => {
      const err = refuse(constraints);
      if (err) {
        asks.push({ constraints, stream: Object.assign(new FakeStream(), { tracks: [] }) });
        throw err;
      }
      const stream = new FakeStream();
      asks.push({ constraints, stream });
      return stream as unknown as MediaStream;
    },
  };
  return md;
}

function domError(name: string): Error {
  const e = new Error(name);
  e.name = name;
  return e;
}

const video = (c: MediaStreamConstraints) => c.video as MediaTrackConstraints & { frameRate?: { ideal?: number; max?: number } };
const flush = () => new Promise<void>((r) => setImmediate(r));

/** Install fake `document`, `window` and `navigator.mediaDevices` globals for one test. */
function withGlobals(md: ReturnType<typeof fakeMediaDevices>) {
  const doc = new FakeDoc();
  const win = Object.assign(new Target(), {
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (h: number) => clearTimeout(h),
  });
  const g = globalThis as Record<string, unknown>;
  const saved = {
    document: Object.getOwnPropertyDescriptor(g, 'document'),
    window: Object.getOwnPropertyDescriptor(g, 'window'),
    navigator: Object.getOwnPropertyDescriptor(g, 'navigator'),
  };
  Object.defineProperty(g, 'document', { value: doc, configurable: true, writable: true });
  Object.defineProperty(g, 'window', { value: win, configurable: true, writable: true });
  Object.defineProperty(g, 'navigator', { value: { mediaDevices: md }, configurable: true, writable: true });
  const restore = () => {
    for (const k of ['document', 'window', 'navigator'] as const) {
      const d = saved[k];
      if (d) Object.defineProperty(g, k, d);
      else delete g[k];
    }
  };
  return { doc, win, restore };
}

/**
 * The page, in `usePapicCamera`'s shape: one acquire while `enabled && !resting`
 * (through `navigator.mediaDevices.getUserMedia`, as the hook asks), its
 * cleanup stops the tracks, and `restWhileHidden` drives `resting`.
 */
function papicPage(opts: { isHeld?: () => boolean; stopTake?: () => void; env?: Parameters<typeof restWhileHidden>[0]['env'] }) {
  let stream: MediaStream | null = null;
  let resting = false;
  let cancelled = false;
  const page = {
    rests: 0,
    wakes: 0,
    get resting() {
      return resting;
    },
    get stream() {
      return stream;
    },
    async acquire() {
      cancelled = false;
      const nav = (globalThis as { navigator: { mediaDevices: { getUserMedia: (c: MediaStreamConstraints) => Promise<MediaStream> } } }).navigator;
      const s = await openPapicStream((c) => nav.mediaDevices.getUserMedia(c), { facing: 'environment', deviceId: null });
      if (cancelled) s.getTracks().forEach((t) => t.stop());
      else stream = s;
    },
    cleanup() {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
    },
  };
  const dispose = restWhileHidden({
    isHeld: opts.isHeld ?? (() => false),
    stopTake: opts.stopTake ?? (() => {}),
    rest: () => {
      page.rests++;
      resting = true;
      page.cleanup(); // the effect re-runs with resting → its cleanup stops the tracks
    },
    wake: () => {
      page.wakes++;
      resting = false;
      void page.acquire(); // the effect re-runs with !resting → acquire again
    },
    env: opts.env,
  });
  return { page, dispose };
}

// ── 1 · ≤30 fps, same stills ─────────────────────────────────────────────────

test('the live view asks for at most 30 fps, at the same QHD ideal', () => {
  const capped = papicVideoConstraints({ facing: 'environment', deviceId: null, capped: true }) as Record<string, unknown>;
  assert.deepEqual(capped.frameRate, { ideal: PAPIC_LIVE_VIEW_FPS, max: PAPIC_LIVE_VIEW_FPS });
  assert.equal(PAPIC_LIVE_VIEW_FPS, 30);
  // Owner 2026-07-14 (sharp stills): the resolution stays an `ideal` 2560×1440 — never exact, never lower.
  assert.deepEqual(capped.width, { ideal: 2560 });
  assert.deepEqual(capped.height, { ideal: 1440 });
  assert.deepEqual(capped.facingMode, { ideal: 'environment' });
  const device = papicVideoConstraints({ facing: 'user', deviceId: 'wide-1', capped: true }) as Record<string, unknown>;
  assert.deepEqual(device.deviceId, { exact: 'wide-1' });
  assert.deepEqual(device.width, { ideal: 2560 });
  assert.equal('facingMode' in device, false);
  const loose = papicVideoConstraints({ facing: 'environment', deviceId: null, capped: false }) as Record<string, unknown>;
  assert.deepEqual(loose.frameRate, { ideal: PAPIC_LIVE_VIEW_FPS }, 'the retry keeps the ideal, drops only the max');
});

test('a camera that takes the cap opens once, with sound, capped', async () => {
  const md = fakeMediaDevices();
  await openPapicStream((c) => md.getUserMedia(c), { facing: 'environment', deviceId: null });
  assert.equal(md.asks.length, 1);
  assert.equal(md.asks[0]!.constraints.audio, true);
  assert.equal(video(md.asks[0]!.constraints).frameRate?.max, 30);
});

test('a camera that refuses the max (OverconstrainedError) is asked once more without it', async () => {
  const md = fakeMediaDevices((c) => (video(c).frameRate?.max ? domError('OverconstrainedError') : null));
  const s = await openPapicStream((c) => md.getUserMedia(c), { facing: 'environment', deviceId: null });
  assert.ok(s, 'the guest still gets a camera');
  assert.equal(md.asks.length, 2);
  assert.equal(video(md.asks[0]!.constraints).frameRate?.max, 30);
  assert.equal(video(md.asks[1]!.constraints).frameRate?.max, undefined);
  assert.equal(video(md.asks[1]!.constraints).frameRate?.ideal, 30);
  assert.equal(md.asks[1]!.constraints.audio, true, 'the retry keeps the sound');
  assert.equal(md.live(), 1, 'one stream, never two');
});

test('a denied mic falls back to video only — still capped — and other refusals are not retried uncapped', async () => {
  const md = fakeMediaDevices((c) => (c.audio ? domError('NotAllowedError') : null));
  await openPapicStream((c) => md.getUserMedia(c), { facing: 'environment', deviceId: null });
  assert.deepEqual(
    md.asks.map((a) => [a.constraints.audio, video(a.constraints).frameRate?.max]),
    [
      [true, 30],
      [false, 30],
    ],
  );
});

test('no camera at all still fails (the page shows its shipped camera error)', async () => {
  const md = fakeMediaDevices(() => domError('NotFoundError'));
  await assert.rejects(openPapicStream((c) => md.getUserMedia(c), { facing: 'environment', deviceId: null }));
});

// ── 2 · rest while hidden, wake on return ────────────────────────────────────

test('hidden → the camera stops; visible → it comes back once, never two streams', async () => {
  const md = fakeMediaDevices();
  const g = withGlobals(md);
  try {
    let stopped = 0;
    const { page, dispose } = papicPage({ stopTake: () => stopped++ });
    await page.acquire();
    assert.equal(md.live(), 1);

    g.doc.setVisibility('hidden');
    assert.equal(stopped, 1, 'a recording clip is asked to stop first');
    assert.equal(page.rests, 1);
    assert.equal(md.live(), 0, 'no live camera while hidden');
    assert.equal(md.asks.length, 1, 'nothing opened while hidden');

    g.doc.setVisibility('hidden'); // a repeat is not a second rest
    assert.equal(page.rests, 1);

    g.doc.setVisibility('visible');
    await flush();
    assert.equal(page.wakes, 1);
    assert.equal(md.asks.length, 2, 'one new open on return');
    assert.equal(md.live(), 1, 'exactly one live stream');
    assert.equal(video(md.asks[1]!.constraints).frameRate?.max, 30, 'the wake asks the same way');

    g.doc.setVisibility('visible'); // already awake — nothing more
    await flush();
    assert.equal(md.asks.length, 2);
    dispose();
    assert.equal(g.doc.count('visibilitychange'), 0);
    assert.equal(g.win.count('pagehide'), 0);
    assert.equal(g.win.count('pageshow'), 0);
  } finally {
    g.restore();
  }
});

test('pagehide rests the camera; pageshow wakes it', async () => {
  const md = fakeMediaDevices();
  const g = withGlobals(md);
  try {
    const { page, dispose } = papicPage({});
    await page.acquire();
    g.win.emit('pagehide');
    assert.equal(md.live(), 0);
    g.win.emit('pageshow');
    await flush();
    assert.equal(page.wakes, 1);
    assert.equal(md.live(), 1);
    dispose();
  } finally {
    g.restore();
  }
});

test('a clip recording when the page hides is stopped, and the camera waits for it to close', async () => {
  const md = fakeMediaDevices();
  const g = withGlobals(md);
  const clock = new Clock();
  try {
    let recording = true;
    let closing = false;
    const { page, dispose } = papicPage({
      isHeld: () => recording || closing,
      // the page's stopRecording: the recorder stops, its onstop draws the poster from the live camera
      stopTake: () => {
        if (recording) {
          recording = false;
          closing = true;
        }
      },
      env: { doc: g.doc, win: g.win, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout },
    });
    await page.acquire();
    g.doc.setVisibility('hidden');
    assert.equal(recording, false, 'the clip is stopped (saved), not cut');
    assert.equal(md.live(), 1, 'the camera stays on while the clip closes — its poster is the last live frame');
    clock.advance(PAPIC_REST_HOLD_POLL_MS * 3);
    assert.equal(md.live(), 1);
    closing = false; // onstop has drawn the poster and handed the clip to the queue
    clock.advance(PAPIC_REST_HOLD_POLL_MS);
    assert.equal(page.rests, 1);
    assert.equal(md.live(), 0);
    dispose();
  } finally {
    g.restore();
  }
});

test('back before the take closed → no rest, no reopen (the shipped watch keeps it)', async () => {
  const md = fakeMediaDevices();
  const g = withGlobals(md);
  const clock = new Clock();
  try {
    let held = true;
    const { page, dispose } = papicPage({
      isHeld: () => held,
      env: { doc: g.doc, win: g.win, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout },
    });
    await page.acquire();
    g.doc.setVisibility('hidden');
    g.doc.setVisibility('visible');
    held = false;
    clock.advance(PAPIC_REST_HOLD_POLL_MS * 5);
    assert.equal(page.rests, 0);
    assert.equal(page.wakes, 0);
    assert.equal(md.asks.length, 1);
    assert.equal(md.live(), 1);
    dispose();
  } finally {
    g.restore();
  }
});

test('opened in a hidden tab → rests at once; disposing never wakes', async () => {
  const md = fakeMediaDevices();
  const g = withGlobals(md);
  try {
    g.doc.visibilityState = 'hidden';
    const { page, dispose } = papicPage({});
    assert.equal(page.rests, 1);
    dispose();
    g.doc.setVisibility('visible');
    await flush();
    assert.equal(page.wakes, 0, 'a disposed watch does nothing');
    assert.equal(md.asks.length, 0);
  } finally {
    g.restore();
  }
});

// ── the hook and the cameras are wired to it (source guards) ────────────────

const WEB = join(__dirname, '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const HOOK = src('lib/use-papic-camera.ts');
const GUEST = src('app/papic/guest/_components/papic-guest-capture.tsx');
const SUPPLIER = src('app/vendor-dashboard/on-the-day/live/[eventId]/_components/papic-capture-controller.tsx');

test('usePapicCamera opens through openPapicStream and rests through restWhileHidden', () => {
  assert.match(HOOK, /openPapicStream\(\s*\(c\)\s*=>\s*navigator\.mediaDevices\.getUserMedia\(c\)/);
  // Two asks, each named: the camera stream, and the mic for ONE clip (sound only — the guest camera's idle
  // viewfinder holds no mic, owner 5 Dec 2026; lib/the-idle-papic-camera-does-nothing-per-frame.test.ts).
  assert.match(HOOK, /openClipSoundTrack\(\s*\(c\)\s*=>\s*navigator\.mediaDevices\.getUserMedia\(c\)/);
  assert.equal((HOOK.match(/\bgetUserMedia\s*\(/g) ?? []).length, 2, 'the camera, and the clip sound — no third ask');
  assert.match(HOOK, /restWhileHidden\(\{/);
  assert.match(HOOK, /if \(!enabled \|\| resting\) \{/, 'the acquire stands down while resting');
  assert.match(HOOK, /\[enabled, resting, facing, targetDeviceId, probeLenses, revival, soundForClipsOnly\]/, 'and comes back with the same facing + device');
  assert.match(HOOK, /rest: \(\) => setResting\(true\)/);
  assert.match(HOOK, /wake: \(\) => setResting\(false\)/);
  // Sabotage: a hook that ignores `resting` would keep the camera hot.
  assert.doesNotMatch(HOOK.replace('|| resting', ''), /if \(!enabled \|\| resting\) \{/);
});

test('every Papic camera stops its clip before it rests, and holds the rest while the clip closes', () => {
  for (const [name, code] of [
    ['guest camera', GUEST],
    ['supplier camera', SUPPLIER],
  ] as const) {
    const at = code.search(/(?<!function\s)\busePapicCamera\(\{/);
    assert.ok(at >= 0, `${name}: no usePapicCamera call`);
    const args = code.slice(at, code.indexOf('});', at));
    assert.match(args, /\bonRest\s*:/, `${name}: no onRest`);
    assert.match(args, /\bholdRestart\s*:/, `${name}: no holdRestart`);
  }
  assert.match(GUEST, /onRest: \(\) => \{\s*if \(recordingRef\.current\) stopRecording\('rest'\);/);
  assert.match(GUEST, /holdRestart: \(\) => recordingRef\.current \|\| clipClosingRef\.current/);
  assert.match(SUPPLIER, /onRest: \(\) => stopClip\(\)/);
});

// ── 3 · ORIG draws no live filter ────────────────────────────────────────────

test('the plain look previews with no filter; every other look keeps its preview', () => {
  assert.equal(liveViewFilter('ORIG'), 'none');
  for (const s of PAPIC_STYLES.filter((x) => x.id !== 'ORIG')) {
    assert.equal(liveViewFilter(s.id), s.cssPreview, `${s.id} keeps its live look`);
  }
  // The look's own CSS string is unchanged (the Kwento export draws with it).
  assert.notEqual(cssPreviewFilter('ORIG'), 'none');
});

test('the guest live <video> reads liveViewFilter, and the ORIG photo pass still runs', () => {
  // The live view follows the host's CURRENT look (lib/papic-live-look.ts, owner 13 Dec 2026), not the load-time prop.
  assert.match(GUEST, /filter: liveViewFilter\(liveStyle\)/);
  assert.doesNotMatch(GUEST, /filter: cssPreviewFilter\(/);
  const styles = src('lib/papic-photo-styles.ts');
  assert.match(styles, /case 'ORIG':/, 'the captured photo still runs the exact ORIG pipeline');
  assert.doesNotMatch(readFileSync(join(WEB, 'lib/papic-photo-styles.ts'), 'utf8'), /zero CPU/);
});
