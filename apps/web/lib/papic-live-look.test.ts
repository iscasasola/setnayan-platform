// 📸 The host's look reaches an open camera (owner ruling 13 Dec 2026: "if in the middle of the event they changed the
// filter, everybody gets that filter"). These hold the refresher the camera develops every shot with
// (lib/papic-live-look.ts) and the camera's wiring to it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  createLookRefresher,
  watchLook,
  eventLookUrl,
  LOOK_STALE_MS,
  LOOK_RETRY_AFTER_FAIL_MS,
  LOOK_POLL_MS,
  LOOK_POLL_JITTER_MS,
} from './papic-live-look';
import type { PapicStyle } from './papic-photo-styles';

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

test('a look the host changes mid-session is the look the next shot develops with', async () => {
  const c = clock();
  let server: PapicStyle = 'ORIG';
  const changes: PapicStyle[] = [];
  const look = createLookRefresher({ initial: 'ORIG', read: async () => server, now: c.now, onChange: (s) => changes.push(s), log: () => {} });

  assert.equal(await look.forShot(), 'ORIG', 'fresh at open: no read, the page look');
  server = 'RETRO'; // the host picks a new look while the camera is open
  c.advance(LOOK_STALE_MS + 1);
  assert.equal(await look.forShot(), 'RETRO', 'a stale copy is re-read at the shutter');
  assert.equal(look.current(), 'RETRO');
  assert.deepEqual(changes, ['RETRO'], 'the live view is told once');
});

test('the poll and the visible-again read refresh the look too', async () => {
  let server: PapicStyle = 'ORIG';
  const look = createLookRefresher({ initial: 'ORIG', read: async () => server, log: () => {} });
  const listeners: Array<() => void> = [];
  const timers: Array<{ fn: () => void; ms: number }> = [];
  const doc = {
    visibilityState: 'hidden' as DocumentVisibilityState,
    addEventListener: (_: string, fn: () => void) => listeners.push(fn),
    removeEventListener: () => {},
  };
  const stop = watchLook(look, {
    doc: doc as never,
    random: () => 0.5,
    setTimer: (fn, ms) => timers.push({ fn, ms }),
    clearTimer: () => {},
  });
  assert.equal(timers[0]!.ms, LOOK_POLL_MS + LOOK_POLL_JITTER_MS / 2, 'jittered minute');

  server = 'MONO';
  timers[0]!.fn(); // a tick while hidden asks nothing
  await new Promise((r) => setImmediate(r));
  assert.equal(look.current(), 'ORIG');

  doc.visibilityState = 'visible';
  listeners[0]!(); // coming back to the camera
  await new Promise((r) => setImmediate(r));
  assert.equal(look.current(), server);
  stop();
});

test('a failed refresh keeps the previous look — never ORIG by accident — and logs', async () => {
  const c = clock();
  const logs: string[] = [];
  let mode: 'throw' | 'garbled' = 'throw';
  const look = createLookRefresher({
    initial: 'RETRO',
    read: async () => {
      if (mode === 'throw') throw new Error('offline');
      return 'NOT_A_LOOK';
    },
    now: c.now,
    log: (m) => logs.push(m),
  });
  c.advance(LOOK_STALE_MS + 1);
  assert.equal(await look.refresh(), 'RETRO');
  mode = 'garbled';
  assert.equal(await look.refresh(), 'RETRO', 'an unknown id is a failure, not a fall back to ORIG');
  assert.equal(await look.forShot(), 'RETRO', 'a shot right after a failure develops with the last look, without waiting');
  assert.equal(logs.length, 2);
  c.advance(LOOK_RETRY_AFTER_FAIL_MS);
  assert.equal(await look.forShot(), 'RETRO');
  assert.equal(logs.length, 3, 'after the back-off the shutter asks again');
});

test('a slow read never holds a shot past the wait — it develops with the cached look', async () => {
  const c = clock();
  const look = createLookRefresher({ initial: 'ORIG', read: () => new Promise(() => {}), now: c.now, log: () => {} });
  c.advance(LOOK_STALE_MS + 1);
  assert.equal(await look.forShot(5), 'ORIG');
});

test('one read in flight at a time', async () => {
  let reads = 0;
  const look = createLookRefresher({ initial: 'ORIG', read: async () => (reads++, 'RETRO'), log: () => {} });
  await Promise.all([look.refresh(), look.refresh(), look.refresh()]);
  assert.equal(reads, 1);
});

test('the seat camera asks with its claim token; the guest camera with its cookie', () => {
  assert.equal(eventLookUrl(null), '/api/papic/event-look');
  assert.equal(eventLookUrl('a b'), '/api/papic/event-look?seat=a%20b');
});

test('the camera develops each shot with the refreshed look and draws the live view from it', () => {
  const src = readFileSync(path.join(__dirname, '../app/papic/guest/_components/papic-guest-capture.tsx'), 'utf8');
  assert.match(src, /createLookRefresher\(/);
  assert.match(src, /watchLook\(look, \{ doc: document \}\)/);
  assert.match(src, /lookRef\.current\.forShot\(\)/, 'the shutter asks the refresher for the shot look');
  assert.match(src, /developCanvas\(canvas, style,/, 'the develop step uses the resolved shot look');
  assert.match(src, /filter: liveViewFilter\(liveStyle\)/, 'the live view follows the refreshed look');
  assert.doesNotMatch(src, /liveViewFilter\(eventStyle\)/, 'not the load-time prop');
});

test('the reader keeps a failed read a failure, and a seat is checked under its claimer', () => {
  const src = readFileSync(path.join(__dirname, '../app/api/papic/event-look/route.ts'), 'utf8');
  assert.match(src, /readGuestSession\(\)/);
  assert.match(src, /claim_qr_token/);
  assert.match(src, /claimer_user_id !== userId/);
  assert.match(src, /'unreadable' \}, 500/);
});
