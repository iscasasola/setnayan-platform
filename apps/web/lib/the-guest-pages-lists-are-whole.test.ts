/** The entourage and the march on the event's page, and the announcement for who holds a pass: the list is read to its end. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readWhole } from './read-whole';
import { withSchemaRetry } from './read-retry';

const id = (n: number) => `g${String(n).padStart(5, '0')}`;
const GUESTS = Array.from({ length: 1001 }, (_, i) => ({ guest_id: id(i), first_name: 'Ana', last_name: `L${i}`, role: 'principal_sponsor', extra_roles: [], side: 'bride' }));
const world = { refuseFrom: -1 };
const db = {
  from: (table: string) => {
    let [a, b] = [0, 999];
    let counted = false;
    const q: Record<string, unknown> = {
      select: (_c: string, o?: { count?: string }) => ((counted = o?.count === 'exact'), q),
      range: (x: number, y: number) => (([a, b] = [x, Math.min(y, x + 999)]), q),
      maybeSingle: async () => ({ data: null, error: null }),
      then: (ok: (v: unknown) => unknown) => {
        const all = table === 'guests' ? GUESTS : [];
        const refused = table === 'guests' && a === world.refuseFrom;
        return Promise.resolve(refused ? { data: null, error: { message: 'refused' }, count: null } : { data: all.slice(a, b + 1), error: null, count: counted ? all.length : null }).then(ok);
      },
    };
    for (const k of ['eq', 'neq', 'is', 'in', 'or', 'not', 'order', 'limit']) q[k] = () => q;
    return q;
  },
} as unknown as SupabaseClient;

const Mod = require('node:module');
const load = Mod._load;
Mod._load = function (request: string, ...rest: unknown[]) {
  if (request === 'server-only') return {};
  if (request === 'react') return { ...(load.call(this, request, ...rest) as object), cache: (fn: unknown) => fn };
  return load.call(this, request, ...rest);
};

test('the 1,001st name is on the entourage and in the march; a list cut short is a failed read', async () => {
  const { loadEntourage, loadMarch } = await import('../app/[slug]/_lib/loaders');
  world.refuseFrom = -1;
  assert.match(JSON.stringify(await loadEntourage(db as never, 'e')), /L1000/);
  assert.match(JSON.stringify((await loadMarch(db as never, 'e')).walking), /L1000/);
  world.refuseFrom = 1000;
  const { error } = console;
  console.error = () => {};
  try {
    assert.deepEqual(await loadEntourage(db as never, 'e'), []);
    assert.equal((await loadMarch(db as never, 'e')).unread, true);
  } finally {
    console.error = error;
  }
});

test('a page that waits out a short database restart still does, whatever the list', async () => {
  let asked = 0;
  const answer = await withSchemaRetry(
    () =>
      readWhole(() => ({
        range: async () => {
          asked += 1;
          return asked === 1 ? { data: null, error: { message: 'Bad gateway' }, count: null, status: 502 } : { data: [{ a: 1 }], error: null, count: 1, status: 200 };
        },
      })),
    { delaysMs: [0], sleep: async () => {} },
  );
  assert.deepEqual([answer.data, asked], [[{ a: 1 }], 2]);
});

test('the entourage and the march print A, B, C by name, whatever order the answer comes in', async () => {
  const { loadEntourage, loadMarch } = await import('../app/[slug]/_lib/loaders');
  world.refuseFrom = -1;
  const kept = GUESTS.splice(0);
  const person = (first_name: string, guest_id: string) => ({ ...kept[0]!, first_name, last_name: 'Santos', guest_id });
  const order = (drawn: unknown) => [...JSON.stringify(drawn).matchAll(/(Ana|Ben|Cora) Santos/g)].map((m) => m[1]);
  try {
    // Their guest ids sort Cora, Ana, Ben.
    GUESTS.push(person('Cora', 'g1'), person('Ana', 'g2'), person('Ben', 'g3'));
    const [page, march] = [order(await loadEntourage(db as never, 'e')), order((await loadMarch(db as never, 'e')).walking)];
    GUESTS.reverse();
    for (const drawn of [page, march, order(await loadEntourage(db as never, 'e')), order((await loadMarch(db as never, 'e')).walking)])
      assert.deepEqual([...new Set(drawn)], ['Ana', 'Ben', 'Cora']);
  } finally {
    GUESTS.splice(0, GUESTS.length, ...kept);
  }
});
