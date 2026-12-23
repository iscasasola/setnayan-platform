/**
 * The selfie move, driven against an in-memory storage and database: the order, every failure at every step, a retry
 * after each, and an erasure landing in the middle. After each one the same question is asked: can every guest who
 * still has a selfie still see it?
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_FAILURES_IN_A_ROW,
  SELFIE_COLUMNS,
  SELFIE_PRIVATE_BUCKET as PRIV,
  SELFIE_PUBLIC_BUCKET as PUB,
  moveOneSelfie,
  runSelfieMove,
  selfieRowPorts,
  type SelfieMovePorts,
  type SelfieRow,
} from './guest-selfie-private-move';
import { guestSelfiePolicy, legacyGuestSelfiePolicy, parseClientRef } from './r2-client-ref';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const E = uuid(1);
const G = uuid(2);
const keyFor = (n: number, guest = G, event = E) => `events/${event}/guest-selfies/${guest}/${uuid(n)}.jpg`;
const K = keyFor(100);
const pub = (k: string) => `r2://${PUB}/${k}`;
const priv = (k: string) => `r2://${PRIV}/${k}`;
const [GUESTS, ENROLLMENTS] = SELFIE_COLUMNS;

const row = (value: string, at: SelfieRow['at'] = GUESTS, over: Partial<SelfieRow> = {}): SelfieRow => ({
  at,
  id: at === GUESTS ? G : 7,
  eventId: E,
  guestId: G,
  value,
  ...over,
});

type Obj = { size: number; etag: string };
type Op = 'listKeys' | 'head' | 'copy' | 'remove' | 'allRows' | 'rowsNaming' | 'repoint';

function world(init: { files?: Record<string, Obj>; rows?: SelfieRow[] }) {
  const files = new Map(Object.entries(init.files ?? {}));
  let rows = (init.rows ?? []).map((r) => ({ ...r }));
  const log: string[] = [];
  /** Runs before the Nth call (1-based) of an op; throw in it to fail that call. */
  const hooks: Array<{ op: Op; nth: number; run: () => void }> = [];
  const calls: Partial<Record<Op, number>> = {};
  const enter = (op: Op) => {
    const n = (calls[op] = (calls[op] ?? 0) + 1);
    for (const h of hooks) if (h.op === op && h.nth === n) h.run();
  };
  const ports: SelfieMovePorts = {
    async listKeys(bucket) {
      enter('listKeys');
      return [...files.keys()].filter((r) => r.startsWith(`r2://${bucket}/`)).map((r) => r.slice(`r2://${bucket}/`.length));
    },
    async head(bucket, key) {
      enter('head');
      const f = files.get(`r2://${bucket}/${key}`);
      return f ? { kind: 'present', ...f } : { kind: 'absent' };
    },
    async copy(key) {
      enter('copy');
      log.push('copy');
      const f = files.get(pub(key));
      if (!f) throw new Error('no source');
      files.set(priv(key), { ...f });
    },
    async remove(t) {
      enter('remove');
      log.push(t.bucket === PUB ? 'delete-public' : 'delete-private');
      files.delete(`r2://${t.bucket}/${t.key}`);
    },
    async allRows() {
      enter('allRows');
      return rows.map((r) => ({ ...r }));
    },
    async rowsNaming(key) {
      enter('rowsNaming');
      return rows.filter((r) => r.value.includes(key)).map((r) => ({ ...r }));
    },
    async repoint(r, from, to) {
      enter('repoint');
      log.push(`repoint:${r.at.table}`);
      const hit = rows.find((x) => x.at === r.at && x.id === r.id && x.value === from);
      if (hit) hit.value = to;
      return Boolean(hit);
    },
  };
  return {
    ports,
    files,
    log,
    rows: () => rows,
    setRows: (next: SelfieRow[]) => void (rows = next),
    on: (op: Op, nth: number, run: () => void) => void hooks.push({ op, nth, run }),
    fail: (op: Op, nth: number) =>
      void hooks.push({ op, nth, run: () => { throw new Error(`${op} down`); } }),
    clearHooks: () => void (hooks.length = 0),
    assertViewable() {
      for (const r of rows) assert.ok(files.has(r.value), `a row names a file that does not exist: ${r.value}`);
    },
  };
}

const FILE: Obj = { size: 1234, etag: 'abc' };
const ready = () => world({ files: { [pub(K)]: FILE }, rows: [row(pub(K)), row(pub(K), ENROLLMENTS)] });
const apply = { apply: true };

