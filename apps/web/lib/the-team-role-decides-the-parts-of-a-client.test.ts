/**
 * The team role decides which parts of a client are shown (`client_money`, lib/vendor-duties.ts).
 *
 *   1 · who has it, today's seats with no role chosen included, and everything unknown or unread has not;
 *   2 · a chat's lines are told by their kind: what people typed and the lines about a day stay, the rest is left out;
 *   3 · the client page, the chat, the lists, the papers and a file's address ask the one question before they read;
 *   4 · whoever is on the event itself keeps what that seat gives.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { onlyReadsAsShop, seesClientMoney } from './vendor-role';
import { readerLineOf, readerLines, readerMayOpenFile } from './chat-reader-lines';
import { pickedMenuFor, visiblePickedPage } from '../app/vendor-dashboard/clients/[eventId]/_components/picked-client-menu';
import { SUPPLIER_OFFLINE_KINDS } from './supplier-offline/kinds';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

type Seat = { role: string; duty: string | null; branch_id: null };
/** A session that answers a person's seat in this shop, and the events they are on. */
function session(opts: { seats?: Seat[]; seatError?: boolean; events?: string[]; eventError?: boolean }): SupabaseClient {
  const answer = opts.seatError ? { data: null, count: null, error: { message: 'refused' } } : { data: opts.seats ?? [], count: (opts.seats ?? []).length, error: null };
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'is', 'in', 'order', 'limit']) q[m] = () => q;
  q.maybeSingle = async () => ({ data: null, error: null });
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve(answer).then(ok);
  return {
    from: () => q,
    rpc: async () => (opts.eventError ? { data: null, error: { message: 'refused' } } : { data: opts.events ?? [], error: null }),
  } as unknown as SupabaseClient;
}
const seat = (role: string, duty: string | null): Seat => ({ role, duty, branch_id: null });
const sees = (s: Parameters<typeof session>[0]) => seesClientMoney(session(s), 'u', 'shop');

test('1 · the role says it', async () => {
  for (const [role, duty, yes] of [
    ['owner', null, true],
    ['admin', 'shop_manager', true],
    ['agent', 'branch_manager', true],
    ['agent', 'account_manager', true],
    ['viewer', 'helper', false],
    ['viewer', 'event_crew', false],
    ['viewer', 'marketing', false],
  ] as const) {
    assert.equal(await sees({ seats: [seat(role, duty)] }), yes, `${role} · ${duty}`);
  }
});

test('1 · a seat with no role chosen yet keeps its rank’s answer', async () => {
  for (const [role, yes] of [['owner', true], ['admin', true], ['agent', true], ['viewer', false]] as const) {
    assert.equal(await sees({ seats: [seat(role, null)] }), yes, role);
  }
});

test('1 · an unknown role, no seat, or a seat that could not be read sees none of it', async () => {
  assert.equal(await sees({ seats: [seat('agent', 'something_new')] }), false);
  assert.equal(await sees({ seats: [seat('admin', 'something_new')] }), false);
  assert.equal(await sees({ seats: [] }), false);
  assert.equal(await sees({ seatError: true }), false);
});

test('2 · typed words, files and lines about a day stay', () => {
  assert.equal(readerLineOf({ sender_role: 'couple', body: 'Can you come at 2?' }), 'talk');
  // A sentence somebody typed is theirs: it is never judged by the figures in it.
  assert.equal(readerLineOf({ sender_role: 'couple', body: 'We can pay ₱5,000 on Friday' }), 'talk');
  assert.equal(readerLineOf({ sender_role: 'vendor', body: '', attachment_name: 'plan.pdf', attachment_r2_key: 'r2://x' }), 'talk');
  assert.equal(readerLineOf({ sender_role: 'vendor', body: 'Ocular visit', appointment_id: 'a' }), 'day');
  assert.equal(readerLineOf({ sender_role: 'system', body: 'Schedule change · Dinner · 6:00 PM → 6:30 PM' }), 'day');
  assert.equal(readerLineOf({ sender_role: 'system', body: 'Event date changed · Feb 23, 2027 → Feb 24, 2027' }), 'day');
  // The same words typed by a person are still that person's.
  assert.equal(readerLineOf({ sender_role: 'couple', body: 'Event date changed · maybe' }), 'talk');
});

