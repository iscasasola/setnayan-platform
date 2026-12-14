/**
 * 🧵 THE SHOT LEAVES THE PAGE'S THREAD (live fault 14 Dec 2026, the owner's iPhone: after the FIRST photo every button
 * stopped answering "for a moment"). Measured on a 4×-throttled laptop: the face pass was one page-thread task of
 * 2–6 s (face-api's first read builds its WebGL programs), and each shot also paid a full-frame read-back, encodes and
 * MediaPipe on the page. The rules that keep it fixed:
 *   1. the face pass (and its blank-frame prime, and the reader's download) runs in the FACE WORKER; the page reads
 *      faces only where that worker cannot, and then only once the guest has left the page untouched;
 *   2. the shot is developed in the DEVELOP WORKER from an ImageBitmap: outline, mode_a clean copy (only when asked,
 *      under the Mode-A gate), look, full JPEG, small copy — same qualities and sizes as the page path it replaces;
 *   3. the upload copies are made in the COPY-MAKER WORKER, same sizes, qualities and mark, never the original;
 *   4. every worker path keeps the page-thread fallback for a browser without OffscreenCanvas.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fitLongEdge } from './fit';
import { encodeStillOffscreen } from './offscreen';
import { maskFromConfidence } from '@/lib/papic-person-mask';

const WEB = join(__dirname, '..', '..');
const read = (...p: string[]) => readFileSync(join(WEB, ...p), 'utf8');
const EMBED = read('lib', 'face-embed.ts');
const FACE_WORKER = read('lib', 'face-embed.worker.ts');
const PREPARE = read('lib', 'papic-upload', 'prepare.ts');
const DEVELOP = read('lib', 'papic-upload', 'develop.ts');
const DEVELOP_WORKER = read('lib', 'papic-upload', 'develop.worker.ts');
const PIECES_WORKER = read('lib', 'papic-upload', 'pieces.worker.ts');
const CAMERA = read('app', 'papic', 'guest', '_components', 'papic-guest-capture.tsx');

const between = (src: string, from: string, to: string) => {
  const a = src.indexOf(from);
  assert.ok(a >= 0, `missing: ${from}`);
  const b = src.indexOf(to, a + from.length);
  return src.slice(a, b < 0 ? undefined : b);
};

test('1 · the face pass runs in the face worker; the page reads faces only as a fallback, on an untouched page', () => {
  assert.match(EMBED, /new Worker\(new URL\('\.\/face-embed\.worker\.ts', import\.meta\.url\)\)/, 'the face worker is gone');
  // The worker runs the SAME read the page ran.
  assert.match(FACE_WORKER, /detectAllFaces\(canvas\)\.withFaceLandmarks\(\)\.withFaceDescriptors\(\)/);
  assert.match(FACE_WORKER, /importScripts\(scriptUrl\)/, 'the worker no longer loads the same face-api.js build');
  assert.match(FACE_WORKER, /loadFromUri\(base\)/);
  const fn = between(PREPARE, 'export async function faceVectorsFrom(', '\n}\n');
  const off = fn.indexOf('embedFacesOffThread(clean)');
  const page = fn.indexOf('embedFaces(canvas)');
  assert.ok(off > 0 && page > off, 'the page reads faces before (or instead of) the worker');
  assert.match(fn.slice(off, page), /untilUntouched\(FACE_FALLBACK_QUIET_MS/, 'the page fallback reads while the guest is still pressing');
  assert.match(fn.slice(off, page), /if \(off\) return/, 'the worker answer does not short-cut the page read');
});

test('1b · the prime and the download never run face-api on the camera’s thread', () => {
  const prime = between(EMBED, 'export function primeFaceEmbed(', '\n}\n');
  assert.match(prime, /askFaceWorker\(w, \{ kind: 'prime' \}\)/, 'the blank-frame prime left the worker');
  assert.doesNotMatch(prime, /getFaceApi\(|document\.createElement/, 'the prime runs face-api on the page again');
  assert.match(CAMERA, /m\.warmFaceEmbedOffThread\(\)/, 'the camera downloads face-api onto its own thread');
  assert.doesNotMatch(CAMERA, /m\.warmFaceEmbed\(\)/, 'the camera loads face-api on the page');
});

test('2 · the shot is developed in the develop worker, with the page path as its fallback', () => {
  const dev = between(CAMERA, 'const developPhoto = useCallback(', 'const capture = useCallback(');
  assert.match(dev, /developShotOffThread\(canvas, style, \{/);
  assert.match(dev, /jpegQuality: photoJpegQuality\('full'\),/, 'the full JPEG quality changed');
  assert.match(dev, /thumb: SMALL_THUMB,/);
  assert.match(CAMERA, /const FACE_COPY = \{ edge: 1280, quality: 0\.85 \} as const;/, 'the clean copy is not the page’s resizeTo(canvas, 1280, 0.85)');
  assert.match(CAMERA, /const SMALL_THUMB = \{ edge: 320, quality: 0\.7 \} as const;/, 'the small copy is not smallThumb’s 320 px JPEG 0.7');
  // The fallback is the old page path, whole.
  const fallback = between(dev, 'if (!off) {', 'canvas.width = 0;');
  assert.match(fallback, /await developCanvas\(canvas, style,/);
  assert.match(fallback, /canvas\.toBlob\(resolve, 'image\/jpeg', photoJpegQuality\('full'\)\)/);
  assert.match(fallback, /smallThumb\(canvas, canvas\.width, canvas\.height\)/);
  // The press's own task ends before the develop step begins.
  assert.match(dev.slice(0, dev.indexOf('developWorkerMasks()')), /await new Promise<void>\(\(resolve\) => setTimeout\(resolve, 0\)\);/);
});

test('2b · the page never reads the frame back on the worker path; the worker does the reading, in the old order', () => {
  const fn = between(DEVELOP, 'export async function developShotOffThread(', '\n}\n');
  assert.match(fn, /createImageBitmap\(canvas\)/);
  assert.doesNotMatch(fn, /getImageData|toBlob\(|putImageData/, 'the worker path reads the frame on the page');
  const shot = between(DEVELOP_WORKER, 'async function developShot(', '\nself.onmessage');
  const face = shot.indexOf('if (req.faceCopy)');
  const outline = shot.indexOf('outlineOf(canvas)');
  const look = shot.indexOf('applyPapicStylePixels(');
  const stamp = shot.indexOf('drawRetroStamp(canvas');
  const jpeg = shot.indexOf("convertToBlob({ type: 'image/jpeg', quality: req.jpegQuality })");
  assert.ok(face > 0 && outline > 0 && look > face && look > outline, 'the clean copy or the outline is read AFTER the look');
  assert.ok(stamp > look && jpeg > stamp, 'the stamp or the encode moved before the look');
  assert.match(shot, /req\.thumb\.edge \/ Math\.max\(w, h\)/);
  assert.match(shot, /encodeStillOffscreen\(fc, req\.faceCopy\.quality\)/, 'the clean copy is not WebP-or-JPEG like resizeTo');
});

test('3 · the upload copies are made in the copy-maker worker — same sizes, qualities and mark, never the original', () => {
  const pieces = between(PREPARE, 'export async function makePhotoPieces(', '\n}\n');
  assert.match(pieces, /copiesOffThread\(/);
  for (const t of ['{ edge: THUMB_EDGE, quality: QUALITY.thumb }', '{ edge: TILE_EDGE, quality: QUALITY.tile }', '{ edge: DISPLAY_EDGE, quality: QUALITY.display }']) {
    assert.ok(pieces.includes(t), `the copy-maker is not asked for ${t}`);
  }
  assert.match(between(PREPARE, 'export async function makePoster(', '\n}\n'), /\{ edge: DISPLAY_EDGE, quality: QUALITY\.poster \}/);
  assert.match(PREPARE, /new Worker\(new URL\('\.\/pieces\.worker\.ts', import\.meta\.url\)\)/);
  assert.match(PIECES_WORKER, /fitLongEdge\(img\.width, img\.height, t\.edge\)/);
  assert.match(PIECES_WORKER, /imageSmoothingQuality = 'high'/);
  assert.match(PIECES_WORKER, /if \(mark\) paintMarkArt\(/);
  assert.doesNotMatch(PIECES_WORKER, /'original'|putBlob/, 'the copy-maker touches the original');
  // The page fallback is untouched.
  assert.match(PREPARE, /if \(mark\) await paintMark\(ctx, fit\.w, fit\.h, mark\)/);
});

test('4 · the shared rules behave like the page’s', async () => {
  // fitLongEdge: never enlarges, keeps the aspect.
  assert.deepEqual(fitLongEdge(1440, 2560, 1280), { w: 720, h: 1280 });
  assert.deepEqual(fitLongEdge(300, 200, 320), { w: 300, h: 200 });
  // A browser that cannot encode WebP hands back a PNG: the copy falls to JPEG, at the same quality.
  const asked: { type: string; quality: number }[] = [];
  const canvas = {
    convertToBlob: async (o: { type: string; quality: number }) => {
      asked.push(o);
      return new Blob(['x'], { type: o.type === 'image/webp' ? 'image/png' : o.type });
    },
  } as unknown as OffscreenCanvas;
  const out = await encodeStillOffscreen(canvas, 0.75);
  assert.equal(out?.type, 'image/jpeg');
  assert.deepEqual(asked, [{ type: 'image/webp', quality: 0.75 }, { type: 'image/jpeg', quality: 0.75 }]);
  // The outline: 8-bit steps, and nobody in frame → null (the looks' no-person versions).
  assert.equal(maskFromConfidence(new Float32Array(100).fill(0.1), 10, 10), null);
  const m = maskFromConfidence(new Float32Array(100).fill(0.9), 10, 10);
  assert.ok(m && m.w === 10 && m.h === 10 && Math.abs(m.data[0]! - Math.round(Math.fround(0.9) * 255) / 255) < 1e-6);
});

test('5 · mode_b never starts the face reader: no warm, no prime, no copy', () => {
  assert.match(CAMERA, /if \(faceMode !== 'mode_a'\) return;\s*void import\('@\/lib\/face-embed'\)\.then\(\(m\) => m\.warmFaceEmbedOffThread\(\)\)/);
  assert.match(CAMERA, /if \(faceMode === 'mode_a'\) void import\('@\/lib\/face-embed'\)\.then\(\(m\) => m\.primeFaceEmbed\(\)\)/);
  assert.match(CAMERA, /faceCopy: wantsFaceCopy \? FACE_COPY : null,/);
  // The develop and copy-maker workers never load a face model.
  for (const src of [DEVELOP_WORKER, PIECES_WORKER]) assert.doesNotMatch(src, /from '[^']*(face-api|face-embed)|importScripts\(|faceapi\./);
});