test('the two buckets are the ones the live policies name', () => {
  assert.ok(parseClientRef(priv(K), guestSelfiePolicy(E, G)));
  assert.ok(parseClientRef(pub(K), legacyGuestSelfiePolicy(E, G)));
  assert.notEqual(PRIV, PUB);
});

test('copy, then both rows, then the public delete, in that order', async () => {
  const w = ready();
  assert.equal(await moveOneSelfie(w.ports, K, apply), 'moved');
  assert.deepEqual(w.log, ['copy', 'repoint:guests', 'repoint:guest_face_enrollments', 'delete-public']);
  assert.deepEqual([...w.files.keys()], [priv(K)]);
  assert.ok(w.rows().every((r) => r.value === priv(K)));
  // Again: nothing left to do, and nothing done.
  w.log.length = 0;
  assert.equal(await moveOneSelfie(w.ports, K, apply), 'moved');
  assert.deepEqual(w.log, []);
});

test('a failure at ANY call leaves every selfie viewable, and the next run finishes', async () => {
  const counts: Array<[Op, number]> = [['head', 4], ['copy', 1], ['rowsNaming', 3], ['repoint', 2], ['remove', 1]];
  for (const [op, times] of counts) {
    for (let nth = 1; nth <= times; nth += 1) {
      const w = ready();
      w.fail(op, nth);
      const outcome = await moveOneSelfie(w.ports, K, apply);
      assert.match(outcome, /^failed_/, `${op} #${nth}`);
      w.assertViewable();
      if (!(op === 'rowsNaming' && nth === 3)) assert.ok(w.files.has(pub(K)), `${op} #${nth} deleted the original`);
      w.clearHooks();
      assert.equal(await moveOneSelfie(w.ports, K, apply), 'moved', `retry after ${op} #${nth}`);
      w.assertViewable();
      assert.deepEqual([...w.files.keys()], [priv(K)]);
    }
  }
});

test('"could not tell" from storage is a failure, never "not there"', async () => {
  const w = ready();
  const ports: SelfieMovePorts = { ...w.ports, head: async () => ({ kind: 'unknown' }) };
  assert.equal(await moveOneSelfie(ports, K, apply), 'failed_storage_check');
  assert.deepEqual(w.log, []);
});

test('a copy that does not match is never pointed at, and the original stays', async () => {
  for (const bad of [{ size: 10, etag: 'abc' }, { size: 1234, etag: 'other' }, { size: 0, etag: 'abc' }]) {
    const w = ready();
    const ports: SelfieMovePorts = { ...w.ports, copy: async (k) => void w.files.set(priv(k), bad) };
    assert.equal(await moveOneSelfie(ports, K, apply), 'failed_verify');
    assert.deepEqual(w.log, []);
    assert.ok(w.files.has(pub(K)));
    // The next run replaces the bad copy, since no row shows it.
    assert.equal(await moveOneSelfie(w.ports, K, apply), 'moved');
  }
});

test('an empty original is not taken as copied', async () => {
  const w = world({ files: { [pub(K)]: { size: 0, etag: 'x' } }, rows: [row(pub(K))] });
  assert.equal(await moveOneSelfie(w.ports, K, apply), 'failed_verify');
  assert.ok(w.files.has(pub(K)));
});

test('a file no row names is reported and left where it is', async () => {
  const w = world({ files: { [pub(K)]: FILE } });
  assert.equal(await moveOneSelfie(w.ports, K, apply), 'unreferenced');
  assert.deepEqual(w.log, []);
  assert.ok(w.files.has(pub(K)));
});

test('a row of another guest, another event, or in another form stops the move untouched', async () => {
  for (const odd of [
    row(pub(K), ENROLLMENTS, { guestId: uuid(9) }),
    row(pub(K), ENROLLMENTS, { eventId: uuid(9) }),
    row(`https://files.example.test/${K}`, ENROLLMENTS),
  ]) {
    const w = world({ files: { [pub(K)]: FILE }, rows: [row(pub(K)), odd] });
    assert.equal(await moveOneSelfie(w.ports, K, apply), 'left_unexpected_row');
    assert.deepEqual(w.log, []);
  }
});

test('a private file a row already shows is never overwritten by a different public one', async () => {
  const w = world({
    files: { [pub(K)]: FILE, [priv(K)]: { size: 9, etag: 'z' } },
    rows: [row(priv(K)), row(pub(K), ENROLLMENTS)],
  });
  assert.equal(await moveOneSelfie(w.ports, K, apply), 'left_private_differs');
  assert.deepEqual(w.log, []);
});

