/**
 * 📷 GUARD — THE PLUGGED-IN CAMERA (specs Camera_Bridge_USB_Any_Brand_Plan_2026-12-10.md, step I1).
 *   1  no plugin → no cable: a browser, an older app and Android draw nothing
 *   2  a photo comes over whole, in slices, or not at all
 *   3  a photo and a state are read strictly; letting go stops the plugin and its listeners
 *   4  the words never say connected unless it is
 *   5  the page and the app name the same plugin, methods, events and states; the app never writes to the card
 *   6  a lying-down photo is not cut to fit a standing frame
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CAMERA_CABLE_PLUGIN, cableCameraOf, cablePhotoOf, cableWords, cameraCable, type CableState } from './camera-cable';
import { BOOTH_FRAMES, boothFrameOf, frameForPhoto } from './booth-frames/frames';
import { stripComments } from './strip-comments';

const SWIFT = readFileSync(join(process.cwd(), '..', 'mobile/ios/App/App/SetnayanCameraPlugin.swift'), 'utf8');

function phone(photo: Uint8Array, slice = 4) {
  const calls: string[] = [];
  const ears: Record<string, ((d: unknown) => void) | undefined> = {};
  const cap = {
    PluginHeaders: [{ name: CAMERA_CABLE_PLUGIN }],
    nativePromise: async (_: string, method: string, o: Record<string, unknown> = {}) => {
      calls.push(method);
      if (method === 'start') return { state: 'opening', name: 'EOS R6' };
      if (method !== 'read') return {};
      const at = o.offset as number;
      return { data: Buffer.from(photo.subarray(at, at + slice)).toString('base64'), size: 10 };
    },
    addListener: (_: string, event: string, heard: (d: unknown) => void) => {
      ears[event] = heard;
      return { remove: () => void (ears[event] = undefined) };
    },
  };
  return { cap, calls, ears };
}

test('1 · no plugin, no cable', () => {
  const { cap } = phone(new Uint8Array(10));
  assert.equal(cameraCable(null), null);
  assert.equal(cameraCable({ ...cap, PluginHeaders: [{ name: 'SetnayanAuth' }] }), null);
  assert.ok(cameraCable(cap));
});

test('2 · a photo comes over whole or not at all', async () => {
  const bytes = Uint8Array.from({ length: 10 }, (_, i) => i * 25);
  const got = await cameraCable(phone(bytes).cap)!.read('a');
  assert.deepEqual(new Uint8Array(await got.arrayBuffer()), bytes);
  await assert.rejects(cameraCable(phone(bytes.subarray(0, 7)).cap)!.read('a'), /cut_short/);
});

test('3 · read strictly, and let go fully', async () => {
  assert.equal(cablePhotoOf({ id: 'a', stage: 'maybe' }), null);
  assert.equal(cablePhotoOf({ stage: 'ready' }), null);
  assert.deepEqual(cablePhotoOf({ id: 'a', stage: 'ready', takenAtMs: 5 }), { id: 'a', stage: 'ready', takenAtMs: 5 });
  assert.deepEqual(cableCameraOf({ state: 'great' }), { state: 'none', name: '' });
  const { cap, calls, ears } = phone(new Uint8Array(10));
  const seen: string[] = [];
  const stop = cameraCable(cap)!.start({ camera: (c) => seen.push(c.state), photo: (p) => seen.push(p.id) });
  await new Promise((r) => setTimeout(r, 0));
  ears.photo?.({ id: 'x', stage: 'coming', takenAtMs: 1 });
  stop();
  assert.deepEqual(seen, ['opening', 'x']);
  assert.deepEqual(calls, ['start', 'stop']);
  assert.ok(!ears.photo && !ears.camera);
});

test('4 · connected is said only when it is', () => {
  const states: CableState[] = ['none', 'opening', 'ready', 'wrong_mode', 'denied', 'lost'];
  assert.equal(cableWords({ state: 'none', name: '' }), null);
  for (const state of states.filter((s) => s !== 'ready' && s !== 'none')) {
    assert.doesNotMatch(cableWords({ state, name: 'X' })!.line, /^Connected/);
  }
  assert.equal(cableWords({ state: 'ready', name: '' })!.title, 'Your camera');
});

test('5 · the app says what the page listens for, and never touches the card', () => {
  const code = stripComments(SWIFT);
  assert.ok(code.includes(`jsName = "${CAMERA_CABLE_PLUGIN}"`));
  for (const m of ['start', 'stop', 'read', 'drop', 'report']) assert.ok(code.includes(`CAPPluginMethod(name: "${m}"`), m);
  for (const s of ['none', 'opening', 'ready', 'wrong_mode', 'denied', 'lost', 'coming', 'failed']) assert.ok(code.includes(`"${s}"`), s);
  assert.doesNotMatch(code, /requestDelete|requestUpload|requestSendPTPCommand/);
  assert.match(readFileSync(join(process.cwd(), '..', 'mobile/ios/App/App/SetnayanBridgeViewController.swift'), 'utf8'), /registerPluginInstance\(SetnayanCameraPlugin\(\)\)/);
  assert.equal(readFileSync(join(process.cwd(), '..', 'mobile/ios/App/App.xcodeproj/project.pbxproj'), 'utf8').split('SetnayanCameraPlugin.swift in Sources').length, 3);
});

test('6 · the frame lies the way the photo does; a strip stays a strip', () => {
  for (const f of BOOTH_FRAMES) {
    for (const [w, h] of [[3600, 2400], [2400, 3600]] as const) {
      const fits = frameForPhoto(f, w, h);
      if (f.poses === 3) assert.equal(fits, f);
      else assert.equal(fits.width > fits.height, w > h, `${f.key} ${w}×${h}`);
    }
  }
  assert.equal(frameForPhoto(boothFrameOf('capiz'), 3600, 2400).key, 'capiz', 'a frame that fits is kept');
});
