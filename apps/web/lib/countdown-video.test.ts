/**
 * countdown-video.test.ts — ⏳ THE EVENT ULTRA COUNTDOWN VIDEO'S TIMELINE HOLDS THE OWNER'S MATHS (7 Dec 2026).
 *
 *   (1) 60 photos × one swap every 5 s: 60 landings, each photo once, one landing every 5 s after the deal, the last one
 *       before the last-10-s dim, the oldest print always the one replaced.
 *   (2) Fewer photos repeat in order; the board never shows the same photo twice at once (from the 30-photo floor).
 *   (3) The clock: 5:00 for the first second, M:SS down to 0:11, then the last-10-s switch (10…1, the photos dimming
 *       over one second), then the at-0 frame (the names) and the names' hold to the end of the file.
 *   (4) The three shapes: their sizes, print counts (5 · 4 · 3) and places inside the frame; the tilt is −4°…+4° and
 *       the same rule as the shipped polaroid wall.
 *   (5) The look's inputs: the ground falls back to ivory, the couple's line is optional with no default, the names
 *       are the event's own.
 *   (6) The engine: the countdown's length is its own cap, never the reel's; the reel's own output is unchanged.
 *
 * Sabotage (7 Dec 2026, each restored, then all green): `SWAP_EVERY_SEC = 4` → (1) red; `secondsLeft` with floor in
 * place of ceil → (3) red; `REEL_OUTPUT` height 1080 → (6) red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  COUNTDOWN_LOOK,
  COUNTDOWN_PHOTOS_ASKED,
  COUNTDOWN_PHOTOS_MIN,
  COUNTDOWN_SECONDS,
  COUNTDOWN_SHAPES,
  COUNTDOWN_SHAPE_ORDER,
  COUNTDOWN_VIDEO_FPS,
  COUNTDOWN_VIDEO_SEC,
  FINAL_COUNT_SEC,
  NAMES_HOLD_SEC,
  PRINT_ASPECT,
  SWAP_ANIM_SEC,
  SWAP_EVERY_SEC,
  boardAt,
  cleanCaption,
  clockAt,
  countdownFrameCount,
  countdownGround,
  countdownRun,
  formatClock,
  frameTime,
  namesAtZero,
  photosOnBoard,
  printTiltDeg,
  secondsLeft,
} from './countdown-video';
import { REEL_OUTPUT, paintedVideoShapeError } from './reel-render';

test('(1) 60 photos × 5 s: 60 landings, each photo once, one swap every 5 s, all before the dim', () => {
  assert.equal(COUNTDOWN_PHOTOS_ASKED * SWAP_EVERY_SEC, COUNTDOWN_SECONDS, '60 × 5 s = 300 s = 5 minutes');
  for (const shape of COUNTDOWN_SHAPE_ORDER) {
    const prints = COUNTDOWN_SHAPES[shape].slots.length;
    const run = countdownRun(prints, 60);
    assert.equal(run.length, 60, shape);
    assert.deepEqual(
      run.map((a) => a.photo),
      Array.from({ length: 60 }, (_, i) => i),
      `${shape}: each photo exactly once, in the couple's order`,
    );
    // The deal fills the board inside the first second.
    for (const a of run.slice(0, prints)) assert.ok(a.at < 2, `${shape}: print ${a.k} is dealt at the start`);
    // After the deal, exactly one landing every 5 s.
    const swaps = run.slice(prints).map((a) => a.at);
    swaps.forEach((at, i) => assert.equal(at, SWAP_EVERY_SEC * (i + 1), `${shape}: swap ${i + 1} lands at ${at}s`));
    // Every photo lands before the last-10-s dim.
    assert.ok(run[59]!.at < COUNTDOWN_SECONDS - FINAL_COUNT_SEC, `${shape}: the last photo lands before the dim`);
    // A new print always replaces the OLDEST on the board.
    for (const a of run.slice(prints)) {
      const before = boardAt(a.at - 0.01, run, prints);
      const oldest = before.reduce((m, p) => (p.current.at < m.current.at ? p : m));
      assert.equal(a.slot, oldest.slot, `${shape}: landing ${a.k} replaces the oldest print`);
    }
  }
});

test('(1b) one print moves at a time: the rest stay still', () => {
  const run = countdownRun(5, 60);
  // After the opening deal (a quick cascade), never more than one print in motion.
  for (let t = 2.5; t < COUNTDOWN_SECONDS - FINAL_COUNT_SEC; t += 0.25) {
    const landing = boardAt(t, run, 5).filter((p) => p.landing < 1);
    assert.ok(landing.length <= 1, `at ${t}s at most one print is landing`);
  }
  // Mid-swap: the new print is drawn over the one it covers, which is still fading under it.
  const mid = boardAt(SWAP_EVERY_SEC + SWAP_ANIM_SEC / 2, run, 5);
  const moving = mid.find((p) => p.landing < 1)!;
  assert.equal(moving.current.k, 5);
  assert.equal(moving.previous?.k, 0);
  assert.equal(mid[mid.length - 1], moving, 'the landing print is drawn last (on top)');
});

test('(2) fewer photos repeat in order; the board never doubles a photo (from the floor of 30)', () => {
  assert.equal(COUNTDOWN_PHOTOS_MIN, 30);
  const run = countdownRun(5, 30);
  assert.equal(run.length, 60);
  assert.equal(run[30]!.photo, 0);
  assert.equal(run[59]!.photo, 29);
  for (const shape of COUNTDOWN_SHAPE_ORDER) {
    const prints = COUNTDOWN_SHAPES[shape].slots.length;
    const r = countdownRun(prints, COUNTDOWN_PHOTOS_MIN);
    for (let t = 0; t < COUNTDOWN_SECONDS; t += 0.5) {
      const photos = boardAt(t, r, prints).flatMap((p) => [p.current.photo, ...(p.previous ? [p.previous.photo] : [])]);
      assert.equal(new Set(photos).size, photos.length, `${shape} at ${t}s: no photo twice`);
    }
  }
  assert.deepEqual(countdownRun(5, 0), []);
  // Memory: a frame holds only what it draws.
  for (let t = 0; t < COUNTDOWN_SECONDS; t += 1) assert.ok(photosOnBoard(t, run, 5).size <= 6);
});

test('(3) the clock: 5:00, M:SS, the last-10-s switch, the at-0 frame', () => {
  assert.deepEqual(formatClock(300), { text: '5:00', minutes: '5', seconds: '00' });
  assert.equal(formatClock(61).text, '1:01');
  assert.equal(formatClock(9).text, '0:09');

  const start = clockAt(0);
  assert.equal(start.phase, 'clock');
  assert.equal(start.phase === 'clock' && start.text, '5:00');
  assert.equal(clockAt(0.99).phase === 'clock' && (clockAt(0.99) as { text: string }).text, '5:00', '5:00 holds for the first second');
  assert.equal((clockAt(1) as { text: string }).text, '4:59');
  assert.equal((clockAt(60) as { text: string }).text, '4:00');
  assert.equal(secondsLeft(289.99), 11);
  const last = clockAt(289.99);
  assert.equal(last.phase, 'clock');
  assert.equal((last as { text: string }).text, '0:11');
  assert.equal(start.lineLeft, 1, 'the gold line starts full');
  assert.ok(Math.abs(clockAt(150).lineLeft - 0.5) < 1e-9, 'and is half gone at 2:30');

  // The last-10-s switch.
  const ten = clockAt(COUNTDOWN_SECONDS - FINAL_COUNT_SEC);
  assert.equal(ten.phase, 'final');
  assert.equal(ten.phase === 'final' && ten.number, 10);
  assert.equal(ten.dim, 0, 'the dim starts at 10');
  assert.equal(clockAt(290.5).dim, 0.5);
  assert.equal(clockAt(291).dim, 1, 'the photos are gone one second in');
  const numbers: number[] = [];
  for (let t = 290; t < 300; t += 1) {
    const f = clockAt(t + 0.5);
    assert.equal(f.phase, 'final');
    if (f.phase === 'final') numbers.push(f.number);
  }
  assert.deepEqual(numbers, [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal((clockAt(299.999) as { number: number }).number, 1);

  // The at-0 frame and the names' hold.
  assert.equal(clockAt(COUNTDOWN_SECONDS).phase, 'names');
  assert.equal(clockAt(COUNTDOWN_VIDEO_SEC - 0.01).phase, 'names');
  assert.equal(COUNTDOWN_VIDEO_SEC, COUNTDOWN_SECONDS + NAMES_HOLD_SEC);

  // Frames.
  assert.equal(countdownFrameCount(), COUNTDOWN_VIDEO_SEC * COUNTDOWN_VIDEO_FPS);
  assert.equal(frameTime(COUNTDOWN_SECONDS * COUNTDOWN_VIDEO_FPS), COUNTDOWN_SECONDS, 'frame 9000 is the at-0 frame');
  assert.equal(clockAt(frameTime(COUNTDOWN_SECONDS * COUNTDOWN_VIDEO_FPS - 1)).phase, 'final', 'the frame before it says 1');
});

test('(4) the three shapes: sizes, print counts and places', () => {
  assert.deepEqual(COUNTDOWN_SHAPE_ORDER, ['16:9', '4:3', '9:16']);
  const want = { '16:9': [1920, 1080, 5], '4:3': [1440, 1080, 4], '9:16': [1080, 1920, 3] } as const;
  for (const shape of COUNTDOWN_SHAPE_ORDER) {
    const s = COUNTDOWN_SHAPES[shape];
    assert.deepEqual([s.width, s.height, s.slots.length], want[shape], shape);
    const short = Math.min(s.width, s.height);
    const pw = s.printWidth * short;
    const ph = pw * PRINT_ASPECT;
    for (const slot of s.slots) {
      // Inside the frame (a few px of tilt may cross the edge).
      assert.ok(slot.cx * s.width - pw / 2 > -0.05 * pw, `${shape} left`);
      assert.ok(slot.cx * s.width + pw / 2 < s.width + 0.05 * pw, `${shape} right`);
      assert.ok(slot.cy * s.height - ph / 2 > -0.05 * ph, `${shape} top`);
      assert.ok(slot.cy * s.height + ph / 2 < s.height + 0.05 * ph, `${shape} bottom`);
    }
  }
  const tilts = Array.from({ length: 60 }, (_, k) => printTiltDeg(k));
  assert.ok(tilts.every((d) => d >= -4 && d <= 4), 'tilt is −4°…+4°');
  assert.ok(new Set(tilts).size > 4, 'and varies');
  assert.equal(printTiltDeg(7), printTiltDeg(7), 'deterministic');
  const wall = readFileSync(join(__dirname, '..', 'app', 'wall', '[eventId]', '_components', 'wall-projection.tsx'), 'utf8');
  assert.match(wall, /\(\(i \* 41\) % 9\) - 4/, 'the same tilt rule as the shipped polaroid wall');
});

test('(5) the ground, the couple’s line and the names', () => {
  assert.equal(countdownGround(null), COUNTDOWN_LOOK.ivory);
  assert.equal(countdownGround('not a colour'), COUNTDOWN_LOOK.ivory);
  assert.equal(countdownGround(' #a3b18a '), '#A3B18A');
  assert.equal(cleanCaption(''), null, 'no default line');
  assert.equal(cleanCaption('   '), null);
  assert.equal(cleanCaption(null), null);
  assert.equal(cleanCaption('  before   we begin '), 'before we begin');
  assert.ok((cleanCaption('x'.repeat(200)) ?? '').length <= 40);
  assert.deepEqual(namesAtZero(['Ana', ' Miguel ']), ['Ana', 'Miguel']);
  assert.deepEqual(namesAtZero(['Bea', null]), ['Bea']);
  assert.deepEqual(namesAtZero([]), []);
  // The locked colours.
  assert.equal(COUNTDOWN_LOOK.atelierGold, '#A9834B');
  assert.equal(COUNTDOWN_LOOK.espresso, '#2C2A29');
  assert.equal(COUNTDOWN_LOOK.deepGold, '#8C6932');
  assert.equal(COUNTDOWN_LOOK.ruleGold, '#CBA766');
  assert.equal(COUNTDOWN_LOOK.ivory, '#F7F4EE');
});

test('(6) the engine: the countdown has its own cap; the reel output is unchanged', () => {
  // The reel engine's own output is exactly what Guest Stories / Patiktok always made.
  assert.deepEqual({ ...REEL_OUTPUT }, { width: 1080, height: 1920, fps: 30, bitrate: 6_000_000 });
  for (const shape of COUNTDOWN_SHAPE_ORDER) {
    const s = COUNTDOWN_SHAPES[shape];
    assert.equal(
      paintedVideoShapeError({ width: s.width, height: s.height, durationSec: COUNTDOWN_VIDEO_SEC, maxDurationSec: COUNTDOWN_VIDEO_SEC, fps: COUNTDOWN_VIDEO_FPS }),
      null,
      `${shape}: a 5-minute render is allowed on the painted path`,
    );
  }
  assert.ok(paintedVideoShapeError({ width: 1920, height: 1080, durationSec: 400, maxDurationSec: COUNTDOWN_VIDEO_SEC, fps: 30 }));
  assert.ok(paintedVideoShapeError({ width: 1921, height: 1080, durationSec: 10, maxDurationSec: 30, fps: 30 }));

  // The painted path never falls back to a webm: a browser without H.264 is told to use a laptop in Chrome.
  const src = readFileSync(join(__dirname, 'reel-render.ts'), 'utf8');
  const painted = src.slice(src.indexOf('export async function renderPaintedVideo'));
  assert.doesNotMatch(painted, /MediaRecorder/);
  assert.match(src, /Open this on a laptop in Chrome/);
  // And renderReel never reaches the painted path.
  const reel = src.slice(src.indexOf('export async function renderReel'), src.indexOf('// Shared helpers'));
  assert.doesNotMatch(reel, /renderPaintedVideo/);
});
