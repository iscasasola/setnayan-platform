/**
 * 🧾 A FIRST PAYMENT'S RECEIPT IS BESIDE "CONFIRM RECEIVED" (found by the whole-event walk, 2026-12-30).
 *
 * A couple's later payments keep their receipt on the ledger row (`event_vendor_payments.proof_r2_key`); the first one
 * keeps it on the booking (`event_vendors.deposit_proof_url`). The supplier's list of payments to confirm read only the
 * ledger row, so the first payment always looked as if no receipt had been sent.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

test('the payments to confirm read the first payment’s receipt from the booking', () => {
  const src = stripComments(readFileSync(join(__dirname, 'vendor-service-payment-schedules.server.ts'), 'utf8'));
  const read = src.slice(src.indexOf('export async function readPendingVendorPayments'));
  assert.ok(read.length > 0 && read.length < src.length, 'the read moved');
  assert.match(read, /from\('event_vendors'\)\s*\.select\(`vendor_id, deposit_proof_url,/);
  assert.match(read, /else if \(p\.is_deposit_record === true\) \{\s*proofUrl = await depositProofDisplayUrl\(bookingById\.get\(p\.vendor_id\)\?\.deposit_proof_url, eventId\)/);
});
