/**
 * 🧽 EVERY SELFIE, NOT THE FIRST THOUSAND (27 Dec 2026). One request gives at most 1,000 rows and says nothing about the
 * rest. The couple's "off" and the sweep read their lists to the end, say when they are not finished, and go on.
 * The stand-in database caps every request at 1,000 rows, as the real one does.
 */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const need = createRequire(import.meta.url);
type Row = Record<string, unknown>;
const CAP = 1000;
let db: Record<string, Row[]> = {};
let refuse: (table: string, verb: string, from: number) => boolean = () => false;
let files: string[] = [];
let onErase: () => void = () => {};

function from(table: string) {
  const preds: Array<(r: Row) => boolean> = [];
  let verb = 'select';
  let patch: Row = {};
  let range: [number, number] = [0, Infinity];
  let head = false;
  let counted = false;
  const run = () => {
    if (refuse(table, verb, range[0])) return { data: null, error: { message: 'refused' }, count: null };
    const hit = (db[table] ?? []).filter((r) => preds.every((p) => p(r)));
    if (verb === 'update') for (const r of hit) Object.assign(r, patch);
    if (verb === 'delete') db[table] = db[table]!.filter((r) => !hit.includes(r));
    const data = head ? null : hit.slice(range[0], Math.min(range[1] + 1, range[0] + CAP)).map((r) => ({ ...r, events: db.events!.find((e) => e.event_id === r.event_id) }));
    return { data, error: null, count: counted ? hit.length : null };
  };
  const q: Record<string, unknown> = {};
  q.select = (_: string, o?: { count?: string; head?: boolean }) => ((counted = o?.count === 'exact'), (head = o?.head === true), q);
  q.update = (p: Row) => ((verb = 'update'), (patch = p), q);
  q.delete = () => ((verb = 'delete'), q);
  q.eq = (c: string, v: unknown) => (preds.push((r) => r[c] === v), q);
  q.order = () => q;
  q.range = (a: number, b: number) => ((range = [a, b]), q);
  q.maybeSingle = async () => {
    const a = run();
    return { ...a, data: a.data?.[0] ?? null };
  };
  q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad);
  return q;
}
const admin = { from } as never;
{
  const Mod = need('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request.endsWith('lib/supabase/admin')) return { createAdminClient: () => admin };
    if (request.endsWith('lib/periodic-jobs')) return { runClaimedJob: async () => {} };
    if (request.endsWith('lib/cleanup-delete')) return { executeCleanupDelete: async (t: { key: string }) => (files.push(t.key), onErase()) };
    return load.call(this, request, ...rest);
  };
}
const { eraseEventFaceTaggingSelfies, faceSelfiesLeft, runPapicCloseSelfieErase } = need('./face-selfie-erase') as typeof import('./face-selfie-erase');

const DAY = 86_400_000;
const iso = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const ref = (ev: string, g: string) => `r2://setnayan-media/events/${ev}/guest-selfies/${g}/a.jpg`;
/** `n` guests at one event, each with a selfie in both places it can live. */
function event(id: string, n: number, over: Row = {}) {
  db.events!.push({ event_id: id, event_date: iso(30), event_end_date: null, papic_window_end: null, face_tagging_declined_by_couple: true, ...over });
  for (let i = 0; i < n; i++) {
    const guest_id = `${id}-${i}`;
    db.guest_face_enrollments!.push({ id: db.guest_face_enrollments!.length, event_id: id, guest_id, asset_url: ref(id, guest_id) });
    db.guests!.push({ event_id: id, guest_id, photo_url: ref(id, guest_id), photo_source: 'selfie' });
  }
}
const left = (id: string) => db.guest_face_enrollments!.filter((r) => r.event_id === id).length + db.guests!.filter((r) => r.event_id === id && r.photo_source === 'selfie').length;
beforeEach(() => {
  db = { events: [], guest_face_enrollments: [], guests: [] };
  refuse = () => false;
  files = [];
  onErase = () => {};
  for (const m of ['error', 'warn', 'info'] as const) test.mock.method(console, m, () => {});
});

test('1,001 guests: "off" erases every one, and only then says finished', async () => {
  event('ev', 1001);
  event('other', 3);
  assert.deepEqual(await eraseEventFaceTaggingSelfies(admin, 'ev'), { erased: 1001, finished: true });
  assert.equal(left('ev'), 0);
  assert.equal(files.length, 1001);
  assert.equal(left('other'), 6, 'another event was touched');
});

