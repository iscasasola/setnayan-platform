/**
 * 📷 A GUEST THE LIST DOES NOT NAME HAS NOT LEFT (27 Dec 2026). One request gives at most 1,000 rows and says nothing about
 * the rest. The guest cameras follow the guest list, so both lists are read to their end, and a list that is not whole
 * switches nobody off. The stand-in database caps every request at 1,000 rows and refuses an over-long list of names.
 */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const need = createRequire(import.meta.url);
type Row = Record<string, unknown>;
const CAP = 1000;
let db: Record<string, Row[]> = {};
let refuse: (table: string, verb: string, from: number) => boolean = () => false;
let afterPage: (table: string, from: number) => void = () => {};

function from(table: string) {
  const preds: Array<(r: Row) => boolean> = [];
  let verb = 'select';
  let patch: unknown = null;
  let range: [number, number] = [0, Infinity];
  let counted = false;
  let tooLong = false;
  const run = () => {
    if (tooLong) return { data: null, error: { message: '400 Bad Request' }, count: null };
    if (refuse(table, verb, range[0])) return { data: null, error: { message: 'refused' }, count: null };
    if (verb === 'upsert') return db[table]!.push(...(patch as Row[]).map((r) => ({ revoked_at: null, ...r, seat_id: `new-${String(r.guest_id)}` }))), { data: null, error: null, count: null };
    const hit = (db[table] ?? []).filter((r) => preds.every((p) => p(r)));
    if (verb === 'update') for (const r of hit) Object.assign(r, patch);
    const answer = { data: hit.slice(range[0], Math.min(range[1] + 1, range[0] + CAP)).map((r) => ({ ...r })), error: null, count: counted ? hit.length : null };
    if (counted) afterPage(table, range[0]);
    return answer;
  };
  const q: Record<string, unknown> = {};
  q.select = (_: string, o?: { count?: string }) => ((counted = o?.count === 'exact'), q);
  q.update = (p: Row) => ((verb = 'update'), (patch = p), q);
  q.upsert = (p: Row[]) => ((verb = 'upsert'), (patch = p), q);
  q.eq = (c: string, v: unknown) => (preds.push((r) => r[c] === v), q);
  q.neq = (c: string, v: unknown) => (preds.push((r) => r[c] !== v), q);
  q.is = (c: string, v: unknown) => (preds.push((r) => (r[c] ?? null) === v), q);
  q.not = (c: string, _: string, v: unknown) => (preds.push((r) => (r[c] ?? null) !== v), q);
  q.gte = (c: string, v: number) => (preds.push((r) => Number(r[c]) >= v), q);
  q.in = (c: string, v: unknown[]) => ((tooLong = v.length > 600), preds.push((r) => v.includes(r[c])), q);
  q.order = () => q;
  q.limit = () => q;
  q.range = (a: number, b: number) => ((range = [a, b]), q);
  q.maybeSingle = async () => ({ ...run(), data: null });
  q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad);
  return q;
}
const admin = { from } as never;
{
  const Mod = need('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request.endsWith('lib/event-row-once')) return { eventRowOnce: async () => ({ data: { event_date: '2027-02-01' }, error: null }) };
    return load.call(this, request, ...rest);
  };
}
const { syncGuestCameras } = need('./papic-limited') as typeof import('./papic-limited');

const id = (i: number) => `g-${String(i).padStart(5, '0')}`;
const guest = (i: number, over: Row = {}): Row => ({ guest_id: id(i), event_id: 'ev', rsvp_status: 'attending', entry_source: 'host', passed_away: false, represented_by_guest_id: null, ...over });
const seat = (i: number, over: Row = {}): Row => ({ seat_id: `s-${id(i)}`, event_id: 'ev', guest_id: id(i), tier: 'roll', seat_index: 200 + i, revoked_at: null, ...over });
const snapshot = { snapshot_id: 'sn', event_id: 'ev', order_id: 'order', tier: 'roll', camera_cap: 5000 } as never;
const off = () => db.paparazzi_seats!.filter((s) => s.revoked_at).map((s) => s.guest_id);
/** 1,001 guests, each with a camera. */
beforeEach(() => {
  db = { guests: Array.from({ length: 1001 }, (_, i) => guest(i)), paparazzi_seats: Array.from({ length: 1001 }, (_, i) => seat(i)) };
  refuse = () => false;
  afterPage = () => {};
  test.mock.method(console, 'error', () => {});
});

test('1,001 guests: every camera stays on', async () => {
  assert.deepEqual(await syncGuestCameras(admin, 'ev', snapshot), { added: 0, revoked: 0, retiered: 0 });
  assert.deepEqual(off(), []);
});

test('the guest who declined loses theirs, also past the thousandth; nobody else', async () => {
  db.guests![3]!.rsvp_status = 'declined';
  db.guests![1000]!.rsvp_status = 'declined';
  assert.equal((await syncGuestCameras(admin, 'ev', snapshot)).revoked, 2);
  assert.deepEqual(off(), [id(3), id(1000)]);
});

test('a list that is not whole changes nothing', async () => {
  db.guests![3]!.rsvp_status = 'declined';
  const cases: Array<[string, typeof refuse, RegExp]> = [
    ['the second page of guests', (t, v, at) => t === 'guests' && at >= 500, /read guests failed/],
    ['the second page of cameras', (t, v, at) => t === 'paparazzi_seats' && v === 'select' && at >= 500, /read seats failed/],
  ];
  for (const [what, r, says] of cases) {
    refuse = r;
    await assert.rejects(syncGuestCameras(admin, 'ev', snapshot), says, what);
    assert.deepEqual(off(), [], what);
    assert.equal(db.paparazzi_seats!.length, 1001, what);
  }
});

test('a guest removed while the list is read: the one pushed past the page’s edge keeps their camera', async () => {
  afterPage = (table, at) => {
    if (table !== 'guests' || at !== 0) return;
    db.guests!.splice(0, 1);
    db.paparazzi_seats![0]!.guest_id = null;
  };
  assert.equal((await syncGuestCameras(admin, 'ev', snapshot)).revoked, 0);
  assert.deepEqual(off(), []);
});

test('a missing camera past the thousandth is added once; a new tier reaches every one', async () => {
  db.paparazzi_seats!.pop();
  assert.equal((await syncGuestCameras(admin, 'ev', snapshot)).added, 1);
  assert.equal(db.paparazzi_seats!.at(-1)!.guest_id, id(1000));
  const wider = { ...(snapshot as object), tier: 'unlimited' } as never;
  assert.equal((await syncGuestCameras(admin, 'ev', wider)).retiered, 1001);
  assert.ok(db.paparazzi_seats!.every((s) => s.tier === 'unlimited'));
});