test('2 · every line the app wrote about a quote, a payment, a change or an offer is left out', () => {
  for (const m of [
    { sender_role: 'vendor', body: '📄 Quote', proposal_id: 'p' },
    { sender_role: 'vendor', body: 'x', change_order_id: 'c' },
    { sender_role: 'vendor', body: 'x', amendment_id: 'a' },
    { sender_role: 'vendor', body: 'x', vendor_offer_id: 3 },
    { sender_role: 'vendor', body: 'x', offered_service_id: 's' },
    { sender_role: 'vendor', body: 'Our packages', is_bot: true },
    { sender_role: 'couple', body: '🎂 Cake design · Three tiers' },
    { sender_role: 'couple', body: 'Hello\n🎂 Cake design · Three tiers' },
    { sender_role: 'couple', body: '👗 Gown design · A-line' },
    { sender_role: 'system', body: 'First payment logged · ₱5,000 · cash' },
    { sender_role: 'system', body: 'Change accepted · One more hour · adds ₱2,500' },
    { sender_role: 'system', body: 'Counter · the total · ₱60,000 · Ben' },
    { sender_role: 'system', body: 'Event date changed · Jul 4, 2027 → Jul 5, 2027 · Payment due Jun 5' },
    { sender_role: 'system', body: 'Event date set · Jul 4 2027 · Payment due Jun 4' },
    // Closed: a line of a kind nobody named here is left out too.
    { sender_role: 'system', body: 'Something new the app says' },
  ]) {
    assert.equal(readerLineOf(m), null, m.body);
  }
});

test('2 · a file goes with its line', () => {
  const file = { attachment_name: 'a.pdf', attachment_r2_key: 'r2://a' };
  assert.equal(readerMayOpenFile({ sender_role: 'vendor', body: '', proposal_id: 'p', ...file }), false);
  assert.equal(readerMayOpenFile({ sender_role: 'couple', body: '', ...file }), true);
  assert.equal(readerLines([{ sender_role: 'vendor', body: '', proposal_id: 'p', ...file }, { sender_role: 'couple', body: 'hi' }]).length, 1);
});

test('3 · the menu has no Book & Budget, and its addresses land on Details', () => {
  assert.ok(pickedMenuFor(true).some((p) => p.id === 'quote'));
  assert.ok(!pickedMenuFor(true, false).some((p) => p.id === 'quote'));
  for (const tab of ['quote', 'payments', 'quotation', 'budget']) {
    assert.equal(visiblePickedPage(tab, true, false), 'details', tab);
    assert.equal(visiblePickedPage(tab, true, true), 'quote', tab);
  }
  assert.equal(visiblePickedPage('schedule', true, false), 'schedule');
});

