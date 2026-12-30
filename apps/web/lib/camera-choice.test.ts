/** 📷 GUARD — CHOOSE CAMERA (owner 30 Dec 2026): real names, the browser's own pick when a camera is gone, and nothing on a phone. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cameraDevices, cameraGoneWords, cameraLabel, openChosenCamera } from '@/lib/camera-choice';
import { stripComments } from '@/lib/strip-comments';

const named = (name: string) => Object.assign(new Error(name), { name });

test('1 · the Mac’s camera is said plainly; a phone keeps its own name; USB numbers go', () => {
  assert.equal(cameraLabel('FaceTime HD Camera'), 'Mac camera');
  assert.equal(cameraLabel('MacBook Pro Camera (0000:0001)'), 'MacBook camera');
  assert.equal(cameraLabel('iPhone Camera'), 'iPhone camera');
  assert.equal(cameraLabel('Maria Camera'), 'Maria Camera');
  assert.equal(cameraLabel('HD Webcam (046d:0825)'), 'HD Webcam');
});

test('2 · the list: cameras only, never one without a name, never Desk View', () => {
  const d = (kind: string, deviceId: string, label: string) => ({ kind, deviceId, label });
  const all = [d('videoinput', 'a', 'FaceTime HD Camera'), d('audioinput', 'm', 'Mic'), d('videoinput', 'b', 'Maria Camera'), d('videoinput', 'c', 'Maria Desk View Camera'), d('videoinput', '', '')];
  assert.deepEqual(cameraDevices(all).map((c) => c.id), ['a', 'b']);
});

test('3 · the chosen camera opens; gone, the browser’s own pick opens and it is said once; a refusal stays a refusal', async () => {
  const run = async (id: string | null, failWith: string | null) => {
    const asked: (string | null)[] = [];
    let gone = 0;
    const got = await openChosenCamera(id, async (want) => { asked.push(want); if (want && failWith) throw named(failWith); return want ?? 'own'; }, () => { gone += 1; }).catch((e: Error) => e.name);
    return { asked, gone, got };
  };
  assert.deepEqual(await run(null, null), { asked: [null], gone: 0, got: 'own' });
  assert.deepEqual(await run('b', null), { asked: ['b'], gone: 0, got: 'b' });
  assert.deepEqual(await run('b', 'OverconstrainedError'), { asked: ['b', null], gone: 1, got: 'own' });
  assert.deepEqual(await run('b', 'NotAllowedError'), { asked: ['b'], gone: 0, got: 'NotAllowedError' });
});

test('4 · the words when it went away', () => {
  assert.deepEqual(cameraGoneWords('Maria Camera', 'Mac camera'), { title: 'Maria Camera disconnected', line: 'Using the Mac camera. Pick it again when it’s back.' });
  assert.equal(cameraGoneWords('Maria Camera', null).line, 'Pick it again when it’s back.');
});

test('5 · a computer only: a phone or tablet never gets the button or the remembered camera', () => {
  const src = stripComments(readFileSync(join(__dirname, '..', 'app/vendor-dashboard/on-the-day/live/[eventId]/_components/supplier-scan/use-camera-choice.ts'), 'utf8'));
  assert.match(src, /on === 'mac'\) setOs\('mac'\);\s*else if \(on === 'windows' \|\| on === 'desktop'\) setOs\('other'\)/);
  assert.match(src, /wanted\.current = os \? rememberedCamera\(\) : null/);
  assert.match(src, /cameras: os && \(all\.length > 1 \|\| gone\) \? all : \[\]/);
});
