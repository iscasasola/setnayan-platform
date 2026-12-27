/** The march, the sponsors, the seat looks and the role groups see the 1,001st guest; a list that is not whole is a failed read. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
