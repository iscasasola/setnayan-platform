/**
 * 🚪 An admin refused for an area reads WHY, not "This surface crashed" (admin phone walk, 24 Dec 2026).
 * lib/admin/area-refusal.ts carries the sentence; app/admin/error.tsx draws it. And a payment picture that cannot be
 * opened says so on the payment.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { areaRefusalDigest, areaRefusalFrom } from '@/lib/admin/area-refusal';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

test('the sentence survives the trip, and a real fault is not mistaken for a refusal', () => {
  const said = 'Payments isn’t one of your areas. Ask the owner to add it on the Team screen.';
  assert.equal(areaRefusalFrom({ digest: areaRefusalDigest(said) }), said);
  for (const e of [{ digest: '1476691007' }, {}, null, undefined]) assert.equal(areaRefusalFrom(e), null);
});

test('every area refusal carries it, and the admin error page draws it before the crash card', () => {
  assert.match(read('lib/admin/can.server.ts'), /class AdminAreaRefusal[\s\S]*?this\.digest = areaRefusalDigest\(message\)/);
  const page = read('app/admin/error.tsx');
  assert.ok(page.indexOf('if (refusal) {') > 0 && page.indexOf('if (refusal) {') < page.indexOf('This surface crashed'));
});

test('a payment picture that cannot be opened is said, not left out', () => {
  assert.match(
    read('app/admin/payments/_components/desk.tsx'),
    /\) : p\.screenshot_url \? \([\s\S]{0,260}data-proof-unopened/,
  );
});

test('approving a payment somebody already decided is said on the desk, not a crash', () => {
  const src = read('app/admin/payments/actions.ts');
  assert.match(src, /const outcome = await sayRefusalOnTheDesk\(formData, \(\) =>\s*approvePaymentCore\(/);
  assert.doesNotMatch(src, /already resolved \(status:/);
});
