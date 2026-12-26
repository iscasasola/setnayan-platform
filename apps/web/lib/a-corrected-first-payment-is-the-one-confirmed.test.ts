/**
 * The booking walk, 24 Dec 2026. A couple typed ₱60,000 for a ₱17,500 first payment, the shop answered "Not received", and
 * the couple sent it again with the right amount: the shop was still asked to confirm ₱60,000, because a re-send touches no
 * ledger row. The pinned row also read the stored note out loud ("Deposit (date held · awaiting vendor confirmation)").
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isStoredPaymentNote, paymentNoteLabel } from './payment-note-words';

const read = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');

test('sending it again after "Not received" puts the new amount on the one deposit row, before the refusal is cleared', () => {
  const all = read('app/dashboard/[eventId]/vendors/actions.ts');
  const src = all.slice(all.indexOf('export async function recordDeposit('));
  const at = src.indexOf('if (!depositRecord.insertLedgerRow && ev.deposit_declined_at) {');
  const cleared = src.indexOf("rpc('resend_vendor_deposit'");
  assert.ok(at > 0 && cleared > at, 'the new amount is saved after the question is back on the shop’s desk');
  const block = src.slice(at, cleared);
  assert.match(block, /\.update\(\{\s*amount_php: amountPhp,/);
  assert.match(block, /\.eq\('is_deposit_record', true\)\s*\.is\('vendor_confirmed_at', null\)/, 'a confirmed payment can be rewritten');
  assert.match(block, /if \(resentErr\) \{[\s\S]*return \{ status: 'error'/, 'a failed save is silent');
});

test('the app’s own notes are never read out as the couple’s words', () => {
  const held = 'Deposit (date held · awaiting ' + 'vendor confirmation)';
  assert.equal(paymentNoteLabel(held), 'Reservation fee');
  assert.equal(paymentNoteLabel('For the prenup'), 'For the prenup');
  assert.equal(paymentNoteLabel(null), null);
  assert.equal(isStoredPaymentNote('For the prenup'), false);
  assert.match(read('lib/thread-decision-sources.server.ts'), /label: paymentNoteLabel\(p\.notes\)/);
  assert.match(read('lib/vendor-service-payment-schedules.server.ts'), /notes: isStoredPaymentNote\(p\.notes\) \? null : p\.notes/);
});

test('after "Not received" the history stops saying it is waiting for the confirm', () => {
  const reader = read('lib/booked-money-step.server.ts');
  assert.match(reader, /p\.is_deposit_record === true && !p\.vendor_confirmed_at && booking\.deposit_declined_at\s*\? \{ \.\.\.p, payment_refused_at: p\.payment_refused_at \?\? booking\.deposit_declined_at \}/);
});

test('a cancelled booking is said in the shop’s chat, with no piece of the couple’s email address', () => {
  const all = read('app/dashboard/[eventId]/vendors/actions.ts');
  const src = all.slice(all.indexOf('export async function cancelBookingAsHost('), all.indexOf('export async function recordDeposit('));
  assert.ok(src.indexOf('tellShopBookingCancelled(') > src.indexOf('.delete()'), 'the line is posted before the booking is gone');
  const notice = read('lib/booking-cancelled-notice.server.ts');
  assert.match(notice, /'Booking cancelled by the hosts · no payment was confirmed'/);
  assert.doesNotMatch(src + notice, /split\('@'\)|\.select\('display_name, email'\)/, 'the shop is told part of the couple’s email address');
  assert.match(read('app/dashboard/[eventId]/vendors/_components/cancel-booking-button.tsx'), /message: thrownWords\(e, 'Something went wrong/, 'no signal reads "Failed to fetch"');
});
