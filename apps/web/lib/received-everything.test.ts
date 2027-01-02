import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { receiptsThatWait, type ReceiptRow } from './received-everything';
import { dayToStillBookFor } from './setnayan-ai-snapshot';

const NOW = Date.parse('2027-01-02T12:00:00Z');
const row = (o: Partial<ReceiptRow> = {}): ReceiptRow => ({
  vendor_id: 'a', vendor_name: 'Aling Nena', status: 'contracted', archived_at: null, package_role: null, event_vendor_package_id: null,
  completion_status: 'vendor_marked', service_marked_complete_at: '2027-01-02T10:00:00Z', customer_confirmed_received_at: null, ...o,
});

test('a supplier who marked the service complete stands on Today until the hosts answer', () => {
  assert.deepEqual(receiptsThatWait([row()], NOW), [{ eventVendorId: 'a', shop: 'Aling Nena' }]);
  assert.equal(receiptsThatWait([row({ customer_confirmed_received_at: '2027-01-02T11:00:00Z' })], NOW).length, 0);
  assert.equal(receiptsThatWait([row({ service_marked_complete_at: null })], NOW).length, 0);
  assert.equal(receiptsThatWait([row({ completion_status: 'disputed' })], NOW).length, 0, 'a reported problem is its own thing');
  assert.equal(receiptsThatWait([row({ service_marked_complete_at: '2026-12-20T10:00:00Z' })], NOW).length, 0, 'after seven days it counts as a yes');
  assert.equal(receiptsThatWait([row({ archived_at: '2027-01-01T00:00:00Z' })], NOW).length, 0);
});

test('a package asks once, on its own line', () => {
  const rows = [row({ vendor_id: 'p', event_vendor_package_id: 'k', package_role: 'anchor' }), row({ vendor_id: 'q', event_vendor_package_id: 'k', package_role: 'included' })];
  assert.deepEqual(receiptsThatWait(rows, NOW).map((r) => r.eventVendorId), ['p']);
});

test('a failed read says so, on Home and after the day', () => {
  const at = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  assert.match(at('app/dashboard/[eventId]/_components/event-today-asks.tsx'), /i\.receipts === null[\s\S]{0,200}unread: true/);
  assert.match(at('app/dashboard/[eventId]/_components/receipts-doorway.tsx'), /read === null/);
  assert.match(at('app/dashboard/[eventId]/page.tsx'), /<ReceiptsDoorway eventId=\{eventId\} read=\{todayRaw\.receipts\} \/>/);
});

test('"book them soon" is said only for a known day that has not come', () => {
  const now = new Date('2027-01-02T12:00:00Z');
  assert.equal(dayToStillBookFor('2027-01-03', 'day', now), '2027-01-03');
  assert.equal(dayToStillBookFor('2027-01-02', 'day', now), null);
  assert.equal(dayToStillBookFor('2026-12-31', 'day', now), null);
  assert.equal(dayToStillBookFor('2027-02-01', 'month', now), null);
  // Manila's day, not the server's: at 17:00 UTC it is already the 3rd.
  assert.equal(dayToStillBookFor('2027-01-03', 'day', new Date('2027-01-02T17:00:00Z')), null);
});