test('3 · the client page reads none of it for a role without it', () => {
  const src = read('app/vendor-dashboard/clients/[eventId]/page.tsx');
  assert.match(src, /const moneyAnswer = await clientMoneyAnswer\(supabase, user\.id, profile\.vendor_profile_id\);/);
  assert.match(src, /const money = moneyAnswer === 'yes';/);
  assert.equal((src.match(/!money \? NOT_READ : supabase/g) ?? []).length, 2, 'the quotes and the contracts');
  for (const name of ['askReadsP', 'askedPackageP', 'giftBasisP', 'askTotalP', 'supplierMoneyP', 'plansP', 'refundsP', 'changeOrdersP', 'changeFloorP', 'openAsksP', 'giftNeededP', 'feeBillsP', 'clientWaivedP']) {
    assert.match(src, new RegExp(`const ${name} = money\\b`), name);
  }
  assert.match(src, /relationshipShellEnabled && money && !isBooked && threadId \? startRead\(supabase\.rpc\('change_asks_read'/);
});

test('3 · the chat, the lists, the papers and the offline actions ask first', () => {
  const thread = read('app/vendor-dashboard/messages/[threadId]/page.tsx');
  const gate = thread.indexOf("if (moneyAnswer === 'no') {");
  assert.ok(gate > 0 && gate < thread.indexOf('const composerFeeStandingRead'), 'the reader’s chat is returned before the reads below it');
  assert.match(read('app/vendor-dashboard/messages/page.tsx'), /money: moneyAnswer === 'yes'/);
  const customers = read('app/vendor-dashboard/customers/page.tsx');
  assert.match(customers, /money \? readVendorPaydayInstallments\(/);
  assert.match(customers, /if \(seg === 'money'\) \{[\s\S]{0,500}clientMoneyAnswer\([\s\S]{0,180}moneyAnswer === 'no'\) redirect\('\/vendor-dashboard\/customers'\)/);
  for (const p of ['app/vendor-dashboard/contracts/[contractId]/page.tsx', 'app/vendor-dashboard/contracts/new/page.tsx']) {
    assert.match(read(p), /if \(moneyAnswer === 'no'\) redirect\(/, p);
  }
  assert.match(read('app/api/chat/attachment/[messageId]/route.ts'), /!readerMayOpenFile\(row\)[\s\S]{0,200}await onlyReadsAsShop\(/);
  for (const [kind, k] of Object.entries(SUPPLIER_OFFLINE_KINDS)) {
    if (k.rule === 'money') assert.equal(k.capability, 'client_money', kind);
  }
});

test('3 · a role that only reads puts nothing in the chat: a message, a service card, a quote; and a design’s price stays shut', () => {
  const send = read('lib/chat-send.ts');
  assert.match(send, /senderRole === 'vendor' && !vendorCheck\.data \? await clientMoneyAnswer\(/);
  assert.ok(send.indexOf('await clientMoneyAnswer(') < send.indexOf('.insert('), 'asked before the line is written');
  for (const p of ['lib/offer-service-core.ts', 'lib/proposal-send.ts']) {
    assert.match(read(p), /await clientMoneyAnswer\(supabase, user\.id, profile\.vendor_profile_id\)/, p);
  }
  assert.match(read('app/vendor-dashboard/messages/[threadId]/pay-confirm-actions.ts'), /if \(!\(await seesClientMoney\(supabase, user\.id, profile\.vendor_profile_id\)\)\) return null;/);
  for (const maker of ['cake', 'gown', 'ring']) {
    assert.match(read(`app/_components/${maker}-maker/${maker}-actions.ts`), /await onlyReadsAsShop\(supabase, user\.id, /, maker);
  }
});

test('2 · a role that only reads has no Decisions box above the chat', () => {
  assert.match(read('app/vendor-dashboard/clients/[eventId]/page.tsx'), /<ClientChatStrip [^>]*decides=\{money\} \/>/);
  assert.match(read('app/vendor-dashboard/clients/[eventId]/_components/client-chat-strip.tsx'), /const all = decides \? \[\.\.\.boxes, decisionsBox\(/);
});

test('3 · the shop’s booking fees open for its owner and its Shop Managers', () => {
  const page = read('app/vendor-dashboard/booking-fees/page.tsx');
  const gate = page.indexOf('if (role && !canManageVendor(role)) {');
  assert.ok(gate > 0 && gate < page.indexOf('fetchVendorFeeOrders(supabase'), 'asked before anything is read');
  assert.match(page, /<RoleLock .*capability="money_settings"/);
  assert.match(page, /role \? profile\?\.vendor_profile_id : null,/, 'a role that was not read opens no shop-wide list');
});

test('4 · somebody on the event itself keeps what that seat gives', async () => {
  const helper = [seat('viewer', 'helper')];
  const only = (s: Parameters<typeof session>[0]) => onlyReadsAsShop(session(s), 'u', 'shop', 'ev');
  assert.equal(await only({ seats: helper }), true);
  assert.equal(await only({ seats: helper, events: ['ev'] }), false, 'a host who also helps the shop');
  assert.equal(await only({ seats: [] }), false, 'no seat in this shop: the door is as it was');
  assert.equal(await only({ seats: [seat('agent', 'account_manager')] }), false);
  assert.equal(await only({ seatError: true }), true, 'an unread seat keeps the door shut');
});
