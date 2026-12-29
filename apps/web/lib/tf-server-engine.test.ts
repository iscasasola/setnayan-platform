/**
 * 🛡 THE SAFETY SCREEN AND THE FACE BLUR RUN ON THE FAST ENGINE, AND ANSWER THE SAME ON BOTH. (lib/tf-server-engine.ts)
 * The real models over real pictures: WASM first, then the pure-JS engine a broken WASM falls back to.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import sharp from 'sharp';
import { detectFacesTiled, type FaceBox } from './face-blur';
import { classifyImageBytes, decideNsfw } from './nsfw-screen';
import { tfOnServerEngine } from './tf-server-engine';

const root = join(__dirname, '..');
const PICTURES = ['marketing/2026-11-04/sm/hero-christening.webp', 'event-types/reunion.webp', 'onboarding/bundle/panood.webp'].map((p) =>
  readFileSync(join(root, 'public', p)),
);
const faces = async (): Promise<FaceBox[]> => {
  const { data, info } = await sharp(PICTURES[0]!)
    .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return detectFacesTiled(data, info.width, info.height);
};
const screen = async () => {
  const out: Record<string, number>[] = [];
  for (const p of PICTURES) out.push(await classifyImageBytes(p));
  return out;
};

test('fast engine first; the same answers on the engine it falls back to', async () => {
  const onWasm = await screen();
  assert.equal((await tfOnServerEngine()).tf.getBackend(), 'wasm');
  const facesOnWasm = await faces();
  assert.ok(facesOnWasm.length >= 3, `the crowd photo must have faces to compare, found ${facesOnWasm.length}`);
  // The face blur used to move everything back to the slow engine when it loaded.
  await classifyImageBytes(PICTURES[0]!);
  assert.equal((await tfOnServerEngine()).tf.getBackend(), 'wasm');

  // WASM breaks once while working: the picture is still judged, and the instance stays on the slow engine.
  const { NSFWJS } = await import('nsfwjs');
  const real = NSFWJS.prototype.classify;
  NSFWJS.prototype.classify = async function broken() {
    NSFWJS.prototype.classify = real;
    throw new Error('made-up wasm failure');
  };
  const onCpu = await screen();
  assert.equal((await tfOnServerEngine()).engine, 'cpu');

  onWasm.forEach((scores, i) => {
    assert.equal(Object.keys(scores).length, 5);
    for (const [name, p] of Object.entries(scores)) assert.ok(Math.abs(p - onCpu[i]![name]!) < 0.001, `${name} differs on picture ${i}`);
    assert.equal(decideNsfw(scores), decideNsfw(onCpu[i]!));
  });
  const facesOnCpu = await faces();
  assert.equal(facesOnCpu.length, facesOnWasm.length);
  facesOnWasm.forEach((f, i) => {
    for (const k of ['x', 'y', 'w', 'h'] as const) assert.ok(Math.abs(f[k] - facesOnCpu[i]![k]) < 1, `face ${i} ${k} moved`);
  });
});

test('a failure on the slow engine reaches the caller: a picture is never called clean because the check broke', async () => {
  const { NSFWJS } = await import('nsfwjs');
  const real = NSFWJS.prototype.classify;
  NSFWJS.prototype.classify = async () => {
    throw new Error('made-up failure');
  };
  try {
    await assert.rejects(() => classifyImageBytes(PICTURES[0]!), /made-up failure/);
  } finally {
    NSFWJS.prototype.classify = real;
  }
  await assert.rejects(() => classifyImageBytes(new Uint8Array([1, 2, 3])));
  // Broken numbers are a failure too, not a clean picture.
  NSFWJS.prototype.classify = async () => (['Drawing', 'Hentai', 'Neutral', 'Porn', 'Sexy'] as const).map((className) => ({ className, probability: NaN }));
  try {
    await assert.rejects(() => classifyImageBytes(PICTURES[0]!), /no usable scores/);
  } finally {
    NSFWJS.prototype.classify = real;
  }
});

test('no other server file moves the shared engine', () => {
  const allowed = new Set(['tf-server-engine.ts', 'face-embed-server.ts', 'face-embed.worker.ts']);
  const moved = readdirSync(join(root, 'lib'), { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !allowed.has(f))
    .filter((f) => /\.setBackend\(/.test(readFileSync(join(root, 'lib', f), 'utf8')));
  assert.deepEqual(moved, []);
});
