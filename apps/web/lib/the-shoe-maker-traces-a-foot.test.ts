/**
 * 👣 THE SHOE MAKER'S V2 · TRACE MY FOOT FROM A PHOTO — length and width from a photo of the foot on A4 paper, read on
 * the phone, sent as an estimate.
 *
 * Owner, 22 Dec 2026: *"keep building the next versions of the makers"*. The v2 brief: *"the client photographs the
 * foot on an A4 sheet; the app finds the paper corners and the foot outline (in the browser, no upload of the photo
 * beyond what the shop needs; keep it private to the thread), gives length and width, with a manual-adjust fallback.
 * Clearly marked as an estimate."* Specs SHOE_MAKER_PLAN_2026-12-12 §5: the three order-blocking warnings stay.
 *
 *   1. The reader: a drawn photo (floor, an A4 sheet in perspective, a foot on it) gives the paper's corners and the
 *      foot's length and width to within 3 mm, at any turn of the foot; a photo with no sheet is null, not a guess.
 *   2. The handles: the four foot points give the numbers back; numbers that cannot be a foot are refused.
 *   3. The record: feet marked `traced` read (and an unknown mark is refused); traced reads as an estimate ("est.") on
 *      the card and on the shop's sheet; traced feet are never kept for a next pair.
 *   4. The three order-blocking warnings are unchanged, and a traced foot goes through them like a typed one.
 *   5. Private: the photo is read on the phone and let go; nothing in the trace uploads, stores or sends it; the
 *      reader loads only when tapped.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { applyH, findFoot, findPaper, footFromPoints, footIsPlausible, homography, rectify, type Grey, type Pt } from './shoe-trace';
import { SHOE_BLOCKING_WARNINGS, emptyShoeFeet, sanitizeShoeFeet, shoeFeetAreEstimate, shoeFitWarnings } from './shoe-fit';
import { fitShoeConfig, startingShoeConfig } from './shoe-config';

const WEB = process.cwd();
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

/** A drawn photo: a floor, an A4 sheet seen at an angle, a foot (heel narrower, widest at the ball) standing on it. */
function photo(o: { len: number; wid: number; rot: number; persp: number; noise: number; floor: number; skin: number; paper?: boolean }): Grey {
  const w = 600;
  const h = 800;
  const px = new Uint8Array(w * h);
  const c: Pt[] = [
    [150 + o.persp, 100],
    [460 - o.persp, 112],
    [505, 700],
    [100, 688],
  ];
  const toPaper = homography(c, [
    [0, 0],
    [210, 0],
    [210, 297],
    [0, 297],
  ]);
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const cr = Math.cos(o.rot);
  const sr = Math.sin(o.rot);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [u, v] = applyH(toPaper, [x + 0.5, y + 0.5]);
      let g = o.floor;
      if (o.paper !== false && u >= 0 && u <= 210 && v >= 0 && v <= 297) {
        g = 235;
        const du = u - 105;
        const dv = v - 150;
        const a = du * cr + dv * sr;
        const t = (-du * sr + dv * cr + o.len / 2) / o.len;
        if (t >= 0 && t <= 1) {
          const half = (o.wid / 2) * (t < 0.72 ? 0.64 + 0.36 * Math.sin(((t / 0.72) * Math.PI) / 2) : Math.sqrt(Math.max(0, 1 - ((t - 0.72) / 0.28) ** 2)));
          if (Math.abs(a) <= half) g = o.skin;
        }
      }
      px[y * w + x] = Math.max(0, Math.min(255, Math.round(g + (rnd() - 0.5) * o.noise)));
    }
  return { w, h, px };
}

test('1 · a drawn photo gives the paper and the foot, within 3 mm; no sheet is null', () => {
  for (const o of [
    { len: 240, wid: 95, rot: 0, persp: 0, noise: 20, floor: 90, skin: 170 },
    { len: 255, wid: 100, rot: 0.15, persp: 50, noise: 30, floor: 120, skin: 150 },
    { len: 180, wid: 70, rot: -0.12, persp: 25, noise: 10, floor: 60, skin: 190 },
  ]) {
    const img = photo(o);
    const q = findPaper(img);
    assert.ok(q, 'no paper found');
    assert.ok(q[0]![1] < 200 && q[1]![1] < 200 && q[0]![0] < q[1]![0], 'the paper is not upright and clockwise');
    const f = findFoot(rectify(img, q));
    assert.ok(f, 'no foot found');
    assert.ok(Math.abs(f.lengthCm * 10 - o.len) <= 3, `length ${f.lengthCm} for ${o.len} mm`);
    assert.ok(Math.abs(f.widthCm * 10 - o.wid) <= 3, `width ${f.widthCm} for ${o.wid} mm`);
    assert.ok(f.toe[1] < f.heel[1] || f.toe[1] > f.heel[1], 'heel and toe are the same point');
  }
  assert.equal(findPaper(photo({ len: 240, wid: 95, rot: 0, persp: 0, noise: 20, floor: 90, skin: 170, paper: false })), null, 'a photo with no sheet gave corners');
});

