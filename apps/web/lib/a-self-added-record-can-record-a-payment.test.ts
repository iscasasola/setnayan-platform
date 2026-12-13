/**
 * GUARD — A COUPLE CAN SAY THEY ALREADY PAID A SUPPLIER THEY ADDED BY HAND (dec18 walk, 13 Dec 2026).
 *
 * The ruling (specs DECISION_LOG 2026-10-20, "A CLAIMED SUPPLIER ARRIVES BOOKED IF PAID"): a hand-added supplier with a
 * recorded payment IS booked. `answer_claim_access_request` books the record on Approve only when a payment is on it,
 * and only a booked row is a candidate for the supplier's day room (`fetchVendorRoomEvents`), so only then does the
 * supplier reach their day page and their guest scanner.
 *
 * Walked: the couple adds Donut Truck PH through the four-step walk (no money step — owner 2026-10-10, "the record sheet
 * that opens from the card afterwards carries them"), opens the record… and nothing on it records a payment. The add
 * sheet that had "Already paid" renders only behind the BUDGET_BUILD kill switch. So the truck, approved, saw "No
 * events yet" on its day page, with no scanner.
 *
 *   1 · the record card's Payment plan fold carries a door to the SHIPPED writer (the workspace's Log a payment,
 *       `logPayment`), through the route builder — no typed path, no new money writer;
 *   2 · the workspace still draws Log a payment for a record that is not booked yet (the door must not land on a page
 *       that hides it).
 *
 * Sabotage (13 Dec, each reverted, each red): the door removed (1) · its href typed as a string (1).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');

test('1 · the record card opens Log a payment from its Payment plan fold', () => {
  const src = read('app', 'dashboard', '[eventId]', '_components', 'record-card-folds.tsx');
  const fold = src.slice(src.indexOf('title="Payment plan"'), src.indexOf('title="How to pay them"'));
  assert.ok(fold.length > 0, 'the Payment plan fold moved — re-read this guard');
  assert.match(fold, /href=\{`\$\{routes\.dashboard\.vendors\.workspace\(eventId, edit\.vendorId\)\}\?tab=payments`\}/);
  assert.match(fold, /data-record-pay-door=""/);
  assert.match(fold, /<span className="lbl">Record a payment<\/span>/);
  assert.match(fold, /actionButtonClass\(/);
});

test('2 · the workspace draws Log a payment for a record that is not booked yet', () => {
  const page = read('app', 'dashboard', '[eventId]', 'vendors', '[vendorId]', 'workspace', 'page.tsx');
  assert.match(page, /Log a payment/);
});