test('original already gone, copy present: the row is repointed and nothing is deleted', async () => {
  const w = world({ files: { [priv(K)]: FILE }, rows: [row(pub(K))] });
  assert.equal(await moveOneSelfie(w.ports, K, apply), 'moved');
  assert.deepEqual(w.log, ['repoint:guests']);
  w.assertViewable();
});

test('neither bucket has it: reported, row untouched', async () => {
  const w = world({ rows: [row(pub(K))] });
  assert.equal(await moveOneSelfie(w.ports, K, apply), 'file_missing');
  assert.equal(w.rows()[0]!.value, pub(K));
});

test('a guest who retook their selfie mid-move keeps the new one', async () => {
  const w = world({ files: { [pub(K)]: FILE }, rows: [row(pub(K)), row(pub(K), ENROLLMENTS)] });
  const newer = priv(keyFor(200));
  w.files.set(newer, FILE);
  w.on('repoint', 1, () => { w.rows()[0]!.value = newer; });
  assert.equal(await moveOneSelfie(w.ports, K, apply), 'moved');
  assert.equal(w.rows()[0]!.value, newer);
  w.assertViewable();
});

test('a row that takes the old ref after the repoint keeps the public file', async () => {
  const w = ready();
  w.on('rowsNaming', 2, () => w.setRows([...w.rows(), row(pub(K), ENROLLMENTS, { id: 8 })]));
  assert.equal(await moveOneSelfie(w.ports, K, apply), 'kept_still_named');
  w.assertViewable();
  assert.equal(await moveOneSelfie(w.ports, K, apply), 'moved');
});

test('erased mid-move: the copy we made goes too, before or after the public delete', async () => {
  for (const nth of [2, 3]) {
    const w = ready();
    w.on('rowsNaming', nth, () => { w.setRows([]); w.files.delete(pub(K)); });
    assert.equal(await moveOneSelfie(w.ports, K, apply), 'erased_meanwhile');
    assert.equal(w.files.size, 0, `rows read #${nth}: face data survived its erasure`);
  }
});

test('a private file this run did not make is never taken back', async () => {
  const w = world({ files: { [pub(K)]: FILE, [priv(K)]: FILE }, rows: [row(pub(K))] });
  w.on('rowsNaming', 2, () => w.setRows([]));
  assert.equal(await moveOneSelfie(w.ports, K, apply), 'erased_meanwhile');
  assert.ok(w.files.has(priv(K)));
  assert.ok(!w.log.includes('delete-private'));
});

test('the dry run counts and writes nothing', async () => {
  const [K2, K3, K4] = [keyFor(101), keyFor(102), keyFor(103)];
  const w = world({
    files: {
      [pub(K)]: FILE,
      [pub(K2)]: FILE,
      [priv(K2)]: FILE,
      [pub(K3)]: FILE,
      [priv(K4)]: FILE,
      [pub(`events/${E}/guest-selfies/${G}/odd name.jpg`)]: FILE,
    },
    rows: [row(pub(K)), row(priv(K2), ENROLLMENTS), row('r2://x/guest-selfies/', ENROLLMENTS, { id: 9 })],
  });
  const before = JSON.stringify([[...w.files], w.rows()]);
  const r = await runSelfieMove(w.ports, { apply: false });
  assert.equal(JSON.stringify([[...w.files], w.rows()]), before);
  assert.deepEqual(w.log, []);
  assert.deepEqual(r, {
    applied: false,
    publicFiles: 4,
    rowsOnPublic: 1,
    unreadableRows: 1,
    unexpectedNames: 1,
    privateUnreferenced: 1,
    outcomes: { would_move: 1, would_finish: 1, unreferenced: 1 },
    notReached: 0,
    stoppedEarly: false,
  });
  assert.doesNotMatch(JSON.stringify(r), /events\/|0000-/, 'the report names a file');
});

