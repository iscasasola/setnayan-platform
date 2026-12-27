/** The control room names a price and opens the way to it only for somebody whose order would go through. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
const page = read('app/panood/control/[eventId]/page.tsx');

test('the control room asks what the order asks', () => {
  assert.match(page, /const buyRefusal = runs \? await limitedHelperRefusal\(eventId, null\) : null;\s*const mayBuy = runs && buyRefusal === null;/);
  assert.match(read('app/dashboard/[eventId]/checkout/actions.ts'), /await refuseLimitedHelper\(formData\.get\('event_id'\), null\);/);
  assert.match(page, /const priceLabel = sku && mayBuy \? formatPhp\(sku\.price_php\) : null;/);
});

test('every door to the unlock stands behind that answer', () => {
  const doors = [...page.matchAll(/href=\{detailHref\}/g)].map((m) => page.slice(Math.max(0, m.index - 420), m.index));
  assert.ok(doors.length >= 5, 'the doors were not found');
  for (const before of doors) assert.match(before, /mayBuy \? \(|&& mayBuy \? \(|tile\.nudgeUnlock && detailHref \? \(/);
  assert.match(page, /unlockHref=\{mayBuy \? detailHref : null\}/);
  assert.match(page, /detailHref=\{mayBuy \? detailHref : null\}/);
  assert.match(page, /hostedChannelSettings && \(ownsHostedChannel \|\| mayBuy\) \? \(/);
});

test('without it, what is missing is said in words', () => {
  assert.match(page, /!lock\.multiCamUnlocked && hostsUnlock \? \([\s\S]{0,200}One goes on air until the hosts unlock Live Watch\./);
});

test('a check that did not answer names nobody: a host never reads that the hosts can unlock it', () => {
  assert.match(page, /const hostsUnlock = buyRefusal !== null && buyRefusal !== LIMITED_HELPER_CHECK_FAILED;/);
  assert.equal(page.match(/the hosts unlock Live Watch/g)?.length, 2, 'a sentence naming the hosts stands outside the answer');
  assert.match(page, /hostsUnlock \? 'when the hosts unlock Live Watch' : 'once Live Watch is unlocked'/);
  assert.match(read('app/panood/control/[eventId]/_components/venue-screens-section.tsx'), /\{hostsUnlock \? ' The hosts can unlock it\.' : ''\}/);
});
