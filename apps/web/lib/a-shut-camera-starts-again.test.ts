/**
 * 🔁 A SHUT CAMERA STARTS AGAIN (27 Dec 2026). The camera that ran out of the event's credits, or that the host had not
 * opened, said "Your camera starts again the moment they do" and stayed shut until the page was loaded anew.
 *
 *  1. It asks in the request it already sends (no second poll), only while it is shut.
 *  2. While nothing changed, one read ends it; a failed read never opens it.
 *  3. It hears what this guest may shoot now, and never the event's own figure.
 *  4. The camera asks on coming back, on being online again, on a press and by itself; when it starts, what waits is sent.
 * That a waiting shot lands once after a top-up: lib/papic-upload/replayer.test.ts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { readCameraAgain } from './papic-camera-again';
import { eventLookUrl, fetchEventLook, type CameraAgain } from './papic-live-look';

const read = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
const POOL = 987_654;

/** A service client that answers from a table and writes down every read. */
function db(rpc: Record<string, unknown>) {
  const reads: string[] = [];
  const answer = (what: string, data: unknown) => {
    reads.push(what);
    return Promise.resolve(data instanceof Error ? { data: null, error: { code: 'XX000', message: data.message } } : { data, error: null });
  };
  const from = (table: string) => {
    const q = { select: () => q, eq: () => q, maybeSingle: () => answer(table, null), then: (ok: (v: unknown) => unknown) => answer(table, []).then(ok) };
    return q;
  };
  return { reads, client: { rpc: (name: string) => answer(name, rpc[name] ?? null), from } as never };
}
const pool = (left: number) => [{ applies: true, guest_count: 10, base_points: 0, granted_points: POOL, total_points: POOL, used_points: POOL - left, remaining_points: left, soft_stop_at: 1 }];

test('1 · the camera asks in the look request it already sends, and only while it is shut', async () => {
  assert.equal(eventLookUrl(null), '/api/papic/event-look');
  assert.equal(eventLookUrl(null, 'credits'), '/api/papic/event-look?shut=credits');
  assert.equal(eventLookUrl('a b', 'host'), '/api/papic/event-look?seat=a%20b&shut=host');
  const was = globalThis.fetch;
  const heard: CameraAgain[] = [];
  globalThis.fetch = (async () => new Response(JSON.stringify({ style: 'ORIG', camera: { again: true } }))) as typeof fetch;
  try {
    assert.equal(await fetchEventLook(null, 'credits', (a) => heard.push(a)), 'ORIG');
    await fetchEventLook(null, null, (a) => heard.push(a));
  } finally {
    globalThis.fetch = was;
  }
  assert.deepEqual(heard, [{ again: true }]);
});

test('2 · while nothing changed one read ends it: a thousand guests may wait', async () => {
  const empty = db({ papic_event_pool_status: pool(0) });
  assert.deepEqual(await readCameraAgain(empty.client, 'e', 'g', 'credits'), { again: false });
  assert.deepEqual(empty.reads, ['papic_event_pool_status']);
  const closed = db({ papic_guest_spend_ceiling: 0 });
  assert.deepEqual(await readCameraAgain(closed.client, 'e', 'g', 'host'), { again: false });
  assert.deepEqual(closed.reads, ['papic_guest_spend_ceiling']);
  const used = db({ papic_guest_spend_ceiling: 5, papic_guest_ceiling_spend: 5 });
  assert.deepEqual(await readCameraAgain(used.client, 'e', 'g', 'host'), { again: false, usedUp: 5 }, 'opened and all used: the camera is told');
  assert.equal(used.reads.length, 2);
});

test('2 · a failed read keeps the camera as it is, never opens it', async () => {
  const down = new Error('down');
  assert.equal(await readCameraAgain(db({ papic_event_pool_status: down }).client, 'e', 'g', 'credits'), null);
  assert.equal(await readCameraAgain(db({ papic_guest_spend_ceiling: down }).client, 'e', 'g', 'host'), null);
  assert.equal(await readCameraAgain(db({ papic_guest_spend_ceiling: 5, papic_guest_ceiling_spend: down }).client, 'e', 'g', 'host'), null);
});

test('3 · it hears what this guest may shoot now; the event\'s own figure stays on the server', async () => {
  const added = await readCameraAgain(db({ papic_event_pool_status: pool(POOL - 3) }).client, 'e', 'g', 'credits');
  assert.ok(added?.again && added.count && !added.count.capApplies && !added.count.poolEmpty);
  assert.doesNotMatch(JSON.stringify(added), new RegExp(`${POOL}|${POOL - 3}`));
  const opened = await readCameraAgain(db({ papic_event_pool_status: pool(9), papic_guest_spend_ceiling: 20, papic_guest_ceiling_spend: 2 }).client, 'e', 'g', 'host');
  assert.deepEqual(opened, { again: true, count: { remaining: 18, total: 20, capApplies: true, poolLow: opened?.again ? opened.count!.poolLow : null, poolEmpty: false, countUnread: false } });
  // Opened by the host while the event's credits are out: the camera says that instead.
  const out = await readCameraAgain(db({ papic_event_pool_status: pool(0), papic_guest_spend_ceiling: 20, papic_guest_ceiling_spend: 0 }).client, 'e', 'g', 'host');
  assert.ok(out?.again && out.count?.poolEmpty);
  // A seat's camera has no limit of its own here.
  assert.deepEqual(await readCameraAgain(db({ papic_event_pool_status: pool(9) }).client, 'e', null, 'credits'), { again: true });
});

test('3 · whose camera it is comes from the session, never from the address', () => {
  const route = read('app/api/papic/event-look/route.ts');
  assert.match(route, /guestId = session\.guest_id;/);
  assert.match(route, /readCameraAgain\(admin, eventId, guestId, shut\)/);
  assert.equal(route.match(/asked\.get\(/g)!.length, 3, 'the address says only the seat, why the camera is shut, and that the decorator asks if it is open');
});

test('4 · the camera asks when online again, on a press and by itself, and sends what waits when it starts', () => {
  const cam = read('app/papic/guest/_components/papic-guest-capture.tsx');
  assert.match(cam, /fetchEventLook\(seatToken, shutForRef\.current, /, 'the minute poll and the read on coming back (watchLook) carry the question');
  assert.match(cam, /return watchLook\(look, \{ doc: document \}\);/);
  assert.match(cam, /if \(!shutFor\) return;\s+const onOnline = [^;]+refresh\(\);\s+window\.addEventListener\('online', onOnline\);/);
  assert.equal(cam.match(/<CheckAgain state=\{checked\} onPress=\{checkAgain\} \/>/g)!.length, 2, 'both promises carry the press');
  const start = cam.slice(cam.indexOf('const startAgain'), cam.indexOf('const checkAgain'));
  assert.match(start, /setPoolEmpty\(count\?\.poolEmpty === true\);/);
  assert.match(start, /setCapReached\(false\);/);
  assert.match(start, /else if \(answer\.usedUp\) \{\s+setLimit\(\{ total: answer\.usedUp, capApplies: true \}\);\s+setRemaining\(0\);/, 'used up is said as used up, not as "not opened yet"');
  assert.match(start, /papicUploader\(\)\.wake\(\);/);
  assert.doesNotMatch(start + cam.slice(cam.indexOf('const checkAgain'), cam.indexOf('const low =')), /location\.reload|router\.refresh/, 'one small request, no page load');
});
