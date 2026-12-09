/**
 * 🔢 "TO PAY" IS ONE NUMBER (owner 6 Dec 2026, in the controller session).
 *
 * The event's Today and its Suppliers tab both say what is still to pay, and both read the ONE money reader
 * (`readEventToPay` → `readBudgetLiveSummary` → `resolveEventMoney` → `stillOwed`). The Suppliers tab used to count
 * the rows whose reservation fee was due, a second computation that missed every other payment due. This pins:
 *   · both pages call `readEventToPay`, and neither re-derives the figure;
 *   · the Suppliers tab's words print the reader's figure (`toPay.now`), not a count of rows;
 *   · a booking with anything still owed reads "to pay" on its row (`owedVendorIdsOf`, committed lines only);
 *   · a refused read is said, never ₱0 (the honest-read rule, `lib/guests-read-is-honest.test.ts`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { listWaitsWords, TO_PAY_UNREAD } from './my-list';
import { owedVendorIdsOf, type EventMoney, type MoneyLine } from './budget-truth';

const WEB = join(__dirname, '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('Today and the Suppliers tab both read the one reader', () => {
  const today = code('lib/event-today-read.server.ts');
  const suppliers = code('app/dashboard/[eventId]/vendors/page.tsx');
  assert.match(today, /readEventToPay\(supabase, eventId, userId/);
  assert.match(suppliers, /readEventToPay\(supabase, eventId, user\.id\)/);
  assert.match(suppliers, /waitsLine=\{listWaitsWords\(listView, toPay\.now\)\}/);
  assert.match(suppliers, /owedVendorIds: viewer\.isCouple \? owedVendorIdsOf\(toPay\.money\) : undefined/);
  // The reader asks who may see money before any money read.
  const reader = code('lib/event-to-pay.server.ts');
  assert.ok(reader.indexOf('resolveBudgetVisibility(') < reader.indexOf('readBudgetLiveSummary('));
  assert.match(reader, /owing: read\.summary\.remaining/);
});

test('the second computation is gone: the words never count rows', () => {
  const src = code('lib/my-list.ts');
  const body = src.slice(src.indexOf('export function listWaitsWords'), src.indexOf('export type SetStripTotal'));
  assert.doesNotMatch(body, /state === 'to_pay'/, 'the "to pay" words count rows again');
  assert.match(body, /formatPhpRounded\(toPay\.owing\)/);
});

test('a failed read is said; not shared is absent; nothing owed says nothing', () => {
  const view = { groups: [] };
  assert.equal(listWaitsWords(view, null), TO_PAY_UNREAD);
  assert.equal(listWaitsWords(view, 'hidden'), null);
  assert.equal(listWaitsWords(view, { paid: 10, owing: 0 }), null);
});

test('owedVendorIdsOf: committed lines with something still owed, nothing else', () => {
  const line = (over: Partial<MoneyLine>) => ({ kind: 'committed', vendorId: 'a', stillOwedPhp: 0, ...over }) as MoneyLine;
  const money = { lines: [line({ vendorId: 'a', stillOwedPhp: 500 }), line({ vendorId: 'b' }), line({ vendorId: 'c', kind: 'estimated', stillOwedPhp: 900 })] } as EventMoney;
  assert.deepEqual([...owedVendorIdsOf(money)], ['a']);
  assert.equal(owedVendorIdsOf(null).size, 0);
});
