import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';

{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    return request === 'server-only' ? {} : load.call(this, request, ...rest);
  };
}
const { shopListRefusal, ROLE_NOT_READ_NOTHING_SAVED } = require('./vendor-role') as typeof import('./vendor-role');

/** One seat, as the database answers it. */
const db = (seat: { role: string; duty: string } | 'down') => {
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'is']) q[m] = () => q;
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve(seat === 'down' ? { data: null, error: { message: 'down' } } : { data: [{ ...seat, branch_id: null }], error: null }).then(ok);
  return { from: () => q } as unknown as SupabaseClient;
};
const says = async (role: string, duty: string, list: 'songs' | 'segments' | 'lines') => (await shopListRefusal(db({ role, duty }), 'u', 's', list)) === null;

test('who changes the shop’s songs, segments and lines: the answer the database gives', async () => {
  for (const [role, duty, lists, lines] of [
    ['owner', 'shop_manager', true, true],
    ['admin', 'shop_manager', true, true],
    ['agent', 'branch_manager', true, true],
    ['agent', 'account_manager', true, true],
    ['viewer', 'marketing', true, false],
    ['viewer', 'event_crew', false, true],
    ['viewer', 'helper', false, false],
  ] as const) {
    assert.equal(await says(role, duty, 'songs'), lists, `${duty} songs`);
    assert.equal(await says(role, duty, 'segments'), lists, `${duty} segments`);
    assert.equal(await says(role, duty, 'lines'), lines, `${duty} lines`);
  }
});

test('the refusal is plain, and a role that was not read says so', async () => {
  assert.equal(await shopListRefusal(db({ role: 'viewer', duty: 'helper' }), 'u', 's', 'songs'), 'Your role doesn’t change the shop’s songs. A Shop Manager does this.');
  assert.equal(await shopListRefusal(db('down'), 'u', 's', 'lines'), ROLE_NOT_READ_NOTHING_SAVED);
});

test('no list says "saved" for a row that did not come back', () => {
  for (const f of ['lines', 'activities', 'repertoire']) {
    const src = readFileSync(`app/vendor-dashboard/${f}/actions.ts`, 'utf8');
    assert.match(src, /shopListRefusal\(supabase, user\.id, profile\.vendor_profile_id, '(lines|segments|songs)'\)/, f);
    // Every change of a row asks for it back.
    for (const write of src.split(/\.update\(/).slice(1)) assert.match(write.slice(0, write.indexOf(';')), /\.select\('\w+'\)/, f);
  }
  const script = readFileSync('app/vendor-dashboard/clients/[eventId]/script-actions.ts', 'utf8');
  assert.match(script, /if \(key && \(await shopListRefusal\([^)]*'lines'\)\) === null\)/);
  assert.match(script, /savedToLibrary = !isPrivate && Boolean\(library\.data\?\.length\)/);
});

test('“Do it tomorrow” on the shop’s Today, and a line on the day’s script', async () => {
  assert.equal(await shopListRefusal(db({ role: 'viewer', duty: 'marketing' }), 'u', 's', 'tasks'), null);
  for (const duty of ['helper', 'event_crew']) assert.equal(await shopListRefusal(db({ role: 'viewer', duty }), 'u', 's', 'tasks'), 'Your role doesn’t change the shop’s tasks. A Shop Manager does this.');
  const putOff = readFileSync('app/_actions/today-put-off-actions.ts', 'utf8');
  const asked = putOff.indexOf("shopListRefusal(supabase, user.id, vendorProfileId, 'tasks')");
  assert.ok(asked > 0 && asked < putOff.indexOf("from('supplier_today_put_offs')"), 'asked before the write');
  const script = readFileSync('app/vendor-dashboard/clients/[eventId]/script-actions.ts', 'utf8');
  assert.match(script, /const onlyLooks = await dayChangeRefusal\(supabase, user\.id, profile\.vendor_profile_id, eventId\);/);
  const page = readFileSync('app/vendor-dashboard/clients/[eventId]/page.tsx', 'utf8');
  assert.match(page, /<ScriptTab[^/]*mayWrite=\{worksTheDay\}/, 'the box is offered to the people whose save goes through');
});
