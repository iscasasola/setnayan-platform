/**
 * The Papic look engine — each look plays its true role and DECIDES per shot
 * (owner 2026-12-05, DECISION_LOG "PAPIC LOOKS PLAY THEIR TRUE ROLES"):
 * zero setup, one roll, a fallback for every missing input.
 *
 * (File name kept from the 2026-10-23 blur test; the row-major blur it guarded
 * is now the engine's only blur.)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  ALL_PAPIC_STYLES,
  PAPIC_STYLES,
  applyPapicStylePixels,
  asPapicStyle,
  normaliseBase,
  papicPickerStyles,
  retroStampDate,
  retroStampLabel,
  type PapicStyle,
} from './papic-photo-styles';

const W = 96;
const H = 64;

/** A dim room (~40) with a person-shaped block in the middle (~90). */
function room(): { d: Uint8ClampedArray; mask: Float32Array } {
  const d = new Uint8ClampedArray(W * H * 4);
  const mask = new Float32Array(W * H);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const j = y * W + x;
      const inP = x > 34 && x < 62 && y > 10;
      mask[j] = inP ? 1 : 0;
      const v = inP ? 90 : 40;
      d[j * 4] = v + 10;
      d[j * 4 + 1] = v;
      d[j * 4 + 2] = v - 8;
      d[j * 4 + 3] = 255;
    }
  }
  return { d, mask };
}

test('the picker offers five looks — Flash in, Lomo out — and Lomo still develops', () => {
  assert.deepEqual(PAPIC_STYLES.map((s) => s.id), ['ORIG', 'RETRO', 'MONO', 'CINE', 'FLASH']);
  assert.ok(ALL_PAPIC_STYLES.some((s) => s.id === 'LOMO'), 'Lomo is gone from the engine — events that chose it would lose it');
  assert.equal(asPapicStyle('LOMO'), 'LOMO');
  assert.equal(asPapicStyle('FLASH'), 'FLASH');
  assert.equal(asPapicStyle('NOPE'), 'ORIG');
  assert.equal(papicPickerStyles('RETRO').length, 5);
  assert.deepEqual(papicPickerStyles('LOMO').map((s) => s.id).slice(-1), ['LOMO'], 'an event holding Lomo no longer sees its own pick');
});

test('every look runs on raw pixels, changes them, and keeps the frame size', () => {
  for (const s of ALL_PAPIC_STYLES) {
    const { d } = room();
    const before = Buffer.from(d);
    applyPapicStylePixels(d, W, H, s.id, { seed: 3 });
    assert.equal(d.length, W * H * 4);
    assert.notDeepEqual(Buffer.from(d), before, `${s.id} left the pixels alone`);
  }
});

test('one seed, one result — the same shot develops the same way', () => {
  for (const s of ALL_PAPIC_STYLES) {
    const a = room().d;
    const b = room().d;
    applyPapicStylePixels(a, W, H, s.id, { seed: 11 });
    applyPapicStylePixels(b, W, H, s.id, { seed: 11 });
    assert.deepEqual(Buffer.from(a), Buffer.from(b), `${s.id} is not repeatable for one seed`);
  }
});

test('one roll: the base brings a dark phone and a bright phone toward one exposure', () => {
  const dark = room().d;
  const bright = room().d;
  for (let i = 0; i < bright.length; i += 4) for (let c = 0; c < 3; c += 1) bright[i + c] = Math.min(255, bright[i + c]! * 2.2);
  const mean = (d: Uint8ClampedArray) => {
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += d[i + 1]!;
    return s / (d.length / 4);
  };
  const gapBefore = Math.abs(mean(bright) - mean(dark));
  normaliseBase(dark, W, H);
  normaliseBase(bright, W, H);
  const gapAfter = Math.abs(mean(bright) - mean(dark));
  assert.ok(gapAfter < gapBefore / 2, `the base left the two phones ${gapAfter.toFixed(1)} apart (was ${gapBefore.toFixed(1)})`);
});

test('Retro drags only when lights move in the dark; otherwise the sharp frame', () => {
  const still = room().d;
  assert.equal(applyPapicStylePixels(still, W, H, 'RETRO', { seed: 1 }), 'sharp', 'no trail must mean the sharp frame');
  const { d } = room();
  const trail = new Uint8ClampedArray(d);
  for (let x = 4; x < 30; x += 1) for (let y = 20; y < 24; y += 1) {
    const i = (y * W + x) * 4;
    trail[i] = 250;
    trail[i + 1] = 240;
    trail[i + 2] = 220;
  }
  assert.equal(applyPapicStylePixels(d, W, H, 'RETRO', { seed: 1, trail }), 'drag');
});

test('Mono relights only when it finds a person; otherwise the same film', () => {
  const { d, mask } = room();
  assert.equal(applyPapicStylePixels(room().d, W, H, 'MONO', { seed: 1 }), 'film');
  assert.equal(applyPapicStylePixels(d, W, H, 'MONO', { seed: 1, mask }), 'studio');
  for (let i = 0; i < d.length; i += 4) assert.ok(d[i] === d[i + 1] && d[i + 1] === d[i + 2], 'Mono left colour in a pixel');
  // The backdrop is taken down below the subject (studio, not desaturation).
  let subj = 0;
  let back = 0;
  for (let j = 0; j < W * H; j += 1) (mask[j]! > 0.5 ? (subj += d[j * 4]!) : (back += d[j * 4]!));
  const nS = mask.reduce((a, m) => a + (m > 0.5 ? 1 : 0), 0);
  assert.ok(subj / nS > (back / (W * H - nS)) * 1.8, 'the room is not darker than the person');
});

test('Flash lights the people and holds the room under them; nobody near → no subject', () => {
  const { d, mask } = room();
  assert.equal(applyPapicStylePixels(room().d, W, H, 'FLASH', { seed: 1 }), 'no one near');
  assert.equal(applyPapicStylePixels(d, W, H, 'FLASH', { seed: 1, mask }), 'flash on people');
});

test('Retro stamp: first names, short, never wrapped; the date is the Manila capture time', () => {
  assert.equal(retroStampLabel("Maria & Juan's Wedding"), 'MARIA & JUAN');
  assert.equal(retroStampLabel('Maria Cristina and Juan Carlos Dela Cruz'), 'MARIA & JUAN');
  assert.equal(retroStampLabel("Bea's Debut"), 'BEA');
  assert.ok(retroStampLabel('Maximiliana & Bartholomew').length <= 18);
  assert.equal(retroStampLabel(''), '');
  // 2026-12-05 13:47 UTC = 21:47 Manila.
  assert.equal(retroStampDate(Date.UTC(2026, 11, 5, 13, 47)), "'26 12 5  21:47");
});

test('a mask or trail of the wrong size is ignored, never read out of bounds', () => {
  const { d } = room();
  const looks: PapicStyle[] = ['RETRO', 'MONO', 'FLASH'];
  for (const s of looks) {
    assert.doesNotThrow(() =>
      applyPapicStylePixels(new Uint8ClampedArray(d), W, H, s, { mask: new Float32Array(5), trail: new Uint8ClampedArray(8), seed: 2 }),
    );
  }
});
