/**
 * What the camera SEES for the look (owner 2026-12-05, "PAPIC LOOKS PLAY THEIR TRUE ROLES",
 * choices 3 + 5) — the rules that keep it safe, cheap and honest:
 *   • the person outline is read from the CLEAN frame, before the look runs;
 *   • the model is a lazy import — never in the shared bundle;
 *   • only Retro pumps the trail, and only in a dark room;
 *   • the trail can never hang the develop chain (a clock ends it);
 *   • the outline is shape only — no face model is loaded here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const WEB = join(__dirname, '..');
const SIGHT = readFileSync(join(WEB, 'lib', 'papic-look-sight.ts'), 'utf8');
const CAMERA = readFileSync(join(WEB, 'app', 'papic', 'guest', '_components', 'papic-guest-capture.tsx'), 'utf8');

test('the outline is read before the look develops the frame', () => {
  const develop = CAMERA.slice(CAMERA.indexOf('const developPhoto = useCallback('));
  const mask = develop.indexOf('personMaskFor(canvas)');
  const look = develop.indexOf('await developCanvas(canvas, style,'); // the shot's look, resolved by lib/papic-live-look.ts
  assert.ok(mask > 0, 'the camera no longer reads the person outline');
  assert.ok(look > mask, 'the outline is read AFTER the look — it would see Mono grey or Flash-lit pixels');
  assert.match(develop.slice(mask, look + 200), /inputs:\s*\{\s*mask,\s*trail/, 'the outline and trail are not handed to the look');
});

test('the model loads lazily, never in the shared bundle', () => {
  assert.doesNotMatch(SIGHT, /^import\s+\{[^}]*\}\s+from\s+'@mediapipe\/tasks-vision'/m, 'a value import of MediaPipe would ship it in every page');
  assert.match(SIGHT, /await import\('@mediapipe\/tasks-vision'\)/);
  assert.match(CAMERA, /warmLookSight\(\)/, 'the model no longer downloads while the camera opens');
});

test('only Retro pumps the trail, only in a dark room', () => {
  const at = CAMERA.indexOf('shutterTrail(video');
  assert.ok(at > 0, 'the trail is no longer pumped');
  const guard = CAMERA.slice(CAMERA.lastIndexOf('const trail =', at), at);
  assert.match(guard, /style === 'RETRO'/, 'a look other than Retro would pump frames (heat for nothing)');
  assert.match(guard, /frameBrightness\(canvas\) < TRAIL_DARK_BELOW/, 'the trail is pumped by day');
});

test('a stalled stream can never hang the develop chain', () => {
  assert.match(SIGHT, /setTimeout\(\(\) => finish\(\), TRAIL_MAX_MS \+ \d+\)/, 'no clock ends the trail');
  assert.match(SIGHT, /if \(done\) return;/);
});

test('the outline is shape only — no face model here', () => {
  assert.doesNotMatch(SIGHT, /FaceDetector|FaceLandmarker|face-api|faceapi/, 'a face model crept into the look — the privacy line says shape only');
  assert.match(SIGHT, /selfie_segmenter/);
});
