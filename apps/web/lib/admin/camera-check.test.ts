import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { CAMERA_CHECK, CAMERA_CHECK_END, cameraCheckKept, cameraCheckOpen, cameraCheckStart, cameraCheckWorker } from './camera-check';

const read = (p: string) => readFileSync(join(import.meta.dirname, '..', '..', p), 'utf8');

test('both addresses ask for an admin before anything else, and close after the last day', () => {
  for (const f of ['route.ts', 'worker/route.ts']) assert.match(read(`app/admin/camera-check/${f}`), /GET\(\)[^{]*\{\s*await requireAdmin\(\);\s*if \(!cameraCheckOpen\(\)\) return new Response\('Not found', \{ status: 404 \}\);/, f);
  assert.equal(cameraCheckOpen(CAMERA_CHECK_END - 1), true);
  assert.equal(cameraCheckOpen(CAMERA_CHECK_END), false);
});

test('the worker answers the one saved page and nothing else, and ends by itself', () => {
  const run = (path: string, mode: string, now: number) => {
    const on: Record<string, (e: unknown) => void> = {};
    let gone = false;
    let answered = false;
    vm.runInNewContext(cameraCheckWorker(), {
      URL, Response, Date: { now: () => now },
      self: { addEventListener: (t: string, f: (e: unknown) => void) => (on[t] = f), skipWaiting() {}, registration: { unregister: () => (gone = true) } },
    });
    on.fetch!({ request: { url: `https://x.test${path}`, mode }, waitUntil() {}, respondWith: () => (answered = true) });
    return { answered, gone };
  };
  assert.deepEqual(run(`${CAMERA_CHECK}/kept`, 'navigate', CAMERA_CHECK_END - 1), { answered: true, gone: false });
  for (const p of [CAMERA_CHECK, `${CAMERA_CHECK}/worker`, '/admin', '/health']) assert.equal(run(p, 'navigate', 0).answered, false, p);
  assert.equal(run(`${CAMERA_CHECK}/kept`, 'cors', 0).answered, false);
  assert.deepEqual(run(`${CAMERA_CHECK}/kept`, 'navigate', CAMERA_CHECK_END), { answered: false, gone: true });
});

test('the pages’ scripts are whole, say yes only with no internet, and keep or send no picture', () => {
  for (const html of [cameraCheckStart(), cameraCheckKept()]) {
    const script = /<script>([\s\S]*)<\/script>/.exec(html)![1]!;
    assert.doesNotThrow(() => new vm.Script(script));
    assert.doesNotMatch(script, /toBlob|toDataURL|drawImage|MediaRecorder|localStorage|indexedDB|method:/);
  }
  assert.match(cameraCheckKept(), /if\(on\)\{stop\(\);tell\('There is still internet[\s\S]*?else\{tell\('YES in '\+where/);
});
