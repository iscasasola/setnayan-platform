/**
 * 🚶 THE HOSTS' WALK OF 1 JAN 2027, its dead ends. A new host at phone size, a supplier and a coordinator added by hand.
 *
 *   1 · "Record a payment" opened its page UNDER the record sheet, which stayed up. The sheet closes first.
 *   2 · A coordinator added by hand and paid is booked, on their page and in People with access alike, and can be invited.
 *   3 · People with access with nobody to pick says where people come from.
 *   4 · Event settings opened again by itself when the tour that started over it was done.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { withEmbeddedPayments, type BookedByPaymentRow } from './booked-by-payment';
import { isBookedStatus } from './booked-status';

const code = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
const D = 'app/dashboard/[eventId]';

test('1 · Record a payment keeps what was typed and closes the sheet before its page opens', () => {
  assert.match(code(`${D}/_components/record-card-folds.tsx`), /data-record-pay-door=""\s*onClick=\{\(e\) => onPay\(e, /);
  const modal = code(`${D}/_components/new-manual-vendor-modal.tsx`);
  const open = modal.slice(modal.indexOf('function openPayments('), modal.indexOf('function recordPayment('));
  assert.match(open, /close\(\);\s*goOnceLayerCloses\(\(\) => router\.push\(href\)\);/, 'the page opens before the sheet is gone');
  const press = modal.slice(modal.indexOf('function recordPayment('), modal.indexOf('function handleSubmit('));
  assert.match(press, /startWords\.current === formWords\(form\)/);
  assert.match(press, /payAt\.current = href;\s*form\.requestSubmit\(\);\s*payAt\.current = null;/, 'what was typed is not saved on the way');
  // A save with something to say stays on the sheet: the page opens only past the two returns.
  const saved = modal.slice(modal.indexOf('setErrorMsg(result.warning);'));
  assert.match(saved, /^setErrorMsg\(result\.warning\);\s*return;\s*\}\s*if \(thenPayAt\) openPayments\(thenPayAt, onCreated\);/);
});

test('2 · a coordinator added by hand and paid is booked wherever they can be invited', () => {
  const row = (over: Partial<BookedByPaymentRow> & { vendor_payments?: { payment_refused_at: string | null }[] }) =>
    ({ vendor_id: 'g', status: 'considering', marketplace_vendor_id: null, manual_vendor_id: 'm', booking_ends: [], date_answers: [], vendor_payments: [], ...over }) as unknown as BookedByPaymentRow & { vendor_payments: { payment_refused_at: string | null }[] };
  const booked = (r: ReturnType<typeof row>) => withEmbeddedPayments([r]).filter((v) => isBookedStatus(v.status)).length === 1;
  assert.equal(booked(row({ vendor_payments: [{ payment_refused_at: null }] })), true);
  assert.equal(booked(row({})), false);
  assert.equal(booked(row({ vendor_payments: [{ payment_refused_at: '2027-01-01' }] })), false);
  const people = code('lib/people-with-access.server.ts');
  assert.match(people, /manual_vendor_id, \$\{BOOKED_BY_PAYMENT_EMBED\}/);
  assert.match(people, /withEmbeddedPayments\(\(vendorsRes\.data[\s\S]{0,60}?\)\s*\.filter\(\(v\) => isBookedStatus\(v\.status\)/);
  const page = code(`${D}/vendors/[vendorId]/workspace/page.tsx`);
  assert.match(page, /booked: headState === 'booked' \|\| \(isBookedStatus\(ev\.status\) && !left\)/, 'the card and the page’s own head say two things');
  const card = code(`${D}/vendors/[vendorId]/workspace/_components/promote-coordinator-card.tsx`);
  assert.match(card, /\) : \(\s*<CoordinatorEmailRow \/>/, 'no email on the booking, and nowhere to type it');
  const box = code(`${D}/vendors/[vendorId]/workspace/_components/coordinator-email-row.tsx`);
  assert.match(box, /required[\s\S]*fieldName="invitation_email"/);
  assert.match(card, /value=\{`\$\{siteOrigin\(\)\}\/host\/accept\/\$\{s\.invitation_token\}`\}/, 'the link is gone after a reload');
});

test('3 · People with access says where a helper and a coordinator come from', () => {
  const src = code(`${D}/details/_components/people-with-access.tsx`);
  assert.match(src, /if \(addable\.length === 0\) \{\s*return \(\s*<AccessDoor href=\{`\/dashboard\/\$\{eventId\}\/guests`\}/);
  assert.match(src, /g\.key === 'coordinator' && !readOnly && inGroup\.length === 0/);
});

test('4 · closing Event settings holds until the layer over it is gone', () => {
  const gear = code(`${D}/_components/home-settings-gear.tsx`);
  assert.match(gear, /if \(layerHolder\(window\.history\.state\)\) window\.setTimeout\(letGo, LANDING_WINDOW_MS\);/);
});
