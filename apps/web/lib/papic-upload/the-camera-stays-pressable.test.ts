/**
 * 📷 THE CAMERA STAYS PRESSABLE, AND SENDING GOES ON AFTER THE ✕ (live fault 6 Dec 2026, the owner's own event, iPhone
 * Safari): shots crawled, the ✕ "lags and doesnt want to be pressed" after a shot, and sending stopped once the camera
 * was closed. The rules that keep it fixed:
 *   1. no full-size pixel work on the page after a shot — the mask and the trail cross SMALL, the worker scales them;
 *   2. the scaling keeps the values (a flat mask stays flat, the edges hold, it never overshoots);
 *   3. the ✕ is a plain link — no handler on it, nothing awaited, never greyed out;
 *   4. the Event Hub and the couple's dashboard keep sending: one sender in each event layout, registered as a sender (`camera: false`), and
 *      it never pulls the face reader or MediaPipe into the hub.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { upscaleMask, upscaleRgba } from '@/lib/papic-upscale';

const WEB = join(__dirname, '..', '..');
const read = (...p: string[]) => readFileSync(join(WEB, ...p), 'utf8');
const SIGHT = read('lib', 'papic-look-sight.ts');
const CAMERA = read('app', 'papic', 'guest', '_components', 'papic-guest-capture.tsx');
const WORKER = read('lib', 'papic-upload', 'develop.worker.ts');
const LAYOUT = read('app', '[slug]', 'layout.tsx');
const DASHBOARD = read('app', 'dashboard', '[eventId]', 'layout.tsx');
const SENDER = read('app', 'papic', '_components', 'papic-sender.tsx');
const LINE = read('app', 'papic', '_components', 'papic-send-line.tsx');

test('1 · the person mask and the trail never touch the full frame on the page', () => {
  const mask = SIGHT.slice(SIGHT.indexOf('export async function personMaskFor'), SIGHT.indexOf('/** Mean brightness'));
  assert.doesNotMatch(mask, /getImageData\(0, 0, w, h\)/, 'a full-size read-back is back on the page');
  assert.doesNotMatch(mask, /new Float32Array\(w \* h\)/, 'a full-size mask is built on the page');
  const trail = SIGHT.slice(SIGHT.indexOf('export function shutterTrail'));
  assert.doesNotMatch(trail, /getImageData\(0, 0, sw, sh\)/, 'the trail is read back at full size on the page');
  assert.match(WORKER, /upscaleMask\(/, 'the worker no longer scales the mask');
  assert.match(WORKER, /upscaleRgba\(/, 'the worker no longer scales the trail');
});

test('2 · the scaling keeps the values — flat stays flat, edges hold, nothing overshoots', () => {
  const flat = upscaleMask({ data: new Float32Array(4 * 3).fill(0.5), w: 4, h: 3 }, 40, 30);
  assert.equal(flat.length, 1200);
  assert.ok(flat.every((v) => Math.abs(v - 0.5) < 1e-6));
  // A left-to-right ramp 0 → 1 scales to a ramp that starts at 0, ends at 1 and never leaves [0, 1].
  const ramp = upscaleMask({ data: Float32Array.from([0, 1, 0, 1]), w: 2, h: 2 }, 8, 2);
  assert.equal(ramp[0], 0);
  assert.equal(ramp[7], 1);
  for (let x = 1; x < 8; x++) assert.ok(ramp[x]! >= ramp[x - 1]!, 'the ramp is not monotone');
  const rgba = upscaleRgba({ data: Uint8ClampedArray.from([10, 20, 30, 255]), w: 1, h: 1 }, 3, 2);
  for (let i = 0; i < rgba.length; i += 4) assert.deepEqual([...rgba.slice(i, i + 4)], [10, 20, 30, 255]);
});

test('3 · the ✕ is a plain link: no handler, nothing awaited, never greyed out', () => {
  const at = CAMERA.indexOf('data-camera-exit=""');
  assert.ok(at > 0, 'the ✕ is gone');
  const tag = CAMERA.slice(CAMERA.lastIndexOf('<a', at), CAMERA.indexOf('>', at));
  assert.match(tag, /href=\{cameraExitHref\(/);
  assert.doesNotMatch(tag, /on[A-Z]\w*=|disabled|aria-disabled|pointer-events-none|opacity-/, `the ✕ carries a handler or a disabled look: ${tag}`);
});

test('4 · the Event Hub and the couple’s dashboard keep sending — one sender, a sender only, no face reader or MediaPipe', () => {
  assert.match(LAYOUT, /<PapicSender eventId=\{eventId\} \/>/, 'the guest-tree layout no longer mounts the sender');
  assert.match(DASHBOARD, /<PapicSender eventId=\{eventId\} \/>/, "the couple's dashboard no longer mounts the sender");
  assert.match(SENDER, /camera: false/, 'the hub registers as a camera — it would load the face reader');
  assert.match(SENDER, /\/api\/papic\/senders\?event=/);
  for (const src of [SENDER, LINE]) {
    assert.doesNotMatch(
      src,
      /(from |import\()'[^']*(face-embed|face-api|mediapipe|papic-look-sight)/i,
      'the hub pulls a model in',
    );
  }
  // The uploader loads only on a phone that holds shots for this event.
  assert.doesNotMatch(SENDER, /^import [^;]*'@\/lib\/papic-upload\/(browser|store)'/m, 'the uploader is in every hub page');
});
