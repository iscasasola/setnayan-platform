import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRICE_SEEN_FIELD, priceNowOf, priceSeenOf } from './ask-facts';
import { lockAgreeNotice } from './lock-answer-notice';
import { KIND_FIELDS } from './supplier-offline/kinds';

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

test('only a plain amount is a price that was seen, and nothing else is compared', () => {
  assert.equal(priceSeenOf('36000'), 36000);
  assert.equal(priceSeenOf('36000.5'), 36000.5);
  assert.equal(priceSeenOf('0'), 0, 'no price yet is an answer');
  for (const none of [null, undefined, '', '-1', '1e9', 'x', '1.234']) assert.equal(priceSeenOf(none), null);
  assert.equal(priceNowOf('0'), null);
});

test('a moved price is said with what it comes to now, or without an amount', () => {
  assert.equal(lockAgreeNotice('price_changed', { priceNow: 41000 })?.text, 'The price changed to ₱41,000 since you opened this. Please check it and answer again.');
  assert.equal(lockAgreeNotice('price_changed')?.text, 'The price changed since you opened this. Please check it and answer again.');
  assert.equal(lockAgreeNotice('price_changed')?.tone, 'refused');
});

test('every form a shop can say yes from carries the price it was drawn with', () => {
  for (const f of [
    'app/vendor-dashboard/_components/overview-sections.tsx',
    'app/vendor-dashboard/clients/[eventId]/_components/booking-ask-panel.tsx',
    'app/_components/chat/blocker-ask-row.tsx',
    'app/_components/lock-answer-forms.tsx',
  ]) {
    const s = src(f);
    const forms = s.split(/<NotThroughForm action=\{agreeLock\}/).slice(1);
    assert.ok(forms.length > 0, f);
    for (const form of forms) assert.match(form.split('</NotThroughForm>')[0]!, /<AskPriceSeen bookedPhp=/, f);
  }
  assert.ok(KIND_FIELDS['booking.accept'].includes(PRICE_SEEN_FIELD), 'and a yes written offline');
});

test('the yes compares in the database, a page without the field goes on as before, and what follows runs on ok only', () => {
  const s = src('app/vendor-dashboard/clients/[eventId]/actions.ts');
  const yes = s.slice(s.indexOf('export async function vendorAgreeToLock'), s.indexOf('export async function vendorDeclineLock'));
  assert.match(yes, /priceSeen === null\s*\? await supabase\.rpc\('vendor_agree_to_lock'/);
  assert.match(yes, /: await supabase\.rpc\('vendor_agree_to_price', \{ p_event_vendor_id: eventVendorId, p_price_seen: priceSeen \}\)/);
  for (const after of ['stamp_setnayan_gift_at_lock', 'mintBookingFeeForBooking(', 'giftStatus = (await', 'narrowEventDateAfterAgreement(', 'freezePaymentPlanAfterSupplierAgreed(']) {
    const i = yes.indexOf(after);
    assert.ok(i > 0, after);
    // The nearest "if (!error && …" above it is the yes itself.
    const before = yes.slice(0, i);
    assert.match(before.slice(before.lastIndexOf('if (!error && ')), /^if \(!error && env\.status === 'ok' && eventId\)/, `${after} runs without the yes`);
  }
});
