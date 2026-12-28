/**
 * 🧾 THE SUPPLIER'S COMPLETION CARD SAYS WHAT IS TRUE (supplier walk, 20 Dec 2026).
 * Owner, 20 Dec 2026: "keep going… you do not ask decisions from me" · on marking before the day: "whatever you recommend".
 *
 * 1. The card said "Waiting on the couple (auto-confirms after 7 days)" for ever — the 7-day confirm is derived from
 *    time (`reviewState`, cron-free), never written, and the card only read the stored column.
 * 2. After the 30-day fallback opened the review the card still said "then their review opens".
 * 3. A service is marked complete from the event day (Manila), on the card AND in the action.
 * 4. The marketplace lock day is the Manila day, like the self-added one.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isBeforeEventDay, supplierCompletionStage, SUPPLIER_COMPLETION_WORDS } from './supplier-completion-card';
import { supplierNextMove } from './supplier-next-move';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-20T04:00:00Z'); // noon, 20 Dec, Manila
const TODAY = '2026-12-20';
const base = {
  status: 'contracted',
  completion_status: 'awaiting_vendor',
  service_marked_complete_at: null as string | null,
  customer_confirmed_received_at: null as string | null,
  supplier_took_part: true,
};
const on = (day: string) => ({ event_date: day });
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();

test('not marked: the button from the event day, words before it', () => {
  assert.equal(supplierCompletionStage(base, on('2026-12-21'), TODAY, NOW), 'before_day');
  assert.equal(supplierCompletionStage(base, on('2026-12-20'), TODAY, NOW), 'ready');
  assert.equal(supplierCompletionStage(base, on('2026-12-18'), TODAY, NOW), 'ready');
  assert.equal(supplierCompletionStage(base, null, TODAY, NOW), 'ready', 'an event with no date is not held back');
  assert.equal(SUPPLIER_COMPLETION_WORDS.before_day, 'You can mark it complete from the event day.');
});

test('the day is the Manila day, not the UTC day', () => {
  // 00:30 on the 21st in Manila is still the 20th in UTC — the caller passes Manila's today.
  assert.equal(isBeforeEventDay('2026-12-21', '2026-12-21'), false);
  assert.equal(isBeforeEventDay('2026-12-21', '2026-12-20'), true);
  assert.equal(isBeforeEventDay('2026-12-21T00:00:00+00:00', '2026-12-20'), true);
  assert.equal(isBeforeEventDay('not a date', '2026-12-20'), false);
});

test('marked: waiting inside 7 days, confirmed by time after — never "waiting" for ever', () => {
  const marked = (d: number) => ({ ...base, completion_status: 'vendor_marked', service_marked_complete_at: ago(d) });
  assert.equal(supplierCompletionStage(marked(1), on('2026-12-18'), TODAY, NOW), 'waiting');
  assert.equal(supplierCompletionStage(marked(6.9), on('2026-12-10'), TODAY, NOW), 'waiting');
  assert.equal(supplierCompletionStage(marked(7), on('2026-12-10'), TODAY, NOW), 'auto_confirmed');
  assert.equal(supplierCompletionStage(marked(40), on('2026-12-10'), TODAY, NOW), 'auto_confirmed');
  assert.doesNotMatch(SUPPLIER_COMPLETION_WORDS.waiting, /auto-confirms/);
  assert.match(SUPPLIER_COMPLETION_WORDS.auto_confirmed, /their review is open/);
});

test('the review is already open: the card says so, marked or not', () => {
  // The 30-day fallback flipped the booking to delivered.
  assert.equal(supplierCompletionStage({ ...base, status: 'delivered' }, on('2026-11-01'), TODAY, NOW), 'review_open');
  // 30 days past the event and the supplier took part — the date alone opens it.
  assert.equal(supplierCompletionStage(base, on('2026-11-01'), TODAY, NOW), 'review_open');
  assert.equal(supplierCompletionStage({ ...base, supplier_took_part: false }, on('2026-11-01'), TODAY, NOW), 'ready');
  assert.equal(
    supplierCompletionStage({ ...base, status: 'delivered', completion_status: 'vendor_marked', service_marked_complete_at: ago(1) }, on('2026-11-01'), TODAY, NOW),
    'marked_review_open',
  );
  assert.match(SUPPLIER_COMPLETION_WORDS.review_open, /already open/);
});

test('the couple’s own answer wins', () => {
  assert.equal(supplierCompletionStage({ ...base, completion_status: 'confirmed' }, on('2026-12-18'), TODAY, NOW), 'confirmed');
  assert.equal(supplierCompletionStage({ ...base, customer_confirmed_received_at: ago(1) }, on('2026-12-18'), TODAY, NOW), 'confirmed');
  assert.equal(
    supplierCompletionStage({ ...base, completion_status: 'disputed', service_marked_complete_at: ago(30) }, on('2026-11-01'), TODAY, NOW),
    'disputed',
  );
});

test('"next move" after the couple confirmed no longer says it is awaiting them', () => {
  const move = supplierNextMove(
    { inquiryStatus: null, lockRequested: false, awaitingPaymentCount: 0, isDelivered: true, hasReview: false, isBooked: true, isAccepted: true, isQuoted: true },
    'R',
  );
  assert.equal(move.title, 'Delivery confirmed');
  assert.doesNotMatch(move.body, /auto-confirms/);
});

const read = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');
const PAGE = read('app', 'vendor-dashboard', 'clients', '[eventId]', 'page.tsx');
const ACTIONS = read('app', 'vendor-dashboard', 'clients', '[eventId]', 'actions.ts');

test('the card draws the stage and promises no unwritten auto-confirm', () => {
  assert.match(PAGE, /supplierCompletionStage\(/);
  assert.match(PAGE, /stage === 'before_day'/);
  assert.match(PAGE, /stage === 'review_open'\s*\? SUPPLIER_COMPLETION_WORDS\.review_open/);
  assert.doesNotMatch(PAGE, /auto-confirms after 7 days/);
  // The button sits only in the last branch (ready / review_open), after before_day.
  const card = PAGE.slice(PAGE.indexOf('async function VendorCompletionCard('));
  assert.ok(card.indexOf("stage === 'before_day'") < card.indexOf('action={vendorMarkServiceComplete}'));
  assert.equal(card.slice(0, card.indexOf('// Returning-client marker')).split('action={vendorMarkServiceComplete}').length, 2);
});

test('the action refuses before the event day, before any write', () => {
  const fn = ACTIONS.slice(ACTIONS.indexOf('export async function vendorMarkServiceComplete'));
  const guard = fn.indexOf('isBeforeEventDay(');
  const write = fn.indexOf("completion_status: 'vendor_marked'");
  assert.ok(guard > 0 && guard < write, 'the day is checked before the mark is written');
  assert.match(fn, /completed: dayError \? 'error' : 'early'/);
  assert.match(fn, /manilaTodayYmd\(\)/);
});

test('the lock day is the Manila day on both paths', () => {
  const plan = read('lib', 'booking-payment-plan.server.ts');
  assert.match(plan, /const lockDateIso = manilaTodayIso\(\);/);
  assert.doesNotMatch(plan, /new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/);
});
