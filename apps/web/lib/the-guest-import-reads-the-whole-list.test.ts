/** The guest import matches a file against EVERY guest on the list: read to its end, or nothing is planned. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { planGuestImport, readGuestFile } from './guest-import-file';
import { readGuestsToMatch } from './guest-import-read';
import { resolveRoleSet } from './role-sets';

const word = (i: number): string => (i < 26 ? String.fromCharCode(97 + i) : word(Math.floor(i / 26) - 1) + String.fromCharCode(97 + (i % 26)));
const GUESTS = Array.from({ length: 1001 }, (_, i) => ({
  guest_id: `g${String(i).padStart(5, '0')}`, first_name: `Fi${word(i)}`, last_name: `La${word(i)}`, name_prefix: null, gender: null, middle_name: null, name_suffix: null,
  side: 'both', group_category: 'family', role: 'guest', mobile: null, plus_one_count: 0, plus_one_of_guest_id: null, rsvp_status: 'pending', passed_away: false, entry_source: 'host_seeded',
}));

function server(refuse = 0) {
  const s = { asked: 0 };
  const from = () => {
    let [a, b] = [0, 999];
    const q: Record<string, unknown> = {
      range: (x: number, y: number) => (([a, b] = [x, Math.min(y, x + 999)]), q),
      then: (ok: (v: unknown) => unknown) => {
        s.asked += 1;
        return Promise.resolve(s.asked === refuse ? { data: null, error: { message: 'no' }, count: null } : { data: GUESTS.slice(a, b + 1), error: null, count: GUESTS.length }).then(ok);
      },
    };
    for (const k of ['select', 'eq', 'is', 'order']) q[k] = () => q;
    return q;
  };
  return { s, db: { from } as unknown as SupabaseClient };
}

test('the 1,001st guest is found on the list, not added a second time', async () => {
  const { s, db } = server();
  const existing = await readGuestsToMatch(db, 'e', 'test');
  assert.equal(existing?.length, 1001);
  assert.equal(s.asked, 2);
  const last = GUESTS[1000]!;
  const roles = resolveRoleSet('wedding');
  const plan = planGuestImport(readGuestFile(`First name,Last name\n${last.first_name},${last.last_name}\n`), {
    offeredRoles: roles.offeredRoles, singletonRoles: roles.singletonRoles, hasSides: true, existing: existing!, roleNames: null,
  } as unknown as Parameters<typeof planGuestImport>[1]);
  assert.equal(plan.counts.new, 0);
});

test('a list that is not whole plans nothing', async () => {
  const { error } = console;
  console.error = () => {};
  assert.equal(await readGuestsToMatch(server(1).db, 'e', 'test'), null);
  assert.equal(await readGuestsToMatch(server(2).db, 'e', 'test'), null);
  console.error = error;
  const src = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/guests/import/actions.ts'), 'utf8');
  assert.equal(src.split('await readGuestsToMatch(').length - 1, 2, 'the preview and the seat part both read the whole list');
  assert.match(src, /if \(!guests\) return \{ error: 'We could not read your guest list just now/);
  assert.match(src, /if \(!guests\) return \{ done: 0, skipped: 0, wait: 'unread' \}/);
});
