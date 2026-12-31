import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readOwnNotifications } from './notifications';

/** A shop's notice reads as the reader's role stands today; a page that could not read says that, and names the right door. */
const src = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');
const shopNotice = { related_url: '/vendor-dashboard/clients/x', title: 'A change was proposed', body: 'One more hour (adds ₱2,500.50 to the total)' };
const hostNotice = { related_url: '/dashboard/x', title: 'Paid', body: 'PHP 900' };

type Answer = { data: unknown; error: { message: string } | null };
function client(seats: Answer, shops: Answer, rows: unknown[]): { c: SupabaseClient; asked: string[] } {
  const asked: string[] = [];
  const answers: Record<string, Answer> = { notifications: { data: rows, error: null }, vendor_team_members: seats, vendor_profiles: shops };
  const from = (table: string) => {
    asked.push(table);
    const chain: Record<string, unknown> = { then: (ok: (a: Answer) => unknown) => Promise.resolve(answers[table]!).then(ok) };
    for (const k of ['select', 'eq', 'is', 'not', 'order', 'limit']) chain[k] = () => chain;
    return chain;
  };
  return { c: { from } as unknown as SupabaseClient, asked };
}
const bodies = async (seats: Answer, shops: Answer = { data: [], error: null }) =>
  (await readOwnNotifications(client(seats, shops, [shopNotice, hostNotice]).c, 'u')).items.map((n) => n.body);
const seat = (...rows: { role: string; duty: string | null }[]): Answer => ({ data: rows, error: null });

test('a role without client money reads a shop notice without its amount; a host’s own notice is untouched', async () => {
  const closed = ['One more hour (adds an amount to the total)', 'PHP 900'];
  const open = [shopNotice.body, hostNotice.body];
  for (const duty of ['helper', 'event_crew', 'marketing', 'a_role_this_app_does_not_know']) assert.deepEqual(await bodies(seat({ role: 'viewer', duty })), closed, duty);
  assert.deepEqual(await bodies(seat()), closed, 'no seat any more');
  assert.deepEqual(await bodies(seat({ role: 'agent', duty: 'account_manager' })), open);
  assert.deepEqual(await bodies(seat({ role: 'viewer', duty: 'helper' }, { role: 'admin', duty: 'shop_manager' })), open, 'another seat gives it');
  assert.deepEqual(await bodies(seat({ role: 'owner', duty: null })), open);
  assert.deepEqual(await bodies(seat({ role: 'viewer', duty: 'helper' }), { data: [{ vendor_profile_id: 's' }], error: null }), open, 'a shop of their own');
});

test('a seat that could not be read keeps the amount shut, and no amount asks nothing', async () => {
  const err = console.error;
  console.error = () => {};
  try {
    assert.equal((await bodies({ data: null, error: { message: 'x' } }))[0], 'One more hour (adds an amount to the total)');
  } finally {
    console.error = err;
  }
  const { c, asked } = client(seat(), seat(), [{ ...shopNotice, body: 'Your calendar moved with it.' }]);
  await readOwnNotifications(c, 'u');
  assert.deepEqual(asked, ['notifications']);
});

test('a chat file whose row or role was not read says so; the shop’s own chat points to the client page', () => {
  const file = src('app/api/chat/attachment/[messageId]/route.ts');
  assert.match(file, /=== 'unread'\) return notReadNow\(\);/);
  assert.match(file, /status: 503/);
  const chat = src('app/dashboard/[eventId]/messages/[threadId]/page.tsx');
  assert.match(chat, /if \(!vendor\.readable && !\(await supplierNamesRead\)\.failed && \(await viewerRead\)\?\.isCouple === false\) \{/);
  assert.match(chat, /closed=\{CHAT_IS_YOUR_SHOPS\}/);
});
