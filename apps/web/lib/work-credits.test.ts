/**
 * THEY WORKED OUR EVENT — a credit, not a booking: its words, its reasons, and the doors that must not open from it.
 * The rules themselves are in `tests/db/they-worked-our-event-is-a-credit.db.test.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creditReasons, creditTrouble, hostCreditLine, hostCreditWords, metLine, NO_FEE_LINE, shopCreditWords, type CreditLookRow } from './work-credits';
import { feeDueCopy, bookingFeeNoticeCopy, type DueFeeBill } from './booking-fee-disclosure';
import { feeLockLine, feeRowCopy } from './supplier-today';
import { COUPLE_SUPPLIER_NOTICES } from './couple-supplier-notices';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const later = read('../../supabase/migrations/20271408058269_after_the_event_a_met_shop_registers_a_booking.sql');
const sql = read('../../supabase/migrations/20271407538216_they_worked_our_event.sql');

test('the first notice to a shop promises nothing and names no fee: with proof, the name waits for a payment', () => {
  const src = read('app/_actions/event-files-actions.ts');
  const body = /title: 'Did you work this event\?',\s*body: `([^\n]*)`,/.exec(src)?.[1] ?? '';
  assert.match(body, /said your shop worked their event\. Open it to answer\.$/);
  assert.doesNotMatch(body, /named|Story|fee|pay|free|₱/i);
});

test('every word the two functions answer has its own sentence', () => {
  // The later migration restates both and adds the booking's own.
  const answers = (fn: string) => {
    const body = later.slice(later.indexOf(`CREATE OR REPLACE FUNCTION public.${fn}(`));
    assert.ok(body.length > 100, fn);
    const own = body.slice(0, body.indexOf('$$;'));
    return new Set([...own.matchAll(/(?:RETURN|THEN|ELSE) '([a-z_]+)'/g)].map((m) => m[1]!));
  };
  const lost = hostCreditWords(null, 'Lab Shop').text;
  const host = answers('work_credit_host');
  assert.ok(host.size >= 12, [...host].join(' '));
  for (const a of [...host, 'not_yet', 'over', 'no_date']) if (a !== 'bad_op') assert.notEqual(hostCreditWords(a, 'Lab Shop').text, lost, a);
  const shop = answers('work_credit_shop');
  assert.ok(shop.size >= 4, [...shop].join(' '));
  for (const a of [...shop, 'over']) if (!['bad_op', 'no_date'].includes(a)) assert.notEqual(shopCreditWords(a).text, lost, a);
  // The booking's own answers: the shop's yes, and the price between the two sides.
  for (const a of answers('work_credit_register')) if (a !== 'no_date' && a !== 'gift_') assert.notEqual(shopCreditWords(a).text, lost, a);
  for (const a of ['none', 'too_many', 'unknown_pack', 'over_limit', 'needs_stock']) assert.notEqual(shopCreditWords(`gift_${a}`).text, lost, a);
  const price = answers('work_credit_price');
  assert.ok(price.size >= 7, [...price].join(' '));
  for (const a of price) if (!['bad_op', 'no_date', 'not_host', 'price_yes', 'price_no'].includes(a)) assert.notEqual(shopCreditWords(a).text, lost, a);
  for (const a of ['price_yes', 'price_no', 'not_host', 'gone']) assert.notEqual(hostCreditWords(a, 'x').text, lost, a);
  // Only a saved answer is said as one.
  assert.deepEqual(['added', 'again', 'removed', 'review', 'booked', 'declined', null].map((a) => hostCreditWords(a, 'x').ok), [true, true, true, true, false, false, false]);
});

test('the admin’s reasons are in the order they happened, each with its day', () => {
  const row: CreditLookRow = {
    credit_id: 'c', event_id: 'e', vendor_profile_id: 'v', status: 'asked', asked_at: '2026-12-20T00:00:00Z',
    found_at: '2026-09-03T00:00:00Z', saved_at: null, chat_at: '2026-09-10T00:00:00Z', quote_at: '2026-09-05T00:00:00Z', quote_centavos: '5000000',
    lock_asked_at: null, joined_at: null, typed_at: null,
    price_centavos: null, price_from: null, price_confirmed_at: null, price_doubt_at: null, price_doubt_note: null, held_up: null,
  };
  assert.deepEqual(creditReasons(row, (d) => d.slice(5, 10), (c) => `P${c / 100}`), ['found on Setnayan 09-03', 'quoted P50000 09-05', 'chat opened 09-10']);
  // Nothing to look at on it, unless a price or a booking needs a person.
  const money = (c: number) => `P${c / 100}`;
  assert.equal(creditTrouble(row, money), null);
  assert.match(creditTrouble({ ...row, price_from: 'shop', price_centavos: '5000000' }, money)!, /entered P50000, the hosts have not answered/);
  assert.match(creditTrouble({ ...row, price_doubt_at: 'x', price_doubt_note: 'It was 60,000' }, money)!, /its quote is not the price: “It was 60,000”/);
  for (const h of ['taken', 'booking', 'gift']) assert.ok(creditTrouble({ ...row, held_up: h }, money), h);
});

test('a credit makes no booking, no fee and no review by itself', () => {
  // The rules write three tables and no other.
  const written = new Set([...sql.matchAll(/^\s*(?:INSERT INTO|UPDATE|DELETE FROM) public\.([a-z_]+)/gm)].map((m) => m[1]));
  assert.deepEqual([...written], ['event_work_credits']);
  // The notice is told in the app only.
  assert.equal(COUPLE_SUPPLIER_NOTICES.work_credit.reach, 'app_only');
});

test('photos under a credit never count as a delivered booking', () => {
  const lib = read('lib/editorial-vendor-media.ts');
  const own = lib.slice(lib.indexOf('export async function getEditorialEligibility'));
  assert.match(own, /return \{ \.\.\.booking, adds, gate: credit\.gate, eventVendorId: null, creditId: credit\.creditId \};/);
  assert.doesNotMatch(own, /eligible:|completionConfirmed:/);
  // The page passes the fee screen on a credit only where no charge was ever made.
  assert.match(read('app/vendor-dashboard/clients/[eventId]/editorial-media/page.tsx'), /credited && feeGate\.access\.reason === 'no_charge'/);
});

test('the hosts never read a word about the shop’s fee', () => {
  const said = [
    ...['added', 'again', 'removed', 'review', 'booked', 'declined', 'checking', 'price_yes', 'price_no', 'price_check', 'no_shop', 'over', null].map((a) => hostCreditWords(a, 'Lab Shop').text),
    ...(['asked', 'accepted', 'declined', 'waiting', 'lapsed'] as const).map((x) => hostCreditLine(x) ?? ''),
  ];
  for (const t of said) assert.doesNotMatch(t, /\b(fee|bill|pay|paid|charge|free)\b/i, t);
  assert.equal(hostCreditLine('asked'), 'Waiting for their answer');
  assert.equal(hostCreditLine('waiting'), 'Not listed yet');
  // What is read for the hosts carries the price question and nothing else of the booking half.
  const server = read('lib/work-credits.server.ts');
  const host = server.slice(server.indexOf('export async function readHostCredits'), server.indexOf('type DealRow'));
  assert.match(host, /\.select\('credit_id, price_centavos'\)/);
  assert.doesNotMatch(host, /booking_fee|pay_by|yes_at|met_by/);
});

test('“there is no fee” is said only on a row with no booking behind it', () => {
  const rows = read('app/vendor-dashboard/customers/_components/work-credit-rows.tsx');
  assert.equal(rows.split('{NO_FEE_LINE}').length, 2);
  assert.match(rows, /const asked = rows\.filter\(\(r\) => r\.status === 'asked' && r\.deal === null\);/);
  assert.doesNotMatch(read('app/vendor-dashboard/customers/_components/work-credit-booking.tsx'), /NO_FEE_LINE|no fee/i);
  assert.match(NO_FEE_LINE, /no fee/);
  // What could not be read is never taken for free.
  assert.match(read('lib/work-credits.server.ts'), /dealErr \? 'unread'/);
});

test('the shop reads the reason and the last day before its yes, and again on the bill', () => {
  assert.equal(metLine('quote', '3 May', false), 'You and the couple met on Setnayan: your quote of 3 May.');
  assert.equal(metLine('chat', '3 May', false), 'You and the couple met on Setnayan: your chat of 3 May.');
  assert.doesNotMatch(metLine('quote', '3 May', true), /met on Setnayan/, 'a shop’s own client did not meet it here');
  const bill: DueFeeBill = { orderId: 'o', amountPhp: 2500, eventId: 'e', coupleName: 'Ana & Ben', dueOn: '2026-12-20', introducedOn: null, afterEvent: true, referenceCode: null };
  for (const day of ['2026-12-01', '2026-12-20', '2027-02-01']) {
    const copy = feeDueCopy(bill, day, true);
    assert.equal(copy.tone, 'due', day);
    assert.match(copy.detail ?? '', /Last day to pay: .*you owe nothing/);
    assert.doesNotMatch(`${copy.headline} ${copy.detail}`, /overdue|say yes to a new booking/i);
    assert.doesNotMatch(feeRowCopy(bill, day).detail ?? '', /overdue/i);
    assert.equal(feeLockLine([bill], day, true), null, 'it holds up no other yes');
  }
  assert.match(bookingFeeNoticeCopy(bill).body, /Last day to pay/);
});

test('the older ways to add a shop ask for “They worked our event” first, on every one of them', () => {
  for (const [file, fn] of [
    ['app/dashboard/[eventId]/vendors/actions.ts', 'attachMarketplaceVendorToCategory'],
    ['app/dashboard/[eventId]/wizard-actions.ts', 'completeVendorPickFromMarketplace'],
    ['app/dashboard/[eventId]/vendors/_actions/unlock-category.ts', 'unlockCategoryWithInquiry'],
    ['app/dashboard/[eventId]/vendors/packages/actions.ts', 'lockPackage'],
  ] as const) {
    const src = read(file);
    const at = src.search(new RegExp(`async function ${fn}\\(`));
    assert.ok(at > 0, `${fn} is gone`);
    const body = src.slice(at);
    const gate = body.indexOf('await workedOurEventFirst(');
    const insert = body.search(/\.from\('event_vendors'\)\s*\.insert\(|\.rpc\('book_package'/);
    assert.ok(gate > 0 && insert > gate, fn);
  }
  // A shop they had only saved, booked after the day: the same step first, before the ask is written.
  const lock = read('app/dashboard/[eventId]/vendors/actions.ts');
  const own = lock.slice(lock.indexOf('export async function finalizeVendor('), lock.indexOf('export async function listLockTimeSlots('));
  assert.ok(own.indexOf('await workedOurEventFirst(') > 0 && own.indexOf('await workedOurEventFirst(') < own.indexOf('.update('));
});

test('a shop on the iPhone app picks from its own gifts: Papic packs only, and nothing sells it one', () => {
  const lib = read('lib/agree-gifts.server.ts');
  assert.match(lib, /const packs = given \? \(allPacks \?\? \[\]\)\.filter\(\(p\) => p\.kind === 'papic'\) : allPacks;/);
  assert.match(lib, /isStoreShellRequest\(\)/);
  assert.match(lib, /canBuy: !storeShell/);
  // The sheet has no store door of its own; the picker's is behind canBuy.
  const sheet = read('app/vendor-dashboard/customers/_components/work-credit-booking.tsx');
  assert.match(sheet, /<AgreeGiftPicker basis=\{deal\.gifts\} afterEvent \/>/);
  assert.doesNotMatch(sheet, /giftStoreHref|gift-store|\bbuy\b/i);
});
