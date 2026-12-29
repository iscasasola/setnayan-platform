import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import v8 from 'node:v8';
import vm from 'node:vm';

import { StoredResponse } from '@/lib/stored-response.test-helper';

const APP = path.join(import.meta.dirname, '..', 'app');

test('a kept answer still opens after its unread copies are garbage collected', async () => {
  v8.setFlagsFromString('--expose-gc');
  const gc = vm.runInNewContext('gc') as () => void;
  const kept = new StoredResponse(await new Response('hello').arrayBuffer(), { status: 201, headers: { 'X-Kept': 'yes' } });
  for (let i = 0; i < 5; i += 1) {
    (() => void kept.clone())();
    await new Promise((r) => setTimeout(r, 5));
    gc();
    await new Promise((r) => setTimeout(r, 5));
  }
  const res = kept.clone();
  assert.equal(await res.text(), 'hello');
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('X-Kept'), 'yes');
});

test('no service-worker test keeps a live Response in its fake store', () => {
  const files = readdirSync(APP).filter((f) => /^sw-.*\.test\.ts$/.test(f));
  assert.ok(files.length >= 5, 'the service-worker tests moved: this guard reads nothing');
  for (const f of files) {
    assert.doesNotMatch(readFileSync(path.join(APP, f), 'utf8'), /Map<string, Response>/, `${f} keeps a live Response; use StoredResponse`);
  }
});
