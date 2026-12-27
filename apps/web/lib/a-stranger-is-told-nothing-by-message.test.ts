/**
 * Message, "Ask this shop again" and the ask on the couple's list belong to the people of the event: somebody with no
 * seat on it gets the answer of an event that is not there. The real actions, with the person's session and the
 * server's reads in memory.
 *
 * Run from apps/web: npx tsx --test lib/a-stranger-is-told-nothing-by-message.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const EVENT = '00000000-0000-4000-8000-0000000000e1';
const NO_SUCH_EVENT = '00000000-0000-4000-8000-0000000000e2';
const SHOP = '00000000-0000-4000-8000-0000000000a1';
const ROW = '00000000-0000-4000-8000-0000000000b1';

let person: 'host' | 'stranger' = 'stranger';
let serverRead: string[] = [];
let sent = 0;
let seatReadFails = false;

type Rows = Record<string, unknown>[];
/** One table's rows, narrowed by the plain filters the actions use. */
const table = (rows: Rows) => {
  let left = rows;
  const q: Record<string, unknown> = {};
  for (const step of ['select', 'not', 'in', 'order', 'is']) q[step] = () => q;
  q.eq = (column: string, value: unknown) => ((left = left.filter((r) => !(column in r) || r[column] === value)), q);
  q.maybeSingle = async () => ({ data: left[0] ?? null, error: null });
  q.then = (ok: (a: unknown) => unknown) => Promise.resolve({ data: left, error: null }).then(ok);
  return q;
};
const line = { vendor_id: ROW, event_id: EVENT, marketplace_vendor_id: SHOP, service_id: null, category: 'catering', source: null, package_role: 'anchor', lock_request_state: 'pending', lock_request_expires_at: new Date(Date.now() + 86_400_000).toISOString(), event_vendor_package_id: 'k1' };
const asked = { booking_id: 'k1', event_id: EVENT, status: 'considering', package_id: 'p1', customizations_json: {}, total_locked_centavos: 8_000_000, live: { package_name: 'Garden table' } };
const own: Record<string, Rows> = {
  event_members: [{ event_id: EVENT, user_id: 'u1', member_type: 'couple' }],
  event_vendors: [line],
  chat_threads: [{ thread_id: 't1', event_id: EVENT, vendor_profile_id: SHOP }],
};
/** What the person's own rules let them read: a host their event's rows, a stranger none. */
const session = {
  auth: { getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }) },
  rpc: async () => ({ data: false, error: null }),
  from: (name: string) => {
    const q = table(person === 'host' ? (own[name] ?? []) : []);
    if (seatReadFails && name === 'event_members') q.maybeSingle = async () => ({ data: null, error: { message: 'no answer' } });
    return q;
  },
};
const admin = {
  from: (name: string) => {
    serverRead.push(name);
    return table(name === 'event_vendors' ? [line] : name === 'event_vendor_packages' ? [asked] : []);
  },
};

type Ctor = { _resolveFilename: (r: string, ...x: unknown[]) => string; _cache: Record<string, unknown>; new (id: string): { loaded: boolean; exports: unknown } };
const nodeRequire = createRequire(__filename);
const Mod = (nodeRequire('node:module') as { Module: Ctor }).Module;
const stands: Record<string, unknown> = {
  'server-only': {},
  '@/lib/supabase/server': { createClient: async () => session },
  '@/lib/supabase/admin': { createAdminClient: () => admin },
  '@/lib/chat-send': { sendChatMessageCore: async () => ((sent += 1), { ok: true }) },
  '@/lib/follow-actions': { followVendor: async () => ({ ok: true }) },
  '@/app/v/[slug]/inquiry-actions': { startServiceInquiry: async () => ((sent += 1), { status: 'no_event' }) },
};
const idOf = (request: string) => join(process.cwd(), `__message_${request.replace(/\W+/g, '_')}__.js`);
for (const [request, exports] of Object.entries(stands)) {
  const m = new Mod(idOf(request));
  m.loaded = true;
  m.exports = exports;
  Mod._cache[idOf(request)] = m;
}
const resolve = Mod._resolveFilename;
Mod._resolveFilename = function (r: string, ...x: unknown[]) {
  return r in stands ? idOf(r) : resolve.call(this, r, ...x);
};
const { contactShortlistVendor, contactVendorProfile } = nodeRequire(
  '../app/dashboard/[eventId]/vendors/_actions/contact-shortlist-vendor',
) as typeof import('../app/dashboard/[eventId]/vendors/_actions/contact-shortlist-vendor');

const message = (eventId: string) => contactVendorProfile({ eventId, vendorProfileId: SHOP });
const askAgain = (eventId: string) => contactVendorProfile({ eventId, vendorProfileId: SHOP, askAgain: {} });
const ask = (eventId: string) => contactShortlistVendor({ eventId, vendorId: ROW });
const openChat = (eventId: string) => contactShortlistVendor({ eventId, vendorId: ROW, openOnly: true });

for (const [name, press] of Object.entries({ message, askAgain, ask, openChat })) {
  test(`${name}: somebody with no seat gets the answer of an event that is not there, and nothing is read or sent`, async () => {
    person = 'stranger';
    serverRead = [];
    sent = 0;
    const here = await press(EVENT);
    assert.deepEqual(here, await press(NO_SUCH_EVENT));
    assert.deepEqual([serverRead, sent], [[], 0]);
  });
}

test('a host of the event is told that the shop is answering a package, and Message opens the chat', async () => {
  person = 'host';
  sent = 0;
  const why = { status: 'error', message: 'You already asked to book Garden table, and this is part of it. Wait for their answer first.' };
  assert.deepEqual(await askAgain(EVENT), why);
  assert.deepEqual(await ask(EVENT), why);
  assert.equal(((await message(EVENT)) as { threadId?: string }).threadId, 't1');
  assert.equal(sent, 0);
});

test('a seat read that failed asks to try again, the same for everybody, and nothing is read or sent', async () => {
  seatReadFails = true;
  serverRead = [];
  sent = 0;
  const again = { status: 'error', message: 'Could not open the conversation. Check your connection and try again.' };
  for (const who of ['host', 'stranger'] as const) {
    person = who;
    for (const press of [message, askAgain]) for (const event of [EVENT, NO_SUCH_EVENT]) assert.deepEqual(await press(event), again, who);
  }
  seatReadFails = false;
  assert.deepEqual([serverRead, sent], [[], 0]);
});
