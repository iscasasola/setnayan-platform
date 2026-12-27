/** The march, the sponsors, the seat looks and the role groups see the 1,001st guest; a list that is not whole is a failed read. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';

const id = (n: number) => `g${String(n).padStart(5, '0')}`;
/** Everyone is a plain guest except the last on the list, the only sponsor. */
const GUESTS = Array.from({ length: 1001 }, (_, i) => ({
  guest_id: id(i), first_name: 'Ana', last_name: `L${i}`, display_name: null, role: i === 1000 ? 'principal_sponsor' : 'guest', extra_roles: [], side: 'bride', seat_look: i === 1000 ? { skin: 1 } : null, created_at: '2026-01-01',
}));
const world = { refuseFrom: -1 };
const db = {
  from: (table: string) => {
    let [a, b] = [0, 999];
    let counted = false;
    const q: Record<string, unknown> = {
      select: (_c: string, o?: { count?: string }) => ((counted = o?.count === 'exact'), q),
      range: (x: number, y: number) => (([a, b] = [x, Math.min(y, x + 999)]), q),
      maybeSingle: async () => ({ data: table === 'events' ? { entourage_section_order: null } : null, error: null }),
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
  if (request === '@/lib/supabase/admin') return { createAdminClient: () => db };
  if (request === '@/lib/supabase/server') return { createClient: async () => db };
  return load.call(this, request, ...rest);
};

const reads: Record<string, { run: () => Promise<unknown>; hasTheLast: (answer: never) => boolean; failed: (answer: never) => boolean }> = {
  'the march': {
    run: async () => (await import('./entourage-write')).readMarchLines('e', 'principal_sponsors'),
    hasTheLast: (a: { ok: boolean; lines: unknown[] }) => a.ok && JSON.stringify(a.lines).includes(id(1000)),
    failed: (a: { ok: boolean }) => !a.ok,
  },
  'the section order': {
    run: async () => (await import('./entourage-write')).readAllGroups('e'),
    hasTheLast: (a: { ok: boolean; visible: Set<string> }) => a.ok && a.visible.has('principal_sponsors'),
    failed: (a: { ok: boolean }) => !a.ok,
  },
  'the sponsors': {
    run: async () => (await import('./sponsor-guests')).readEventSponsorGuests(db, 'e'),
    hasTheLast: (a: { linked_guest_id: string }[]) => a.some((g) => g.linked_guest_id === id(1000)),
    failed: (a: null | unknown[]) => a === null,
  },
  'the seat looks': {
    run: async () => (await import('./seat-plan-look-of-guest')).fetchSeatLooks(db, 'e'),
    hasTheLast: (a: { byGuest: Map<string, unknown> }) => a.byGuest.has(id(1000)),
    failed: (a: { measured: boolean }) => !a.measured,
  },
  'the role groups': {
    run: async () => (await import('./chat-groups')).groupsToOpen(db, 'e'),
    hasTheLast: (a: { kind: string }[]) => a.some((g) => g.kind === 'role'),
    failed: (a: null | unknown[]) => a === null,
  },
};
for (const [name, r] of Object.entries(reads))
  test(`${name}: read to the end of the list`, async () => {
    world.refuseFrom = -1;
    assert.ok(r.hasTheLast((await r.run()) as never), 'the last guest is missing');
    world.refuseFrom = 1000;
    const { error } = console;
    console.error = () => {};
    try {
      assert.ok(r.failed((await r.run()) as never), 'a list cut short was taken as whole');
    } finally {
      console.error = error;
    }
  });

/** Sorts by the orders it is asked for, and by nothing else. */
function sorting(rows: Record<string, unknown>[]) {
  const by: string[] = [];
  const q: Record<string, unknown> = {
    order: (c: string) => (by.push(c), q),
    then: (ok: (v: unknown) => unknown) => {
      const num = (x: unknown, y: unknown) => (typeof x === 'number' ? x - (y as number) : String(x) < String(y) ? -1 : String(x) > String(y) ? 1 : 0);
      return Promise.resolve({ data: [...rows].sort((x, y) => by.reduce((r, c) => r || num(x[c], y[c]), 0)), error: null, count: rows.length }).then(ok);
    },
  };
  for (const k of ['select', 'eq', 'is', 'or', 'range']) q[k] = () => q;
  return { from: () => q } as unknown as SupabaseClient;
}

test('sponsors from one import stand in the order they were added', async () => {
  const { readEventSponsorGuests } = await import('./sponsor-guests');
  // Added A, B, C in one save; their guest ids sort C, A, B.
  const row = (n: number, first_name: string, guest_id: string) => ({ ...GUESTS[1000]!, id: n, first_name, guest_id });
  const drawn = await readEventSponsorGuests(sorting([row(3, 'C', 'g1'), row(1, 'A', 'g2'), row(2, 'B', 'g3')]), 'e');
  assert.deepEqual(drawn?.map((g) => g.linked_guest_id), ['g2', 'g3', 'g1']);
});

test('every list of guests here ends its order with the running number, never a random id', () => {
  const E = 'app/dashboard/[eventId]/';
  let seen = 0;
  for (const f of [`${E}alaala/assignments/page.tsx`, `${E}guests/_components/guest-card-data.ts`, `${E}guests/claims/page.tsx`, `${E}invitation/page.tsx`, `${E}story/_lib/load-desk.ts`, `${E}studio/papic/_components/guest-allotments-choice.tsx`, `${E}website/editor/page.tsx`, 'lib/chat-groups.ts', 'lib/entourage-write.ts', 'lib/people-with-access.server.ts', 'lib/people-you-can-invite.ts', 'lib/print-set.server.ts', 'lib/seat-plan-look-of-guest.ts', 'lib/sponsor-guests.ts'])
    for (const part of readFileSync(join(process.cwd(), f), 'utf8').replace(/^\s*\/\/.*\n/gm, '').split('readWhole(').slice(1)) {
      const table = /\.from\('(\w+)'\)/.exec(part.slice(0, 200))?.[1];
      if (table !== 'guests') continue;
      seen += 1;
      const run = /(?:\.order\('\w+'(?:, \{[^}]*\})?\)\s*)+/.exec(part.slice(0, 1800))?.[0] ?? '';
      assert.equal([...run.matchAll(/\.order\('(\w+)'/g)].at(-1)?.[1], 'id', f);
    }
  assert.ok(seen >= 14, `only ${seen} lists found`);
});
