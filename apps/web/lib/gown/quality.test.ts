/** 👗 gown/quality: Auto / Sharp / Battery saver (Carmina quality, specs PR #23). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canvasDpr } from '@/lib/phone-gpu-budget';
import { GOWN_QUALITIES, GOWN_QUALITY_KEY, gownQualityDpr, gownStillDpr, gownSurfMaxLevel, keepGownQuality, readGownQuality } from './quality';

test('Auto draws exactly what the stage drew before', () => {
  assert.deepEqual(gownQualityDpr('auto', true, 3), canvasDpr(true, 2));
  assert.deepEqual(gownQualityDpr('auto', false, 2), canvasDpr(false, 2));
});

test('Sharp draws the screen ratio up to 2; Battery saver draws 1 pixel a point', () => {
  assert.deepEqual(gownQualityDpr('sharp', true, 3), [2, 2]);
  assert.deepEqual(gownQualityDpr('sharp', false, 2), [2, 2]);
  assert.deepEqual(gownQualityDpr('sharp', false, 1), [1, 1]);
  assert.deepEqual(gownQualityDpr('saver', true, 3), [1, 1]);
  assert.deepEqual(gownQualityDpr('sharp', true, Number.NaN), [1, 1]);
});

test('three choices, Auto first, Sharp labelled slower on phones', () => {
  assert.deepEqual(GOWN_QUALITIES.map((q) => q.id), ['auto', 'sharp', 'saver']);
  assert.match(GOWN_QUALITIES[1].help, /slower on phones/);
});

test('kept per device; storage that throws never breaks the choice', () => {
  const m = new Map<string, string>();
  const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  assert.equal(readGownQuality(store), 'auto');
  assert.equal(keepGownQuality(store, 'saver'), true);
  assert.equal(m.get(GOWN_QUALITY_KEY), 'saver');
  assert.equal(readGownQuality(store), 'saver');
  m.set(GOWN_QUALITY_KEY, 'ultra');
  assert.equal(readGownQuality(store), 'auto');
  const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.equal(readGownQuality(broken), 'auto');
  assert.equal(keepGownQuality(broken, 'sharp'), false);
  assert.equal(readGownQuality(null), 'auto');
});

test('part 3 · Battery saver caps the surface detail at the lighter level; Auto and Sharp keep the full close-up', () => {
  assert.equal(gownSurfMaxLevel('saver'), 1);
  assert.equal(gownSurfMaxLevel('auto'), 2);
  assert.equal(gownSurfMaxLevel('sharp'), 2);
});

test('part 3 · the design card\'s still is supersampled (a computer at 2, a phone up to its screen), never under Battery saver', () => {
  // A computer with a 1× screen: the stage draws 1, the still 2 (edges supersampled), the surface measured in stage pixels.
  assert.deepEqual(gownStillDpr('auto', false, 1), { dpr: 2, pxK: 2 });
  // A computer already at 2: nothing to add.
  assert.deepEqual(gownStillDpr('auto', false, 2), { dpr: 2, pxK: 1 });
  // A phone at 3: the stage is capped below 2; the still draws 2.
  const ph = gownStillDpr('auto', true, 3), base = Math.min(canvasDpr(true, 2)[1], 3);
  assert.equal(ph.dpr, 2);
  assert.ok(Math.abs(ph.pxK - 2 / base) < 1e-9);
  // Battery saver: the stage's own ratio, nothing supersampled.
  assert.deepEqual(gownStillDpr('saver', false, 1), { dpr: 1, pxK: 1 });
  assert.deepEqual(gownStillDpr('saver', true, 3), { dpr: 1, pxK: 1 });
  assert.deepEqual(gownStillDpr('auto', false, Number.NaN), { dpr: 2, pxK: 2 });
});