test('a limited run picks up where the last one stopped, past files it must leave alone', async () => {
  const keys = [1, 2, 3, 4].map((n) => keyFor(100 + n));
  const w = world({
    files: Object.fromEntries(keys.map((k) => [pub(k), FILE])),
    // keys[0] has no row and sorts first: it must not use up every limited run.
    rows: keys.slice(1).map((k, i) => row(pub(k), ENROLLMENTS, { id: i })),
  });
  const first = await runSelfieMove(w.ports, { apply: true, limit: 2 });
  assert.deepEqual(first.outcomes, { unreferenced: 1, moved: 2 });
  assert.equal(first.notReached, 1);
  const second = await runSelfieMove(w.ports, { apply: true, limit: 2 });
  assert.deepEqual(second.outcomes, { unreferenced: 1, moved: 1 });
  w.assertViewable();
  assert.deepEqual([...w.files.keys()].filter((k) => k.startsWith(`r2://${PUB}/`)), [pub(keys[0]!)]);
});

test('a failed listing or read stops the run before any write', async () => {
  for (const op of ['listKeys', 'allRows'] as const) {
    const w = ready();
    w.fail(op, 1);
    await assert.rejects(runSelfieMove(w.ports, apply));
    assert.deepEqual(w.log, []);
  }
});

test('an outage stops the run instead of failing every file', async () => {
  const keys = Array.from({ length: MAX_FAILURES_IN_A_ROW + 3 }, (_, n) => keyFor(300 + n));
  const w = world({
    files: Object.fromEntries(keys.map((k) => [pub(k), FILE])),
    rows: keys.map((k, i) => row(pub(k), ENROLLMENTS, { id: i })),
  });
  const ports: SelfieMovePorts = { ...w.ports, copy: async () => { throw new Error('down'); } };
  const r = await runSelfieMove(ports, apply);
  assert.equal(r.stoppedEarly, true);
  assert.deepEqual(r.outcomes, { failed_copy: MAX_FAILURES_IN_A_ROW });
  assert.equal(r.notReached, 3);
});

// ── The database half ──────────────────────────────────────────────────────

/** Just enough of the query builder to run the real filters over real rows. */
function fakeDb(tables: Record<string, Array<Record<string, unknown>>>, failing?: string) {
  return {
    from(table: string) {
      let rows = tables[table] ?? [];
      let patch: Record<string, unknown> | null = null;
      const run = () => {
        if (table === failing) return { data: null, error: { message: 'down' } };
        if (patch) for (const r of rows) Object.assign(r, patch);
        return { data: rows.map((r) => ({ ...r })), error: null };
      };
      const q = {
        select: () => q,
        update: (p: Record<string, unknown>) => ((patch = p), q),
        like: (c: string, p: string) => ((rows = rows.filter((r) => String(r[c] ?? '').includes(p.slice(1, -1)))), q),
        eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), q),
        order: () => q,
        range: (a: number, b: number) => ((rows = rows.slice(a, b + 1)), q),
        then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, no),
      };
      return q;
    },
  } as unknown as Parameters<typeof selfieRowPorts>[0];
}

test('rows are read from both columns, past one page', async () => {
  const enrollments = Array.from({ length: 1201 }, (_, i) => ({
    id: i, event_id: E, guest_id: G, asset_url: pub(keyFor(1000 + i)),
  }));
  const db = fakeDb({
    guests: [
      { guest_id: G, event_id: E, photo_url: pub(K) },
      { guest_id: uuid(3), event_id: E, photo_url: 'https://lh3.example.test/a.jpg' },
      { guest_id: uuid(4), event_id: E, photo_url: null },
    ],
    guest_face_enrollments: enrollments,
  });
  const ports = selfieRowPorts(db);
  assert.equal((await ports.allRows()).length, 1202);
  assert.deepEqual(await ports.rowsNaming(K), [row(pub(K))]);
});

test('a failed read throws; it never reads as "no row names this file"', async () => {
  for (const table of ['guests', 'guest_face_enrollments']) {
    const ports = selfieRowPorts(fakeDb({}, table));
    await assert.rejects(ports.rowsNaming(K));
    await assert.rejects(ports.allRows());
  }
});

test('the repoint writes only over the old ref', async () => {
  const tables = { guests: [{ guest_id: G, event_id: E, photo_url: pub(K) }] };
  const ports = selfieRowPorts(fakeDb(tables));
  assert.equal(await ports.repoint(row(pub(K)), pub(K), priv(K)), true);
  assert.equal(tables.guests[0]!.photo_url, priv(K));
  tables.guests[0]!.photo_url = 'someone-chose-another';
  assert.equal(await ports.repoint(row(pub(K)), pub(K), priv(K)), false);
  assert.equal(tables.guests[0]!.photo_url, 'someone-chose-another');
});
