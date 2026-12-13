/**
 * GUARD — THE COUNTDOWN'S DUPLICATE CHECK (controller brief, 8 Dec 2026): checked in the browser BEFORE an upload.
 *
 *   1 · the browser and the server hash with ONE core: the same 32×32 block gives the same hash on both sides, and the
 *       browser's grey (`lumaFromRgba`) is sharp's `.grayscale()`;
 *   2 · an exact copy is caught; a resized, re-compressed copy is caught; a turned (EXIF) copy is caught;
 *   3 · two different photos are not merged; a light crop is a look-alike — the couple's call, never merged;
 *   4 · in the list → "Already added — photo N", not added; picked twice → not added twice; in the library → used for
 *       free; a failed print never blocks a photo and never reads as a duplicate;
 *   5 · a library match spends 0: it joins through the library's own ref, never the uploader, and the spend counts only
 *       the photos that are uploaded; the "Upload anyway" price is read from the one pricing function;
 *   6 · the thresholds are the measured, named constants.
 *
 * Prints here are made the browser's way (256 → halved to 64 for the fine block → 32 for the hash, through the same
 * `lumaFromRgba` + `phashFromLuma`); the browser's own canvas run of the full corpus is in the PR's STATUS. Each property was sabotaged red once.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import sharp from 'sharp';
import { computePHash } from './perceptual-hash';
import { PHASH_EDGE, phashFromLuma } from './perceptual-hash-core';
import { lumaFromRgba } from './photo-phash-browser';
import {
  comparePrints,
  COUNTDOWN_LIBRARY_CHECKED,
  dupeLine,
  fineDistance,
  DUPE_LOOKALIKE_MAX_BITS,
  DUPE_SAME_MAX_BITS,
  DUPE_SAME_MAX_FINE,
  judgePicks,
  zScore,
  type DupePrint,
} from './countdown-video-dupes';
import { countdownSpend } from './countdown-video-credits';

const WEB = join(__dirname, '..');
const real = (name: string) => readFileSync(join(WEB, 'public/realstories', `${name}.jpg`));

/** Halve an RGBA square by averaging each 2×2 (what a high-quality canvas draw at half size does). */
function halve(rgba: Uint8ClampedArray, edge: number): Uint8ClampedArray {
  const h = edge / 2;
  const out = new Uint8ClampedArray(h * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < h; x++) {
      for (let c = 0; c < 4; c++) {
        const at = (yy: number, xx: number) => rgba[(yy * edge + xx) * 4 + c]!;
        out[(y * h + x) * 4 + c] = Math.round((at(2 * y, 2 * x) + at(2 * y, 2 * x + 1) + at(2 * y + 1, 2 * x) + at(2 * y + 1, 2 * x + 1)) / 4);
      }
    }
  }
  return out;
}

/**
 * The browser's print, the browser's way (lib/photo-phash-browser.ts `printOfDrawable`): the upright image stretched to
 * 256 × 256, halved to 128 → 64 (the fine block: linear grey, z-scored) → 32 (the hash: `lumaFromRgba` →
 * `phashFromLuma`). sharp only decodes, turns and makes the first 256 square, as the browser's decode + first draw do.
 */
