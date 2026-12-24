/**
 * 👤 THE DISPUTES PAGE OFFERS ONLY WHAT THE DATABASE WOULD ACCEPT (walk, 24 Dec 2026).
 *
 * `settle_vendor_payment_dispute`, `settle_vendor_deposit_dispute` and `booking_fee_decide_dispute` accept a full admin
 * only (`is_admin()`), while the console lets team members in: they were given the form and then an error page. Who may
 * settle is not widened. They read the case, and a line says a full admin settles it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { disputesOutcomeLine } from './disputes/_components/outcome-line';

const read = (p: string) => readFileSync(p, 'utf8');
const D = 'app/admin/disputes';

test('each settle form is drawn for a full admin, and the plain line for anyone else', () => {
  const page = read(`${D}/page.tsx`);
  assert.match(page, /const canSettle = \(await isFullAdmin\(\)\) !== false;/);
  for (const [file, action, tag] of [
    ['payment-disputes-section.tsx', 'settlePaymentDispute', 'KeptForm'],
    ['deposit-disputes-section.tsx', 'settleDepositDispute', 'KeptForm'],
    ['booking-fee-disputes-section.tsx', 'bookingFeeDispute', 'form'],
  ] as const) {
    const s = read(`${D}/_components/${file}`);
    assert.match(s, new RegExp(`\\{canSettle \\? \\(\\s+<${tag} action=\\{${action}\\}[\\s\\S]*?</${tag}>\\s+\\) : \\(\\s+<FullAdminSettles`), file);
    assert.equal(s.split(`action={${action}}`).length, 2, `${file}: a second form nobody gates`);
  }
  assert.match(read(`${D}/_components/full-admin-settles.tsx`), /A full admin \{what\}\. You can read the case here\./);
});

test('the question asked is the database\u2019s own, in the person\u2019s own session', () => {
  const s = read('lib/admin/full-admin.server.ts');
  assert.match(s, /await createClient\(\)/);
  assert.match(s, /rpc\('is_admin'\)/);
  assert.doesNotMatch(s, /createAdminClient/);
});

test('a refused settlement is answered in words, never by an error page', () => {
  assert.match(disputesOutcomeLine('not_admin')?.text ?? '', /Only a full admin can settle this\. Nothing was changed\./);
  assert.match(disputesOutcomeLine('failed')?.text ?? '', /could not be saved/);
  const s = read(`${D}/actions.ts`);
  assert.doesNotMatch(s, /throw new Error/);
  assert.match(s, /error\.code === '42501' \? 'not_admin' : 'failed'/);
  assert.equal(s.split('if (error) refuseSettlement(').length, 4);
});

test('the empty list says where a couple\u2019s report goes', () => {
  const page = read(`${D}/page.tsx`);
  assert.match(page, /What a couple sends with “Report a problem” goes to Force majeure\./);
  assert.doesNotMatch(page, /Suppliers and couples can both open one/);
  // Where that button's form really writes.
  assert.match(read('app/dashboard/[eventId]/disputes/actions.ts'), /from\('force_majeure_flags'\)\s+\.insert/);
});
