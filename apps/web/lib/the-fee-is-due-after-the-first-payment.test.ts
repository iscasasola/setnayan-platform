/**
 * ⏳ THE FEE IS DUE A WEEK AFTER THE FIRST PAYMENT, AND AN OVERDUE FEE STOPS THE NEXT YES.
 *
 * Owner, 9 Dec 2026 (specs DECISION_LOG cb0e43d2 decision 4 and d6c0c64f "Yes, both"; plan platform PR #8939):
 *   (a) made at the supplier's yes, due 7 days after the couple's first payment is confirmed — the couple's own record
 *       of that payment starts the same clock;
 *   (b) while any of a shop's fees is overdue it cannot say yes to a new booking — refused SERVER-SIDE, in the yes
 *       path and its SQL door, not only by a hidden button. Bookings already agreed keep working.
 *
 * What this holds (each a way the rule could quietly stop being true):
 *   1 · the SQL due date and the words name the same number of days;
 *   2 · the due date starts from the FIRST of the supplier's confirmation and the couple's own unrefused record;
 *   3 · a new pending primary charge takes that date, and a payment landing re-stamps it;
 *   4 · the overdue predicate is the one answer, and the trigger refuses only the yes;
 *   5 · `vendorAgreeToLock` asks the predicate BEFORE the RPC books, and maps the trigger's refusal to its sentence;
 *   6 · the supplier reads plain words and a door to pay, on the bill and on the refused yes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  BOOKING_FEE_CHARGED_WHEN,
  BOOKING_FEE_DUE_DAYS_AFTER_FIRST_PAYMENT,
  OVERDUE_FEE_STOPS_NEW_BOOKINGS,
} from './booking-fee-lock';
import { feeDueCopy, type DueFeeBill } from './booking-fee-disclosure';
import { lockAgreeNotice } from './lock-answer-notice';
import { stripComments } from './strip-comments';

const WEB = join(import.meta.dirname, '..');
const MIGRATIONS = join(WEB, '..', '..', 'supabase', 'migrations');
const MIGRATION = readdirSync(MIGRATIONS).find((f) => f.endsWith('_the_fee_is_due_a_week_after_the_first_payment.sql'));
const sql = () => {
  assert.ok(MIGRATION, 'the migration that moves the due date is gone');
  return readFileSync(join(MIGRATIONS, MIGRATION), 'utf8');
};
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

test('1 · the SQL due date and the words name the same number of days', () => {
  assert.equal(BOOKING_FEE_DUE_DAYS_AFTER_FIRST_PAYMENT, 7, 'owner 9 Dec: 7 days after the first payment');
  const due = sql().slice(sql().indexOf('FUNCTION public.booking_fee_due_at'));
  assert.match(due, new RegExp(`::date \\+ ${BOOKING_FEE_DUE_DAYS_AFTER_FIRST_PAYMENT}\\)`), 'SQL and TS disagree on the days');
  assert.match(BOOKING_FEE_CHARGED_WHEN, new RegExp(`due ${BOOKING_FEE_DUE_DAYS_AFTER_FIRST_PAYMENT} days after your couple’s first payment`));
  assert.doesNotMatch(BOOKING_FEE_CHARGED_WHEN, /once a couple we brought you agrees/, 'the old, wrong moment is back');
});

test('2 · the clock starts at the FIRST of the supplier’s confirmation and the couple’s own unrefused record', () => {
  const due = sql().slice(sql().indexOf('FUNCTION public.booking_fee_due_at'), sql().indexOf('COMMENT ON FUNCTION public.booking_fee_due_at'));
  assert.match(due, /LEAST\(/);
  assert.match(due, /deposit_acknowledged_at/, 'the supplier’s confirmation no longer starts the clock');
  assert.match(due, /MIN\(p\.created_at\)[\s\S]*event_vendor_payments[\s\S]*payment_refused_at IS NULL/, 'the couple’s own record no longer starts the clock');
  assert.match(due, /WHEN first_paid\.at IS NULL THEN NULL/, 'no payment yet must mean nothing is due yet');
  assert.match(due, /AT TIME ZONE 'Asia\/Manila'/, 'the day is a Manila day');
});

test('3 · a new pending primary charge takes the date, and a payment landing re-stamps it', () => {
  const s = sql();
  assert.match(s, /CREATE TRIGGER booking_fee_charges_due_after_first_payment\s+BEFORE INSERT ON public\.booking_fee_charges/);
  assert.match(s, /NEW\.kind = 'primary' AND NEW\.status = 'pending'/, 'a top-up must keep its event-day due date');
  assert.match(s, /CREATE TRIGGER booking_fee_due_follows_the_payments\s+AFTER INSERT OR DELETE OR UPDATE OF payment_refused_at, vendor_id ON public\.event_vendor_payments/);
  assert.match(s, /CREATE TRIGGER booking_fee_due_follows_the_confirmation\s+AFTER UPDATE OF deposit_acknowledged_at ON public\.event_vendors/);
  // A stamp hiccup must never undo the couple's payment record.
  assert.match(s.slice(s.indexOf('FUNCTION public.booking_fee_due_follows_the_payments')), /EXCEPTION WHEN OTHERS THEN\s+RAISE WARNING/);
});

test('4 · one overdue answer, and the trigger refuses only the yes', () => {
  const s = sql();
  const pred = s.slice(s.indexOf('FUNCTION public.booking_fee_shop_overdue'), s.indexOf('COMMENT ON FUNCTION public.booking_fee_shop_overdue'));
  assert.match(pred, /c\.kind = 'primary'[\s\S]*c\.status = 'pending'[\s\S]*c\.expires_at IS NOT NULL[\s\S]*< \(NOW\(\) AT TIME ZONE 'Asia\/Manila'\)::date/);
  assert.match(pred, /c\.kind = 'primary'[\s\S]*c\.event_vendor_id IS NOT NULL/, 'a primary charge with no booking anchor never took booking_fee_due_at and must not read as overdue');
  assert.match(pred, /c\.kind = 'amendment_delta'[\s\S]*NOT public\.booking_fee_top_up_is_held/, 'an overdue top-up must stop the yes too');
  assert.match(pred, /d\.status = 'under_review'/, 'a contested fee is decided by the admin, not by the stop');
  assert.match(s, /GRANT EXECUTE ON FUNCTION public\.booking_fee_shop_overdue\(UUID\) TO service_role/);
  assert.doesNotMatch(s, /GRANT EXECUTE ON FUNCTION public\.booking_fee_shop_overdue\(UUID\) TO (anon|authenticated)/);
  const trig = s.slice(s.indexOf('FUNCTION public.refuse_yes_while_fee_overdue'));
  assert.match(trig, /OLD\.lock_agreed_at IS NOT NULL THEN\s+RETURN NEW;/, 'an agreed booking must never be re-checked');
  assert.match(trig, /RAISE EXCEPTION\s+'booking_fee_overdue:/);
  assert.match(s, /CREATE TRIGGER event_vendors_refuse_yes_while_fee_overdue\s+BEFORE UPDATE OF lock_agreed_at ON public\.event_vendors/);
});

test('5 · the yes asks BEFORE the RPC books, and the trigger’s refusal reaches its sentence', () => {
  const actions = stripComments(read('app/vendor-dashboard/clients/[eventId]/actions.ts'));
  const agree = actions.slice(actions.indexOf('export async function vendorAgreeToLock'));
  const ask = agree.indexOf('bookingShopHasOverdueFee(createAdminClient(), eventVendorId)');
  const refuse = agree.indexOf('lock_agree=fee_overdue');
  const rpc = agree.indexOf("rpc('vendor_agree_to_lock'");
  assert.ok(ask > 0 && refuse > ask, 'vendorAgreeToLock lost the overdue refusal');
  assert.ok(refuse < rpc, 'the overdue refusal must come BEFORE the RPC books');
  assert.match(agree, /\/booking_fee_overdue\/\.test\(error\.message \?\? ''\) \? 'fee_overdue'/, 'the trigger’s refusal would read as a plain error');
  const reader = read('lib/booking-fee-overdue.server.ts');
  assert.match(reader, /rpc\('booking_fee_shop_overdue'/, 'the TS side must ask the one SQL answer, not compute its own');
  assert.match(reader, /select\('marketplace_vendor_id'\)/, 'the shop is read off the booking');
});

test('6 · plain words and a door to pay, on the refused yes and on the overdue bill', () => {
  const n = lockAgreeNotice('fee_overdue');
  assert.ok(n, 'fee_overdue has no sentence');
  assert.equal(n.tone, 'refused');
  assert.ok(n.text.includes(OVERDUE_FEE_STOPS_NEW_BOOKINGS));
  assert.equal(n.door?.href, '/vendor-dashboard/booking-fees');

  const bill: DueFeeBill = { orderId: 'O-1', amountPhp: 1300, eventId: 'e', coupleName: 'Ana & Miguel', dueOn: '2027-01-05' };
  const overdue = feeDueCopy(bill, '2027-01-06', true);
  assert.equal(overdue.tone, 'overdue');
  assert.ok(overdue.detail.includes(OVERDUE_FEE_STOPS_NEW_BOOKINGS), 'the overdue bill does not say what it stops');

  // No payment yet → no due date → the headline does not say "due".
  const notYet = feeDueCopy({ ...bill, dueOn: null }, '2027-01-06', true);
  assert.equal(notYet.tone, 'due');
  assert.equal(notYet.headline, 'Booking fee — ₱1,300.00 for Ana & Miguel');
  assert.ok(notYet.detail.startsWith(BOOKING_FEE_CHARGED_WHEN));
});
