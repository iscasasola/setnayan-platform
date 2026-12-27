import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CINE_ASPECT } from '../papic-photo-styles';
import {
  BOOTH_FRAMES,
  DEFAULT_BOOTH_FRAME,
  DEFAULT_ROAMING_FRAME,
  boothFrameLine,
  boothFrameOf,
  cinePicture,
  isBoothFrameKey,
  namesInTwo,
  poseCrop,
  printedAddress,
} from './frames';

test('the frame decides the poses: a strip takes three, a 4×6 takes one (owner 27 Dec 2026)', () => {
  for (const f of BOOTH_FRAMES) {
    assert.equal(f.poses, f.size === '2x6' ? 3 : 1, f.key);
    assert.equal(f.openings.length, f.poses);
    const sides = [f.width, f.height].sort((a, b) => a - b);
    assert.deepEqual(sides, f.size === '2x6' ? [600, 1800] : [1200, 1800], `${f.key} is not its paper at 300 dpi`);
    for (const o of f.openings) {
      assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= f.width && o.y + o.h <= f.height, `${f.key} opening leaves the paper`);
      assert.ok(Math.abs(o.w / o.h - f.poseAspect) < 1e-9);
    }
  }
  assert.equal(new Set(BOOTH_FRAMES.map((f) => f.key)).size, BOOTH_FRAMES.length);
});

test('an unknown frame falls back, never crashes a booth', () => {
  assert.equal(boothFrameOf('nope').key, DEFAULT_BOOTH_FRAME);
  assert.equal(boothFrameOf(null, DEFAULT_ROAMING_FRAME).key, DEFAULT_ROAMING_FRAME);
  assert.equal(boothFrameOf('capiz').key, 'capiz');
  assert.equal(boothFrameOf(DEFAULT_ROAMING_FRAME).poses, 1, 'a photoman takes one photo per press');
  assert.ok(isBoothFrameKey('garden') && !isBoothFrameKey('Garden') && !isBoothFrameKey(undefined));
  assert.equal(boothFrameLine(boothFrameOf('black_tie')), 'Strip · 3 poses');
  assert.equal(boothFrameLine(boothFrameOf('garden')), '4×6 · 1 pose');
});

test('a pose fills its opening: right shape, inside the photo, as much of it as fits', () => {
  for (const [w, h] of [[4032, 3024], [3024, 4032], [1920, 1080], [500, 500]] as const) {
    for (const f of BOOTH_FRAMES) {
      const c = poseCrop(w, h, f.poseAspect);
      assert.ok(Math.abs(c.w / c.h - f.poseAspect) < 1e-6);
      assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= w + 1e-6 && c.y + c.h <= h + 1e-6);
      assert.ok(Math.abs(c.w - w) < 1e-6 || Math.abs(c.h - h) < 1e-6, 'one side is used whole');
    }
  }
  assert.equal(poseCrop(100, 200, 1, 0).y, 0);
  assert.equal(poseCrop(100, 200, 1, 1).y, 100);
  assert.deepEqual(poseCrop(0, 0, 1), { x: 0, y: 0, w: 0, h: 0 });
});

test('Cine: the bars go, the picture stays', () => {
  const [w, h] = [2400, 1800];
  const bar = Math.floor((h - w / CINE_ASPECT) / 2);
  const p = cinePicture(w, h);
  assert.ok(p.y >= bar && p.y - bar <= 8, 'the whole bar and only a few rows more');
  assert.equal(p.y * 2 + p.h, h);
  assert.equal(p.w, w);
  assert.deepEqual(cinePicture(1200, 1800), { x: 0, y: 0, w: 1200, h: 1800 }, 'a standing photo has no bars');
  assert.deepEqual(cinePicture(2400, 900), { x: 0, y: 0, w: 2400, h: 900 }, 'already wider than Cine');
});

test('names break before the “&”, else near the middle; one word does not', () => {
  assert.deepEqual(namesInTwo('Maria  Consolacion & Jose Emmanuel'), ['Maria Consolacion', '& Jose Emmanuel']);
  assert.deepEqual(namesInTwo('Ana and Ben'), ['Ana', 'and Ben']);
  assert.deepEqual(namesInTwo('Santos Family Reunion'), ['Santos Family', 'Reunion']);
  assert.equal(namesInTwo('Bernadette'), null);
});

test('the printed address is the plain one', () => {
  assert.equal(printedAddress('https://www.setnayan.com/lenslight/?via=photo'), 'setnayan.com/lenslight');
  assert.equal(printedAddress(''), '');
});