async function printOf(bytes: Buffer): Promise<DupePrint | null> {
  const rgb = await sharp(bytes).rotate().resize(256, 256, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  let rgba: Uint8ClampedArray = new Uint8ClampedArray(256 * 256 * 4);
  for (let i = 0; i < 256 * 256; i++) rgba.set([rgb[3 * i]!, rgb[3 * i + 1]!, rgb[3 * i + 2]!, 255], 4 * i);
  rgba = halve(halve(rgba, 256), 128);
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const grey: number[] = [];
  for (let i = 0; i < 64 * 64; i++) grey.push(0.2126 * lin(rgba[4 * i]!) + 0.7152 * lin(rgba[4 * i + 1]!) + 0.0722 * lin(rgba[4 * i + 2]!));
  const hash = phashFromLuma(lumaFromRgba(halve(rgba, 64)));
  return hash === null ? null : { hash, fine: zScore(grey) };
}

test('1 · one core on both sides: the same 32×32 block gives the same hash; the browser grey is sharp’s', async () => {
  for (const name of ['jack-jill-g1', 'maria-juan-tagaytay', 'jack-rose-g2']) {
    const bytes = real(name);
    // The server's own block, fed to the shared core, is the server's hash — exactly.
    const grey = await sharp(bytes).rotate().resize(PHASH_EDGE, PHASH_EDGE, { fit: 'fill' }).grayscale().removeAlpha().raw().toBuffer();
    assert.equal(phashFromLuma(grey), await computePHash(new Uint8Array(bytes)), `${name}: the core and computePHash disagree`);
    // The browser's grey from the same RGB block is sharp's grey (rounding only), and hashes the same.
    const rgb = await sharp(bytes).rotate().resize(PHASH_EDGE, PHASH_EDGE, { fit: 'fill' }).removeAlpha().raw().toBuffer();
    const rgba = new Uint8ClampedArray(PHASH_EDGE * PHASH_EDGE * 4);
    for (let i = 0; i < PHASH_EDGE * PHASH_EDGE; i++) rgba.set([rgb[3 * i]!, rgb[3 * i + 1]!, rgb[3 * i + 2]!, 255], 4 * i);
    const mine = lumaFromRgba(rgba);
    let worst = 0;
    for (let i = 0; i < mine.length; i++) worst = Math.max(worst, Math.abs(mine[i]! - grey[i]!));
    assert.ok(worst <= 3, `${name}: the browser grey is ${worst} off sharp's`);
    const bits = comparePrints({ hash: phashFromLuma(mine)!, fine: [1] }, { hash: phashFromLuma(grey)!, fine: [1] });
    assert.equal(bits, 'same', `${name}: the browser and server hash the same block apart`);
  }
  assert.equal(phashFromLuma(new Array(PHASH_EDGE * PHASH_EDGE - 1).fill(0)), null, 'a short block hashed');
  assert.equal(phashFromLuma([...new Array(PHASH_EDGE * PHASH_EDGE - 1).fill(9), Number.NaN]), null, 'a broken block hashed');
});

test('2 · an exact copy, a resized + re-compressed copy and a turned copy are the same photo', async () => {
  const orig = real('john-jane-g3');
  const a = await printOf(orig);
  const exact = await printOf(Buffer.from(orig));
  const smaller = await printOf(await sharp(orig).resize(480).jpeg({ quality: 55 }).toBuffer());
  const thumb = await printOf(await sharp(orig).resize(320, 320, { fit: 'inside' }).avif({ quality: 50 }).toBuffer());
  const turned = await printOf(await sharp(await sharp(orig).rotate(270).toBuffer()).withMetadata({ orientation: 6 }).jpeg().toBuffer());
  assert.equal(comparePrints(a, exact), 'same', 'an exact copy was missed');
  assert.equal(comparePrints(a, smaller), 'same', 'a resized, re-compressed copy was missed');
  assert.equal(comparePrints(a, thumb), 'same', 'the library thumb of the photo was missed');
  assert.equal(comparePrints(a, turned), 'same', 'a copy turned by its EXIF was missed');
  // A hard re-compress (320 px, q20) moves the grey block a little — still the same photo, inside the measured margin.
  const crushed = await printOf(await sharp(orig).resize(320).jpeg({ quality: 20 }).toBuffer());
  const fine = fineDistance(a!.fine, crushed!.fine);
  assert.ok(fine > 0 && fine <= DUPE_SAME_MAX_FINE, `the hard re-compress is ${fine} ‰ apart — no longer a margin test`);
  assert.equal(comparePrints(a, crushed), 'same', 'a hard re-compressed copy was missed');
});

test('3 · two different photos are not merged; a light crop is a look-alike, never merged', async () => {
  const names = ['jack-jill-g1', 'jack-jill-g2', 'maria-juan-g2', 'peter-mary-g1', 'sofia-reyes-c1', 'john-jane-v1'];
  const prints = await Promise.all(names.map((n) => printOf(real(n))));
  for (let i = 0; i < prints.length; i++) {
    for (let j = i + 1; j < prints.length; j++) {
      assert.equal(comparePrints(prints[i], prints[j]), 'different', `${names[i]} and ${names[j]} were matched`);
    }
  }
  const orig = real('maria-juan-g2');
  const m = await sharp(orig).metadata();
  const crop = await sharp(orig)
    .extract({ left: Math.round(m.width! * 0.03), top: Math.round(m.height! * 0.03), width: Math.round(m.width! * 0.94), height: Math.round(m.height! * 0.94) })
    .jpeg({ quality: 85 })
    .toBuffer();
  assert.equal(comparePrints(prints[2], await printOf(crop)), 'lookalike', 'a light crop was not said as a look-alike');
});

test('4 · already in the list, picked twice, in the library, like one — and a failed print is always new', async () => {
  const inList = await printOf(real('jack-jill-g1'));
  const inLib = await printOf(real('maria-juan-g2'));
  const other = await printOf(real('sofia-reyes-c1'));
  const lookBase = await printOf(real('peter-mary-g1'));
  const copy = await printOf(await sharp(real('jack-jill-g1')).resize(600).jpeg({ quality: 60 }).toBuffer());
  const libCopy = await printOf(await sharp(real('maria-juan-g2')).resize(800).jpeg({ quality: 70 }).toBuffer());
  const m = await sharp(real('peter-mary-g1')).metadata();
  const look = await printOf(
    await sharp(real('peter-mary-g1'))
      .extract({ left: Math.round(m.width! * 0.03), top: Math.round(m.height! * 0.03), width: Math.round(m.width! * 0.94), height: Math.round(m.height! * 0.94) })
      .toBuffer(),
  );
  const list = [
    { ref: 'r2://setnayan-media/a.jpg', print: other },
    { ref: 'r2://setnayan-media/b.jpg', print: lookBase },
    { ref: 'r2://setnayan-media/c.jpg', print: inList },
  ];
  const library = [{ ref: 'r2://setnayan-media/papic/lib.jpg', print: inLib }];
  const v = judgePicks([copy, libCopy, look, null, other, copy], list, library);
  assert.deepEqual(v[0], { kind: 'in-list', photo: 3 });
  assert.equal(dupeLine(v[0]!), 'Already added — photo 3');
  assert.deepEqual(v[1], { kind: 'library', ref: 'r2://setnayan-media/papic/lib.jpg' });
  assert.equal(dupeLine(v[1]!), 'You already have this one');
  assert.deepEqual(v[2], { kind: 'lookalike', photo: 2 });
  assert.equal(dupeLine(v[2]!), 'Looks like photo 2');
  assert.deepEqual(v[3], { kind: 'new' }, 'a photo that could not be checked was blocked or called a copy');
  assert.deepEqual(v[4], { kind: 'in-list', photo: 1 });
  assert.deepEqual(v[5], { kind: 'in-list', photo: 3 });
  // Picked twice in one go, neither in the list: the second is not added.
  assert.deepEqual(judgePicks([libCopy, inLib], [], [])[1], { kind: 'picked-twice', pick: 1 });
  // A library photo already in the list is "already added", not "use it".
  assert.deepEqual(judgePicks([libCopy], [{ ref: 'r2://setnayan-media/papic/lib.jpg', print: inLib }], library)[0], { kind: 'in-list', photo: 1 });
  // A known photo whose print failed is never matched; nothing failed is ever a duplicate.
  assert.deepEqual(judgePicks([copy], [{ ref: 'x', print: null }], [{ ref: 'y', print: null }])[0], { kind: 'new' });
  assert.equal(comparePrints(null, inList), 'different');
  assert.equal(comparePrints(inList, undefined), 'different');
});

/** The repo's one comment stripper (lib/strip-comments.ts), so prose about a construct is never matched as it. */
const strip = stripComments;

test('5 · a library match spends 0 — it joins through the library’s own ref; only uploads are counted and priced', () => {
  const door = strip(readFileSync(join(WEB, 'app/dashboard/[eventId]/memories/countdown/_components/countdown-upload.tsx'), 'utf8'));
  const go = door.slice(door.indexOf('const go = async'), door.indexOf('const busy ='));
  const free = go.slice(go.indexOf('for (const p of uses)'), go.indexOf('const files = uploads.map'));
  assert.match(free, /onAdded\(\{\s*ref: p\.library!\.ref/, 'a library match no longer joins through the library ref');
  assert.doesNotMatch(free, /send\(|record\(|sendToStorage|recordSeatCapture|startAddingPhotos/, 'a library match uploads or spends');
  assert.match(go, /const uploads = pending\.filter\(\(p\) => p\.choice === 'upload'\)/);
  assert.match(go, /countdownSpend\(uploads\.length, pot\)/, 'the spend check counts more than the uploads');
  assert.match(go, /const files = uploads\.map\(\(p\) => p\.file\)/, 'a free or left-out pick reaches the uploader');
  const review = door.slice(door.indexOf('function Review('));
  assert.match(review, /const spend = countdownSpend\(uploads, pot\)/, 'the review prices more than the uploads');
  assert.match(review, /const cost = countdownPhotoCost\(\)/, '"Upload anyway" stopped reading the one price');
  assert.match(door, /label: `Upload anyway \(\$\{countNoun\(cost, 'credit', 'credits'\)\}\)`/);
  assert.match(door, /v\.kind === 'library' \? 'use'/, 'a library match is not free by default');
  assert.match(door, /v\.kind === 'in-list' \|\| v\.kind === 'picked-twice' \? 'skip'/, 'a photo already in is added again');
  assert.doesNotMatch(door, /[\s'"`(]\d+ credits?\b/, 'a credit figure was typed into the uploader');
  assert.equal(countdownSpend(0, 940).cost, 0, 'a pick that only uses the library costs something');
});

test('6 · the thresholds are the measured, named constants', () => {
  assert.equal(DUPE_SAME_MAX_BITS, 6, 'measured: every re-save ≤ 4 bits');
  assert.equal(DUPE_SAME_MAX_FINE, 4, 'measured: every re-save ≤ 3 ‰; bursts 0.5 s apart ≥ 5 ‰');
  assert.equal(DUPE_LOOKALIKE_MAX_BITS, 14, 'measured: bursts ≤ 4, crops 3 % mostly ≤ 14, different photos ≥ 18');
  assert.ok(DUPE_SAME_MAX_BITS < DUPE_LOOKALIKE_MAX_BITS);
  assert.equal(COUNTDOWN_LIBRARY_CHECKED, 300);
});
