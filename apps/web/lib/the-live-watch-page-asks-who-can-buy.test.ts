/** The Live Watch page names a price only to somebody whose order would go through; anybody else reads who can unlock it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const page = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/studio/live-studio-control/page.tsx'), 'utf8');

test('the question the order asks comes before every way to buy', () => {
  assert.match(page, /const offersNoPrice = stateCtx\.state === 'add' && \(await limitedHelperRefusal\(eventId, null\)\) !== null;/);
  const first = page.indexOf('if (offersNoPrice) {');
  assert.ok(first > 0);
  const branch = page.slice(first, page.indexOf('} else if (', first));
  assert.match(branch, /The hosts can unlock Live Watch for this event\./);
  assert.doesNotMatch(branch, /cardPrice|priceLabel|eventServices/);
  for (const door of ["eventServices(eventId, 'live')", '<AddOnStateCta', 'cardPrice = priceLabel']) assert.ok(page.indexOf(door) > first, door);
});
