/**
 * Live (Problems list, Dec 2026): `BUTTON_TIMEOUT · route:/api/health` on `/[slug]/invite/enter`, 22 times — the
 * stale-tab check's ping on a guest's phone coming back to the tab, filed as if a button hung. `/api/health` does no
 * work, so a missing answer is the guest's connection. Its timeout is not filed; its 5xx, and every other /api
 * timeout, still are.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '../strip-comments';
import { CONNECTION_PROBE_PATHS, isConnectionProbe, watchRequest, type WireFault } from './fault-observer';

function run(apiPath: string, settle: (resolve: (r: Response) => void) => void) {
  const sent: WireFault[] = [];
  let fire: (() => void) | null = null;
  let resolve!: (r: Response) => void;
  const p = new Promise<Response>((r) => (resolve = r));
  watchRequest(p, { actionId: null, apiPath, page: '/abc/invite/enter', element: null }, {
    setTimeout: (fn) => ((fire = fn), 1),
    clearTimeout: () => {},
    send: (w) => sent.push(w),
    count: () => {},
  });
  settle(resolve);
  return { sent, fire: () => fire?.() };
}

test('the exact probe path is listed (a new one is added here on purpose, not by drift)', () => {
  assert.deepEqual([...CONNECTION_PROBE_PATHS], ['/api/health']);
  assert.equal(isConnectionProbe('/api/health'), true);
  assert.equal(isConnectionProbe('/api/health/deep'), false);
  assert.equal(isConnectionProbe(null), false);
});

test('a version check with no answer is not filed; any other /api call with no answer still is', () => {
  const probe = run('/api/health', () => {});
  probe.fire();
  assert.equal(probe.sent.length, 0);

  const other = run('/api/guests/search', () => {});
  other.fire();
  assert.equal(other.sent.length, 1);
  assert.equal(other.sent[0]?.event_type, 'BUTTON_TIMEOUT');
});

test('a 5xx from the version check is still recorded', async () => {
  const probe = run('/api/health', (resolve) => resolve(new Response(null, { status: 503 })));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(probe.sent.length, 1);
  assert.equal(probe.sent[0]?.event_type, 'ACTION_RETURNED_ERROR');
});

test('/api/health still does no database or storage work (the reason the skip is honest)', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/api/health/route.ts'), 'utf8'));
  assert.doesNotMatch(src, /supabase|createClient|r2|fetch\(/i);
});
