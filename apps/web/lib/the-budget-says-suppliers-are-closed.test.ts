/** A seat that reads Budget while Suppliers are closed to it: the page says so, and never a ₱0 or a "nobody". */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { stripComments } from './strip-comments';
import { budgetVisibilityFor } from './budget-visibility';
import { figureWithoutSuppliers } from './budget-page-view';
import { SUPPLIERS_NOT_SHARED } from './budget-tile-committed';
import { budgetExportCsv } from './budget-export';
import { budgetPdfDoc } from './budget-pdf';
import { computeEventMoney } from './budget-truth';
import { buildBudgetLedger } from './budget-ledger';

const read = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
const perms = (areas: Record<string, string>, hosts_off: string[] = []) => ({ edit_all: false, checkout: false, invite_hosts: false, remove_hosts: false, areas, hosts_off }) as never;

test('only an answered seat with Suppliers closed is "closed"', () => {
  const ask = (isCoupleMember: boolean | null, delegatePermissions: never | null | undefined) => budgetVisibilityFor({ isCoupleMember, delegatePermissions }).suppliersClosed;
  assert.equal(ask(false, perms({ budget: 'view' }, ['vendors'])), true);
  assert.equal(ask(false, perms({ budget: 'view', vendors: 'view' })), false);
  assert.equal(ask(true, perms({ budget: 'view' }, ['vendors'])), false, 'a host sees their own suppliers');
  assert.equal(ask(false, undefined), false, 'a seat that could not be read is not "aren’t shared"');
  assert.equal(ask(null, null), false);
});

test('what the hosts typed themselves stands; a bare zero is not said, and an unread figure stays unread', () => {
  assert.equal(figureWithoutSuppliers(25000), 25000);
  assert.equal(figureWithoutSuppliers(0), null);
  assert.equal(figureWithoutSuppliers(null), null);
});

const money = computeEventMoney({ targetPhp: 500000, vendors: [], lineItems: [], payments: [], orders: [], costs: [], benchmarks: [], changeOrders: [], packages: [], now: new Date('2027-01-01T00:00:00Z') } as never);
const file = { eventName: 'Lia turns 18', money, ledger: buildBudgetLedger({ money, savedPlanPhp: new Map(), suggestedPhp: new Map(), labelFor: (id: string) => id } as never), generatedAt: new Date('2027-01-01T00:00:00Z') };

test('the files say it once and print no zero', () => {
  const csv = budgetExportCsv({ ...file, suppliersClosed: true });
  assert.ok(csv.includes(SUPPLIERS_NOT_SHARED));
  assert.match(csv, /Agreed,\r\nPaid,\r\nStill owed,\r\n/);
  assert.doesNotMatch(budgetExportCsv(file), /aren’t shared/);
  const doc = budgetPdfDoc({ ...file, eventDate: null, venue: null, suppliersClosed: true });
  const words = JSON.stringify(doc);
  assert.ok(words.includes(SUPPLIERS_NOT_SHARED));
  assert.doesNotMatch(words, /of your target is agreed|Nothing agreed yet|nothing agreed yet/);
  assert.match(JSON.stringify(budgetPdfDoc({ ...file, eventDate: null, venue: null })), /Nothing agreed yet/);
});

test('every screen that draws that money asks the seat on the server', () => {
  assert.match(read('app/dashboard/[eventId]/budget/page.tsx'), /suppliersClosed=\{budgetAccess\.suppliersClosed\}/);
  assert.match(read('app/api/budget/[eventId]/export/route.ts'), /suppliersClosed: access\.suppliersClosed/);
  assert.match(read('lib/event-to-pay.server.ts'), /if \(access\.suppliersClosed\) return \{ now: 'hidden'/);
  assert.match(read('app/dashboard/[eventId]/_components/event-dashboard.tsx'), /amountsHidden: anyBookingAmountHidden\(eventVendors\) \|\| budgetVisibility\.suppliersClosed/);
  assert.match(read('app/dashboard/[eventId]/details/page.tsx'), /money && budgetAccess\.suppliersClosed \?/);
  const screen = read('app/dashboard/[eventId]/budget/_components/budget-screen.tsx');
  // An unread list keeps its own words: it is asked first.
  assert.ok(screen.indexOf('<GroupUnread what="your suppliers"') < screen.indexOf('closed ? (\n        <div className={styles.empty} data-budget-empty="suppliers-closed"'));
});

test('a figure nobody shared reads "Not shared" — "—" reads as nothing owed', () => {
  assert.match(read('app/dashboard/[eventId]/budget/_components/budget-figures.tsx'), /value === 'closed'\) return <div [^>]*>\{NOT_SHARED\}<\/div>/);
});
