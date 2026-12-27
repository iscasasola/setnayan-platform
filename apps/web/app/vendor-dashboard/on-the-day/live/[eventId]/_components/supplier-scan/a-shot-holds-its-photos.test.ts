/**
 * 📸 GUARD — WHAT THE CORNERS SHOW IS WHAT IS KEPT (Photobooth / Photoman P2, drawings approved 27 Dec 2026).
 *   1  the guide fits every phone, in the frame's own shape, above the shutter
 *   2  a box on the screen is the same box in the camera's pixels (the video fills the viewfinder)
 *   3  Cine's black bars never reach a print
 *   4  the photos leave through the seat lane with their shot's number, saved on the phone before the shot closes
 *   5  what a photo needs is fetched when the camera opens, not at the shutter (27 Dec: the first photo was lost when the
 *      look's code failed to load)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { BOOTH_FRAMES } from '@/lib/booth-frames/frames';
import { poseGuide, printablePart, toVideo } from './shot-geometry';

const near = (a: number, b: number, d = 0.51) => assert.ok(Math.abs(a - b) <= d, `${a} is not ${b}`);
const read = (f: string) => stripComments(readFileSync(join(__dirname, f), 'utf8'));

test('1 · the guide fits every phone in the frame’s own shape', () => {
  for (const vf of [{ w: 320, h: 516 }, { w: 375, h: 760 }, { w: 1280, h: 748 }]) {
    for (const f of BOOTH_FRAMES) {
      const g = poseGuide(vf, f.poseAspect);
      near(g.w / g.h, f.poseAspect, 0.001);
      assert.ok(g.x >= 15.9 && g.x + g.w <= vf.w - 15.9 && g.y >= 0, `${f.key} leaves the picture at ${vf.w}`);
      assert.ok(g.y + g.h <= vf.h - 187, `${f.key} runs under the shutter at ${vf.w}`);
    }
  }
});

test('2 · a box on the screen is the same box in the camera’s pixels', () => {
  const vf = { w: 400, h: 800 };
  const video = { w: 1080, h: 1920 };
  const all = toVideo({ x: 0, y: 0, w: 400, h: 800 }, vf, video);
  near(all.w, 960);
  near(all.h, 1920);
  near(all.x, 60);
  const part = toVideo({ x: 100, y: 200, w: 200, h: 100 }, vf, video);
  near(part.x, 300);
  near(part.y, 480);
  near(part.w / part.h, 2, 0.001);
});

test('3 · Cine’s bars never reach a print', () => {
  const photo = { w: 2560, h: 1440 };
  const keep = { x: 400, y: 0, w: 1600, h: 1440 };
  const cine = printablePart(keep, photo, true);
  assert.ok(cine.y > 180 && cine.y + cine.h < 1260, 'a bar is inside the kept part');
  assert.deepEqual(printablePart(keep, photo, false), keep);
});

test('4 · saved on the phone, with the shot’s number, before the shot closes', () => {
  const hook = read('use-shot-photos.ts');
  assert.match(hook, /lane: 'seat'[\s\S]*scan: \{ coverageId, number: forNumber \}/);
  const panel = read('shot-panel.tsx');
  const send = panel.indexOf('photos?.send()');
  assert.ok(send > 0 && send < panel.indexOf("op: 'session_done'"), 'the shot closes before its photos are kept');
});

test('5 · nothing is fetched for the first time at the shutter', () => {
  const hook = read('use-shot-photos.ts');
  const warm = hook.slice(hook.indexOf('void Promise.all('), hook.indexOf('m.warmBoothFrame('));
  for (const part of ['papic-upload/develop', 'papic-look-sight', 'papic-upload/browser', 'booth-frames/compose']) {
    assert.ok(warm.includes(part), `${part} waits for the shutter`);
  }
});
