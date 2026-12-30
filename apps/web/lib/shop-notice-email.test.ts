/**
 * A notice about one client is emailed to the shop's owner as before and to nobody new: the teammate who holds the client,
 * and the owner told that a gift is missing, get it in the app (owner, 10/11 Oct 2026). Run against the real senders; only
 * the database client, the mail sender and the phone sender are stand-ins.
 */
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';

type Ctor = { _resolveFilename: (request: string, ...rest: unknown[]) => string; _cache: Record<string, unknown>; new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] } };
const Cjs = (createRequire(import.meta.url)('node:module') as { Module: Ctor }).Module;

const mails: { to: string; kind?: string }[] = [];
const deliveries: unknown[] = [];
const phones: { userId: string }[] = [];
const bell: { user_id: string; type: string }[] = [];

const PEOPLE = { owner: 'owner@shop.test', holder: 'holder@shop.test', maker: 'maker@shop.test' } as Record<string, string>;
const ROWS: Record<string, (eq: Record<string, unknown>) => unknown> = {
  vendor_team_members: () => [{ vendor_team_member_id: 'seat-holder', user_id: 'holder', role: 'agent' }],
  chat_threads: () => ({ covering_member_id: null, handled_by_member_id: 'seat-holder' }),
  users: (eq) => ({ email: PEOPLE[String(eq.user_id)], marketing_opt_in: false, display_name: 'Ben' }),
  events: () => ({ display_name: 'Maria & Jose', event_date: null, event_date_precision: null }),
  vendor_profiles: () => ({ user_id: 'owner' }),
  event_vendors: () => ({ lock_requested_at: '2026-12-30T00:00:00Z' }),
  notifications: () => [],
};
const admin = {
  rpc: () => Promise.resolve({ data: ['owner', 'holder'], error: null }),
  from(table: string) {
    const eq: Record<string, unknown> = {};
    const q: Record<string, unknown> = {
      insert(row: { user_id: string; type: string }) {
        bell.push(row);
        return Promise.resolve({ error: null });
      },
      eq(k: string, v: unknown) {
        eq[k] = v;
        return q;
      },
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: ROWS[table]?.(eq) ?? null, error: null }).then(ok),
    };
    for (const m of ['select', 'is', 'in', 'limit', 'maybeSingle', 'like', 'gte', 'order']) q[m] = () => q;
    return q;
  },
};
const STUBS: Record<string, unknown> = {
  'server-only': {},
  '@/lib/supabase/admin': { createAdminClient: () => admin },
  '@/lib/email': { sendEmail: async (m: { to: string; kind?: string }) => void mails.push(m) },
  '@/lib/email-delivery.server': { recordDelivery: async (d: unknown) => void deliveries.push(d) },
  '@/lib/push-send.server': { isAnyPushConfigured: () => true, sendPushForNotice: async (p: { userId: string }) => void phones.push(p) },
  '@/lib/push-levels': { pushDecision: () => 'send' },
  '@/lib/rsvp-push.server': { pushRsvpReply: async () => undefined },
};
{
  const at = (name: string) => path.join(process.cwd(), `__stub_shop_notice_email__${name.replace(/\W/g, '_')}.js`);
  for (const [name, exports] of Object.entries(STUBS)) {
    const m = new Cjs(at(name));
    Object.assign(m, { filename: at(name), loaded: true, exports, paths: [] });
    Cjs._cache[at(name)] = m;
  }
  const resolve = Cjs._resolveFilename;
  Cjs._resolveFilename = function (request: string, ...rest: unknown[]) {
    return request in STUBS ? at(request) : resolve.call(this, request, ...rest);
  };
}

let shop: typeof import('./shop-notice.server');
let gift: typeof import('./gift-stop-notice.server');
before(async () => {
  shop = await import('./shop-notice.server');
  gift = await import('./gift-stop-notice.server');
});
beforeEach(() => [mails, deliveries, phones, bell].forEach((l) => l.splice(0)));

const ask = { vendorProfileId: 'shop', eventId: '10010010-0000-4000-8000-000000000001', userId: 'owner', type: 'lock_request_received' as const, title: 'Maria & Jose ask to book you', body: 'Answer in 48 hours.', relatedUrl: '/vendor-dashboard' };

test('an emailed notice: the owner is emailed once, the holder has the row and the phone notice and no email', async () => {
  await shop.emitShopNotice(ask);
  assert.deepEqual(bell.map((b) => b.user_id), ['owner', 'holder']);
  assert.deepEqual(phones.map((p) => p.userId), ['owner', 'holder']);
  assert.deepEqual(mails.map((m) => m.to), [PEOPLE.owner]);
  assert.deepEqual(deliveries, [], 'an email nobody owes is not logged as one that failed');
});

test('an owner who did it themselves is not emailed, and the holder still is not', async () => {
  await shop.emitShopNotice({ ...ask, except: 'owner' });
  assert.deepEqual(bell.map((b) => b.user_id), ['holder']);
  assert.deepEqual(mails, []);
});

test('the owner told that a gift is missing hears it in the app', async () => {
  await gift.tellOwnerTheGiftIsMissing({ eventVendorId: 'ev', shopId: 'shop', eventId: ask.eventId, actorId: 'holder', giftCode: null });
  assert.deepEqual(bell.map((b) => [b.user_id, b.type]), [['owner', 'lock_request_received']]);
  assert.deepEqual(phones.map((p) => p.userId), ['owner']);
  assert.deepEqual([mails, deliveries], [[], []]);
});

test('the senders that reach a holder without the shared one use types that are never emailed', () => {
  const src = readFileSync(path.join(import.meta.dirname, 'notification-emit.ts'), 'utf8');
  const start = src.indexOf('const EMAIL_ENABLED_TYPES');
  const list = src.slice(start, src.indexOf(']);', start));
  assert.match(list, /^ {2}'lock_request_received',/m);
  for (const t of ['schedule_shifted', 'supplier_part_changed', 'mood_board_share', 'chat_message_in_app']) assert.doesNotMatch(list, new RegExp(`^\\s*'${t}'`, 'm'), t);
});