test('2 · the handles give the numbers back; numbers that cannot be a foot are refused', () => {
  const k = 20; // px per cm on the straightened paper
  assert.deepEqual(footFromPoints({ heel: [200, 550], toe: [200, 550 - 24.3 * k], inner: [150, 250], outer: [150 + 9.4 * k, 250] }), { lengthCm: 24.3, widthCm: 9.4 });
  assert.equal(footIsPlausible({ lengthCm: 24.3, widthCm: 9.4 }), true);
  assert.equal(footIsPlausible({ lengthCm: 24.3, widthCm: 13.5 }), false, 'a foot wider than half its length');
  assert.equal(footIsPlausible({ lengthCm: 40, widthCm: 12 }), false);
  assert.equal(footIsPlausible({ lengthCm: 5, widthCm: 2 }), false);
  const t = read('app/_components/shoe-maker/shoe-trace.tsx');
  assert.match(t, /disabled=\{!plausible\} onClick=\{\(\) => plausible && onUse\(side, n\)\}/, 'implausible numbers can be used');
  assert.match(t, /corners: corners \?\? defaultPaperCorners\(w, h\)/, 'no paper found leaves no handles');
  assert.match(t, /foot \? \{ heel: foot\.heel, toe: foot\.toe, inner: foot\.inner, outer: foot\.outer \} : defaultFootPoints\(\)/, 'no foot found leaves no handles');
  assert.match(t, /r=\{22 \* px\}/, 'a handle is under 44 px');
});

test('3 · traced feet read, show as an estimate, and are never kept', () => {
  const traced = { ...emptyShoeFeet(), source: 'traced', left: { lengthCm: 24.1, widthCm: 9.3, ballCm: null, instepCm: null }, right: { lengthCm: 24.4, widthCm: 9.4, ballCm: null, instepCm: null } };
  const r = sanitizeShoeFeet(traced);
  assert.ok(r.ok && r.feet.source === 'traced');
  assert.equal(sanitizeShoeFeet({ ...traced, source: 'photo' }).ok, false, 'an unknown mark read');
  assert.equal(shoeFeetAreEstimate({ source: 'traced' }), true);
  assert.equal(shoeFeetAreEstimate({ source: 'estimated' }), true);
  assert.equal(shoeFeetAreEstimate({ source: 'measured' }), false);
  assert.match(read('app/_components/chat/cards/shoe-design-card.tsx'), /feet\.feet\.source === 'traced' \? ' \(est\. traced from a photo\)'/);
  assert.match(read('app/_components/shoe-maker/shoe-build-sheet.tsx'), /shoeFeetAreEstimate\(clientFeet\) \? ' est\.' : ''/);
  assert.match(read('lib/shoe-fit.ts'), /from: shoeFeetAreEstimate\(client!\) \? 'est' : 'client'/);
  const d = read('app/_components/shoe-maker/shoe-designer.tsx');
  assert.match(d, /source: feet\.source === 'traced' \? \('traced' as const\) : \('measured' as const\)/, 'traced feet are sent as measured');
  assert.match(d, /keep: keep && measured && out\?\.source === 'measured'/, 'traced feet can be kept');
  assert.match(read('app/_components/shoe-maker/shoe-actions.ts'), /i\.keep === true && !!feet && feet\.source === 'measured'/, 'the server keeps traced feet');
  assert.match(read('app/_components/shoe-maker/shoe-feet-step.tsx'), /measured && kept && feet\.source !== 'traced'/);
  assert.match(read('lib/erasure/coverage.ts'), /table: 'shoe_client_feet'/, 'kept feet left the account-deletion list');
});

test('4 · the three order-blocking warnings are unchanged; a traced foot goes through them', () => {
  assert.deepEqual([...SHOE_BLOCKING_WARNINGS], ['no_length', 'one_foot', 'cannot_be_right']);
  const c = fitShoeConfig(startingShoeConfig('bride'));
  const one = { ...emptyShoeFeet(), source: 'traced' as const, left: { lengthCm: 24.1, widthCm: 9.3, ballCm: null, instepCm: null } };
  assert.ok(shoeFitWarnings(c, one, null).some((w) => w.id === 'one_foot' && w.blocks), 'one traced foot does not block');
});

test('5 · private: the photo is read on the phone and let go; the reader loads only when tapped', () => {
  const t = read('app/_components/shoe-maker/shoe-trace.tsx');
  const lib = read('lib/shoe-trace.ts');
  for (const src of [t, lib]) assert.doesNotMatch(src, /fetch\(|supabase|upload|FormData|sendBeacon|localStorage|indexedDB|XMLHttpRequest/i, 'the trace sends or stores the photo');
  assert.doesNotMatch(lib, /document|window|navigator/, 'the reader touches the page');
  assert.match(t, /useEffect\(\(\) => \(url \? \(\) => URL\.revokeObjectURL\(url\) : undefined\), \[url\]\);/, 'the photo is not let go');
  assert.match(t, /onUse: \(side: ShoeSide, n: \{ lengthCm: number; widthCm: number \}\) => void/, 'more than two numbers leave the trace');
  const f = read('app/_components/shoe-maker/shoe-feet-step.tsx');
  assert.match(f, /const ShoeTrace = dynamic\(\(\) => import\('\.\/shoe-trace'\)\.then\(\(m\) => m\.ShoeTrace\), \{ ssr: false, loading: \(\) => null \}\);/);
  assert.match(f, /onFeet\(\{ \.\.\.feet, source: 'traced', \[side\]: \{ \.\.\.feet\[side\], lengthCm: n\.lengthCm, widthCm: n\.widthCm \} \}\);/);
});
