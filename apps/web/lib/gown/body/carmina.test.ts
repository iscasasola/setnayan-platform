/**
 * 👗 gown/body/carmina — the mannequin's Carmina finish (specs PR #20), held to the prototype's report:
 * the clean-up adds points only on the hands and feet (≤ 20 %), leaves the torso tape as it was, closes the hand in
 * every pose but the fitting stance, and the 40 skin tones are 10 depths × 4 undertones with neutral first.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { parseGownBody } from './load';
import type { GownRig } from './rig';
import { solveGownBody } from './solve';
import { emptyGownPose, gownPoseBody, gownSetPose, type GownPoseName } from '../motion/poses';
import { GOWN_SKIN_DEPTHS, GOWN_SKIN_HEX, GOWN_SKIN_UNDERTONES, gownHandQ, gownSkinClean, gownSkinLook, gownSkinName } from './carmina';

const GLB = join(__dirname, '../../../public/gown/female.glb');
const load = (carmina: boolean) => { const b = readFileSync(GLB); return parseGownBody(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, { carmina }); };
let pair: Promise<[GownRig, GownRig]> | null = null;
const bodies = () => (pair ??= Promise.all([load(false), load(true)]));

/** Index–middle and middle–ring fingertip joints (model units), posed. */
function gaps(B: GownRig, pose: GownPoseName): number[] {
  const S = emptyGownPose(B);
  gownSetPose(S, pose, true);
  gownPoseBody(B, S, 0);
  const at = (s: string) => new THREE.Vector3().setFromMatrixPosition(B.mw[B.name.findIndex((x) => x.replace(/\W/g, '') === s.replace(/\W/g, ''))]!);
  return [['finger2-3.R', 'finger3-3.R'], ['finger3-3.R', 'finger4-3.R']].map(([a, b]) => at(a!).distanceTo(at(b!)));
}

test('the clean-up adds points on the hands and feet only, no more than 20 %, and the head and the body above the knees stay as drawn', async () => {
  const [plain, carm] = await bodies();
  assert.equal(plain.n, 10418);
  assert.ok(carm.n > plain.n, 'the fingertips, toes and heels were rounded');
  assert.ok(carm.n <= plain.n * 1.2, `${carm.n} points (≤ +20 %)`);
  // The first 10,418 points keep their order. The head, and everything above the knees (the hips, waist, bust and
  // shoulders the tape reads), do not move; the knee's soft ball reaches no higher than about 0.7 model units.
  let moved = 0;
  for (const i of [...plain.headV, ...plain.torsoV.filter((v) => plain.pos0[v * 3 + 1]! > 0.75)]) {
    const d = Math.hypot(plain.pos0[i * 3]! - carm.pos0[i * 3]!, plain.pos0[i * 3 + 1]! - carm.pos0[i * 3 + 1]!, plain.pos0[i * 3 + 2]! - carm.pos0[i * 3 + 2]!);
    if (d > 1e-6) moved++;
  }
  assert.equal(moved, 0, `${moved} head or torso points moved`);
  assert.ok(carm.carmina && !plain.carmina);
});

test('the tape reads the same body: bust, underbust, waist and hips within 1 mm of the plain mannequin', async () => {
  const [plain, carm] = await bodies();
  for (const v of [{ height: 160, bust: 86, underbust: 72, waist: 68, hips: 94 }, { height: 152, bust: 104, underbust: 88, waist: 92, hips: 110 }]) {
    Object.assign(plain.vals, v); Object.assign(carm.vals, v);
    const a = solveGownBody(plain), b = solveGownBody(carm);
    for (const k of ['bust', 'underbust', 'waist', 'hips'] as const) assert.ok(Math.abs(a[k] - b[k]) <= 0.1, `${k}: ${a[k].toFixed(2)} vs ${b[k].toFixed(2)}`);
  }
});

test('the closed hand: fingers drawn in beside each other in every pose but the fitting stance', async () => {
  const [plain, carm] = await bodies();
  assert.ok(gownHandQ(carm), 'the mannequin has five fingers a hand');
  for (const pose of ['down', 'hip', 'step'] as GownPoseName[]) {
    const open = gaps(plain, pose), shut = gaps(carm, pose);
    shut.forEach((g, i) => assert.ok(g < open[i]! * 0.75, `${pose}: gap ${i} ${g.toFixed(4)} vs open ${open[i]!.toFixed(4)}`));
    // A glove still has room: the fingers never touch (the prototype keeps 2.7–3.6 mm between them on her skin).
    shut.forEach((g) => assert.ok(g > 0.005, `${pose}: fingers ${g.toFixed(4)} apart`));
  }
  // The fitting stance keeps the hand as drawn.
  const a0 = gaps(plain, 'a'), a1 = gaps(carm, 'a');
  a0.forEach((g, i) => assert.ok(Math.abs(g - a1[i]!) < 0.003, `fitting stance gap ${i}`));
});

test('skin: neutral first, then 10 depths × 4 undertones, every tone its own colour; a bad value is neutral', () => {
  assert.equal(gownSkinName(null), 'Mannequin (neutral)');
  assert.equal(gownSkinLook(null), null);
  const all = GOWN_SKIN_UNDERTONES.flatMap((u) => GOWN_SKIN_HEX[u].map((h) => h.toLowerCase()));
  assert.equal(all.length, 40);
  assert.equal(new Set(all).size, 40);
  assert.equal(GOWN_SKIN_DEPTHS.length, 10);
  assert.equal(gownSkinName({ u: 'Warm', d: 3 }), 'Medium 2 · Warm');
  // Deeper tones get less sheen; the lightest keep it all.
  assert.equal(gownSkinLook({ u: 'Neutral', d: 0 })!.spec, 1);
  assert.equal(gownSkinLook({ u: 'Neutral', d: 9 })!.spec, 0.25);
  assert.equal(gownSkinClean({ u: 'Blue', d: 1 }), null);
  assert.equal(gownSkinClean({ u: 'Warm', d: 10 }), null);
  assert.deepEqual(gownSkinClean({ u: 'Olive', d: 2 }), { u: 'Olive', d: 2 });
});

test('the skin tone never reaches the order: nothing in the send or the stored design reads it', () => {
  const root = join(__dirname, '../../..');
  for (const f of ['lib/gown/send.ts', 'app/_components/gown-maker/gown-send.tsx', 'app/_components/gown-maker/gown-actions.ts', 'lib/gown-config.ts']) {
    assert.doesNotMatch(readFileSync(join(root, f), 'utf8'), /GownSkin|gownSkin|carmina/, f);
  }
});
