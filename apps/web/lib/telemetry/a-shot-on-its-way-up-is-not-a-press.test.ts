/**
 * Live (Admin › Problems, Dec 2026): "Stop recording button on /papic/seat/… — no answer", 5 times, came back once.
 * Stop ends the clip and saves it on the phone; the uploader's lane call (`callLane`, lib/papic-upload/lanes.ts) starts
 * within a second, so on a hall's weak signal its slow answer was filed against Stop. Nobody waits on it — the queue
 * keeps trying and the thumbnail says how sending goes. A lane call's TIMEOUT is not filed; its 5xx, and every other
 * /api timeout, still are.
 *
 * And "Close button on /open-shop — tapped again and again": a button that says it is working (`aria-busy="true"`) has
 * answered; another press on it is not counted as a dead or rage tap.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '../strip-comments';
import { LANE_ENDPOINT } from '../papic-upload/lanes';
import { QUEUE_SEND_PATHS, isQueueSend, watchRequest, type WireFault } from './fault-observer';

function run(apiPath: string, settle: (resolve: (r: Response) => void) => void) {
  const sent: WireFault[] = [];
  let fire: (() => void) | null = null;
  let resolve!: (r: Response) => void;
  const p = new Promise<Response>((r) => (resolve = r));
  watchRequest(p, { actionId: null, apiPath, page: '/papic/seat/abc', element: 'Stop recording' }, {
    setTimeout: (fn) => ((fire = fn), 1),
    clearTimeout: () => {},
    send: (w) => sent.push(w),
    count: () => {},
  });
  settle(resolve);
  return { sent, fire: () => fire?.() };
}

test('the queue paths are exactly the papic lanes, read from the uploader (never a second copy of the addresses)', () => {
  assert.deepEqual([...QUEUE_SEND_PATHS].sort(), Object.values(LANE_ENDPOINT).sort());
  assert.equal(isQueueSend('/api/papic/seat-capture'), true);
  assert.equal(isQueueSend('/api/papic/seat-capture/x'), false);
  assert.equal(isQueueSend(null), false);
});

test('a lane call with no answer is not filed against the press; any other /api call still is', () => {
  for (const path of QUEUE_SEND_PATHS) {
    const lane = run(path, () => {});
    lane.fire();
    assert.equal(lane.sent.length, 0, path);
  }
  const other = run('/api/papic/guest-tag', () => {});
  other.fire();
  assert.equal(other.sent.length, 1);
  assert.equal(other.sent[0]?.event_type, 'BUTTON_TIMEOUT');
});

test('a 5xx from a lane is still recorded', async () => {
  const lane = run('/api/papic/seat-capture', (resolve) => resolve(new Response(null, { status: 502 })));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(lane.sent.length, 1);
  assert.equal(lane.sent[0]?.event_type, 'ACTION_RETURNED_ERROR');
});

test('a press on a working (aria-busy) button is skipped before the rage counter and the dead-tap watch', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'lib/telemetry/fault-observer.ts'), 'utf8'));
  const skip = src.indexOf(`el.getAttribute('aria-busy') === 'true'`);
  assert.ok(skip > 0, 'the observer no longer skips a working button');
  assert.ok(skip < src.indexOf('isRage(el, Date.now())'), 'the skip must come before the rage count');
  // The press watch (pointerdown, #9097) builds its own MutationObserver earlier in the file: the dead-tap watch is the
  // one the click handler builds, so look for it after the click listener.
  const clickAt = src.indexOf("'click',");
  assert.ok(clickAt > 0 && clickAt < skip, 'the skip lives in the click handler');
  assert.ok(skip < src.indexOf('const mo = new MutationObserver', clickAt), 'the skip must come before the dead-tap watch');
});
