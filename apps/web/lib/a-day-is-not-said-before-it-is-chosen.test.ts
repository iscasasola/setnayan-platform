import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { withoutWhoSaidNo } from './said-no.server';

const WEB = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

/** A client that answers the one inquiry read. */
const fake = (rows: { vendor_profile_id: string }[] | null, error: { message: string } | null = null) => {
  const q: Record<string, unknown> = {};
  for (const k of ['select', 'eq', 'in', 'is', 'not']) q[k] = () => q;
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error }).then(ok);
  return { from: () => q } as never;
};
const line = (vendor_id: string, shop: string | null, status = 'considering') => ({ vendor_id, marketplace_vendor_id: shop, status }) as never;

test('a supplier who said no does not narrow the days, everybody else does', async () => {
  const left = (await withoutWhoSaidNo(fake([{ vendor_profile_id: 'shop-no' }]), 'e', [line('a', 'shop-no'), line('b', 'shop-yes'), line('c', null)])) as { vendor_id: string }[];
  assert.deepEqual(left.map((v) => v.vendor_id), ['b', 'c']);
});

test('a booked supplier stays, whatever was answered before', async () => {
  const left = await withoutWhoSaidNo(fake([{ vendor_profile_id: 'shop-no' }]), 'e', [line('a', 'shop-no', 'contracted')]);
  assert.equal(left.length, 1);
});

test('nobody is left out on a read that failed', async () => {
  const left = await withoutWhoSaidNo(fake(null, { message: 'refused' }), 'e', [line('a', 'shop-no')]);
  assert.equal(left.length, 1);
});

test('every door that counts the free days leaves them out', () => {
  for (const f of ['app/dashboard/[eventId]/vendors/_actions/fact-sheet.ts', 'app/dashboard/[eventId]/find-date/page.tsx', 'app/dashboard/[eventId]/launch/_components/details-your-event-load.tsx'])
    assert.match(read(f), /withoutWhoSaidNo\(supabase, eventId, vendors\)/, f);
});

test('a supplier who said no is not offered as a quote to fill the build with, nor put in it', () => {
  assert.match(read('app/dashboard/[eventId]/vendors/build-3state-actions.ts'), /const vendors = await withoutWhoSaidNo\(supabase, input\.eventId, allVendors\);/);
  assert.match(read('app/dashboard/[eventId]/vendors/page.tsx'), /p\.total_cost_php != null && \(isBookedStatus\(p\.raw_status\) \|\| enrichmentByVendorId\.get\(p\.vendor_id\)\?\.inquiry_status !== 'declined'\)/);
});

test('without a chosen day no date is said to be held, and no review is waited for', () => {
  const card = read('app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/deposit-reservation.tsx');
  assert.match(card, /noShop \? null : dayChosen \? `Holds your date on/);
  assert.match(read('lib/booked-money-step.server.ts'), /knownEventDay\(data\.event_date, data\.event_date_precision\) !== null/);
  assert.match(read('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx'), /beforeTheDay \? 'Your review comes after the day' : `Waiting on \$\{displayName\}`/);
});

test('the inquiry card says the days they are thinking of, and answers the calendar only for a day', () => {
  assert.match(read('app/vendor-dashboard/clients/[eventId]/page.tsx'), /date: saidDate \?\? optionsSaid,/);
  assert.match(read('app/_components/chat/cards/inquiry-card.tsx'), /\{day && calendar \?/);
});

test('My list asks for the reservation fee only where one is due; money still owed says so', () => {
  assert.match(read('lib/my-list.ts'), /state === 'to_pay' && payHref === null \? \{ line: LIST_WORDS\.stillToPay \}/);
});
