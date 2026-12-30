/**
 * 📸 GUARD — WHAT THE CORNERS SHOW IS WHAT IS KEPT (Photobooth / Photoman P2, drawings approved 27 Dec 2026).
 *   1  the guide fits every phone, in the frame's own shape, above the shutter
 *   2  a box on the screen is the same box in the camera's pixels (the video fills the viewfinder)
 *   3  Cine's black bars never reach a print
 *   4  the photos leave through the seat lane with their shot's number, saved on the phone before the shot closes
 *   5  what a photo needs is fetched when the camera opens, not at the shutter (27 Dec: the first photo was lost when the
 *      look's code failed to load)
 */
import { savedPhotoWords, shotFileName } from './save-photo';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { BOOTH_FRAMES } from '@/lib/booth-frames/frames';
import { shotCreditsLine } from '@/lib/supplier-shot-photos';
import { walletHistoryLines, walletToolName } from '@/lib/shop-wallet';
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
  assert.match(hook, /lane: 'seat'[\s\S]*scan: \{ coverageId: forCoverage, number: forNumber \}/);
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

test('6 · the camera says the shop’s credits: plain, running low, none — and a failed read is never 0', () => {
  assert.deepEqual(shotCreditsLine(962, 100), { tone: 'plain', words: '962 credits left' });
  assert.deepEqual(shotCreditsLine(100, 100), { tone: 'plain', words: '100 credits left' });
  assert.deepEqual(shotCreditsLine(99, 100), { tone: 'low', words: 'Running low · 99 credits left' });
  assert.deepEqual(shotCreditsLine(1, null), { tone: 'plain', words: '1 credit left' });
  assert.equal(shotCreditsLine(0, 100).tone, 'out');
  assert.doesNotMatch(shotCreditsLine(null, 100).words, /\d/);
});

test('7 · one balance: the wallet’s list says which tool brought its credits', () => {
  const entry = { entryId: 'e', delta: 1000, kind: 'comp' as const, orderId: 'o', eventId: null, photos: null, clips: null, createdAt: '2026-12-27T02:00:00Z' };
  const peso = (n: number) => `₱${n}`;
  const tool = walletToolName('vendor_tool_booth_tool_year');
  assert.equal(tool, 'Photobooth');
  assert.equal(walletHistoryLines([entry], { packMeta: new Map([['o', { amountPhp: 999, rail: null, tool }]]), peso })[0]!.title, '+1,000 · Included with Photobooth');
  assert.equal(walletHistoryLines([{ ...entry, orderId: null }], { peso })[0]!.title, '+1,000 · From Setnayan');
});

test('8 · 📷 a camera’s photo goes to the number open when it was taken, once, and only then is let go', () => {
  const hook = read('use-shot-photos.ts');
  assert.match(hook, /p\.stage === 'coming'[\s\S]*?belongs\.current\.set\(p\.id, \{ number: openNow\.current\?\.number \?\? null, coverageId \}\)/);
  assert.match(hook, /taken\.current\.has\(p\.id\) \|\| early\.current\.some/);
  const roaming = hook.slice(hook.indexOf('const fits = frameForPhoto('));
  assert.ok(roaming.indexOf('await save(') < roaming.indexOf('cable.drop(p.id)'), 'the app forgets a photo before this phone keeps it');
});

test('9 · 💾 Save photo keeps the finished photo here: it never sends, and says only what happened', () => {
  assert.equal(shotFileName(107), 'photo-0107.jpg');
  assert.equal(shotFileName(107, 2), 'photo-0107-2.jpg');
  assert.equal(savedPhotoWords('shared'), null);
  assert.equal(savedPhotoWords('dismissed'), null);
  assert.match(savedPhotoWords('downloaded')!, /downloads/);
  assert.match(savedPhotoWords('failed')!, /Couldn’t/);
  const button = read('save-photo.tsx');
  assert.match(button, /saveFileToDevice\(new File\(\[photo\]/);
  assert.doesNotMatch(button, /supplierScan|saveShot|\.send\(/);
  assert.match(read('shot-panel.tsx'), /<SavePhoto quiet photo=\{photos\?\.proofPhoto \?\? null\}/);
  assert.match(read('shot-stages.tsx'), /<SavePhoto photo=\{last\.blob\}/);
});