test('the time is up: not finished, the rest is still counted, and the next sweep ends it', async () => {
  event('ev', 1001);
  let now = Date.now();
  test.mock.method(Date, 'now', () => now);
  onErase = () => void (now += 100);
  const first = await eraseEventFaceTaggingSelfies(admin, 'ev', 2000);
  assert.equal(first.finished, false);
  assert.ok(first.erased > 0 && first.erased < 1001, String(first.erased));
  assert.equal(await faceSelfiesLeft(admin, 'ev'), 1001 - first.erased);
  onErase = () => {};
  assert.equal(await runPapicCloseSelfieErase(), 1001 - first.erased);
  assert.equal(await faceSelfiesLeft(admin, 'ev'), 0);
  test.mock.restoreAll();
});

test('a page of the list, one guest, or the last count that failed: never "finished"', async () => {
  const cases: Array<[string, typeof refuse]> = [
    ['the second page', (t, v, at) => t === 'guest_face_enrollments' && v === 'select' && at >= 500],
    ['one guest’s erase', (t, v) => t === 'guest_face_enrollments' && v === 'delete'],
    ['the switch', (t, v) => t === 'events' && v === 'select'],
  ];
  for (const [what, r] of cases) {
    db = { events: [], guest_face_enrollments: [], guests: [] };
    event('ev', 1001);
    // Only the enrolments, so the second list cannot fill in for the first.
    db.guests = db.guests!.map((g) => ({ ...g, photo_source: null }));
    refuse = r;
    assert.equal((await eraseEventFaceTaggingSelfies(admin, 'ev')).finished, false, what);
  }
  refuse = (t) => t === 'guests';
  assert.equal(await faceSelfiesLeft(admin, 'ev'), null, 'a count that failed is not "none"');
});

test('switched on: nothing is erased, also when it is switched on half way', async () => {
  event('ev', 40, { face_tagging_declined_by_couple: false });
  assert.deepEqual(await eraseEventFaceTaggingSelfies(admin, 'ev'), { erased: 0, finished: true });
  assert.equal(await runPapicCloseSelfieErase(), 0, 'the sweep erased at an event that is on and not over');
  assert.equal(left('ev'), 80);
  db.events![0]!.face_tagging_declined_by_couple = true;
  onErase = () => void (db.events![0]!.face_tagging_declined_by_couple = false);
  const r = await eraseEventFaceTaggingSelfies(admin, 'ev');
  assert.equal(r.erased, 10);
  assert.equal(r.finished, false);
});

test('the sweep: 1,001 guests of events still to come do not hide the one that is over', async () => {
  event('to-come', 1001, { face_tagging_declined_by_couple: false });
  event('over', 1, { event_date: iso(-10), face_tagging_declined_by_couple: false });
  event('no-date', 1, { event_date: null, face_tagging_declined_by_couple: false });
  assert.equal(await runPapicCloseSelfieErase(), 1);
  assert.deepEqual([left('over'), left('to-come'), left('no-date')], [0, 2002, 2]);
});

test('the sweep: a list not read to its end erases what it saw and fails its run', async () => {
  event('over', 1001, { event_date: iso(-10) });
  refuse = (t, v, at) => v === 'select' && at >= 500 && t !== 'events';
  await assert.rejects(runPapicCloseSelfieErase(), /not read to its end/);
  assert.equal(files.length, 500);
});

test('the couple’s card and the line after the press say it is not finished', () => {
  const read = (p: string) => stripComments(readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/studio/papic', p), 'utf8'));
  const card = read('_components/face-tagging-choice.tsx');
  assert.match(card, /const left = declined \? await faceSelfiesLeft\(createAdminClient\(\), eventId\) : 0;/);
  assert.match(card, /left === null \? SELFIES_UNREAD_LINE : SELFIES_LEFT_LINE/);
  assert.equal(card.split('{erasing}').length - 1, 3, 'the card, the row and the switch row each show it');
  assert.match(read('_components/papic-outcome-banners.tsx'), /faceTagging === 'erasing'\s*\? SELFIES_LEFT_LINE/);
  const act = read('face-tagging-actions.ts');
  assert.match(act, /finished \? \(declined \? 'off' : 'on'\) : 'erasing'/);
  // Turned on again only once "off" has erased everything.
  assert.match(act, /const cleared = declined \|\| \(await eraseEventFaceTaggingSelfies\(admin, eventId\)\)\.finished;\s*const \{ error \} = cleared\s*\? await admin/);
});
