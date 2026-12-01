/** 👗 gown/quality: Auto / Sharp / Battery saver (Carmina quality, specs PR #23). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canvasDpr } from '@/lib/phone-gpu-budget';
import { GOWN_QUALITIES, GOWN_QUALITY_KEY, gownQualityDpr, keepGownQuality, readGownQuality } from './quality';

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
